/** 爆炸猫咪 — simplified Exploding Kittens for 2–4 seats. */

export type KittenKind =
  | 'exploding'
  | 'defuse'
  | 'skip'
  | 'attack'
  | 'shuffle'
  | 'future'

export type KittenCard = {
  id: string
  kind: KittenKind
}

export type KittenSeat = {
  id: string
  hand: KittenCard[]
  alive: boolean
}

export type KittenGame = {
  id: string
  seed: string
  seats: KittenSeat[]
  deck: KittenCard[]
  discard: KittenCard[]
  currentSeatIndex: number
  /** Extra turns the current player must still take (from Attack). */
  pendingTurns: number
  /** Human (or seat) must insert exploding kitten back after defuse. */
  awaitingInsert: { seatId: string; card: KittenCard } | null
  /** Top-N peek for see-the-future (cleared next action). */
  futurePeek: KittenCard[] | null
  winnerSeatId: string | null
  status: 'playing' | 'finished'
}

export type KittenAction =
  | { type: 'play'; cardId: string }
  | { type: 'draw' }
  | { type: 'insert'; index: number }

export type KittenEvent =
  | { type: 'played'; seatId: string; kind: KittenKind }
  | { type: 'drew'; seatId: string; kind: KittenKind }
  | { type: 'defused'; seatId: string }
  | { type: 'exploded'; seatId: string }
  | { type: 'peeked'; seatId: string; count: number }
  | { type: 'inserted'; seatId: string; index: number }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type KittenApplyResult =
  | { ok: true; game: KittenGame; events: KittenEvent[] }
  | { ok: false; error: string }

export type KittenPublicSeat = {
  id: string
  alive: boolean
  handCount: number
  hand?: KittenCard[]
}

export type KittenPublicState = {
  id: string
  seats: KittenPublicSeat[]
  deckCount: number
  discardTop: KittenCard | null
  currentSeatIndex: number
  pendingTurns: number
  awaitingInsert: boolean
  futurePeek: KittenCard[] | null
  winnerSeatId: string | null
  status: KittenGame['status']
  viewerSeatId: string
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

export function kittenLabel(kind: KittenKind): string {
  return {
    exploding: '爆炸猫',
    defuse: '拆弹',
    skip: '跳过',
    attack: '攻击',
    shuffle: '洗牌',
    future: '预知未来',
  }[kind]
}

export function createKittenDeck(seatCount: number, seed: string): {
  deck: KittenCard[]
  defuses: KittenCard[]
} {
  const rand = mulberry32(seed)
  let n = 0
  const mk = (kind: KittenKind): KittenCard => ({ id: `k${n++}`, kind })
  const defuses = Array.from({ length: seatCount }, () => mk('defuse'))
  const extras: KittenCard[] = []
  for (let i = 0; i < 2; i++) extras.push(mk('defuse'))
  for (let i = 0; i < 4; i++) extras.push(mk('skip'))
  for (let i = 0; i < 4; i++) extras.push(mk('attack'))
  for (let i = 0; i < 4; i++) extras.push(mk('shuffle'))
  for (let i = 0; i < 4; i++) extras.push(mk('future'))
  const exploding = Array.from({ length: Math.max(1, seatCount - 1) }, () => mk('exploding'))
  return {
    deck: shuffle([...extras, ...exploding], rand),
    defuses,
  }
}

export function createKittenGame(opts: { seatCount: number; seed?: string }): KittenGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `kitten-${Date.now()}`
  const rand = mulberry32(seed + ':deal')
  const { deck: rest, defuses } = createKittenDeck(seatCount, seed)
  const pool = shuffle(rest.filter((c) => c.kind !== 'exploding'), rand)
  const exploding = rest.filter((c) => c.kind === 'exploding')

  const seats: KittenSeat[] = []
  for (let i = 0; i < seatCount; i++) {
    const hand: KittenCard[] = [defuses[i]]
    for (let k = 0; k < 4; k++) {
      const card = pool.shift()
      if (card) hand.push(card)
    }
    seats.push({ id: `seat-${i}`, hand, alive: true })
  }

  const deck = shuffle([...pool, ...exploding], mulberry32(seed + ':stack'))

  return {
    id: `kitten-${seed}`,
    seed,
    seats,
    deck,
    discard: [],
    currentSeatIndex: 0,
    pendingTurns: 1,
    awaitingInsert: null,
    futurePeek: null,
    winnerSeatId: null,
    status: 'playing',
  }
}

export function getKittenState(game: KittenGame, viewerSeatId: string): KittenPublicState {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      alive: s.alive,
      handCount: s.hand.length,
      hand: s.id === viewerSeatId ? [...s.hand] : undefined,
    })),
    deckCount: game.deck.length,
    discardTop: game.discard[game.discard.length - 1] ?? null,
    currentSeatIndex: game.currentSeatIndex,
    pendingTurns: game.pendingTurns,
    awaitingInsert: game.awaitingInsert?.seatId === viewerSeatId,
    futurePeek: game.futurePeek && game.seats[game.currentSeatIndex]?.id === viewerSeatId ? game.futurePeek : null,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

function aliveSeats(game: KittenGame): KittenSeat[] {
  return game.seats.filter((s) => s.alive)
}

function nextAliveIndex(game: KittenGame, from = game.currentSeatIndex): number {
  const n = game.seats.length
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n
    if (game.seats[i].alive) return i
  }
  return from
}

function checkWin(game: KittenGame, events: KittenEvent[]) {
  const alive = aliveSeats(game)
  if (alive.length === 1) {
    game.status = 'finished'
    game.winnerSeatId = alive[0].id
    events.push({ type: 'won', seatId: alive[0].id })
  }
}

function endTurnOrContinue(game: KittenGame, seatId: string, events: KittenEvent[]) {
  game.futurePeek = null
  game.pendingTurns -= 1
  if (game.pendingTurns > 0 && game.seats[game.currentSeatIndex]?.alive) {
    events.push({ type: 'turnEnded', seatId })
    return
  }
  game.pendingTurns = 1
  game.currentSeatIndex = nextAliveIndex(game)
  events.push({ type: 'turnEnded', seatId })
}

export function applyKittenAction(
  game: KittenGame,
  seatId: string,
  action: KittenAction,
): KittenApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next: KittenGame = {
    ...game,
    seats: game.seats.map((s) => ({ ...s, hand: [...s.hand] })),
    deck: [...game.deck],
    discard: [...game.discard],
    awaitingInsert: game.awaitingInsert
      ? { seatId: game.awaitingInsert.seatId, card: { ...game.awaitingInsert.card } }
      : null,
    futurePeek: game.futurePeek ? game.futurePeek.map((c) => ({ ...c })) : null,
  }
  const events: KittenEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat || !seat.alive) return { ok: false, error: '你已经炸飞了' }

  if (action.type === 'insert') {
    if (!next.awaitingInsert || next.awaitingInsert.seatId !== seatId) {
      return { ok: false, error: '现在不用塞猫' }
    }
    const idx = Math.max(0, Math.min(action.index, next.deck.length))
    next.deck.splice(idx, 0, next.awaitingInsert.card)
    events.push({ type: 'inserted', seatId, index: idx })
    next.awaitingInsert = null
    endTurnOrContinue(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (next.awaitingInsert) return { ok: false, error: '先把爆炸猫塞回牌堆' }

  if (next.seats[next.currentSeatIndex]?.id !== seatId) {
    return { ok: false, error: '还没轮到你' }
  }

  if (action.type === 'play') {
    const idx = seat.hand.findIndex((c) => c.id === action.cardId)
    if (idx < 0) return { ok: false, error: '手牌没有这张' }
    const card = seat.hand[idx]
    if (card.kind === 'exploding' || card.kind === 'defuse') {
      return { ok: false, error: '这张不能主动打出' }
    }
    seat.hand.splice(idx, 1)
    next.discard.push(card)
    events.push({ type: 'played', seatId, kind: card.kind })

    if (card.kind === 'skip') {
      next.pendingTurns = 1
      next.currentSeatIndex = nextAliveIndex(next)
      next.futurePeek = null
      events.push({ type: 'turnEnded', seatId })
      return { ok: true, game: next, events }
    }
    if (card.kind === 'attack') {
      const target = nextAliveIndex(next)
      next.currentSeatIndex = target
      next.pendingTurns = 2
      next.futurePeek = null
      events.push({ type: 'turnEnded', seatId })
      return { ok: true, game: next, events }
    }
    if (card.kind === 'shuffle') {
      next.deck = shuffle(next.deck, mulberry32(`${next.seed}:shuf:${next.discard.length}`))
      return { ok: true, game: next, events }
    }
    if (card.kind === 'future') {
      next.futurePeek = next.deck.slice(0, 3).map((c) => ({ ...c }))
      events.push({ type: 'peeked', seatId, count: next.futurePeek.length })
      return { ok: true, game: next, events }
    }
    return { ok: true, game: next, events }
  }

  if (action.type === 'draw') {
    if (next.deck.length === 0) return { ok: false, error: '牌堆空了' }
    const card = next.deck.shift()!
    events.push({ type: 'drew', seatId, kind: card.kind })

    if (card.kind === 'exploding') {
      const defIdx = seat.hand.findIndex((c) => c.kind === 'defuse')
      if (defIdx >= 0) {
        const defuse = seat.hand.splice(defIdx, 1)[0]
        next.discard.push(defuse)
        events.push({ type: 'defused', seatId })
        next.awaitingInsert = { seatId, card }
        next.futurePeek = null
        return { ok: true, game: next, events }
      }
      seat.alive = false
      next.discard.push(card)
      events.push({ type: 'exploded', seatId })
      next.futurePeek = null
      checkWin(next, events)
      if (next.status === 'playing') {
        next.pendingTurns = 1
        next.currentSeatIndex = nextAliveIndex(next, next.currentSeatIndex)
        events.push({ type: 'turnEnded', seatId })
      }
      return { ok: true, game: next, events }
    }

    seat.hand.push(card)
    endTurnOrContinue(next, seatId, events)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}

export function listKittenLegal(game: KittenGame, seatId: string): KittenAction[] {
  if (game.status !== 'playing') return []
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat?.alive) return []
  if (game.awaitingInsert?.seatId === seatId) {
    const actions: KittenAction[] = []
    for (let i = 0; i <= game.deck.length; i++) actions.push({ type: 'insert', index: i })
    return actions
  }
  if (game.seats[game.currentSeatIndex]?.id !== seatId) return []
  const actions: KittenAction[] = [{ type: 'draw' }]
  for (const c of seat.hand) {
    if (c.kind !== 'exploding' && c.kind !== 'defuse') {
      actions.push({ type: 'play', cardId: c.id })
    }
  }
  return actions
}
