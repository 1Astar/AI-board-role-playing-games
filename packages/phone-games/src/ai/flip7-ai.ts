import { scoreLine, type Flip7Action, type Flip7Game } from '../engine/flip7'
import { styleConfidence, type StyleProfile } from './coach/style'

export function chooseFlip7AiAction(
  game: Flip7Game,
  seatId: string,
  style?: StyleProfile,
): Flip7Action {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const risk = style?.signals.risk ?? 0.5
  const agg = style?.signals.aggression ?? 0.5

  if (game.awaiting?.seatId === seatId) {
    const others = game.seats.filter((s) => s.id !== seatId && s.status === 'active')
    const pool = others.length > 0 ? others : game.seats.filter((s) => s.id !== seatId)
    const sorted = [...pool].sort((a, b) => {
      if (game.awaiting?.action === 'freeze' || game.awaiting?.action === 'flip3') {
        return scoreLine(b, false) - scoreLine(a, false) || b.totalScore - a.totalScore
      }
      return Number(!a.secondChance) - Number(!b.secondChance)
    })
    if (conf >= 0.5 && agg >= 0.6 && sorted.length > 1 && Math.random() < conf * 0.2) {
      return { type: 'pickTarget', targetSeatId: sorted[sorted.length - 1].id }
    }
    return { type: 'pickTarget', targetSeatId: sorted[0]?.id ?? pool[0].id }
  }

  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || seat.status !== 'active') return { type: 'stay' }

  const riskBias = conf >= 0.5 ? risk : 0.5
  const cards = seat.numbers.length
  const provisional = scoreLine(seat, false)
  const stayAt = riskBias >= 0.65 ? 5 : 6
  const stayScore = riskBias >= 0.65 ? 35 : 40

  if (cards >= stayAt) return { type: 'stay' }
  if (cards >= stayAt - 1 && provisional >= stayScore) return { type: 'stay' }
  if (cards >= 4 && provisional >= 40) return { type: 'stay' }
  if (seat.numbers.length === 0 && seat.mods.length === 0) return { type: 'hit' }
  if (provisional >= 55) return { type: 'stay' }
  return { type: 'hit' }
}
