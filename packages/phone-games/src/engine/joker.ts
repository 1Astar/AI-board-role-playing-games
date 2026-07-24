/** Lightweight 「小丑牌」run: poker hands × chips/mult, blinds, joker shop. */

export type Suit = 'S' | 'H' | 'D' | 'C'
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 // 11=J 12=Q 13=K 14=A

export type PlayingCard = {
  id: string
  suit: Suit
  rank: Rank
}

export type HandKind =
  | 'high_card'
  | 'pair'
  | 'two_pair'
  | 'three'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four'
  | 'straight_flush'

export type HandScore = {
  kind: HandKind
  label: string
  chips: number
  mult: number
  total: number
}

export type JokerDef = {
  id: string
  name: string
  desc: string
  price: number
  /** Applied after base hand chips/mult are known. */
  apply: (score: { chips: number; mult: number }, ctx: { kind: HandKind; cards: PlayingCard[] }) => {
    chips: number
    mult: number
  }
}

export type BlindState = {
  ante: number
  target: number
  handsLeft: number
  discardsLeft: number
  roundScore: number
}

export type ShopOffer = { jokerId: string; price: number }

export type ShopState = {
  offers: ShopOffer[]
  rerollCost: number
}

export type JokerRun = {
  id: string
  seed: string
  deck: PlayingCard[]
  hand: PlayingCard[]
  discardPile: PlayingCard[]
  jokers: JokerDef[]
  money: number
  shop: ShopState | null
  blind: BlindState
  status: 'playing' | 'shop' | 'won_run' | 'lost'
  lastScore: HandScore | null
  log: string[]
  shopNonce: number
}

export const MAX_JOKERS = 5

const SUITS: Suit[] = ['S', 'H', 'D', 'C']
const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

const HAND_BASE: Record<HandKind, { chips: number; mult: number; label: string }> = {
  high_card: { chips: 5, mult: 1, label: '高牌' },
  pair: { chips: 10, mult: 2, label: '一对' },
  two_pair: { chips: 20, mult: 2, label: '两对' },
  three: { chips: 30, mult: 3, label: '三条' },
  straight: { chips: 30, mult: 4, label: '顺子' },
  flush: { chips: 35, mult: 4, label: '同花' },
  full_house: { chips: 40, mult: 4, label: '葫芦' },
  four: { chips: 60, mult: 7, label: '四条' },
  straight_flush: { chips: 100, mult: 8, label: '同花顺' },
}

/** Full joker catalog (shop + starters). */
export const JOKER_CATALOG: JokerDef[] = [
  {
    id: 'joker',
    name: '小丑',
    desc: '+4 倍率',
    price: 4,
    apply: (s) => ({ chips: s.chips, mult: s.mult + 4 }),
  },
  {
    id: 'greedy',
    name: '贪心',
    desc: '每张计分牌 +3 筹码',
    price: 5,
    apply: (s, ctx) => ({ chips: s.chips + ctx.cards.length * 3, mult: s.mult }),
  },
  {
    id: 'duo',
    name: '成双',
    desc: '一对及以上 +15 筹码',
    price: 5,
    apply: (s, ctx) => ({
      chips: s.chips + (ctx.kind !== 'high_card' ? 15 : 0),
      mult: s.mult,
    }),
  },
  {
    id: 'flush_fan',
    name: '同花迷',
    desc: '同花时倍率 +6',
    price: 6,
    apply: (s, ctx) => ({
      chips: s.chips,
      mult: s.mult + (ctx.kind === 'flush' || ctx.kind === 'straight_flush' ? 6 : 0),
    }),
  },
  {
    id: 'straight_lace',
    name: '顺子带',
    desc: '顺子时 +40 筹码',
    price: 6,
    apply: (s, ctx) => ({
      chips: s.chips + (ctx.kind === 'straight' || ctx.kind === 'straight_flush' ? 40 : 0),
      mult: s.mult,
    }),
  },
  {
    id: 'face',
    name: '人头控',
    desc: '每张 J/Q/K/A +8 筹码',
    price: 6,
    apply: (s, ctx) => {
      const n = ctx.cards.filter((c) => c.rank >= 11).length
      return { chips: s.chips + n * 8, mult: s.mult }
    },
  },
  {
    id: 'half',
    name: '减半小丑',
    desc: '筹码减半，倍率 ×2',
    price: 7,
    apply: (s) => ({ chips: Math.floor(s.chips / 2), mult: s.mult * 2 }),
  },
  {
    id: 'steel',
    name: '钢铁',
    desc: '+50 筹码',
    price: 5,
    apply: (s) => ({ chips: s.chips + 50, mult: s.mult }),
  },
  {
    id: 'mime',
    name: '默剧',
    desc: '高牌也有 +3 倍率',
    price: 4,
    apply: (s, ctx) => ({
      chips: s.chips,
      mult: s.mult + (ctx.kind === 'high_card' ? 3 : 1),
    }),
  },
  {
    id: 'triad',
    name: '三条客',
    desc: '三条/葫芦/四条 倍率 +5',
    price: 7,
    apply: (s, ctx) => ({
      chips: s.chips,
      mult:
        s.mult +
        (ctx.kind === 'three' || ctx.kind === 'full_house' || ctx.kind === 'four' ? 5 : 0),
    }),
  },
  {
    id: 'banner',
    name: '旗帜',
    desc: '每剩 1 次弃牌 +8 筹码（按下注时弃牌余量）',
    price: 5,
    apply: (s) => ({ chips: s.chips, mult: s.mult }), // patched via wrap at score time — see scoreHandWithRun
  },
]

/** @deprecated use JOKER_CATALOG; kept for older tests */
export const STARTER_JOKERS = JOKER_CATALOG

export function getJoker(id: string): JokerDef | undefined {
  return JOKER_CATALOG.find((j) => j.id === id)
}

function resolveJokers(ids: string[]): JokerDef[] {
  return ids.map((id) => getJoker(id)).filter((j): j is JokerDef => Boolean(j))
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

export function createStdDeck(seed: string): PlayingCard[] {
  const rand = mulberry32(seed)
  const cards: PlayingCard[] = []
  let n = 0
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({ id: `c${n++}`, suit, rank })
    }
  }
  return shuffle(cards, rand)
}

export function cardChipValue(card: PlayingCard): number {
  if (card.rank === 14) return 11
  if (card.rank >= 10) return 10
  return card.rank
}

export function rankLabel(rank: Rank): string {
  if (rank === 14) return 'A'
  if (rank === 13) return 'K'
  if (rank === 12) return 'Q'
  if (rank === 11) return 'J'
  return String(rank)
}

export function suitGlyph(suit: Suit): string {
  return { S: '♠', H: '♥', D: '♦', C: '♣' }[suit]
}

function isStraight(sortedUnique: number[]): boolean {
  if (sortedUnique.length < 5) return false
  const wheel = [14, 5, 4, 3, 2]
  if (wheel.every((r) => sortedUnique.includes(r))) return true
  for (let i = 0; i <= sortedUnique.length - 5; i++) {
    const slice = sortedUnique.slice(i, i + 5)
    let ok = true
    for (let j = 1; j < 5; j++) {
      if (slice[j - 1] - slice[j] !== 1) {
        ok = false
        break
      }
    }
    if (ok) return true
  }
  return false
}

export function evaluateHand(cards: PlayingCard[]): { kind: HandKind; label: string } {
  if (cards.length === 0) return { kind: 'high_card', label: HAND_BASE.high_card.label }
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a)
  const suits = cards.map((c) => c.suit)
  const counts = new Map<number, number>()
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1)
  const freq = [...counts.values()].sort((a, b) => b - a)
  const flush = cards.length >= 5 && suits.every((s) => s === suits[0])
  const unique = [...new Set(ranks)].sort((a, b) => b - a)
  const straight = cards.length >= 5 && isStraight(unique)

  if (flush && straight) return { kind: 'straight_flush', label: HAND_BASE.straight_flush.label }
  if (freq[0] === 4) return { kind: 'four', label: HAND_BASE.four.label }
  if (freq[0] === 3 && freq[1] === 2) return { kind: 'full_house', label: HAND_BASE.full_house.label }
  if (flush) return { kind: 'flush', label: HAND_BASE.flush.label }
  if (straight) return { kind: 'straight', label: HAND_BASE.straight.label }
  if (freq[0] === 3) return { kind: 'three', label: HAND_BASE.three.label }
  if (freq[0] === 2 && freq[1] === 2) return { kind: 'two_pair', label: HAND_BASE.two_pair.label }
  if (freq[0] === 2) return { kind: 'pair', label: HAND_BASE.pair.label }
  return { kind: 'high_card', label: HAND_BASE.high_card.label }
}

export function scoreHand(
  cards: PlayingCard[],
  jokers: JokerDef[],
  opts?: { discardsLeft?: number },
): HandScore {
  const { kind, label } = evaluateHand(cards)
  const base = HAND_BASE[kind]
  let chips = base.chips + cards.reduce((s, c) => s + cardChipValue(c), 0)
  let mult = base.mult
  for (const j of jokers) {
    if (j.id === 'banner') {
      const d = opts?.discardsLeft ?? 0
      chips += d * 8
      continue
    }
    const next = j.apply({ chips, mult }, { kind, cards })
    chips = next.chips
    mult = next.mult
  }
  return { kind, label, chips, mult, total: chips * mult }
}

function blindTarget(ante: number): number {
  return 150 + ante * 120
}

function blindReward(ante: number, handsLeft: number): number {
  return 4 + ante * 2 + handsLeft
}

function drawToHand(run: JokerRun, want = 8): void {
  while (run.hand.length < want && run.deck.length > 0) {
    run.hand.push(run.deck.shift()!)
  }
  if (run.hand.length < want && run.deck.length === 0 && run.discardPile.length > 0) {
    const rand = mulberry32(run.seed + ':reshuffle:' + run.discardPile.length)
    run.deck = shuffle(run.discardPile, rand)
    run.discardPile = []
    while (run.hand.length < want && run.deck.length > 0) {
      run.hand.push(run.deck.shift()!)
    }
  }
}

export function rollShopOffers(run: JokerRun, count = 3): ShopOffer[] {
  const owned = new Set(run.jokers.map((j) => j.id))
  const pool = JOKER_CATALOG.filter((j) => !owned.has(j.id))
  const rand = mulberry32(`${run.seed}:shop:${run.shopNonce}:${run.blind.ante}`)
  const shuffled = shuffle(pool, rand)
  return shuffled.slice(0, count).map((j) => ({ jokerId: j.id, price: j.price }))
}

export function createJokerRun(opts?: { seed?: string; jokerIds?: string[] }): JokerRun {
  const seed = opts?.seed ?? `joker-${Date.now()}`
  const ids = opts?.jokerIds ?? ['joker', 'greedy']
  const run: JokerRun = {
    id: `run-${seed}`,
    seed,
    deck: createStdDeck(seed),
    hand: [],
    discardPile: [],
    jokers: resolveJokers(ids),
    money: 4,
    shop: null,
    shopNonce: 0,
    blind: {
      ante: 1,
      target: blindTarget(1),
      handsLeft: 4,
      discardsLeft: 3,
      roundScore: 0,
    },
    status: 'playing',
    lastScore: null,
    log: ['Ante 1 开始 · 凑筹码过盲注；过关进商店'],
  }
  drawToHand(run)
  return run
}

export type JokerAction =
  | { type: 'play'; cardIds: string[] }
  | { type: 'discard'; cardIds: string[] }
  | { type: 'buyJoker'; jokerId: string }
  | { type: 'sellJoker'; jokerId: string }
  | { type: 'rerollShop' }
  | { type: 'leaveShop' }

export type JokerApplyResult =
  | { ok: true; run: JokerRun }
  | { ok: false; error: string }

function cloneRun(run: JokerRun): JokerRun {
  return {
    ...run,
    deck: [...run.deck],
    hand: [...run.hand],
    discardPile: [...run.discardPile],
    jokers: [...run.jokers],
    blind: { ...run.blind },
    shop: run.shop
      ? { rerollCost: run.shop.rerollCost, offers: run.shop.offers.map((o) => ({ ...o })) }
      : null,
    lastScore: run.lastScore ? { ...run.lastScore } : null,
    log: [...run.log],
  }
}

function openShop(next: JokerRun): void {
  const reward = blindReward(next.blind.ante, next.blind.handsLeft)
  next.money += reward
  next.shopNonce += 1
  next.shop = {
    offers: rollShopOffers(next),
    rerollCost: 2,
  }
  next.status = 'shop'
  next.log.unshift(`进店 · 奖金 +$${reward}（持有 $${next.money}）`)
}

function advanceAfterShop(next: JokerRun): void {
  const ante = next.blind.ante + 1
  if (ante > 3) {
    next.status = 'won_run'
    next.shop = null
    next.log.unshift('通关！三盲全过')
    return
  }
  next.blind = {
    ante,
    target: blindTarget(ante),
    handsLeft: 4,
    discardsLeft: 3,
    roundScore: 0,
  }
  next.shop = null
  next.status = 'playing'
  next.lastScore = null
  next.log.unshift(`Ante ${ante} · 目标 ${next.blind.target}`)
  drawToHand(next)
}

export function applyJokerAction(run: JokerRun, action: JokerAction): JokerApplyResult {
  if (run.status === 'won_run' || run.status === 'lost') {
    return { ok: false, error: '本局已结束' }
  }
  const next = cloneRun(run)

  if (action.type === 'buyJoker') {
    if (next.status !== 'shop' || !next.shop) return { ok: false, error: '不在商店' }
    const offer = next.shop.offers.find((o) => o.jokerId === action.jokerId)
    if (!offer) return { ok: false, error: '货架上没有这枚' }
    if (next.jokers.some((j) => j.id === action.jokerId)) return { ok: false, error: '已拥有' }
    if (next.jokers.length >= MAX_JOKERS) return { ok: false, error: `最多 ${MAX_JOKERS} 枚小丑` }
    if (next.money < offer.price) return { ok: false, error: '钱不够' }
    const def = getJoker(action.jokerId)
    if (!def) return { ok: false, error: '未知小丑' }
    next.money -= offer.price
    next.jokers.push(def)
    next.shop.offers = next.shop.offers.filter((o) => o.jokerId !== action.jokerId)
    next.log.unshift(`买下「${def.name}」−$${offer.price}`)
    return { ok: true, run: next }
  }

  if (action.type === 'sellJoker') {
    if (next.status !== 'shop') return { ok: false, error: '只能在商店卖掉' }
    const idx = next.jokers.findIndex((j) => j.id === action.jokerId)
    if (idx < 0) return { ok: false, error: '没有这枚' }
    if (next.jokers.length <= 1) return { ok: false, error: '至少留一枚小丑' }
    const sold = next.jokers[idx]
    const refund = Math.max(1, Math.floor(sold.price / 2))
    next.jokers.splice(idx, 1)
    next.money += refund
    next.log.unshift(`卖掉「${sold.name}」+$${refund}`)
    return { ok: true, run: next }
  }

  if (action.type === 'rerollShop') {
    if (next.status !== 'shop' || !next.shop) return { ok: false, error: '不在商店' }
    if (next.money < next.shop.rerollCost) return { ok: false, error: '钱不够刷新' }
    next.money -= next.shop.rerollCost
    next.shopNonce += 1
    next.shop.offers = rollShopOffers(next)
    next.shop.rerollCost += 1
    next.log.unshift(`刷新货架（下次刷新 $${next.shop.rerollCost}）`)
    return { ok: true, run: next }
  }

  if (action.type === 'leaveShop') {
    if (next.status !== 'shop') return { ok: false, error: '不在商店' }
    advanceAfterShop(next)
    return { ok: true, run: next }
  }

  if (next.status !== 'playing') return { ok: false, error: '当前不能操作' }

  const ids = action.type === 'play' || action.type === 'discard' ? action.cardIds : []
  if (ids.length === 0) return { ok: false, error: '请先选牌' }
  if (ids.length > 5) return { ok: false, error: '最多选 5 张' }
  const selected: PlayingCard[] = []
  for (const id of ids) {
    const card = next.hand.find((c) => c.id === id)
    if (!card) return { ok: false, error: '手牌里没有这张' }
    selected.push(card)
  }

  if (action.type === 'discard') {
    if (next.blind.discardsLeft <= 0) return { ok: false, error: '弃牌次数用完' }
    next.hand = next.hand.filter((c) => !ids.includes(c.id))
    next.discardPile.push(...selected)
    next.blind.discardsLeft -= 1
    drawToHand(next)
    next.log.unshift(`弃掉 ${selected.length} 张`)
    return { ok: true, run: next }
  }

  if (action.type !== 'play') return { ok: false, error: '未知操作' }

  if (next.blind.handsLeft <= 0) return { ok: false, error: '出牌次数用完' }
  const score = scoreHand(selected, next.jokers, { discardsLeft: next.blind.discardsLeft })
  next.hand = next.hand.filter((c) => !ids.includes(c.id))
  next.discardPile.push(...selected)
  next.blind.handsLeft -= 1
  next.blind.roundScore += score.total
  next.lastScore = score
  next.log.unshift(
    `${score.label} · ${score.chips}×${score.mult}=${score.total}（累计 ${next.blind.roundScore}/${next.blind.target}）`,
  )
  drawToHand(next)

  if (next.blind.roundScore >= next.blind.target) {
    if (next.blind.ante >= 3) {
      next.status = 'won_run'
      next.log.unshift('通关！三盲全过')
    } else {
      openShop(next)
    }
    return { ok: true, run: next }
  }

  if (next.blind.handsLeft <= 0) {
    next.status = 'lost'
    next.log.unshift('没凑够筹码，本局失败')
  }
  return { ok: true, run: next }
}

export function previewScore(run: JokerRun, cardIds: string[]): HandScore | null {
  const cards = cardIds
    .map((id) => run.hand.find((c) => c.id === id))
    .filter((c): c is PlayingCard => Boolean(c))
  if (cards.length === 0) return null
  return scoreHand(cards, run.jokers, { discardsLeft: run.blind.discardsLeft })
}
