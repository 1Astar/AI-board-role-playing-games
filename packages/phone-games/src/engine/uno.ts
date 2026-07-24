export type UnoColor = 'red' | 'yellow' | 'green' | 'blue'

export type UnoCard =
  | { id: string; kind: 'number'; color: UnoColor; value: number }
  | { id: string; kind: 'action'; color: UnoColor; value: 'skip' | 'reverse' | 'draw2' }
  | { id: string; kind: 'wild'; color: null; value: 'wild' | 'wild4' }

export type UnoSeat = {
  id: string
  hand: UnoCard[]
}

export type UnoGame = {
  id: string
  seed: string
  seats: UnoSeat[]
  stock: UnoCard[]
  discard: UnoCard[]
  currentSeatIndex: number
  direction: 1 | -1
  currentColor: UnoColor
  pendingDraw: number
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  /** after playing wild, must choose color before turn advances */
  awaitingColorChoice: boolean
}

export type UnoAction =
  | { type: 'play'; cardId: string; chosenColor?: UnoColor }
  | { type: 'draw' }
  | { type: 'chooseColor'; color: UnoColor }

export type UnoEvent =
  | { type: 'played'; seatId: string; cardId: string; card: UnoCard }
  | { type: 'drew'; seatId: string; count: number }
  | { type: 'skipped'; seatId: string }
  | { type: 'reversed' }
  | { type: 'colorChosen'; seatId: string; color: UnoColor }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type UnoApplyResult =
  | { ok: true; game: UnoGame; events: UnoEvent[] }
  | { ok: false; error: string }

export type UnoPublicSeat = {
  id: string
  hand?: UnoCard[]
  handCount: number
}

export type UnoPublicState = {
  id: string
  seats: UnoPublicSeat[]
  top: UnoCard
  currentColor: UnoColor
  stockCount: number
  currentSeatIndex: number
  direction: 1 | -1
  pendingDraw: number
  awaitingColorChoice: boolean
  winnerSeatId: string | null
  status: UnoGame['status']
  viewerSeatId: string
}

const COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue']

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

export function createUnoDeck(seed = 'uno'): UnoCard[] {
  const cards: UnoCard[] = []
  let n = 0
  for (const color of COLORS) {
    cards.push({ id: `n${n++}`, kind: 'number', color, value: 0 })
    for (let v = 1; v <= 9; v++) {
      cards.push({ id: `n${n++}`, kind: 'number', color, value: v })
      cards.push({ id: `n${n++}`, kind: 'number', color, value: v })
    }
    for (const value of ['skip', 'reverse', 'draw2'] as const) {
      cards.push({ id: `a${n++}`, kind: 'action', color, value })
      cards.push({ id: `a${n++}`, kind: 'action', color, value })
    }
  }
  for (let i = 0; i < 4; i++) {
    cards.push({ id: `w${n++}`, kind: 'wild', color: null, value: 'wild' })
    cards.push({ id: `w4${n++}`, kind: 'wild', color: null, value: 'wild4' })
  }
  return shuffle(cards, mulberry32(seed))
}

export function canPlayOn(
  top: UnoCard,
  card: UnoCard,
  currentColor: UnoColor = top.color ?? 'red',
  pendingDraw = 0,
): boolean {
  if (pendingDraw > 0) {
    // must play draw2 on draw2, or wild4 on anything stacking (MVP: only same kind stack)
    if (top.kind === 'action' && top.value === 'draw2') {
      return (card.kind === 'action' && card.value === 'draw2') || (card.kind === 'wild' && card.value === 'wild4')
    }
    if (top.kind === 'wild' && top.value === 'wild4') {
      return card.kind === 'wild' && card.value === 'wild4'
    }
  }
  if (card.kind === 'wild') return true
  if (card.color === currentColor) return true
  if (top.kind === 'number' && card.kind === 'number' && card.value === top.value) return true
  if (top.kind === 'action' && card.kind === 'action' && card.value === top.value) return true
  return false
}

export function createUnoGame(opts: { seatCount: number; seed?: string; id?: string }): UnoGame {
  const seatCount = opts.seatCount
  if (seatCount < 2 || seatCount > 4) throw new Error('seatCount must be 2-4')
  const seed = opts.seed ?? `uno-${Date.now()}`
  let stock = createUnoDeck(seed)
  const seats: UnoSeat[] = []
  for (let i = 0; i < seatCount; i++) {
    seats.push({ id: `seat-${i}`, hand: stock.splice(0, 7) })
  }
  // flip until number card for clean start
  let start: UnoCard | undefined
  const parked: UnoCard[] = []
  while (stock.length) {
    const c = stock.shift()!
    if (c.kind === 'number') {
      start = c
      break
    }
    parked.push(c)
  }
  if (!start) throw new Error('no start card')
  stock.push(...parked)
  stock = shuffle(stock, mulberry32(seed + '-restock'))

  return {
    id: opts.id ?? `uno-${seed}`,
    seed,
    seats,
    stock,
    discard: [start],
    currentSeatIndex: 0,
    direction: 1,
    currentColor: start.color,
    pendingDraw: 0,
    winnerSeatId: null,
    status: 'playing',
    awaitingColorChoice: false,
  }
}

export function getUnoState(game: UnoGame, viewerSeatId: string): UnoPublicState {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      hand: s.id === viewerSeatId ? s.hand : undefined,
      handCount: s.hand.length,
    })),
    top: game.discard[game.discard.length - 1],
    currentColor: game.currentColor,
    stockCount: game.stock.length,
    currentSeatIndex: game.currentSeatIndex,
    direction: game.direction,
    pendingDraw: game.pendingDraw,
    awaitingColorChoice: game.awaitingColorChoice,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

function clone(game: UnoGame): UnoGame {
  return {
    ...game,
    seats: game.seats.map((s) => ({ ...s, hand: [...s.hand] })),
    stock: [...game.stock],
    discard: [...game.discard],
  }
}

function nextIndex(game: UnoGame, from = game.currentSeatIndex, steps = 1): number {
  const n = game.seats.length
  let i = from
  for (let s = 0; s < steps; s++) {
    i = (i + game.direction + n) % n
  }
  return i
}

function drawCards(game: UnoGame, seat: UnoSeat, count: number) {
  for (let i = 0; i < count; i++) {
    if (game.stock.length === 0) reshuffle(game)
    if (game.stock.length === 0) break
    seat.hand.push(game.stock.shift()!)
  }
}

function reshuffle(game: UnoGame) {
  if (game.discard.length <= 1) return
  const top = game.discard.pop()!
  game.stock = shuffle(game.discard, mulberry32(game.seed + String(game.stock.length)))
  game.discard = [top]
}

export function applyUnoAction(game: UnoGame, seatId: string, action: UnoAction): UnoApplyResult {
  if (game.status !== 'playing') return { ok: false, error: 'game finished' }
  const seatIndex = game.seats.findIndex((s) => s.id === seatId)
  if (seatIndex < 0) return { ok: false, error: 'unknown seat' }

  const next = clone(game)
  const events: UnoEvent[] = []
  const seat = next.seats[seatIndex]

  if (action.type === 'chooseColor') {
    if (!next.awaitingColorChoice || seatIndex !== next.currentSeatIndex) {
      return { ok: false, error: 'not choosing color' }
    }
    next.currentColor = action.color
    next.awaitingColorChoice = false
    events.push({ type: 'colorChosen', seatId, color: action.color })
    advanceAfterPlay(next, seat, events, null)
    return { ok: true, game: next, events }
  }

  if (seatIndex !== next.currentSeatIndex) return { ok: false, error: 'not your turn' }
  if (next.awaitingColorChoice) return { ok: false, error: 'choose a color first' }

  if (action.type === 'draw') {
    const count = next.pendingDraw > 0 ? next.pendingDraw : 1
    drawCards(next, seat, count)
    events.push({ type: 'drew', seatId, count })
    next.pendingDraw = 0
    next.currentSeatIndex = nextIndex(next)
    events.push({ type: 'turnEnded', seatId })
    return { ok: true, game: next, events }
  }

  if (action.type === 'play') {
    const idx = seat.hand.findIndex((c) => c.id === action.cardId)
    if (idx < 0) return { ok: false, error: 'card not in hand' }
    const card = seat.hand[idx]
    const top = next.discard[next.discard.length - 1]
    if (!canPlayOn(top, card, next.currentColor, next.pendingDraw)) {
      return { ok: false, error: 'cannot play this card' }
    }
    seat.hand.splice(idx, 1)
    next.discard.push(card)
    events.push({ type: 'played', seatId, cardId: card.id, card: { ...card } })

    if (card.kind === 'wild') {
      if (card.value === 'wild4') next.pendingDraw += 4
      if (action.chosenColor) {
        next.currentColor = action.chosenColor
        events.push({ type: 'colorChosen', seatId, color: action.chosenColor })
        advanceAfterPlay(next, seat, events, card)
      } else {
        next.awaitingColorChoice = true
      }
      return { ok: true, game: next, events }
    }

    next.currentColor = card.color
    if (card.kind === 'action' && card.value === 'draw2') next.pendingDraw += 2
    advanceAfterPlay(next, seat, events, card)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: 'unknown action' }
}

function advanceAfterPlay(game: UnoGame, seat: UnoSeat, events: UnoEvent[], card: UnoCard | null) {
  if (seat.hand.length === 0) {
    game.status = 'finished'
    game.winnerSeatId = seat.id
    events.push({ type: 'won', seatId: seat.id })
    return
  }

  let steps = 1
  if (card?.kind === 'action' && card.value === 'reverse') {
    if (game.seats.length === 2) {
      steps = 0 // reverse in 2p = skip other? standard: acts as skip
      steps = 1
      // in 2-player, reverse = skip
      game.currentSeatIndex = nextIndex(game, game.currentSeatIndex, 1)
      events.push({ type: 'reversed' })
      events.push({ type: 'skipped', seatId: game.seats[game.currentSeatIndex].id })
      game.currentSeatIndex = nextIndex(game)
      events.push({ type: 'turnEnded', seatId: seat.id })
      return
    }
    game.direction = game.direction === 1 ? -1 : 1
    events.push({ type: 'reversed' })
  }
  if (card?.kind === 'action' && card.value === 'skip') {
    steps = 2
    const skipped = nextIndex(game, game.currentSeatIndex, 1)
    events.push({ type: 'skipped', seatId: game.seats[skipped].id })
  }

  game.currentSeatIndex = nextIndex(game, game.currentSeatIndex, steps)
  events.push({ type: 'turnEnded', seatId: seat.id })
}

export function listUnoLegalPlays(game: UnoGame, seatId: string): UnoCard[] {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || game.status !== 'playing') return []
  const top = game.discard[game.discard.length - 1]
  return seat.hand.filter((c) => canPlayOn(top, c, game.currentColor, game.pendingDraw))
}
