import {
  listUnoLegalPlays,
  type UnoAction,
  type UnoColor,
  type UnoGame,
} from '../engine/uno'
import { styleConfidence, type StyleProfile } from './coach/style'

export function chooseUnoAiAction(game: UnoGame, seatId: string, style?: StyleProfile): UnoAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const greed = style?.signals.handGreed ?? 0.5

  if (game.awaitingColorChoice && game.seats[game.currentSeatIndex]?.id === seatId) {
    return { type: 'chooseColor', color: pickColor(game, seatId) }
  }
  const plays = listUnoLegalPlays(game, seatId)
  if (plays.length === 0) return { type: 'draw' }

  const scored = [...plays].sort((a, b) => score(b) - score(a))
  const top = scored[0]
  const alt = scored[1]
  if (
    top.kind === 'wild' &&
    alt &&
    conf >= 0.5 &&
    greed >= 0.65 &&
    Math.random() < conf * 0.25
  ) {
    if (alt.kind === 'wild') {
      return { type: 'play', cardId: alt.id, chosenColor: pickColor(game, seatId) }
    }
    return { type: 'play', cardId: alt.id }
  }
  if (top.kind === 'wild') {
    return { type: 'play', cardId: top.id, chosenColor: pickColor(game, seatId) }
  }
  return { type: 'play', cardId: top.id }
}

function score(card: { kind: string; value: string | number }): number {
  if (card.kind === 'wild' && card.value === 'wild4') return 1
  if (card.kind === 'wild') return 2
  if (card.kind === 'action') return 5
  return 4
}

function pickColor(game: UnoGame, seatId: string): UnoColor {
  const seat = game.seats.find((s) => s.id === seatId)
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 }
  for (const c of seat?.hand ?? []) {
    if (c.color) counts[c.color]++
  }
  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] as UnoColor) || 'red'
}
