export type TileColor = 'red' | 'blue' | 'yellow' | 'black'

export type Tile =
  | { id: string; kind: 'number'; color: TileColor; value: number }
  | { id: string; kind: 'joker'; color: null; value: null }

export type Group = Tile[]

export type SeatState = {
  id: string
  hand: Tile[]
  hasInitialMeld: boolean
}

export type GameState = {
  id: string
  seed: string
  seats: SeatState[]
  table: Group[]
  stock: Tile[]
  currentSeatIndex: number
  turnHadMeld: boolean
  winnerSeatId: string | null
  status: 'playing' | 'finished'
}

export type Action =
  | { type: 'draw' }
  | { type: 'meld'; groups: string[][] }
  | { type: 'append'; groupIndex: number; tileIds: string[] }
  | { type: 'endTurn' }

export type ApplyResult =
  | { ok: true; game: GameState; events: GameEvent[] }
  | { ok: false; error: string }

export type GameEvent =
  | { type: 'drew'; seatId: string }
  | { type: 'played'; seatId: string; groupCount: number; groups: Group[] }
  | { type: 'appended'; seatId: string; groupIndex: number; tiles: Tile[] }
  | { type: 'turnEnded'; seatId: string }
  | { type: 'won'; seatId: string }
  | { type: 'failed_meld'; seatId: string; reason: string }

export type PublicSeat = {
  id: string
  hand?: Tile[]
  handCount: number
  hasInitialMeld: boolean
}

export type PublicState = {
  id: string
  seats: PublicSeat[]
  table: Group[]
  stockCount: number
  currentSeatIndex: number
  turnHadMeld: boolean
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  viewerSeatId: string
}

const COLORS: TileColor[] = ['red', 'blue', 'yellow', 'black']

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

export function createDeck(seed = 'default'): Tile[] {
  const tiles: Tile[] = []
  let n = 0
  for (let copy = 0; copy < 2; copy++) {
    for (const color of COLORS) {
      for (let value = 1; value <= 13; value++) {
        tiles.push({ id: `n${n++}`, kind: 'number', color, value })
      }
    }
  }
  tiles.push({ id: 'j0', kind: 'joker', color: null, value: null })
  tiles.push({ id: 'j1', kind: 'joker', color: null, value: null })
  return shuffle(tiles, mulberry32(seed))
}

export function tilePoints(tile: Tile): number {
  if (tile.kind === 'joker') return 30
  return tile.value
}

function groupPoints(group: Tile[]): number {
  return group.reduce((sum, t) => sum + tilePoints(t), 0)
}

/** Try to treat jokers as wild and validate run or set. */
export function isValidGroup(tiles: Tile[]): boolean {
  if (tiles.length < 3) return false
  const jokers = tiles.filter((t) => t.kind === 'joker')
  const numbers = tiles.filter((t) => t.kind === 'number') as Extract<Tile, { kind: 'number' }>[]
  if (numbers.length === 0) return false

  if (isValidSet(numbers, jokers.length)) return true
  if (isValidRun(numbers, jokers.length)) return true
  return false
}

function isValidSet(
  numbers: Extract<Tile, { kind: 'number' }>[],
  jokerCount: number,
): boolean {
  const value = numbers[0].value
  if (!numbers.every((t) => t.value === value)) return false
  const colors = new Set(numbers.map((t) => t.color))
  if (colors.size !== numbers.length) return false
  const total = numbers.length + jokerCount
  if (total < 3 || total > 4) return false
  return colors.size + jokerCount <= 4
}

function isValidRun(
  numbers: Extract<Tile, { kind: 'number' }>[],
  jokerCount: number,
): boolean {
  const color = numbers[0].color
  if (!numbers.every((t) => t.color === color)) return false
  const values = numbers.map((t) => t.value).sort((a, b) => a - b)
  for (let i = 1; i < values.length; i++) {
    if (values[i] === values[i - 1]) return false
  }
  const min = values[0]
  const max = values[values.length - 1]
  const span = max - min + 1
  const gaps = span - values.length
  if (gaps > jokerCount) return false
  const total = values.length + jokerCount
  if (total < 3) return false
  // leftover jokers must extend ends without going outside 1..13
  const leftover = jokerCount - gaps
  const roomLeft = min - 1
  const roomRight = 13 - max
  return leftover <= roomLeft + roomRight
}

export function createGame(opts: { seatCount: number; seed?: string; id?: string }): GameState {
  const seatCount = opts.seatCount
  if (seatCount < 2 || seatCount > 4) {
    throw new Error('seatCount must be 2-4')
  }
  const seed = opts.seed ?? `g-${Date.now()}`
  const stock = createDeck(seed)
  const seats: SeatState[] = []
  for (let i = 0; i < seatCount; i++) {
    seats.push({
      id: `seat-${i}`,
      hand: stock.splice(0, 14),
      hasInitialMeld: false,
    })
  }
  return {
    id: opts.id ?? `game-${seed}`,
    seed,
    seats,
    table: [],
    stock,
    currentSeatIndex: 0,
    turnHadMeld: false,
    winnerSeatId: null,
    status: 'playing',
  }
}

export function getState(game: GameState, viewerSeatId: string): PublicState {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      hand: s.id === viewerSeatId ? s.hand : undefined,
      handCount: s.hand.length,
      hasInitialMeld: s.hasInitialMeld,
    })),
    table: game.table,
    stockCount: game.stock.length,
    currentSeatIndex: game.currentSeatIndex,
    turnHadMeld: game.turnHadMeld,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

function cloneGame(game: GameState): GameState {
  return {
    ...game,
    seats: game.seats.map((s) => ({ ...s, hand: [...s.hand] })),
    table: game.table.map((g) => [...g]),
    stock: [...game.stock],
  }
}

function takeTiles(hand: Tile[], ids: string[]): { ok: true; tiles: Tile[]; rest: Tile[] } | { ok: false; error: string } {
  const rest = [...hand]
  const tiles: Tile[] = []
  for (const id of ids) {
    const idx = rest.findIndex((t) => t.id === id)
    if (idx < 0) return { ok: false, error: `tile not in hand: ${id}` }
    tiles.push(rest.splice(idx, 1)[0])
  }
  return { ok: true, tiles, rest }
}

export function applyAction(game: GameState, seatId: string, action: Action): ApplyResult {
  if (game.status !== 'playing') return { ok: false, error: 'game finished' }
  const seatIndex = game.seats.findIndex((s) => s.id === seatId)
  if (seatIndex < 0) return { ok: false, error: 'unknown seat' }
  if (seatIndex !== game.currentSeatIndex) return { ok: false, error: 'not your turn' }

  const next = cloneGame(game)
  const seat = next.seats[seatIndex]
  const events: GameEvent[] = []

  if (action.type === 'draw') {
    if (next.turnHadMeld) return { ok: false, error: 'already melded; end turn instead' }
    if (next.stock.length === 0) return { ok: false, error: 'stock empty' }
    seat.hand.push(next.stock.shift()!)
    events.push({ type: 'drew', seatId })
    next.currentSeatIndex = (next.currentSeatIndex + 1) % next.seats.length
    next.turnHadMeld = false
    events.push({ type: 'turnEnded', seatId })
    return { ok: true, game: next, events }
  }

  if (action.type === 'endTurn') {
    if (!next.turnHadMeld) return { ok: false, error: 'must draw if you did not meld' }
    next.currentSeatIndex = (next.currentSeatIndex + 1) % next.seats.length
    next.turnHadMeld = false
    events.push({ type: 'turnEnded', seatId })
    return { ok: true, game: next, events }
  }

  if (action.type === 'meld') {
    const built: Group[] = []
    let workingHand = [...seat.hand]
    let points = 0
    for (const ids of action.groups) {
      const taken = takeTiles(workingHand, ids)
      if (!taken.ok) {
        events.push({ type: 'failed_meld', seatId, reason: taken.error })
        return { ok: false, error: taken.error }
      }
      if (!isValidGroup(taken.tiles)) {
        const reason = 'invalid group'
        events.push({ type: 'failed_meld', seatId, reason })
        return { ok: false, error: reason }
      }
      points += groupPoints(taken.tiles)
      built.push(taken.tiles)
      workingHand = taken.rest
    }
    if (built.length === 0) return { ok: false, error: 'empty meld' }
    if (!seat.hasInitialMeld && points < 30) {
      const reason = 'initial meld must be at least 30 points'
      events.push({ type: 'failed_meld', seatId, reason })
      return { ok: false, error: reason }
    }
    seat.hand = workingHand
    seat.hasInitialMeld = true
    next.table.push(...built)
    next.turnHadMeld = true
    events.push({ type: 'played', seatId, groupCount: built.length, groups: built.map((g) => [...g]) })
    if (seat.hand.length === 0) {
      next.status = 'finished'
      next.winnerSeatId = seatId
      events.push({ type: 'won', seatId })
    }
    return { ok: true, game: next, events }
  }

  if (action.type === 'append') {
    if (!seat.hasInitialMeld) return { ok: false, error: 'must initial meld first' }
    const group = next.table[action.groupIndex]
    if (!group) return { ok: false, error: 'invalid group index' }
    const taken = takeTiles(seat.hand, action.tileIds)
    if (!taken.ok) return { ok: false, error: taken.error }
    const merged = [...group, ...taken.tiles]
    if (!isValidGroup(merged)) return { ok: false, error: 'append would make invalid group' }
    seat.hand = taken.rest
    next.table[action.groupIndex] = merged
    next.turnHadMeld = true
    events.push({ type: 'appended', seatId, groupIndex: action.groupIndex, tiles: [...taken.tiles] })
    if (seat.hand.length === 0) {
      next.status = 'finished'
      next.winnerSeatId = seatId
      events.push({ type: 'won', seatId })
    }
    return { ok: true, game: next, events }
  }

  return { ok: false, error: 'unknown action' }
}

export function listLegalActions(game: GameState, seatId: string): Action[] {
  if (game.status !== 'playing') return []
  const seatIndex = game.seats.findIndex((s) => s.id === seatId)
  if (seatIndex !== game.currentSeatIndex) return []
  const actions: Action[] = []
  if (game.turnHadMeld) {
    actions.push({ type: 'endTurn' })
  } else if (game.stock.length > 0) {
    actions.push({ type: 'draw' })
  }
  // meld/append candidates are discovered by AI; UI builds them interactively
  return actions
}
