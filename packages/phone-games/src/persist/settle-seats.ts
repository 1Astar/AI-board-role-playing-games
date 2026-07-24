import type { SettleSeat } from '../persist/points'
import type { TableSession } from '../session/table-session'
import type { UnoSession } from '../session/uno-session'

export function settleSeatsFromRummikub(session: TableSession): SettleSeat[] {
  return session.seats.map((s, i) => {
    const hand = session.game.seats[i]?.hand ?? []
    return {
      seatId: s.id,
      displayName: s.displayName,
      personaId: s.persona.id,
      kind: s.kind,
      handCount: hand.length,
      isWinner: session.game.winnerSeatId === s.id,
    }
  })
}

export function settleSeatsFromUno(session: UnoSession): SettleSeat[] {
  return session.seats.map((s, i) => {
    const hand = session.game.seats[i]?.hand ?? []
    return {
      seatId: s.id,
      displayName: s.displayName,
      personaId: s.persona.id,
      kind: s.kind,
      handCount: hand.length,
      isWinner: session.game.winnerSeatId === s.id,
    }
  })
}
