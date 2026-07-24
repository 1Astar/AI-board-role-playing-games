import {
  applyCarcassonneAction,
  featuresOnTile,
  listValidPlacements,
  type CarcassonneAction,
  type CarcassonneGame,
} from '../engine/carcassonne'

function scorePlacement(
  game: CarcassonneGame,
  x: number,
  y: number,
  rotation: 0 | 90 | 180 | 270,
): number {
  const tile = game.currentTile
  if (!tile) return 0
  let score = 0
  if (tile.cloister) score += 2
  const rot = rotation / 90
  const e = [...tile.edges]
  for (let i = 0; i < rot; i++) e.unshift(e.pop()!)
  if (e.some((edge) => edge === 'city')) score += 3
  if (e.some((edge) => edge === 'road')) score += 1
  score += Math.max(0, 4 - (Math.abs(x) + Math.abs(y)))
  return score
}

function pickMeeple(game: CarcassonneGame, seatId: string): CarcassonneAction {
  const lp = game.lastPlaced
  if (!lp) return { type: 'skipMeeple' }
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || seat.meeples <= 0) return { type: 'skipMeeple' }

  const feats = featuresOnTile(game.board, lp.x, lp.y)
  const order: Array<'city' | 'cloister' | 'road'> = ['city', 'cloister', 'road']
  for (const feature of order) {
    if (!feats.includes(feature)) continue
    const trial = applyCarcassonneAction(game, seatId, { type: 'place', withMeeple: feature, x: lp.x, y: lp.y })
    if (trial.ok) return { type: 'place', withMeeple: feature, x: lp.x, y: lp.y }
  }
  return { type: 'skipMeeple' }
}

export function chooseCarcassonneAiAction(game: CarcassonneGame, seatId: string): CarcassonneAction {
  if (game.phase === 'meeple') {
    if (Math.random() < 0.4) return { type: 'skipMeeple' }
    return pickMeeple(game, seatId)
  }

  const tile = game.currentTile
  if (!tile || game.phase !== 'place') return { type: 'pass' }

  const options = listValidPlacements(game.board, tile)
  if (options.length === 0) return { type: 'rotate' }

  const ranked = [...options].sort(
    (a, b) =>
      scorePlacement(game, b.x, b.y, b.rotation) - scorePlacement(game, a.x, a.y, a.rotation),
  )
  const pick = ranked[0] ?? options[0]

  const seat = game.seats.find((s) => s.id === seatId)
  if (seat && seat.meeples > 0 && Math.random() < 0.42) {
    const ghostBoard = {
      ...game.board,
      [`${pick.x},${pick.y}`]: { tile, rotation: pick.rotation },
    }
    const feats = featuresOnTile(ghostBoard, pick.x, pick.y)
    const feature = feats.includes('city')
      ? 'city'
      : feats.includes('cloister')
        ? 'cloister'
        : feats.includes('road')
          ? 'road'
          : undefined
    if (feature) {
      const trial = applyCarcassonneAction(game, seatId, {
        type: 'place',
        x: pick.x,
        y: pick.y,
        rotation: pick.rotation,
        withMeeple: feature,
      })
      if (trial.ok) {
        return { type: 'place', x: pick.x, y: pick.y, rotation: pick.rotation, withMeeple: feature }
      }
    }
  }

  return { type: 'place', x: pick.x, y: pick.y, rotation: pick.rotation }
}
