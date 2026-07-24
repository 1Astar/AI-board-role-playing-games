import {
  applyFlip7Action,
  cardLabel,
  createFlip7Game,
  getFlip7State,
  type Flip7Action,
  type Flip7Event,
  type Flip7Game,
  type Flip7PublicState,
} from '../engine/flip7'
import { chooseFlip7AiAction } from '../ai/flip7-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeFlip7Human,
  recordPersonaPlay,
  resolveAiAction,
  resolveAiCoachStyle,
  type AiActionRequest,
} from '../ai/coach'
import { updateStyleProfile } from '../persist/coach-store'
import {
  lineForPersona,
  resolveSeats,
  type BanterEvent,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { BanterLine } from './table-session'
import type { PlayLogEntry } from './play-log'

export type Flip7Session = {
  game: Flip7Game
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  playLog: PlayLogEntry[]
}

let seq = 0
function log(
  seats: ResolvedSeat[],
  seatId: string | null,
  kind: string,
  text: string,
): PlayLogEntry {
  seq += 1
  return {
    id: `f7-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: Flip7Event[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'flipped')
      out.push(log(seats, ev.seatId, 'flip', `${name} 翻到 ${cardLabel(ev.card)}`))
    else if (ev.type === 'busted') out.push(log(seats, ev.seatId, 'bust', `${name} 爆了，本轮 0 分`))
    else if (ev.type === 'stayed')
      out.push(log(seats, ev.seatId, 'stay', `${name} 停牌（本轮约 ${ev.roundScore}）`))
    else if (ev.type === 'flip7')
      out.push(log(seats, ev.seatId, 'flip7', `${name} Flip 7！本轮 ${ev.roundScore}`))
    else if (ev.type === 'secondChanceUsed')
      out.push(log(seats, ev.seatId, 'sc', `${name} 用了第二次机会，躲过爆炸`))
    else if (ev.type === 'frozen') {
      const by = seats.find((s) => s.id === ev.bySeatId)?.displayName ?? ev.bySeatId
      out.push(log(seats, ev.seatId, 'freeze', `${name} 被 ${by} 冻结`))
    } else if (ev.type === 'needTarget')
      out.push(log(seats, ev.seatId, 'target', `${name} 需要选择目标`))
    else if (ev.type === 'roundScored')
      out.push(
        log(
          seats,
          null,
          'round',
          `回合结算：${ev.scores.map((s) => `${seats.find((x) => x.id === s.seatId)?.displayName ?? s.seatId}+${s.roundScore}→${s.total}`).join(' · ')}`,
        ),
      )
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 先到 200，获胜`))
  }
  return out
}

function eventsToBanter(session: Flip7Session, events: Flip7Event[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'busted' && ev.type !== 'flip7' && ev.type !== 'won') continue
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat || (seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'won' ? 'won' : 'played',
      seatId: ev.seatId,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startFlip7Session(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): Flip7Session {
  const seed = opts.seed ?? `flip7-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createFlip7Game({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    const old = s.id
    s.id = seats[i].id
    if (game.awaiting?.seatId === old) game.awaiting.seatId = s.id
    if (game.flip3Remaining?.seatId === old) game.flip3Remaining.seatId = s.id
    if (game.flip7SeatId === old) game.flip7SeatId = s.id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('flip7')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', 'Flip 7：敢翻就翻，重复就爆，凑齐七张独一数——加点运气。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewFlip7(session: Flip7Session): Flip7PublicState {
  return getFlip7State(session.game, session.humanSeatId)
}

function withEvents(session: Flip7Session, game: Flip7Game, events: Flip7Event[]): Flip7Session {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runFlip7Ai(
  session: Flip7Session,
  maxSteps = 64,
  opts?: { onChooseAiAction?: AiActionRequest<Flip7Action>['onChooseAiAction'] },
): Promise<Flip7Session> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const awaiting = cur.game.awaiting
    const actorId = awaiting?.seatId ?? cur.seats[cur.game.currentSeatIndex]?.id
    if (!actorId) break
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    if (!awaiting && cur.game.seats.find((s) => s.id === actorId)?.status !== 'active') {
      break
    }
    const { style, styleSummary } = resolveAiCoachStyle('flip7', {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'flip7',
      rulesBrief: getRulesBrief('flip7'),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseFlip7AiAction(cur.game, actorId, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyFlip7Action(cur.game, actorId, a).ok,
    })
    const result = applyFlip7Action(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, 'flip7', observeFlip7Human(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playFlip7Human(
  session: Flip7Session,
  action: Flip7Action,
  opts?: { onChooseAiAction?: AiActionRequest<Flip7Action>['onChooseAiAction'] },
): Promise<{ session: Flip7Session; error?: string }> {
  const result = applyFlip7Action(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeFlip7Human(action)
  if (patch) {
    updateStyleProfile('flip7', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runFlip7Ai(next, 64, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('flip7', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'flip7')
  }
  return { session: next }
}
