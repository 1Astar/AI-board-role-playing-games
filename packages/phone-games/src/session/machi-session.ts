import {
  applyMachiAction,
  createMachiGame,
  getMachiState,
  machiLabel,
  type MachiAction,
  type MachiEvent,
  type MachiGame,
  type MachiPublicState,
} from '../engine/machi'
import { chooseMachiAiAction } from '../ai/machi-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeMachiHuman,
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

export type MachiSession = {
  game: MachiGame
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
    id: `mlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: MachiEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'rolled')
      out.push(log(seats, ev.seatId, 'roll', `${name} 掷出 ${ev.dice.join('+')}=${ev.sum}`))
    else if (ev.type === 'rerolled')
      out.push(log(seats, ev.seatId, 'reroll', `${name} 重掷 ${ev.dice.join('+')}=${ev.sum}`))
    else if (ev.type === 'income' && ev.amount > 0)
      out.push(
        log(
          seats,
          ev.seatId,
          'income',
          `${name} ${machiLabel(ev.card)} 收入 +${ev.amount}${ev.from === 'bank' ? '（银行）' : ''}`,
        ),
      )
    else if (ev.type === 'paid') {
      const to = seats.find((s) => s.id === ev.toSeatId)?.displayName ?? ev.toSeatId
      out.push(
        log(
          seats,
          ev.seatId,
          'pay',
          `${name} 向 ${to} 付 ${ev.amount}（${machiLabel(ev.card)}）`,
        ),
      )
    } else if (ev.type === 'bought')
      out.push(log(seats, ev.seatId, 'buy', `${name} 购买 ${machiLabel(ev.target)}（-${ev.cost}）`))
    else if (ev.type === 'passed') out.push(log(seats, ev.seatId, 'pass', `${name} 跳过购买`))
    else if (ev.type === 'extraTurn') out.push(log(seats, ev.seatId, 'extra', `${name} 同点再动一次！`))
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 建齐地标，赢得城市！`))
  }
  return out
}

function eventsToBanter(session: MachiSession, events: MachiEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'won' && ev.type !== 'bought') continue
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

export function startMachiSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): MachiSession {
  const seed = opts.seed ?? `machi-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createMachiGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('machi')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '骰子街开局——经营咱们自己的小城市。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 72)}…`),
    ],
  }
}

export function viewMachi(session: MachiSession): MachiPublicState {
  return getMachiState(session.game, session.humanSeatId)
}

function withEvents(session: MachiSession, game: MachiGame, events: MachiEvent[]): MachiSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runMachiAi(
  session: MachiSession,
  maxSteps = 64,
  opts?: { onChooseAiAction?: AiActionRequest<MachiAction>['onChooseAiAction'] },
): Promise<MachiSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const actorId = cur.seats[cur.game.currentSeatIndex]?.id
    if (!actorId) break
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('machi', {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'machi',
      rulesBrief: getRulesBrief('machi'),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseMachiAiAction(cur.game, actorId),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyMachiAction(cur.game, actorId, a).ok,
    })
    const result = applyMachiAction(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, 'machi', observeMachiHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playMachiHuman(
  session: MachiSession,
  action: MachiAction,
  opts?: { onChooseAiAction?: AiActionRequest<MachiAction>['onChooseAiAction'] },
): Promise<{ session: MachiSession; error?: string }> {
  const result = applyMachiAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeMachiHuman(action)
  if (patch) {
    updateStyleProfile('machi', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runMachiAi(next, 64, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('machi', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'machi')
  }
  return { session: next }
}
