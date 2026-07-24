import {
  applySplendorAction,
  createSplendorGame,
  gemLabel,
  getSplendorState,
  type SplendorAction,
  type SplendorEvent,
  type SplendorGame,
  type SplendorPublicState,
} from '../engine/splendor'
import { chooseSplendorAiAction } from '../ai/splendor-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeSplendorHuman,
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

export type SplendorSession = {
  game: SplendorGame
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
    id: `slog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: SplendorEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'took') out.push(log(seats, ev.seatId, 'took', `${name} 拿了 ${ev.detail}`))
    else if (ev.type === 'bought')
      out.push(log(seats, ev.seatId, 'bought', `${name} 买下发展卡（+${ev.points} 分）`))
    else if (ev.type === 'reserved') out.push(log(seats, ev.seatId, 'reserved', `${name} 保留了一张卡`))
    else if (ev.type === 'noble') out.push(log(seats, ev.seatId, 'noble', `${name} 迎来了贵族！`))
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 攒够声望，胜出`))
  }
  return out
}

function eventsToBanter(session: SplendorSession, events: SplendorEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'bought' && ev.type !== 'noble' && ev.type !== 'won') continue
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

export function startSplendorSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): SplendorSession {
  const seed = opts.seed ?? `gem-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createSplendorGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('splendor')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '一起攒宝石、抢贵族，玩起来很舒服。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewSplendor(session: SplendorSession): SplendorPublicState {
  return getSplendorState(session.game, session.humanSeatId)
}

function withEvents(session: SplendorSession, game: SplendorGame, events: SplendorEvent[]): SplendorSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runSplendorAi(
  session: SplendorSession,
  maxSteps = 32,
  opts?: { onChooseAiAction?: AiActionRequest<SplendorAction>['onChooseAiAction'] },
): Promise<SplendorSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (!seat || seat.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('splendor', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'splendor',
      rulesBrief: getRulesBrief('splendor'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseSplendorAiAction(cur.game, seat.id, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applySplendorAction(cur.game, seat.id, a).ok,
    })
    const result = applySplendorAction(cur.game, seat.id, action)
    if (!result.ok) break
    recordPersonaPlay(seat.persona.id, 'splendor', observeSplendorHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playSplendorHuman(
  session: SplendorSession,
  action: SplendorAction,
  opts?: { onChooseAiAction?: AiActionRequest<SplendorAction>['onChooseAiAction'] },
): Promise<{ session: SplendorSession; error?: string }> {
  const result = applySplendorAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeSplendorHuman(action)
  if (patch) {
    updateStyleProfile('splendor', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runSplendorAi(next, 32, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('splendor', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'splendor')
  }
  return { session: next }
}

export { gemLabel }
