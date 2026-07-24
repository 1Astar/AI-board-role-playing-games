/** 璀璨宝石 — simplified Splendor for 2–4 seats. */

export type Gem = 'W' | 'U' | 'G' | 'R' | 'B'
export const GEMS: Gem[] = ['W', 'U', 'G', 'R', 'B']

export type GemBag = Record<Gem, number>

export type DevCard = {
  id: string
  tier: 1 | 2 | 3
  bonus: Gem
  points: number
  cost: GemBag
}

export type Noble = {
  id: string
  points: number
  req: GemBag
}

export type SplendorSeat = {
  id: string
  tokens: GemBag & { gold: number }
  bonuses: GemBag
  cards: DevCard[]
  reserved: DevCard[]
  nobles: Noble[]
  points: number
}

export type SplendorGame = {
  id: string
  seed: string
  seats: SplendorSeat[]
  bank: GemBag & { gold: number }
  decks: [DevCard[], DevCard[], DevCard[]]
  market: [DevCard[], DevCard[], DevCard[]] // face-up up to 4 each
  nobles: Noble[]
  currentSeatIndex: number
  /** Must discard tokens down to 10 after a take. */
  awaitingDiscard: boolean
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  turn: number
}

export type SplendorAction =
  | { type: 'take3'; gems: Gem[] }
  | { type: 'take2'; gem: Gem }
  | { type: 'buy'; cardId: string; from: 'market' | 'reserved' }
  | { type: 'reserve'; cardId: string; tier?: 1 | 2 | 3 } // tier = deck top if no cardId match in market
  | { type: 'reserveTop'; tier: 1 | 2 | 3 }
  | { type: 'discard'; gems: Partial<GemBag & { gold: number }> }

export type SplendorEvent =
  | { type: 'took'; seatId: string; detail: string }
  | { type: 'bought'; seatId: string; cardId: string; points: number }
  | { type: 'reserved'; seatId: string; cardId: string }
  | { type: 'noble'; seatId: string; nobleId: string }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type SplendorApplyResult =
  | { ok: true; game: SplendorGame; events: SplendorEvent[] }
  | { ok: false; error: string }

export type SplendorPublicSeat = {
  id: string
  tokens: SplendorSeat['tokens']
  bonuses: GemBag
  reservedCount: number
  reserved?: DevCard[]
  points: number
  cardCount: number
  nobles: Noble[]
}

export type SplendorPublicState = {
  id: string
  seats: SplendorPublicSeat[]
  bank: SplendorGame['bank']
  market: SplendorGame['market']
  deckCounts: [number, number, number]
  nobles: Noble[]
  currentSeatIndex: number
  awaitingDiscard: boolean
  winnerSeatId: string | null
  status: SplendorGame['status']
  viewerSeatId: string
}

export const WIN_POINTS = 15
export const TOKEN_LIMIT = 10

export function emptyGems(): GemBag {
  return { W: 0, U: 0, G: 0, R: 0, B: 0 }
}

export function gemLabel(g: Gem | 'gold'): string {
  return { W: '白', U: '蓝', G: '绿', R: '红', B: '黑', gold: '金' }[g]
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

function cost(partial: Partial<GemBag>): GemBag {
  return { ...emptyGems(), ...partial }
}

/** Compact generated card pool (not full official set). */
export function buildCardPool(): [DevCard[], DevCard[], DevCard[]] {
  let n = 0
  const mk = (tier: 1 | 2 | 3, bonus: Gem, points: number, c: Partial<GemBag>): DevCard => ({
    id: `d${n++}`,
    tier,
    bonus,
    points,
    cost: cost(c),
  })
  const t1: DevCard[] = []
  for (const bonus of GEMS) {
    t1.push(mk(1, bonus, 0, { W: bonus === 'W' ? 0 : 3 }))
    t1.push(mk(1, bonus, 0, { U: bonus === 'U' ? 0 : 3 }))
    t1.push(mk(1, bonus, 0, { G: bonus === 'G' ? 0 : 2, R: 1 }))
    t1.push(mk(1, bonus, 0, { R: bonus === 'R' ? 0 : 2, B: 2 }))
    t1.push(mk(1, bonus, 1, { W: 2, U: 2 }))
    t1.push(mk(1, bonus, 0, { G: 1, R: 1, B: 1, W: 1 }))
  }
  const t2: DevCard[] = []
  for (const bonus of GEMS) {
    t2.push(mk(2, bonus, 1, { W: 2, U: 3, G: 0 }))
    t2.push(mk(2, bonus, 2, { R: 5 }))
    t2.push(mk(2, bonus, 1, { B: 3, W: 2, U: 2 }))
    t2.push(mk(2, bonus, 2, { G: 3, R: 3 }))
    t2.push(mk(2, bonus, 3, { U: 6 }))
  }
  const t3: DevCard[] = []
  for (const bonus of GEMS) {
    t3.push(mk(3, bonus, 3, { W: 3, U: 3, G: 3, R: 3 }))
    t3.push(mk(3, bonus, 4, { B: 7 }))
    t3.push(mk(3, bonus, 4, { W: 3, U: 6, G: 3 }))
    t3.push(mk(3, bonus, 5, { R: 3, B: 7 }))
  }
  return [t1, t2, t3]
}

export function buildNobles(): Noble[] {
  let n = 0
  const mk = (req: Partial<GemBag>): Noble => ({
    id: `n${n++}`,
    points: 3,
    req: cost(req),
  })
  return [
    mk({ W: 3, U: 3, G: 3 }),
    mk({ U: 3, G: 3, R: 3 }),
    mk({ G: 3, R: 3, B: 3 }),
    mk({ R: 3, B: 3, W: 3 }),
    mk({ B: 3, W: 3, U: 3 }),
    mk({ W: 4, U: 4 }),
    mk({ G: 4, R: 4 }),
    mk({ B: 4, W: 4 }),
    mk({ U: 4, G: 4 }),
    mk({ R: 4, B: 4 }),
  ]
}

function bankForPlayers(count: number): GemBag & { gold: number } {
  const n = count === 2 ? 4 : count === 3 ? 5 : 7
  return { W: n, U: n, G: n, R: n, B: n, gold: 5 }
}

function emptySeat(id: string): SplendorSeat {
  return {
    id,
    tokens: { ...emptyGems(), gold: 0 },
    bonuses: emptyGems(),
    cards: [],
    reserved: [],
    nobles: [],
    points: 0,
  }
}

function refillMarket(game: SplendorGame) {
  for (let t = 0; t < 3; t++) {
    while (game.market[t].length < 4 && game.decks[t].length > 0) {
      game.market[t].push(game.decks[t].shift()!)
    }
  }
}

export function createSplendorGame(opts: { seatCount: number; seed?: string }): SplendorGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `gem-${Date.now()}`
  const rand = mulberry32(seed)
  const [a, b, c] = buildCardPool()
  const decks: [DevCard[], DevCard[], DevCard[]] = [
    shuffle(a, rand),
    shuffle(b, mulberry32(seed + '2')),
    shuffle(c, mulberry32(seed + '3')),
  ]
  const nobleCount = seatCount + 1
  const nobles = shuffle(buildNobles(), mulberry32(seed + 'n')).slice(0, nobleCount)
  const game: SplendorGame = {
    id: `splendor-${seed}`,
    seed,
    seats: Array.from({ length: seatCount }, (_, i) => emptySeat(`seat-${i}`)),
    bank: bankForPlayers(seatCount),
    decks,
    market: [[], [], []],
    nobles,
    currentSeatIndex: 0,
    awaitingDiscard: false,
    winnerSeatId: null,
    status: 'playing',
    turn: 0,
  }
  refillMarket(game)
  return game
}

export function tokenCount(seat: SplendorSeat): number {
  return GEMS.reduce((s, g) => s + seat.tokens[g], 0) + seat.tokens.gold
}

export function canAfford(seat: SplendorSeat, card: DevCard): boolean {
  let goldNeed = 0
  for (const g of GEMS) {
    const need = Math.max(0, card.cost[g] - seat.bonuses[g])
    const have = seat.tokens[g]
    if (have < need) goldNeed += need - have
  }
  return seat.tokens.gold >= goldNeed
}

function payForCard(game: SplendorGame, seat: SplendorSeat, card: DevCard) {
  for (const g of GEMS) {
    const need = Math.max(0, card.cost[g] - seat.bonuses[g])
    const pay = Math.min(need, seat.tokens[g])
    seat.tokens[g] -= pay
    game.bank[g] += pay
    const rest = need - pay
    if (rest > 0) {
      seat.tokens.gold -= rest
      game.bank.gold += rest
    }
  }
}

function tryNobles(game: SplendorGame, seat: SplendorSeat, events: SplendorEvent[]) {
  for (let i = game.nobles.length - 1; i >= 0; i--) {
    const noble = game.nobles[i]
    const ok = GEMS.every((g) => seat.bonuses[g] >= (noble.req[g] ?? 0))
    if (ok) {
      game.nobles.splice(i, 1)
      seat.nobles.push(noble)
      seat.points += noble.points
      events.push({ type: 'noble', seatId: seat.id, nobleId: noble.id })
    }
  }
}

function endTurn(game: SplendorGame, seatId: string, events: SplendorEvent[]) {
  const seat = game.seats.find((s) => s.id === seatId)!
  tryNobles(game, seat, events)
  if (seat.points >= WIN_POINTS) {
    game.status = 'finished'
    game.winnerSeatId = seat.id
    events.push({ type: 'won', seatId })
    return
  }
  game.currentSeatIndex = (game.currentSeatIndex + 1) % game.seats.length
  game.turn += 1
  game.awaitingDiscard = false
  events.push({ type: 'turnEnded', seatId })
}

function findCard(
  game: SplendorGame,
  cardId: string,
): { card: DevCard; place: 'market' | 'reserved'; seat?: SplendorSeat; tier?: number; index: number } | null {
  for (let t = 0; t < 3; t++) {
    const index = game.market[t].findIndex((c) => c.id === cardId)
    if (index >= 0) return { card: game.market[t][index], place: 'market', tier: t, index }
  }
  for (const seat of game.seats) {
    const index = seat.reserved.findIndex((c) => c.id === cardId)
    if (index >= 0) return { card: seat.reserved[index], place: 'reserved', seat, index }
  }
  return null
}

export function getSplendorState(game: SplendorGame, viewerSeatId: string): SplendorPublicState {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      tokens: { ...s.tokens },
      bonuses: { ...s.bonuses },
      reservedCount: s.reserved.length,
      reserved: s.id === viewerSeatId ? s.reserved.map((c) => ({ ...c, cost: { ...c.cost } })) : undefined,
      points: s.points,
      cardCount: s.cards.length,
      nobles: [...s.nobles],
    })),
    bank: { ...game.bank },
    market: game.market.map((row) => row.map((c) => ({ ...c, cost: { ...c.cost } }))) as SplendorGame['market'],
    deckCounts: [game.decks[0].length, game.decks[1].length, game.decks[2].length],
    nobles: game.nobles.map((n) => ({ ...n, req: { ...n.req } })),
    currentSeatIndex: game.currentSeatIndex,
    awaitingDiscard: game.awaitingDiscard && game.seats[game.currentSeatIndex]?.id === viewerSeatId,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

export function applySplendorAction(
  game: SplendorGame,
  seatId: string,
  action: SplendorAction,
): SplendorApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next: SplendorGame = structuredClone
    ? structuredClone(game)
    : (JSON.parse(JSON.stringify(game)) as SplendorGame)
  const events: SplendorEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat) return { ok: false, error: '座位不存在' }

  if (action.type === 'discard') {
    if (!next.awaitingDiscard || next.seats[next.currentSeatIndex]?.id !== seatId) {
      return { ok: false, error: '现在不用丢宝石' }
    }
    let removed = 0
    for (const g of [...GEMS, 'gold'] as const) {
      const n = action.gems[g] ?? 0
      if (n < 0) return { ok: false, error: '数量无效' }
      if (g === 'gold') {
        if (seat.tokens.gold < n) return { ok: false, error: '金币不够丢' }
        seat.tokens.gold -= n
        next.bank.gold += n
      } else {
        if (seat.tokens[g] < n) return { ok: false, error: '宝石不够丢' }
        seat.tokens[g] -= n
        next.bank[g] += n
      }
      removed += n
    }
    if (tokenCount(seat) > TOKEN_LIMIT) return { ok: false, error: `还要再丢掉，上限 ${TOKEN_LIMIT}` }
    if (removed === 0 && tokenCount(seat) > TOKEN_LIMIT) return { ok: false, error: '请丢掉多余宝石' }
    endTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (next.awaitingDiscard) return { ok: false, error: '先丢掉多余宝石' }
  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }

  if (action.type === 'take3') {
    const gems = action.gems
    if (gems.length === 0 || gems.length > 3) return { ok: false, error: '拿 1～3 种不同宝石' }
    if (new Set(gems).size !== gems.length) return { ok: false, error: '必须不同颜色' }
    for (const g of gems) {
      if (next.bank[g] <= 0) return { ok: false, error: `${gemLabel(g)}堆空了` }
    }
    for (const g of gems) {
      next.bank[g] -= 1
      seat.tokens[g] += 1
    }
    events.push({ type: 'took', seatId, detail: gems.map(gemLabel).join('+') })
  } else if (action.type === 'take2') {
    const g = action.gem
    if (next.bank[g] < 4) return { ok: false, error: '同色至少剩 4 枚才能拿 2' }
    next.bank[g] -= 2
    seat.tokens[g] += 2
    events.push({ type: 'took', seatId, detail: `${gemLabel(g)}×2` })
  } else if (action.type === 'buy') {
    const found = findCard(next, action.cardId)
    if (!found) return { ok: false, error: '找不到这张卡' }
    if (action.from === 'reserved' && found.place !== 'reserved') return { ok: false, error: '不在保留区' }
    if (action.from === 'market' && found.place !== 'market') return { ok: false, error: '不在场上' }
    if (found.place === 'reserved' && found.seat?.id !== seatId) return { ok: false, error: '不是你的保留卡' }
    if (!canAfford(seat, found.card)) return { ok: false, error: '买不起' }
    payForCard(next, seat, found.card)
    if (found.place === 'market' && found.tier != null) {
      next.market[found.tier].splice(found.index, 1)
      refillMarket(next)
    } else if (found.seat) {
      found.seat.reserved.splice(found.index, 1)
    }
    seat.cards.push(found.card)
    seat.bonuses[found.card.bonus] += 1
    seat.points += found.card.points
    events.push({ type: 'bought', seatId, cardId: found.card.id, points: found.card.points })
  } else if (action.type === 'reserve' || action.type === 'reserveTop') {
    if (seat.reserved.length >= 3) return { ok: false, error: '最多保留 3 张' }
    let card: DevCard | null = null
    if (action.type === 'reserveTop') {
      const tier = action.tier - 1
      card = next.decks[tier].shift() ?? null
      if (!card) return { ok: false, error: '该层牌堆空了' }
    } else {
      const found = findCard(next, action.cardId)
      if (!found || found.place !== 'market' || found.tier == null) return { ok: false, error: '只能保留场上的卡' }
      card = found.card
      next.market[found.tier].splice(found.index, 1)
      refillMarket(next)
    }
    seat.reserved.push(card)
    if (next.bank.gold > 0) {
      next.bank.gold -= 1
      seat.tokens.gold += 1
    }
    events.push({ type: 'reserved', seatId, cardId: card.id })
  } else {
    return { ok: false, error: '未知操作' }
  }

  if (
    (action.type === 'take3' || action.type === 'take2' || action.type === 'reserve' || action.type === 'reserveTop') &&
    tokenCount(seat) > TOKEN_LIMIT
  ) {
    next.awaitingDiscard = true
    return { ok: true, game: next, events }
  }
  endTurn(next, seatId, events)
  return { ok: true, game: next, events }
}
