import {
  applyAction,
  createGame,
  getState,
  type Action,
  type GameEvent,
  type GameState,
  type PublicState,
} from '../engine/rummikub'
import { chooseAiAction } from '../ai/rule-ai'
import {
  candidateLinesForPersona,
  lineForPersona,
  resolveSeats,
  type BanterEvent,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { SavedGame, SaveStore } from '../persist/save-store'

export type BanterLine = { seatId: string; name: string; text: string; at: string }

export type PendingBanter = {
  seatId: string
  displayName: string
  event: BanterEvent
  candidates: string[]
}

export type TableSession = {
  game: GameState
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  pendingBanter?: PendingBanter
}

export type PlayResult = { session: TableSession; error?: string }

export function startSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): TableSession {
  const seed = opts.seed ?? `s-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  return { game, seats, humanSeatId: human.id, banter: [] }
}

export function viewForHuman(session: TableSession): PublicState {
  return getState(session.game, session.humanSeatId)
}

export function playHuman(session: TableSession, action: Action): PlayResult {
  if (session.pendingBanter) return { session, error: '先让角色选完要不要说话' }
  const result = applyAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  let next: TableSession = {
    ...session,
    game: result.game,
    banter: [...session.banter, ...autoBanterFromEvents(session, result.events)],
    pendingBanter: undefined,
  }
  next = advanceAi(next)
  return { session: next }
}

/** Continue after the host picks a line (or null = silent). */
export function resolvePendingBanter(session: TableSession, text: string | null): TableSession {
  const pending = session.pendingBanter
  if (!pending) return session
  let next: TableSession = { ...session, pendingBanter: undefined }
  if (text) {
    next = {
      ...next,
      banter: [
        ...next.banter,
        { seatId: pending.seatId, name: pending.displayName, text, at: new Date().toISOString() },
      ],
    }
  }
  return advanceAi(next)
}

export function runAiUntilHumanOrEnd(session: TableSession, maxSteps = 12): TableSession {
  return advanceAi({ ...session, pendingBanter: undefined }, maxSteps)
}

function advanceAi(session: TableSession, maxSteps = 12): TableSession {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.pendingBanter) break
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (seat.kind === 'human') break

    const action = chooseAiAction(cur.game, seat.id)
    let result = applyAction(cur.game, seat.id, action)
    if (!result.ok) {
      result = applyAction(cur.game, seat.id, cur.game.turnHadMeld ? { type: 'endTurn' } : { type: 'draw' })
      if (!result.ok) break
    }

    const speakEvents = result.events.filter((e) => e.type === 'drew' || e.type === 'played' || e.type === 'appended' || e.type === 'won')
    const mode = seat.persona.banterMode ?? 'auto'

    if (mode === 'choose' && speakEvents.length > 0) {
      const ev = speakEvents[0]
      const banterEvent = toBanterEvent(ev)
      const candidates = candidateLinesForPersona(seat.persona, banterEvent)
      cur = {
        ...cur,
        game: result.game,
        banter: [...cur.banter, ...autoBanterFromEvents(cur, result.events.filter((e) => e.seatId !== seat.id))],
        pendingBanter: {
          seatId: seat.id,
          displayName: seat.displayName,
          event: banterEvent,
          candidates: candidates.length > 0 ? candidates : ['……', '哼。', '看我的。'],
        },
      }
      break
    }

    cur = {
      ...cur,
      game: result.game,
      banter: [...cur.banter, ...autoBanterFromEvents(cur, result.events)],
      pendingBanter: undefined,
    }
  }
  return cur
}

function toBanterEvent(ev: GameEvent): BanterEvent {
  return {
    type:
      ev.type === 'played' || ev.type === 'appended'
        ? ev.type === 'played'
          ? 'played'
          : 'appended'
        : (ev.type as BanterEvent['type']),
    seatId: ev.seatId,
    reason: ev.type === 'failed_meld' ? ev.reason : undefined,
  }
}

function autoBanterFromEvents(session: TableSession, events: GameEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat) continue
    const mode = seat.persona.banterMode ?? 'auto'
    if (mode === 'silent' || mode === 'choose') continue
    const banterEvent = toBanterEvent(ev)
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) {
      lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
    }
  }
  const win = events.find((e) => e.type === 'won')
  if (win) {
    for (const seat of session.seats) {
      if (seat.id === win.seatId) continue
      const mode = seat.persona.banterMode ?? 'auto'
      if (mode === 'silent' || mode === 'choose') continue
      const text = lineForPersona(seat.persona, { type: 'lost', seatId: seat.id })
      if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
    }
  }
  return lines
}

export function toSavedGame(session: TableSession, slotId: string): SavedGame {
  return {
    version: 1,
    slotId,
    updatedAt: new Date().toISOString(),
    game: session.game,
    seats: session.seats,
    humanSeatId: session.humanSeatId,
  }
}

export async function persistSession(store: SaveStore, session: TableSession, slotId: string) {
  await store.save(slotId, toSavedGame(session, slotId))
}

export function fromSavedGame(saved: SavedGame): TableSession {
  return {
    game: saved.game,
    seats: saved.seats,
    humanSeatId: saved.humanSeatId,
    banter: [],
  }
}
