/** 勃艮第城堡 — simplified Castles of Burgundy for 2–4 seats. */

export type TileColor = 'knowledge' | 'castle' | 'animal' | 'mine' | 'ship' | 'building'

export const TILE_COLORS: TileColor[] = [
  'knowledge',
  'castle',
  'animal',
  'mine',
  'ship',
  'building',
]

export type HexCoord = { q: number; r: number }

export type DepotTile = {
  id: string
  color: TileColor
  value: 1 | 2 | 3 | 4 | 5 | 6
}

export type BoardCell = {
  q: number
  r: number
  color: TileColor
  tile: DepotTile | null
}

export type BurgundySeat = {
  id: string
  dice: number[]
  awaitingRoll: boolean
  storage: DepotTile[]
  board: BoardCell[]
  coins: number
  points: number
  animals: Partial<Record<number, number>>
}

export type BurgundyGame = {
  id: string
  seed: string
  phase: number
  turnCounter: number
  seats: BurgundySeat[]
  depot: DepotTile[]
  bag: DepotTile[]
  currentSeatIndex: number
  status: 'playing' | 'finished'
  winnerSeatId: string | null
}

export type BurgundyAction =
  | { type: 'roll' }
  | { type: 'take'; die: number; tileId: string }
  | { type: 'place'; die: number; storageIndex: number; q: number; r: number }
  | { type: 'pass'; die: number }

export type BurgundyEvent =
  | { type: 'rolled'; seatId: string; dice: [number, number] }
  | { type: 'took'; seatId: string; tileId: string; value: number; color: TileColor }
  | { type: 'placed'; seatId: string; q: number; r: number; points: number; coins: number }
  | { type: 'phaseEnded'; phase: number }
  | { type: 'won'; seatId: string }

export type BurgundyApplyResult =
  | { ok: true; game: BurgundyGame; events: BurgundyEvent[] }
  | { ok: false; error: string }

export type BurgundyPublicSeat = {
  id: string
  dice: number[]
  awaitingRoll: boolean
  storage: DepotTile[]
  board: BoardCell[]
  coins: number
  points: number
  totalScore: number
  animals: Partial<Record<number, number>>
}

export type BurgundyPublicState = {
  id: string
  phase: number
  seats: BurgundyPublicSeat[]
  depot: DepotTile[]
  currentSeatIndex: number
  winnerSeatId: string | null
  status: BurgundyGame['status']
  viewerSeatId: string
}

export const PHASE_COUNT = 6
export const STORAGE_LIMIT = 3

const BOARD_LAYOUT: { q: number; r: number; color: TileColor }[] = [
  { q: 0, r: 0, color: 'castle' },
  { q: 1, r: 0, color: 'animal' },
  { q: -1, r: 0, color: 'mine' },
  { q: 0, r: -1, color: 'knowledge' },
  { q: 0, r: 1, color: 'ship' },
  { q: 1, r: -1, color: 'building' },
  { q: -1, r: 1, color: 'animal' },
  { q: 1, r: 1, color: 'building' },
  { q: -1, r: -1, color: 'knowledge' },
]

export function cellKey(q: number, r: number): string {
  return `${q},${r}`
}

export function colorLabel(color: TileColor): string {
  return {
    knowledge: '学识',
    castle: '城堡',
    animal: '畜牧',
    mine: '矿山',
    ship: '船运',
    building: '建筑',
  }[color]
}

export function colorCss(color: TileColor): string {
  return {
    knowledge: '#f9a825',
    castle: '#2e7d32',
    animal: '#81c784',
    mine: '#78909c',
    ship: '#1565c0',
    building: '#d7ccc8',
  }[color]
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

function cloneGame(game: BurgundyGame): BurgundyGame {
  return structuredClone ? structuredClone(game) : (JSON.parse(JSON.stringify(game)) as BurgundyGame)
}

function buildBag(seed: string): DepotTile[] {
  const rand = mulberry32(seed + '-bag')
  const bag: DepotTile[] = []
  let n = 0
  for (const color of TILE_COLORS) {
    for (let value = 1; value <= 6; value++) {
      for (let copy = 0; copy < 3; copy++) {
        bag.push({ id: `t${n++}`, color, value: value as DepotTile['value'] })
      }
    }
  }
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  return bag
}

function buildBoard(): BoardCell[] {
  return BOARD_LAYOUT.map((cell) => ({
    q: cell.q,
    r: cell.r,
    color: cell.color,
    tile:
      cell.color === 'castle'
        ? { id: 'start-castle', color: 'castle' as const, value: 1 as const }
        : null,
  }))
}

function emptySeat(id: string): BurgundySeat {
  return {
    id,
    dice: [],
    awaitingRoll: true,
    storage: [],
    board: buildBoard(),
    coins: 0,
    points: 0,
    animals: {},
  }
}

function depotSize(seatCount: number): number {
  return Math.min(12, 5 + seatCount)
}

function drawToDepot(game: BurgundyGame) {
  const need = depotSize(game.seats.length) - game.depot.length
  for (let i = 0; i < need && game.bag.length > 0; i++) {
    game.depot.push(game.bag.shift()!)
  }
}

function hexNeighbors(q: number, r: number): HexCoord[] {
  return [
    { q: q + 1, r },
    { q: q - 1, r },
    { q, r: r + 1 },
    { q, r: r - 1 },
    { q: q + 1, r: r - 1 },
    { q: q - 1, r: r + 1 },
  ]
}

function hasPlacedNeighbor(board: BoardCell[], q: number, r: number): boolean {
  return hexNeighbors(q, r).some((n) => {
    const cell = board.find((c) => c.q === n.q && c.r === n.r)
    return cell?.tile != null
  })
}

function seatTotal(seat: BurgundySeat): number {
  return seat.points + seat.coins
}

export function scorePlacement(seat: BurgundySeat, tile: DepotTile): { points: number; coins: number } {
  if (tile.color === 'knowledge') return { points: tile.value, coins: 0 }
  if (tile.color === 'castle') return { points: 4, coins: 0 }
  if (tile.color === 'building') return { points: tile.value, coins: 0 }
  if (tile.color === 'ship') return { points: 0, coins: 2 }
  if (tile.color === 'mine') return { points: 0, coins: tile.value }
  const count = (seat.animals[tile.value] ?? 0) + 1
  return { points: count, coins: 0 }
}

function spendDie(seat: BurgundySeat, die: number): boolean {
  const idx = seat.dice.indexOf(die)
  if (idx < 0) return false
  seat.dice.splice(idx, 1)
  return true
}

function finishGame(game: BurgundyGame, events: BurgundyEvent[]) {
  game.status = 'finished'
  let best = game.seats[0]
  for (const seat of game.seats.slice(1)) {
    const a = seatTotal(seat)
    const b = seatTotal(best)
    if (a > b) best = seat
  }
  game.winnerSeatId = best.id
  events.push({ type: 'won', seatId: best.id })
}

function endPlayerTurn(game: BurgundyGame, events: BurgundyEvent[]) {
  const nextIndex = (game.currentSeatIndex + 1) % game.seats.length
  if (nextIndex === 0) {
    game.depot = []
    if (game.phase >= PHASE_COUNT) {
      finishGame(game, events)
      return
    }
    game.phase += 1
    drawToDepot(game)
    events.push({ type: 'phaseEnded', phase: game.phase })
  }
  game.currentSeatIndex = nextIndex
  const next = game.seats[game.currentSeatIndex]
  next.dice = []
  next.awaitingRoll = true
}

export function createBurgundyGame(opts: { seatCount: number; seed?: string }): BurgundyGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `burgundy-${Date.now()}`
  const game: BurgundyGame = {
    id: `burgundy-${seed}`,
    seed,
    phase: 1,
    turnCounter: 0,
    seats: Array.from({ length: seatCount }, (_, i) => emptySeat(`seat-${i}`)),
    depot: [],
    bag: buildBag(seed),
    currentSeatIndex: 0,
    status: 'playing',
    winnerSeatId: null,
  }
  drawToDepot(game)
  return game
}

export function canPlaceTile(seat: BurgundySeat, tile: DepotTile, q: number, r: number): boolean {
  const cell = seat.board.find((c) => c.q === q && c.r === r)
  if (!cell || cell.tile || cell.color !== tile.color) return false
  return hasPlacedNeighbor(seat.board, q, r)
}

export function legalBurgundyActions(game: BurgundyGame, seatId: string): BurgundyAction[] {
  if (game.status !== 'playing') return []
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || game.seats[game.currentSeatIndex]?.id !== seatId) return []

  if (seat.awaitingRoll) return [{ type: 'roll' }]

  const actions: BurgundyAction[] = []
  for (const die of seat.dice) {
    for (const tile of game.depot) {
      if (tile.value === die && seat.storage.length < STORAGE_LIMIT) {
        actions.push({ type: 'take', die, tileId: tile.id })
      }
    }
    seat.storage.forEach((tile, storageIndex) => {
      if (tile.value !== die) return
      for (const cell of seat.board) {
        if (canPlaceTile(seat, tile, cell.q, cell.r)) {
          actions.push({ type: 'place', die, storageIndex, q: cell.q, r: cell.r })
        }
      }
    })
    actions.push({ type: 'pass', die })
  }
  return actions
}

export function getBurgundyState(game: BurgundyGame, viewerSeatId: string): BurgundyPublicState {
  return {
    id: game.id,
    phase: game.phase,
    seats: game.seats.map((s) => ({
      id: s.id,
      dice: [...s.dice],
      awaitingRoll: s.awaitingRoll,
      storage: s.storage.map((t) => ({ ...t })),
      board: s.board.map((c) => ({ ...c, tile: c.tile ? { ...c.tile } : null })),
      coins: s.coins,
      points: s.points,
      totalScore: seatTotal(s),
      animals: { ...s.animals },
    })),
    depot: game.depot.map((t) => ({ ...t })),
    currentSeatIndex: game.currentSeatIndex,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

export function applyBurgundyAction(
  game: BurgundyGame,
  seatId: string,
  action: BurgundyAction,
): BurgundyApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: BurgundyEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat) return { ok: false, error: '座位不存在' }
  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }

  if (action.type === 'roll') {
    if (!seat.awaitingRoll) return { ok: false, error: '本回合已掷骰' }
    const rand = mulberry32(`${next.seed}-p${next.phase}-t${next.turnCounter}-${seatId}`)
    next.turnCounter += 1
    const d1 = 1 + Math.floor(rand() * 6)
    const d2 = 1 + Math.floor(rand() * 6)
    seat.dice = [d1, d2]
    seat.awaitingRoll = false
    events.push({ type: 'rolled', seatId, dice: [d1, d2] })
    return { ok: true, game: next, events }
  }

  if (seat.awaitingRoll) return { ok: false, error: '请先掷骰' }

  if (action.type === 'take') {
    if (!spendDie(seat, action.die)) return { ok: false, error: '骰点不可用' }
    const tileIdx = next.depot.findIndex((t) => t.id === action.tileId)
    if (tileIdx < 0) return { ok: false, error: '中央区没有该板块' }
    const tile = next.depot[tileIdx]
    if (tile.value !== action.die) return { ok: false, error: '骰点与板块数字不符' }
    if (seat.storage.length >= STORAGE_LIMIT) return { ok: false, error: '储存区已满' }
    next.depot.splice(tileIdx, 1)
    seat.storage.push(tile)
    events.push({ type: 'took', seatId, tileId: tile.id, value: tile.value, color: tile.color })
  } else if (action.type === 'place') {
    if (!spendDie(seat, action.die)) return { ok: false, error: '骰点不可用' }
    const tile = seat.storage[action.storageIndex]
    if (!tile) return { ok: false, error: '储存区没有该板块' }
    if (tile.value !== action.die) return { ok: false, error: '骰点与板块数字不符' }
    if (!canPlaceTile(seat, tile, action.q, action.r)) return { ok: false, error: '不能放在这里' }
    seat.storage.splice(action.storageIndex, 1)
    const cell = seat.board.find((c) => c.q === action.q && c.r === action.r)!
    cell.tile = tile
    const gain = scorePlacement(seat, tile)
    if (tile.color === 'animal') {
      seat.animals[tile.value] = (seat.animals[tile.value] ?? 0) + 1
    }
    seat.points += gain.points
    seat.coins += gain.coins
    events.push({
      type: 'placed',
      seatId,
      q: action.q,
      r: action.r,
      points: gain.points,
      coins: gain.coins,
    })
  } else if (action.type === 'pass') {
    if (!spendDie(seat, action.die)) return { ok: false, error: '骰点不可用' }
  } else {
    return { ok: false, error: '未知操作' }
  }

  if (seat.dice.length === 0) {
    endPlayerTurn(next, events)
  }
  return { ok: true, game: next, events }
}
