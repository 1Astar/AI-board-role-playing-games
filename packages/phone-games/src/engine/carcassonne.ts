/** 卡卡颂 / Carcassonne — simplified tile-laying & meeple scoring. */

export type EdgeType = 'city' | 'road' | 'field'

export type CarcassonneTile = {
  id: string
  /** N, E, S, W when rotation = 0 */
  edges: [EdgeType, EdgeType, EdgeType, EdgeType]
  cloister?: boolean
}

export type CarcassonneSeat = {
  id: string
  score: number
  meeples: number
}

export type PlacedTile = {
  tile: CarcassonneTile
  rotation: 0 | 90 | 180 | 270
  meeple?: { seatId: string; feature: 'city' | 'road' | 'cloister' }
}

export type CarcassonnePhase = 'place' | 'meeple'

export type CarcassonneGame = {
  id: string
  seed: string
  seats: CarcassonneSeat[]
  currentSeatIndex: number
  board: Record<string, PlacedTile>
  deck: CarcassonneTile[]
  currentTile: CarcassonneTile | null
  currentRotation: 0 | 90 | 180 | 270
  phase: CarcassonnePhase
  lastPlaced: { x: number; y: number } | null
  winnerSeatIds: string[]
  status: 'playing' | 'finished'
}

export type CarcassonneAction =
  | { type: 'rotate' }
  | { type: 'place'; x: number; y: number; rotation?: 0 | 90 | 180 | 270; withMeeple?: 'city' | 'road' | 'cloister' }
  | { type: 'skipMeeple' }
  | { type: 'pass' }

export type CarcassonneEvent =
  | { type: 'rotated'; seatId: string; rotation: 0 | 90 | 180 | 270 }
  | { type: 'placed'; seatId: string; x: number; y: number; tileId: string }
  | { type: 'meeplePlaced'; seatId: string; x: number; y: number; feature: 'city' | 'road' | 'cloister' }
  | { type: 'scored'; seatId: string; feature: 'city' | 'road' | 'cloister'; points: number; complete: boolean }
  | { type: 'turnEnded'; seatId: string }
  | { type: 'finished'; winners: string[] }

export type CarcassonneApplyResult =
  | { ok: true; game: CarcassonneGame; events: CarcassonneEvent[] }
  | { ok: false; error: string }

export const MEEPLES_PER_SEAT = 7

const ROTATIONS: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270]

export function edgeLabel(e: EdgeType): string {
  return { city: '城', road: '路', field: '田' }[e]
}

function mulberry32(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let t = h >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function cloneGame(g: CarcassonneGame): CarcassonneGame {
  return structuredClone ? structuredClone(g) : (JSON.parse(JSON.stringify(g)) as CarcassonneGame)
}

function key(x: number, y: number): string {
  return `${x},${y}`
}

function rotatedEdges(
  edges: [EdgeType, EdgeType, EdgeType, EdgeType],
  rotation: 0 | 90 | 180 | 270,
): [EdgeType, EdgeType, EdgeType, EdgeType] {
  const steps = rotation / 90
  const e = [...edges] as EdgeType[]
  for (let i = 0; i < steps; i++) {
    e.unshift(e.pop()!)
  }
  return e as [EdgeType, EdgeType, EdgeType, EdgeType]
}

function edgeAt(
  placed: PlacedTile,
  dir: 'N' | 'E' | 'S' | 'W',
): EdgeType {
  const edges = rotatedEdges(placed.tile.edges, placed.rotation)
  const idx = { N: 0, E: 1, S: 2, W: 3 }[dir]
  return edges[idx]
}

function opposite(dir: 'N' | 'E' | 'S' | 'W'): 'N' | 'E' | 'S' | 'W' {
  return { N: 'S', E: 'W', S: 'N', W: 'E' }[dir]
}

function neighbor(x: number, y: number, dir: 'N' | 'E' | 'S' | 'W'): { x: number; y: number } {
  if (dir === 'N') return { x, y: y - 1 }
  if (dir === 'E') return { x: x + 1, y }
  if (dir === 'S') return { x, y: y + 1 }
  return { x: x - 1, y }
}

const DIRS: Array<'N' | 'E' | 'S' | 'W'> = ['N', 'E', 'S', 'W']

let tid = 0
function mk(edges: [EdgeType, EdgeType, EdgeType, EdgeType], cloister = false): CarcassonneTile {
  tid += 1
  return { id: `t${tid}`, edges, cloister }
}

export function buildCarcassonneDeck(): CarcassonneTile[] {
  tid = 0
  return [
    mk(['city', 'road', 'field', 'field']),
    mk(['field', 'city', 'field', 'road']),
    mk(['road', 'road', 'field', 'field']),
    mk(['road', 'field', 'road', 'field']),
    mk(['road', 'road', 'road', 'field']),
    mk(['field', 'road', 'field', 'road']),
    mk(['city', 'field', 'field', 'field']),
    mk(['field', 'city', 'city', 'field']),
    mk(['city', 'city', 'field', 'field']),
    mk(['field', 'field', 'city', 'city']),
    mk(['road', 'city', 'field', 'field']),
    mk(['field', 'road', 'city', 'field']),
    mk(['field', 'field', 'field', 'field'], true),
    mk(['field', 'field', 'field', 'field'], true),
    mk(['road', 'field', 'field', 'field']),
    mk(['field', 'field', 'road', 'field']),
    mk(['city', 'road', 'road', 'field']),
    mk(['field', 'city', 'road', 'road']),
    mk(['road', 'road', 'field', 'city']),
    mk(['field', 'field', 'road', 'road']),
  ]
}

export const START_TILE: CarcassonneTile = {
  id: 'start',
  edges: ['city', 'road', 'field', 'field'],
}

function drawTile(game: CarcassonneGame): CarcassonneTile | null {
  return game.deck.length > 0 ? (game.deck.shift() ?? null) : null
}

function hasAdjacent(board: CarcassonneGame['board'], x: number, y: number): boolean {
  for (const d of DIRS) {
    const n = neighbor(x, y, d)
    if (board[key(n.x, n.y)]) return true
  }
  return false
}

export function canPlaceTile(
  board: CarcassonneGame['board'],
  tile: CarcassonneTile,
  x: number,
  y: number,
  rotation: 0 | 90 | 180 | 270,
): boolean {
  const k = key(x, y)
  if (board[k]) return false
  if (!hasAdjacent(board, x, y) && Object.keys(board).length > 0) return false

  const edges = rotatedEdges(tile.edges, rotation)
  for (let i = 0; i < DIRS.length; i++) {
    const d = DIRS[i]
    const n = neighbor(x, y, d)
    const adj = board[key(n.x, n.y)]
    if (!adj) continue
    const their = edgeAt(adj, opposite(d))
    if (their !== edges[i]) return false
  }
  return true
}

export function listValidPlacements(
  board: CarcassonneGame['board'],
  tile: CarcassonneTile,
): Array<{ x: number; y: number; rotation: 0 | 90 | 180 | 270 }> {
  if (Object.keys(board).length === 0) return [{ x: 0, y: 0, rotation: 0 }]

  const spots = new Set<string>()
  for (const k of Object.keys(board)) {
    const [x, y] = k.split(',').map(Number)
    for (const d of DIRS) {
      const n = neighbor(x, y, d)
      spots.add(key(n.x, n.y))
    }
  }

  const out: Array<{ x: number; y: number; rotation: 0 | 90 | 180 | 270 }> = []
  for (const s of spots) {
    if (board[s]) continue
    const [x, y] = s.split(',').map(Number)
    for (const rotation of ROTATIONS) {
      if (canPlaceTile(board, tile, x, y, rotation)) out.push({ x, y, rotation })
    }
  }
  return out
}

function tileHasFeature(placed: PlacedTile, feature: 'city' | 'road' | 'cloister'): boolean {
  if (feature === 'cloister') return !!placed.tile.cloister
  const edges = rotatedEdges(placed.tile.edges, placed.rotation)
  if (feature === 'city') return edges.some((e) => e === 'city')
  return edges.some((e) => e === 'road')
}

type FeatureKind = 'city' | 'road' | 'cloister'

function collectCity(
  board: CarcassonneGame['board'],
  sx: number,
  sy: number,
): Set<string> {
  const seen = new Set<string>()
  const stack = [{ x: sx, y: sy, from: null as 'N' | 'E' | 'S' | 'W' | null }]
  while (stack.length) {
    const cur = stack.pop()!
    const k = key(cur.x, cur.y)
    if (seen.has(k)) continue
    const p = board[k]
    if (!p || !tileHasFeature(p, 'city')) continue
    if (cur.from && edgeAt(p, cur.from) !== 'city') continue
    seen.add(k)
    for (const d of DIRS) {
      if (d === cur.from) continue
      if (edgeAt(p, d) !== 'city') continue
      const n = neighbor(cur.x, cur.y, d)
      const adj = board[key(n.x, n.y)]
      if (adj && edgeAt(adj, opposite(d)) === 'city') {
        stack.push({ x: n.x, y: n.y, from: opposite(d) })
      }
    }
  }
  return seen
}

function collectRoad(
  board: CarcassonneGame['board'],
  sx: number,
  sy: number,
): Set<string> {
  const seen = new Set<string>()
  const stack = [{ x: sx, y: sy, from: null as 'N' | 'E' | 'S' | 'W' | null }]
  while (stack.length) {
    const cur = stack.pop()!
    const k = key(cur.x, cur.y)
    if (seen.has(k)) continue
    const p = board[k]
    if (!p || !tileHasFeature(p, 'road')) continue
    if (cur.from && edgeAt(p, cur.from) !== 'road') continue
    seen.add(k)
    for (const d of DIRS) {
      if (d === cur.from) continue
      if (edgeAt(p, d) !== 'road') continue
      const n = neighbor(cur.x, cur.y, d)
      const adj = board[key(n.x, n.y)]
      if (adj && edgeAt(adj, opposite(d)) === 'road') {
        stack.push({ x: n.x, y: n.y, from: opposite(d) })
      }
    }
  }
  return seen
}

function cityComplete(board: CarcassonneGame['board'], cells: Set<string>): boolean {
  for (const k of cells) {
    const [x, y] = k.split(',').map(Number)
    const p = board[k]!
    for (const d of DIRS) {
      if (edgeAt(p, d) !== 'city') continue
      const n = neighbor(x, y, d)
      const adj = board[key(n.x, n.y)]
      if (!adj || edgeAt(adj, opposite(d)) !== 'city') return false
    }
  }
  return cells.size > 0
}

function roadEndpoints(board: CarcassonneGame['board'], cells: Set<string>): number {
  let ends = 0
  for (const k of cells) {
    const [x, y] = k.split(',').map(Number)
    const p = board[k]!
    for (const d of DIRS) {
      if (edgeAt(p, d) !== 'road') continue
      const n = neighbor(x, y, d)
      const adj = board[key(n.x, n.y)]
      if (!adj || edgeAt(adj, opposite(d)) !== 'road') ends += 1
    }
  }
  return ends
}

function roadComplete(board: CarcassonneGame['board'], cells: Set<string>): boolean {
  if (cells.size === 0) return false
  const ends = roadEndpoints(board, cells)
  return ends === 0
}

function cloisterComplete(board: CarcassonneGame['board'], x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      if (!board[key(x + dx, y + dy)]) return false
    }
  }
  return true
}

function featureCells(
  board: CarcassonneGame['board'],
  x: number,
  y: number,
  feature: FeatureKind,
): Set<string> {
  if (feature === 'cloister') return new Set([key(x, y)])
  if (feature === 'city') return collectCity(board, x, y)
  return collectRoad(board, x, y)
}

function featureComplete(
  board: CarcassonneGame['board'],
  cells: Set<string>,
  feature: FeatureKind,
): boolean {
  if (feature === 'city') return cityComplete(board, cells)
  if (feature === 'road') return roadComplete(board, cells)
  const [x, y] = [...cells][0].split(',').map(Number)
  return cloisterComplete(board, x, y)
}

function featurePoints(
  board: CarcassonneGame['board'],
  cells: Set<string>,
  feature: FeatureKind,
  complete: boolean,
): number {
  let raw = 0
  if (feature === 'city' || feature === 'road') raw = cells.size * 2
  else {
    const [x, y] = [...cells][0].split(',').map(Number)
    let filled = 1
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue
        if (board[key(x + dx, y + dy)]) filled += 1
      }
    }
    raw = filled
  }
  if (complete) return raw
  return Math.floor(raw / 2)
}

function meeplesOnFeature(
  board: CarcassonneGame['board'],
  cells: Set<string>,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const k of cells) {
    const m = board[k]?.meeple
    if (!m) continue
    counts.set(m.seatId, (counts.get(m.seatId) ?? 0) + 1)
  }
  return counts
}

function scoreFeature(
  game: CarcassonneGame,
  cells: Set<string>,
  feature: FeatureKind,
  complete: boolean,
  events: CarcassonneEvent[],
): void {
  const pts = featurePoints(game.board, cells, feature, complete)
  const owners = meeplesOnFeature(game.board, cells)
  if (owners.size === 0) return

  let best = 0
  for (const c of owners.values()) best = Math.max(best, c)
  const winners = [...owners.entries()].filter(([, c]) => c === best).map(([id]) => id)
  if (winners.length !== 1) return

  const seat = game.seats.find((s) => s.id === winners[0])
  if (!seat) return
  seat.score += pts
  events.push({ type: 'scored', seatId: seat.id, feature, points: pts, complete })

  for (const k of cells) {
    const m = game.board[k]?.meeple
    if (m) {
      const s = game.seats.find((x) => x.id === m.seatId)
      if (s) s.meeples += 1
      delete game.board[k]!.meeple
    }
  }
}

function scoreCompletedAt(
  game: CarcassonneGame,
  x: number,
  y: number,
  events: CarcassonneEvent[],
): void {
  const placed = game.board[key(x, y)]
  if (!placed) return

  const scored = new Set<string>()
  for (const feature of ['city', 'road', 'cloister'] as FeatureKind[]) {
    if (!tileHasFeature(placed, feature)) continue
    const cells = featureCells(game.board, x, y, feature)
    const sig = `${feature}:${[...cells].sort().join('|')}`
    if (scored.has(sig)) continue
    scored.add(sig)
    if (!featureComplete(game.board, cells, feature)) continue
    scoreFeature(game, cells, feature, true, events)
  }
}

function scoreAllIncomplete(game: CarcassonneGame, events: CarcassonneEvent[]): void {
  const done = new Set<string>()
  for (const k of Object.keys(game.board)) {
    const [x, y] = k.split(',').map(Number)
    for (const feature of ['city', 'road', 'cloister'] as FeatureKind[]) {
      const p = game.board[k]
      if (!p || !tileHasFeature(p, feature)) continue
      const cells = featureCells(game.board, x, y, feature)
      const sig = `${feature}:${[...cells].sort().join('|')}`
      if (done.has(sig)) continue
      if (featureComplete(game.board, cells, feature)) continue
      done.add(sig)
      scoreFeature(game, cells, feature, false, events)
    }
  }
}

function resolveWinners(game: CarcassonneGame): string[] {
  let best = -1
  for (const s of game.seats) best = Math.max(best, s.score)
  const top = game.seats.filter((s) => s.score === best)
  if (top.length === 1) return [top[0].id]

  let mostMeeples = -1
  for (const s of top) mostMeeples = Math.max(mostMeeples, s.meeples)
  return top.filter((s) => s.meeples === mostMeeples).map((s) => s.id)
}

function beginTurn(game: CarcassonneGame): void {
  const tile = drawTile(game)
  game.currentTile = tile
  game.currentRotation = 0
  game.phase = 'place'
  game.lastPlaced = null
}

function finishGame(game: CarcassonneGame, events: CarcassonneEvent[]): void {
  scoreAllIncomplete(game, events)
  game.status = 'finished'
  game.phase = 'place'
  game.currentTile = null
  game.winnerSeatIds = resolveWinners(game)
  events.push({ type: 'finished', winners: game.winnerSeatIds })
}

function endMeeplePhase(game: CarcassonneGame, seatId: string, events: CarcassonneEvent[]): void {
  if (game.lastPlaced) scoreCompletedAt(game, game.lastPlaced.x, game.lastPlaced.y, events)

  if (game.deck.length === 0) {
    finishGame(game, events)
    return
  }

  game.currentSeatIndex = (game.currentSeatIndex + 1) % game.seats.length
  events.push({ type: 'turnEnded', seatId })
  beginTurn(game)
}

function canPlaceMeeple(
  game: CarcassonneGame,
  x: number,
  y: number,
  feature: 'city' | 'road' | 'cloister',
  seatId: string,
): boolean {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || seat.meeples <= 0) return false
  const p = game.board[key(x, y)]
  if (!p || p.meeple) return false
  if (!tileHasFeature(p, feature)) return false
  const cells = featureCells(game.board, x, y, feature)
  for (const k of cells) {
    if (boardHasMeepleOnFeature(game.board, k, feature)) return false
  }
  return true
}

function boardHasMeepleOnFeature(
  board: CarcassonneGame['board'],
  cellKey: string,
  feature: FeatureKind,
): boolean {
  const [x, y] = cellKey.split(',').map(Number)
  const cells = featureCells(board, x, y, feature)
  for (const k of cells) {
    if (board[k]?.meeple) return true
  }
  return false
}

export function featuresOnTile(
  board: CarcassonneGame['board'],
  x: number,
  y: number,
): Array<'city' | 'road' | 'cloister'> {
  const p = board[key(x, y)]
  if (!p) return []
  const out: Array<'city' | 'road' | 'cloister'> = []
  if (tileHasFeature(p, 'city')) out.push('city')
  if (tileHasFeature(p, 'road')) out.push('road')
  if (tileHasFeature(p, 'cloister')) out.push('cloister')
  return out
}

export function createCarcassonneGame(opts: { seatCount: number; seed?: string }): CarcassonneGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `carc-${Date.now()}`
  const rand = mulberry32(seed)
  tid = 0
  const deck = shuffle(buildCarcassonneDeck(), rand)

  const seats: CarcassonneSeat[] = Array.from({ length: seatCount }, (_, i) => ({
    id: `seat-${i}`,
    score: 0,
    meeples: MEEPLES_PER_SEAT,
  }))

  const board: Record<string, PlacedTile> = {
    [key(0, 0)]: { tile: { ...START_TILE }, rotation: 0 },
  }

  const game: CarcassonneGame = {
    id: `carc-${seed}`,
    seed,
    seats,
    currentSeatIndex: 0,
    board,
    deck,
    currentTile: null,
    currentRotation: 0,
    phase: 'place',
    lastPlaced: null,
    winnerSeatIds: [],
    status: 'playing',
  }

  beginTurn(game)
  return game
}

export function getCarcassonneState(game: CarcassonneGame, viewerSeatId: string) {
  const boardEntries = Object.entries(game.board).map(([k, v]) => {
    const [x, y] = k.split(',').map(Number)
    return {
      x,
      y,
      tileId: v.tile.id,
      edges: rotatedEdges(v.tile.edges, v.rotation),
      cloister: !!v.tile.cloister,
      rotation: v.rotation,
      meeple: v.meeple ? { seatId: v.meeple.seatId, feature: v.meeple.feature } : null,
    }
  })

  return {
    id: game.id,
    seats: game.seats.map((s) => ({ ...s })),
    currentSeatIndex: game.currentSeatIndex,
    board: boardEntries,
    deckCount: game.deck.length,
    currentTile: game.currentTile
      ? {
          id: game.currentTile.id,
          edges: rotatedEdges(game.currentTile.edges, game.currentRotation),
          cloister: !!game.currentTile.cloister,
          rotation: game.currentRotation,
        }
      : null,
    phase: game.phase,
    lastPlaced: game.lastPlaced,
    winnerSeatIds: game.winnerSeatIds,
    status: game.status,
    viewerSeatId,
  }
}

export type CarcassonnePublicState = ReturnType<typeof getCarcassonneState>

export function applyCarcassonneAction(
  game: CarcassonneGame,
  seatId: string,
  action: CarcassonneAction,
): CarcassonneApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  if (game.seats[game.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }

  const next = cloneGame(game)
  const events: CarcassonneEvent[] = []

  if (action.type === 'pass') {
    if (next.phase !== 'place' || next.currentTile) return { ok: false, error: '不能跳过' }
    endMeeplePhase(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'rotate') {
    if (next.phase !== 'place' || !next.currentTile) return { ok: false, error: '现在不能旋转' }
    const idx = ROTATIONS.indexOf(next.currentRotation)
    next.currentRotation = ROTATIONS[(idx + 1) % ROTATIONS.length]
    events.push({ type: 'rotated', seatId, rotation: next.currentRotation })
    return { ok: true, game: next, events }
  }

  if (action.type === 'place') {
    if (next.phase === 'meeple' && action.withMeeple && next.lastPlaced) {
      const { x, y } = next.lastPlaced
      if (!canPlaceMeeple(next, x, y, action.withMeeple, seatId)) {
        return { ok: false, error: '不能在此特征放米宝' }
      }
      next.board[key(x, y)]!.meeple = { seatId, feature: action.withMeeple }
      const seat = next.seats.find((s) => s.id === seatId)!
      seat.meeples -= 1
      events.push({ type: 'meeplePlaced', seatId, x, y, feature: action.withMeeple })
      endMeeplePhase(next, seatId, events)
      return { ok: true, game: next, events }
    }

    if (next.phase !== 'place' || !next.currentTile) return { ok: false, error: '没有可放的牌' }
    const rotation = action.rotation ?? next.currentRotation
    if (!canPlaceTile(next.board, next.currentTile, action.x, action.y, rotation)) {
      return { ok: false, error: '此处不能放置（边缘不匹配）' }
    }
    next.board[key(action.x, action.y)] = {
      tile: next.currentTile,
      rotation,
    }
    events.push({
      type: 'placed',
      seatId,
      x: action.x,
      y: action.y,
      tileId: next.currentTile.id,
    })
    next.lastPlaced = { x: action.x, y: action.y }
    next.currentTile = null
    next.phase = 'meeple'

    if (action.withMeeple) {
      if (!canPlaceMeeple(next, action.x, action.y, action.withMeeple, seatId)) {
        return { ok: false, error: '不能在此特征放米宝' }
      }
      next.board[key(action.x, action.y)]!.meeple = { seatId, feature: action.withMeeple }
      const seat = next.seats.find((s) => s.id === seatId)!
      seat.meeples -= 1
      events.push({
        type: 'meeplePlaced',
        seatId,
        x: action.x,
        y: action.y,
        feature: action.withMeeple,
      })
      endMeeplePhase(next, seatId, events)
    } else if (next.seats.find((s) => s.id === seatId)!.meeples <= 0) {
      endMeeplePhase(next, seatId, events)
    }

    return { ok: true, game: next, events }
  }

  if (action.type === 'skipMeeple') {
    if (next.phase !== 'meeple') return { ok: false, error: '不在放米宝阶段' }
    endMeeplePhase(next, seatId, events)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}
