import {
  canPlaceTile,
  legalBurgundyActions,
  scorePlacement,
  type BurgundyAction,
  type BurgundyGame,
} from '../engine/burgundy'

function actionScore(game: BurgundyGame, seatId: string, action: BurgundyAction): number {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return 0

  if (action.type === 'take') {
    const tile = game.depot.find((t) => t.id === action.tileId)
    if (!tile) return 0
    const gain = scorePlacement(seat, tile)
    return gain.points + gain.coins + (tile.color === 'castle' ? 2 : 0)
  }

  if (action.type === 'place') {
    const tile = seat.storage[action.storageIndex]
    if (!tile || !canPlaceTile(seat, tile, action.q, action.r)) return 0
    const gain = scorePlacement(seat, tile)
    return gain.points + gain.coins + 3
  }

  return 0
}

export function chooseBurgundyAiAction(game: BurgundyGame, seatId: string): BurgundyAction {
  const legal = legalBurgundyActions(game, seatId)
  if (legal.length === 0) return { type: 'roll' }
  if (legal.every((a) => a.type === 'roll')) return { type: 'roll' }

  const scored = legal
    .filter((a) => a.type === 'take' || a.type === 'place')
    .map((action) => ({ action, score: actionScore(game, seatId, action) }))
    .sort((a, b) => b.score - a.score)

  if (scored.length > 0) return scored[0].action

  const pass = legal.find((a) => a.type === 'pass')
  if (pass) return pass

  return legal[0]
}
