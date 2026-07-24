import type { MachiAction, MachiGame } from '../engine/machi'
import { listBuyOptions, machiCost } from '../engine/machi'

export function chooseMachiAiAction(game: MachiGame, seatId: string): MachiAction {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return { type: 'pass' }

  if (game.phase === 'roll') {
    if (seat.landmarks.station) {
      const preferTwo = seat.coins >= 6 || Object.values(seat.establishments).reduce((a, b) => a + b, 0) >= 4
      return { type: 'roll', dice: preferTwo ? 2 : 1 }
    }
    return { type: 'roll' }
  }

  if (game.phase === 'reroll') {
    const sum = game.lastSum ?? 0
    const weak = sum <= 4 || sum === 7
    return { type: 'reroll', use: weak && Math.random() < 0.55 }
  }

  const options = listBuyOptions(game, seatId)
  if (options.length === 0) return { type: 'pass' }

  const landmarkPriority = ['station', 'mall', 'park', 'tower'] as const
  for (const lm of landmarkPriority) {
    if (options.includes(lm) && seat.coins >= machiCost(lm)) {
      if (lm === 'station' || seat.coins >= machiCost(lm) * 0.9) return { type: 'buy', target: lm }
    }
  }

  const estPriority = ['store', 'ranch', 'cafe', 'forest', 'restaurant', 'cheese', 'furniture', 'mine'] as const
  for (const est of estPriority) {
    if (options.includes(est)) return { type: 'buy', target: est }
  }

  if (Math.random() < 0.2) return { type: 'pass' }
  return { type: 'buy', target: options[0] }
}
