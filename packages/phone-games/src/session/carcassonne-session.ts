import {
  applyCarcassonneAction,
  createCarcassonneGame,
  edgeLabel,
  getCarcassonneState,
  type CarcassonneAction,
  type CarcassonneEvent,
  type CarcassonneGame,
  type CarcassonnePublicState,
} from '../engine/carcassonne'
import { chooseCarcassonneAiAction } from '../ai/carcassonne-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeCarcassonneHuman,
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

export type CarcassonneSession = {
  game: CarcassonneGame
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
    id: `carc-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

const FEATURE_LABEL = { city: '城池', road: '道路', cloister: '修道院' } as const

function eventsToLog(seats: ResolvedSeat[], events: CarcassonneEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'rotated') out.push(log(seats, ev.seatId, 'rotate', `${name} 旋转手牌`))
    else if (ev.type === 'placed')
      out.push(log(seats, ev.seatId, 'place', `${name} 在 (${ev.x},${ev.y}) 铺了 ${ev.tileId}`))
    else if (ev.type === 'meeplePlaced')
      out.push(
        log(
          seats,
          ev.seatId,
          'meeple',
          `${name} 在 ${FEATURE_LABEL[ev.feature]} 放了米宝`,
        ),
      )
    else if (ev.type === 'scored')
      out.push(
        log(
          seats,
          ev.seatId,
          'score',
          `${name} ${ev.complete ? '完成' : '终局'}${FEATURE_LABEL[ev.feature]} +${ev.points}`,
        ),
      )
    else if (ev.type === 'finished') {
      const labels = ev.winners
        .map((id) => seats.find((s) => s.id === id)?.displayName ?? id)
        .join('、')
      out.push(log(seats, null, 'won', `终局 · 赢家：${labels}`))
    }
  }
  return out
}

function eventsToBanter(session: CarcassonneSession, events: CarcassonneEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'scored' && ev.type !== 'finished') continue
    const seatId = ev.type === 'scored' ? ev.seatId : ev.winners[0]
    const seat = session.seats.find((s) => s.id === seatId)
    if (!seat || (seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'finished' ? 'won' : 'played',
      seatId: seat.id,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startCarcassonneSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): CarcassonneSession {
  const seed = opts.seed ?? `carc-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createCarcassonneGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('carcassonne')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '卡卡颂：铺地图、抢地盘——贴牌对接，米宝占特征。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewCarcassonne(session: CarcassonneSession): CarcassonnePublicState {
  return getCarcassonneState(session.game, session.humanSeatId)
}

function withEvents(
  session: CarcassonneSession,
  game: CarcassonneGame,
  events: CarcassonneEvent[],
): CarcassonneSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runCarcassonneAi(
  session: CarcassonneSession,
  maxSteps = 96,
  opts?: { onChooseAiAction?: AiActionRequest<CarcassonneAction>['onChooseAiAction'] },
): Promise<CarcassonneSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const actorId = cur.seats[cur.game.currentSeatIndex]?.id
    if (!actorId) break
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('carcassonne', {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'carcassonne',
      rulesBrief: getRulesBrief('carcassonne'),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseCarcassonneAiAction(cur.game, actorId),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyCarcassonneAction(cur.game, actorId, a).ok,
    })
    const result = applyCarcassonneAction(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, 'carcassonne', observeCarcassonneHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playCarcassonneHuman(
  session: CarcassonneSession,
  action: CarcassonneAction,
  opts?: { onChooseAiAction?: AiActionRequest<CarcassonneAction>['onChooseAiAction'] },
): Promise<{ session: CarcassonneSession; error?: string }> {
  const result = applyCarcassonneAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeCarcassonneHuman(action)
  if (patch) {
    updateStyleProfile('carcassonne', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runCarcassonneAi(next, 96, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('carcassonne', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'carcassonne')
  }
  return { session: next }
}

export { edgeLabel }
