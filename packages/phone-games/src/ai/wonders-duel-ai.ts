import {
  canAffordCard,
  hasScienceWin,
  type StructureCard,
  type WondersDuelAction,
  type WondersDuelGame,
} from '../engine/wondersDuel'

function cardScore(card: StructureCard): number {
  let s = (card.vp ?? 0) * 3
  s += (card.shields ?? 0) * 2
  s += (card.science?.length ?? 0) * 4
  if (card.produces) s += Object.values(card.produces).reduce((a, b) => a + (b ?? 0), 0) * 1.5
  s += (card.coins ?? 0) * 0.5
  if (card.color === 'brown' || card.color === 'grey') s += 2
  return s
}

export function chooseWondersDuelAiAction(game: WondersDuelGame, seatId: string): WondersDuelAction {
  const seatIndex = game.seats.findIndex((s) => s.id === seatId) as 0 | 1
  if (seatIndex < 0) return { type: 'discard', cardId: game.structure[0]?.id ?? '' }

  const affordable = game.structure.filter((c) => canAffordCard(game, seatIndex, c))
  if (affordable.length > 0) {
    affordable.sort((a, b) => cardScore(b) - cardScore(a))
    const best = affordable[0]
    const seat = game.seats[seatIndex]
    const nearScience = seat.science.length >= 4 && (best.science?.length ?? 0) > 0
    const nearMilitary =
      (seatIndex === 0 && game.militaryTrack >= 2) || (seatIndex === 1 && game.militaryTrack <= 6)
    if (nearScience || nearMilitary || (best.vp ?? 0) >= 3) {
      return { type: 'take', cardId: best.id }
    }
    if ((best.shields ?? 0) > 0 && nearMilitary) return { type: 'take', cardId: best.id }
    return { type: 'take', cardId: best.id }
  }

  const seat = game.seats[seatIndex]
  for (let slot = 0; slot < 4; slot++) {
    const wonder = seat.wonders[slot]
    if (!wonder) continue
    const dummy: StructureCard = {
      id: 'w',
      age: 1,
      name: wonder.name,
      color: 'blue',
      cost: wonder.cost,
      coinCost: wonder.coinCost,
    }
    if (canAffordCard(game, seatIndex, dummy) && game.structure.length > 0) {
      const card = [...game.structure].sort((a, b) => cardScore(a) - cardScore(b))[0]
      return { type: 'buildWonder', cardId: card.id, slot }
    }
  }

  const discardTarget =
    [...game.structure].sort((a, b) => (b.discardBonus ?? 0) - (a.discardBonus ?? 0))[0] ??
    game.structure[0]
  if (discardTarget) return { type: 'discard', cardId: discardTarget.id }

  return { type: 'discard', cardId: game.structure[0]?.id ?? 'x' }
}

export function shouldAiCelebrate(game: WondersDuelGame, seatId: string): boolean {
  const seat = game.seats.find((s) => s.id === seatId)
  return Boolean(seat && hasScienceWin(seat))
}
