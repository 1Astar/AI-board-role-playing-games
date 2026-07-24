import {
  applyUnoAction,
  createUnoGame,
  getUnoState,
  type UnoAction,
  type UnoEvent,
  type UnoGame,
  type UnoPublicState,
} from '../engine/uno'
import { chooseUnoAiAction } from '../ai/uno-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeUnoHuman,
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
import { unoEventsToPlayLog, type PlayLogEntry } from './play-log'

export type UnoSession = {
  game: UnoGame
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  playLog: PlayLogEntry[]
}

let logSeq = 0
function logLine(
  seats: ResolvedSeat[],
  seatId: string | null,
  kind: string,
  text: string,
): PlayLogEntry {
  logSeq += 1
  const name = seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统'
  return {
    id: `ulog-${Date.now()}-${logSeq}`,
    at: new Date().toISOString(),
    seatId,
    name,
    kind,
    text,
  }
}

export function startUnoSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): UnoSession {
  const seed = opts.seed ?? `uno-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createUnoGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('uno')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      logLine(seats, null, 'start', 'UNO 开局——同色同数就能出，先打光手牌。'),
      logLine(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewUno(session: UnoSession): UnoPublicState {
  return getUnoState(session.game, session.humanSeatId)
}

export async function playUnoHuman(
  session: UnoSession,
  action: UnoAction,
  opts?: { onChooseAiAction?: AiActionRequest<UnoAction>['onChooseAiAction'] },
): Promise<{ session: UnoSession; error?: string }> {
  const result = applyUnoAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeUnoHuman(action)
  if (patch) {
    updateStyleProfile('uno', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next: UnoSession = {
    ...session,
    game: result.game,
    banter: [...session.banter, ...eventsToBanter(session, result.events)],
    playLog: [...session.playLog, ...unoEventsToPlayLog(session.seats, result.events)],
  }
  next = await runUnoAi(next, 16, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('uno', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'uno')
  }
  return { session: next }
}

export async function runUnoAi(
  session: UnoSession,
  maxSteps = 16,
  opts?: { onChooseAiAction?: AiActionRequest<UnoAction>['onChooseAiAction'] },
): Promise<UnoSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    if (cur.game.awaitingColorChoice) {
      const seat = cur.seats[cur.game.currentSeatIndex]
      if (seat.kind === 'human') break
    }
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (seat.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('uno', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'uno',
      rulesBrief: getRulesBrief('uno'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseUnoAiAction(cur.game, seat.id, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyUnoAction(cur.game, seat.id, a).ok,
    })
    const result = applyUnoAction(cur.game, seat.id, action)
    if (!result.ok) {
      const fallback = applyUnoAction(cur.game, seat.id, { type: 'draw' })
      if (!fallback.ok) break
      recordPersonaPlay(seat.persona.id, 'uno', observeUnoHuman({ type: 'draw' }))
      cur = {
        ...cur,
        game: fallback.game,
        banter: [...cur.banter, ...eventsToBanter(cur, fallback.events)],
        playLog: [...cur.playLog, ...unoEventsToPlayLog(cur.seats, fallback.events)],
      }
      continue
    }
    recordPersonaPlay(seat.persona.id, 'uno', observeUnoHuman(action))
    cur = {
      ...cur,
      game: result.game,
      banter: [...cur.banter, ...eventsToBanter(cur, result.events)],
      playLog: [...cur.playLog, ...unoEventsToPlayLog(cur.seats, result.events)],
    }
  }
  return cur
}

function eventsToBanter(session: UnoSession, events: UnoEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'played' && ev.type !== 'drew' && ev.type !== 'won') continue
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat) continue
    if ((seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'drew' ? 'drew' : ev.type === 'won' ? 'won' : 'played',
      seatId: ev.seatId,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}
