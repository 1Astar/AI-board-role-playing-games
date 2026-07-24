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
  lineForPersona,
  resolveSeats,
  type BanterEvent,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { BanterLine } from './table-session'

export type UnoSession = {
  game: UnoGame
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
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
  return { game, seats, humanSeatId: human.id, banter: [] }
}

export function viewUno(session: UnoSession): UnoPublicState {
  return getUnoState(session.game, session.humanSeatId)
}

export function playUnoHuman(session: UnoSession, action: UnoAction): { session: UnoSession; error?: string } {
  const result = applyUnoAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  let next: UnoSession = {
    ...session,
    game: result.game,
    banter: [...session.banter, ...eventsToBanter(session, result.events)],
  }
  next = runUnoAi(next)
  return { session: next }
}

export function runUnoAi(session: UnoSession, maxSteps = 16): UnoSession {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    if (cur.game.awaitingColorChoice) {
      const seat = cur.seats[cur.game.currentSeatIndex]
      if (seat.kind === 'human') break
    }
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (seat.kind === 'human') break
    const action = chooseUnoAiAction(cur.game, seat.id)
    const result = applyUnoAction(cur.game, seat.id, action)
    if (!result.ok) {
      const fallback = applyUnoAction(cur.game, seat.id, { type: 'draw' })
      if (!fallback.ok) break
      cur = {
        ...cur,
        game: fallback.game,
        banter: [...cur.banter, ...eventsToBanter(cur, fallback.events)],
      }
      continue
    }
    cur = {
      ...cur,
      game: result.game,
      banter: [...cur.banter, ...eventsToBanter(cur, result.events)],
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
