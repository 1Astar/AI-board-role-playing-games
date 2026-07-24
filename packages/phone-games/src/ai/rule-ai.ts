import {
  type Action,
  type GameState,
  type Tile,
  isValidGroup,
  tilePoints,
} from '../engine/rummikub'
import { styleConfidence, type StyleProfile } from './coach/style'

/** Combinatorial search for melds; MVP prefers largest point initial sets/runs. */
export function chooseAiAction(game: GameState, seatId: string, style?: StyleProfile): Action {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const greed = style?.signals.handGreed ?? 0.5
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return { type: 'draw' }
  if (game.turnHadMeld) return { type: 'endTurn' }

  if (!seat.hasInitialMeld) {
    const meld = findBestInitialMeld(seat.hand)
    if (meld) return { type: 'meld', groups: meld }
    return { type: 'draw' }
  }

  // After initial: try append one tile, else meld any valid leftover groups, else draw
  for (let gi = 0; gi < game.table.length; gi++) {
    for (const tile of seat.hand) {
      if (isValidGroup([...game.table[gi], tile])) {
        return { type: 'append', groupIndex: gi, tileIds: [tile.id] }
      }
    }
  }

  const extra = findAnyMelds(seat.hand)
  if (extra.length > 0) return { type: 'meld', groups: extra }

  if (conf >= 0.5 && greed >= 0.65 && seat.hand.length >= 10) return { type: 'draw' }

  return { type: 'draw' }
}

function findBestInitialMeld(hand: Tile[]): string[][] | null {
  const candidates = enumerateGroups(hand)
  // Prefer single group >= 30, else combine disjoint groups
  const big = candidates
    .filter((c) => c.points >= 30)
    .sort((a, b) => b.points - a.points)
  if (big[0]) return [big[0].ids]

  // try two disjoint groups summing to >= 30
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i]
      const b = candidates[j]
      if (a.ids.some((id) => b.ids.includes(id))) continue
      if (a.points + b.points >= 30) return [a.ids, b.ids]
    }
  }
  return null
}

function findAnyMelds(hand: Tile[]): string[][] {
  const used = new Set<string>()
  const groups: string[][] = []
  for (const c of enumerateGroups(hand)) {
    if (c.ids.some((id) => used.has(id))) continue
    c.ids.forEach((id) => used.add(id))
    groups.push(c.ids)
  }
  return groups
}

type Candidate = { ids: string[]; points: number }

function enumerateGroups(hand: Tile[]): Candidate[] {
  const out: Candidate[] = []
  const n = hand.length
  // Cap combinations: all subsets size 3-5 (enough for MVP)
  const idxs = [...Array(n).keys()]
  const subsets = combinations(idxs, 3, Math.min(5, n))
  for (const subset of subsets) {
    const tiles = subset.map((i) => hand[i])
    if (!isValidGroup(tiles)) continue
    out.push({
      ids: tiles.map((t) => t.id),
      points: tiles.reduce((s, t) => s + tilePoints(t), 0),
    })
  }
  return out.sort((a, b) => b.points - a.points)
}

function combinations(items: number[], min: number, max: number): number[][] {
  const result: number[][] = []
  const walk = (start: number, path: number[]) => {
    if (path.length >= min && path.length <= max) result.push([...path])
    if (path.length === max) return
    for (let i = start; i < items.length; i++) {
      path.push(items[i])
      walk(i + 1, path)
      path.pop()
    }
  }
  walk(0, [])
  return result
}
