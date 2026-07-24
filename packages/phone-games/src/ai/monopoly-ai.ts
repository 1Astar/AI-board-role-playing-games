import type { MonopolyAction, MonopolyGame } from '../engine/monopoly'
import { styleConfidence, type StyleProfile } from './coach/style'

export function chooseMonopolyAiAction(
  game: MonopolyGame,
  seatId: string,
  style?: StyleProfile,
): MonopolyAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const agg = style?.signals.aggression ?? 0.5
  const risk = style?.signals.risk ?? 0.5

  const pending = game.pending
  if (pending && pending.seatId === seatId) {
    if (pending.kind === 'shop') {
      const seat = game.seats.find((s) => s.id === seatId)!
      return { type: 'resolve', choice: seat.coins >= 3 ? 'buy' : 'pass' }
    }
    if (pending.kind === 'rent') {
      const seat = game.seats.find((s) => s.id === seatId)!
      if (conf >= 0.5 && risk >= 0.55 && seat.coins >= pending.amount) {
        return { type: 'resolve', choice: 'pay' }
      }
      if (conf >= 0.5 && agg >= 0.6) {
        return { type: 'resolve', choice: 'serve' }
      }
      return { type: 'resolve', choice: seat.coins >= pending.amount ? 'pay' : 'serve' }
    }
    if (pending.kind === 'duel') {
      return { type: 'resolve', choice: Math.random() < 0.5 ? 'win_duel' : 'lose_duel' }
    }
    return { type: 'resolve', choice: 'done' }
  }

  const seat = game.seats.find((s) => s.id === seatId)
  if (seat && seat.hand.length > 0 && !pending && game.seats[game.currentSeatIndex]?.id === seatId) {
    const steal = seat.hand.find((c) => c.effect === 'steal' || c.effect === 'extort')
    const chance = conf >= 0.5 ? 0.2 + agg * 0.3 : 0.35
    if (steal && Math.random() < chance) return { type: 'playCard', cardUid: steal.uid }
  }

  return { type: 'roll' }
}
