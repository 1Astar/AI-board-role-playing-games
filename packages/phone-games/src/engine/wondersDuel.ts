/** 七大奇迹：对决 — simplified 2-player duel. */

export type Resource = 'wood' | 'clay' | 'stone' | 'ore' | 'glass' | 'papyrus'
export const RESOURCES: Resource[] = ['wood', 'clay', 'stone', 'ore', 'glass', 'papyrus']

export type ScienceSymbol = 'wheel' | 'compass' | 'tablet' | 'gear' | 'mortar' | 'sundial'
export const SCIENCE_SYMBOLS: ScienceSymbol[] = [
  'wheel',
  'compass',
  'tablet',
  'gear',
  'mortar',
  'sundial',
]

export type CardColor = 'brown' | 'grey' | 'blue' | 'green' | 'red' | 'yellow' | 'purple'

export type StructureCard = {
  id: string
  age: 1 | 2 | 3
  name: string
  color: CardColor
  cost: Partial<Record<Resource, number>>
  coinCost?: number
  /** Built parent ids make this card free. */
  chains?: string[]
  produces?: Partial<Record<Resource, number>>
  vp?: number
  shields?: number
  coins?: number
  science?: ScienceSymbol[]
  /** Extra coins when discarding this card (yellow commerce). */
  discardBonus?: number
}

export type WonderStage = {
  id: string
  name: string
  cost: Partial<Record<Resource, number>>
  coinCost?: number
  vp?: number
  coins?: number
  shields?: number
  science?: ScienceSymbol[]
}

export type WondersDuelSeat = {
  id: string
  coins: number
  production: Record<Resource, number>
  built: StructureCard[]
  science: ScienceSymbol[]
  wonders: (WonderStage | null)[]
  completedWonders: WonderStage[]
  /** Card ids built — for chain unlocks. */
  builtIds: string[]
}

export type WondersDuelGame = {
  id: string
  seed: string
  seats: [WondersDuelSeat, WondersDuelSeat]
  age: 1 | 2 | 3
  structure: StructureCard[]
  decks: [StructureCard[], StructureCard[], StructureCard[]]
  /** 0 = seat0 wins militarily, MILITARY_MAX = seat1 wins. Starts center. */
  militaryTrack: number
  currentSeatIndex: 0 | 1
  winnerSeatId: string | null
  winReason: 'military' | 'science' | 'points' | null
  status: 'playing' | 'finished'
  turn: number
}

export type WondersDuelAction =
  | { type: 'take'; cardId: string }
  | { type: 'discard'; cardId: string }
  | { type: 'buildWonder'; cardId: string; slot: number }

export type WondersDuelEvent =
  | { type: 'took'; seatId: string; cardId: string; name: string }
  | { type: 'discarded'; seatId: string; cardId: string; coins: number }
  | { type: 'wonder'; seatId: string; wonderId: string; name: string }
  | { type: 'military'; seatId: string; track: number }
  | { type: 'scienceWin'; seatId: string }
  | { type: 'militaryWin'; seatId: string }
  | { type: 'ageAdvanced'; age: 1 | 2 | 3 }
  | { type: 'scored'; scores: { seatId: string; vp: number }[] }
  | { type: 'won'; seatId: string; reason: 'military' | 'science' | 'points' }

export type WondersDuelApplyResult =
  | { ok: true; game: WondersDuelGame; events: WondersDuelEvent[] }
  | { ok: false; error: string }

export type WondersDuelPublicSeat = {
  id: string
  coins: number
  production: Record<Resource, number>
  builtCount: number
  built?: StructureCard[]
  science: ScienceSymbol[]
  wonders: (WonderStage | null)[]
  vp: number
}

export type WondersDuelPublicState = {
  id: string
  seats: WondersDuelPublicSeat[]
  age: 1 | 2 | 3
  structure: StructureCard[]
  deckCounts: [number, number, number]
  militaryTrack: number
  currentSeatIndex: 0 | 1
  winnerSeatId: string | null
  winReason: WondersDuelGame['winReason']
  status: WondersDuelGame['status']
  viewerSeatId: string
}

export const MILITARY_MAX = 9
export const MILITARY_START = 4
export const START_COINS = 7
export const STRUCTURE_SIZE = 6
export const TRADE_COIN_PER_MISSING = 2

export function resourceLabel(r: Resource): string {
  return {
    wood: '木',
    clay: '土',
    stone: '石',
    ore: '矿',
    glass: '玻',
    papyrus: '纸',
  }[r]
}

export function scienceLabel(s: ScienceSymbol): string {
  return {
    wheel: '轮',
    compass: '罗盘',
    tablet: '板',
    gear: '齿',
    mortar: '研',
    sundial: '晷',
  }[s]
}

export function colorLabel(c: CardColor): string {
  return {
    brown: '原料',
    grey: '制造',
    blue: '平民',
    green: '科技',
    red: '军事',
    yellow: '商业',
    purple: '公会',
  }[c]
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

function emptyProduction(): Record<Resource, number> {
  return { wood: 0, clay: 0, stone: 0, ore: 0, glass: 0, papyrus: 0 }
}

function emptySeat(id: string): WondersDuelSeat {
  return {
    id,
    coins: START_COINS,
    production: emptyProduction(),
    built: [],
    science: [],
    wonders: [null, null, null, null],
    completedWonders: [],
    builtIds: [],
  }
}

let cardSeq = 0
function mkCard(
  age: 1 | 2 | 3,
  name: string,
  color: CardColor,
  opts: Partial<Omit<StructureCard, 'id' | 'age' | 'name' | 'color'>> = {},
): StructureCard {
  return { id: `c${cardSeq++}`, age, name, color, cost: opts.cost ?? {}, ...opts }
}

export function buildAgeDecks(): [StructureCard[], StructureCard[], StructureCard[]] {
  cardSeq = 0
  const age1: StructureCard[] = [
    mkCard(1, '伐木场', 'brown', { produces: { wood: 1 } }),
    mkCard(1, '黏土池', 'brown', { produces: { clay: 1 } }),
    mkCard(1, '采石场', 'brown', { produces: { stone: 1 } }),
    mkCard(1, '矿场', 'brown', { cost: { wood: 1 }, produces: { ore: 1 } }),
    mkCard(1, '织布坊', 'grey', { cost: { clay: 1 }, produces: { glass: 1 } }),
    mkCard(1, '造纸坊', 'grey', { cost: { wood: 1 }, produces: { papyrus: 1 } }),
    mkCard(1, '小酒馆', 'blue', { coinCost: 1, vp: 2 }),
    mkCard(1, '工事', 'red', { cost: { wood: 1 }, shields: 1 }),
    mkCard(1, '工坊', 'green', { cost: { ore: 1 }, science: ['wheel'] }),
    mkCard(1, '市场', 'yellow', { cost: { clay: 1 }, coins: 2, discardBonus: 1 }),
  ]
  const age2: StructureCard[] = [
    mkCard(2, '锯木厂', 'brown', { cost: { wood: 1 }, produces: { wood: 2 }, chains: ['c0'] }),
    mkCard(2, '砖厂', 'brown', { cost: { clay: 1 }, produces: { clay: 2 } }),
    mkCard(2, '玻璃厂', 'grey', { cost: { clay: 1, stone: 1 }, produces: { glass: 2 } }),
    mkCard(2, '图书馆', 'green', { cost: { wood: 1, glass: 1, papyrus: 1 }, science: ['tablet', 'compass'] }),
    mkCard(2, '神殿', 'blue', { cost: { clay: 1, ore: 1 }, vp: 3 }),
    mkCard(2, '城墙', 'red', { cost: { stone: 1, ore: 1 }, shields: 2 }),
    mkCard(2, 'Forum', 'yellow', { cost: { ore: 1, glass: 1 }, coins: 3, discardBonus: 2 }),
    mkCard(2, '天文台', 'green', { cost: { stone: 1, ore: 1 }, science: ['gear'] }),
    mkCard(2, '训练场', 'red', { cost: { wood: 1, clay: 1 }, shields: 1, coins: 1 }),
    mkCard(2, '法院', 'blue', { cost: { wood: 1, papyrus: 1 }, vp: 3 }),
  ]
  const age3: StructureCard[] = [
    mkCard(3, '万神殿', 'blue', { cost: { clay: 1, wood: 1, ore: 1, stone: 1 }, vp: 7 }),
    mkCard(3, '兵工厂', 'red', { cost: { ore: 2, wood: 1 }, shields: 3 }),
    mkCard(3, '观测台', 'green', { cost: { glass: 1, papyrus: 1, ore: 1 }, science: ['mortar', 'sundial'] }),
    mkCard(3, '商人公会', 'purple', { cost: { clay: 1, wood: 1, glass: 1, papyrus: 1 }, vp: 4 }),
    mkCard(3, '哲学家公会', 'purple', { cost: { ore: 2, glass: 1 }, vp: 5 }),
    mkCard(3, '灯塔', 'yellow', { cost: { wood: 1, ore: 1, glass: 1 }, coins: 4, vp: 2 }),
    mkCard(3, '要塞', 'red', { cost: { stone: 2, clay: 1 }, shields: 2, vp: 1 }),
    mkCard(3, '大学', 'green', { cost: { wood: 1, glass: 1, papyrus: 1, ore: 1 }, science: ['wheel', 'tablet'] }),
    mkCard(3, '参议院', 'blue', { cost: { stone: 1, papyrus: 1, ore: 1 }, vp: 5 }),
    mkCard(3, '港口', 'yellow', { cost: { clay: 1, stone: 1 }, coins: 3, vp: 1 }),
  ]
  return [age1, age2, age3]
}

const WONDER_POOL: WonderStage[] = [
  { id: 'w0', name: '金字塔', cost: { clay: 2, stone: 1 }, vp: 6 },
  { id: 'w1', name: '空中花园', cost: { wood: 2, clay: 1 }, coins: 6 },
  { id: 'w2', name: '宙斯像', cost: { ore: 2, wood: 1 }, shields: 2, vp: 3 },
  { id: 'w3', name: '太阳神庙', cost: { glass: 1, papyrus: 1, clay: 1 }, science: ['compass'] },
  { id: 'w4', name: '大图书馆', cost: { wood: 1, stone: 1, glass: 1 }, vp: 4, science: ['gear'] },
  { id: 'w5', name: '竞技场', cost: { ore: 1, stone: 1 }, shields: 1, vp: 3 },
  { id: 'w6', name: '灯塔', cost: { wood: 1, glass: 1, ore: 1 }, coins: 4, vp: 2 },
  { id: 'w7', name: '墓园', cost: { clay: 1, papyrus: 1 }, vp: 2, coins: 2 },
]

function pickWonders(rand: () => number): [WonderStage[], WonderStage[]] {
  const pool = shuffle(WONDER_POOL, rand)
  return [pool.slice(0, 4), pool.slice(4, 8)]
}

function refillStructure(game: WondersDuelGame) {
  const deck = game.decks[game.age - 1]
  while (game.structure.length < STRUCTURE_SIZE && deck.length > 0) {
    game.structure.push(deck.shift()!)
  }
}

export function createWondersDuelGame(opts?: { seed?: string; seatIds?: [string, string] }): WondersDuelGame {
  const seed = opts?.seed ?? `wd-${Date.now()}`
  const rand = mulberry32(seed)
  const [d1, d2, d3] = buildAgeDecks()
  const decks: [StructureCard[], StructureCard[], StructureCard[]] = [
    shuffle(d1, rand),
    shuffle(d2, mulberry32(seed + 'a')),
    shuffle(d3, mulberry32(seed + 'b')),
  ]
  const ids = opts?.seatIds ?? (['seat-0', 'seat-1'] as [string, string])
  const [w0, w1] = pickWonders(rand)
  const game: WondersDuelGame = {
    id: `wonders-duel-${seed}`,
    seed,
    seats: [emptySeat(ids[0]), emptySeat(ids[1])],
    age: 1,
    structure: [],
    decks,
    militaryTrack: MILITARY_START,
    currentSeatIndex: 0,
    winnerSeatId: null,
    winReason: null,
    status: 'playing',
    turn: 0,
  }
  game.seats[0].wonders = w0.map((w) => ({ ...w, cost: { ...w.cost } }))
  game.seats[1].wonders = w1.map((w) => ({ ...w, cost: { ...w.cost } }))
  refillStructure(game)
  return game
}

function opponentIndex(i: 0 | 1): 0 | 1 {
  return i === 0 ? 1 : 0
}

function hasChain(seat: WondersDuelSeat, card: StructureCard): boolean {
  if (!card.chains?.length) return false
  return card.chains.some((id) => seat.builtIds.includes(id))
}

export function canAffordCard(
  game: WondersDuelGame,
  seatIndex: 0 | 1,
  card: StructureCard,
  extraCoinCost = 0,
): boolean {
  const seat = game.seats[seatIndex]
  if (hasChain(seat, card)) return true
  const opp = game.seats[opponentIndex(seatIndex)]
  let coins = seat.coins - (card.coinCost ?? 0) - extraCoinCost
  if (coins < 0) return false
  for (const r of RESOURCES) {
    const need = card.cost[r] ?? 0
    const have = seat.production[r] ?? 0
    const missing = Math.max(0, need - have)
    coins -= missing * (TRADE_COIN_PER_MISSING + (opp.production[r] ?? 0))
    if (coins < 0) return false
  }
  return true
}

function payCost(
  game: WondersDuelGame,
  seatIndex: 0 | 1,
  cost: Partial<Record<Resource, number>>,
  coinCost = 0,
): void {
  const seat = game.seats[seatIndex]
  const opp = game.seats[opponentIndex(seatIndex)]
  seat.coins -= coinCost
  for (const r of RESOURCES) {
    const need = cost[r] ?? 0
    const have = seat.production[r] ?? 0
    const fromProd = Math.min(need, have)
    const missing = need - fromProd
    if (missing > 0) {
      const tradeRate = TRADE_COIN_PER_MISSING + (opp.production[r] ?? 0)
      seat.coins -= missing * tradeRate
      opp.coins += missing * tradeRate
    }
  }
}

function applyCardEffects(
  game: WondersDuelGame,
  seatIndex: 0 | 1,
  card: StructureCard,
  events: WondersDuelEvent[],
): void {
  const seat = game.seats[seatIndex]
  seat.built.push(card)
  seat.builtIds.push(card.id)
  if (card.produces) {
    for (const r of RESOURCES) {
      if (card.produces[r]) seat.production[r] += card.produces[r]!
    }
  }
  if (card.coins) seat.coins += card.coins
  if (card.science?.length) seat.science.push(...card.science)
  if (card.shields) {
    const dir = seatIndex === 0 ? 1 : -1
    game.militaryTrack = Math.max(0, Math.min(MILITARY_MAX, game.militaryTrack + card.shields * dir))
    events.push({ type: 'military', seatId: seat.id, track: game.militaryTrack })
  }
}

function sciencePairCount(symbols: ScienceSymbol[]): number {
  const counts = new Map<ScienceSymbol, number>()
  for (const s of symbols) counts.set(s, (counts.get(s) ?? 0) + 1)
  let pairs = 0
  for (const n of counts.values()) pairs += Math.floor(n / 2)
  return pairs
}

export function hasScienceWin(seat: WondersDuelSeat): boolean {
  const unique = new Set(seat.science)
  if (unique.size >= 6) return true
  return sciencePairCount(seat.science) >= 2
}

function checkMilitaryWin(game: WondersDuelGame): string | null {
  if (game.militaryTrack <= 0) return game.seats[1].id
  if (game.militaryTrack >= MILITARY_MAX) return game.seats[0].id
  return null
}

function wonderVp(seat: WondersDuelSeat): number {
  return seat.completedWonders.reduce((s, w) => s + (w.vp ?? 0), 0)
}

export function computeSeatVp(game: WondersDuelGame, seatIndex: 0 | 1): number {
  const seat = game.seats[seatIndex]
  let vp = 0
  for (const c of seat.built) vp += c.vp ?? 0
  vp += wonderVp(seat)
  vp += Math.floor(seat.coins / 3)
  const milBonus =
    seatIndex === 0
      ? game.militaryTrack < MILITARY_START
        ? MILITARY_START - game.militaryTrack
        : 0
      : game.militaryTrack > MILITARY_START
        ? game.militaryTrack - MILITARY_START
        : 0
  vp += milBonus
  return vp
}

function finishScience(game: WondersDuelGame, seatId: string, events: WondersDuelEvent[]) {
  game.status = 'finished'
  game.winnerSeatId = seatId
  game.winReason = 'science'
  events.push({ type: 'scienceWin', seatId })
  events.push({ type: 'won', seatId, reason: 'science' })
}

function finishMilitary(game: WondersDuelGame, seatId: string, events: WondersDuelEvent[]) {
  game.status = 'finished'
  game.winnerSeatId = seatId
  game.winReason = 'military'
  events.push({ type: 'militaryWin', seatId })
  events.push({ type: 'won', seatId, reason: 'military' })
}

function finishPoints(game: WondersDuelGame, events: WondersDuelEvent[]) {
  const scores = game.seats.map((s, i) => ({
    seatId: s.id,
    vp: computeSeatVp(game, i as 0 | 1),
  }))
  events.push({ type: 'scored', scores })
  scores.sort((a, b) => b.vp - a.vp)
  const top = scores[0]
  const tied = scores.filter((x) => x.vp === top.vp)
  const winner =
    tied.length === 1
      ? top.seatId
      : game.seats[game.currentSeatIndex].id
  game.status = 'finished'
  game.winnerSeatId = winner
  game.winReason = 'points'
  events.push({ type: 'won', seatId: winner, reason: 'points' })
}

function removeFromStructure(game: WondersDuelGame, cardId: string): StructureCard | null {
  const idx = game.structure.findIndex((c) => c.id === cardId)
  if (idx < 0) return null
  return game.structure.splice(idx, 1)[0] ?? null
}

function advanceAgeIfNeeded(game: WondersDuelGame, events: WondersDuelEvent[]): boolean {
  if (game.structure.length > 0) return false
  const deckEmpty = game.decks[game.age - 1].length === 0
  if (!deckEmpty) {
    refillStructure(game)
    return false
  }
  if (game.age >= 3) return true
  game.age = (game.age + 1) as 2 | 3
  events.push({ type: 'ageAdvanced', age: game.age })
  refillStructure(game)
  return false
}

function endTurn(game: WondersDuelGame, events: WondersDuelEvent[]) {
  const milWinner = checkMilitaryWin(game)
  if (milWinner) {
    finishMilitary(game, milWinner, events)
    return
  }
  const cur = game.seats[game.currentSeatIndex]
  if (hasScienceWin(cur)) {
    finishScience(game, cur.id, events)
    return
  }
  if (advanceAgeIfNeeded(game, events)) {
    finishPoints(game, events)
    return
  }
  game.currentSeatIndex = opponentIndex(game.currentSeatIndex)
  game.turn += 1
}

function cloneGame(game: WondersDuelGame): WondersDuelGame {
  return structuredClone
    ? structuredClone(game)
    : (JSON.parse(JSON.stringify(game)) as WondersDuelGame)
}

export function getWondersDuelState(game: WondersDuelGame, viewerSeatId: string): WondersDuelPublicState {
  return {
    id: game.id,
    seats: game.seats.map((s, i) => ({
      id: s.id,
      coins: s.coins,
      production: { ...s.production },
      builtCount: s.built.length,
      built: s.id === viewerSeatId ? s.built.map((c) => ({ ...c, cost: { ...c.cost } })) : undefined,
      science: [...s.science],
      wonders: s.wonders.map((w) => (w ? { ...w, cost: { ...w.cost } } : null)),
      vp: computeSeatVp(game, i as 0 | 1),
    })),
    age: game.age,
    structure: game.structure.map((c) => ({ ...c, cost: { ...c.cost } })),
    deckCounts: [game.decks[0].length, game.decks[1].length, game.decks[2].length],
    militaryTrack: game.militaryTrack,
    currentSeatIndex: game.currentSeatIndex,
    winnerSeatId: game.winnerSeatId,
    winReason: game.winReason,
    status: game.status,
    viewerSeatId,
  }
}

export function applyWondersDuelAction(
  game: WondersDuelGame,
  seatId: string,
  action: WondersDuelAction,
): WondersDuelApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const seatIndex = game.seats.findIndex((s) => s.id === seatId) as 0 | 1
  if (seatIndex < 0) return { ok: false, error: '座位不存在' }
  if (game.seats[game.currentSeatIndex].id !== seatId) return { ok: false, error: '还没轮到你' }

  const next = cloneGame(game)
  const events: WondersDuelEvent[] = []
  const seat = next.seats[seatIndex]

  if (action.type === 'take') {
    const card = next.structure.find((c) => c.id === action.cardId)
    if (!card) return { ok: false, error: '场上没有这张卡' }
    if (!canAffordCard(next, seatIndex, card)) return { ok: false, error: '资源或金币不足' }
    removeFromStructure(next, card.id)
    if (!hasChain(seat, card)) payCost(next, seatIndex, card.cost, card.coinCost ?? 0)
    applyCardEffects(next, seatIndex, card, events)
    events.push({ type: 'took', seatId, cardId: card.id, name: card.name })
  } else if (action.type === 'discard') {
    const card = next.structure.find((c) => c.id === action.cardId)
    if (!card) return { ok: false, error: '场上没有这张卡' }
    removeFromStructure(next, card.id)
    const gain = 2 + (card.discardBonus ?? 0)
    seat.coins += gain
    events.push({ type: 'discarded', seatId, cardId: card.id, coins: gain })
  } else if (action.type === 'buildWonder') {
    const card = next.structure.find((c) => c.id === action.cardId)
    if (!card) return { ok: false, error: '场上没有这张卡' }
    const slot = action.slot
    if (slot < 0 || slot > 3) return { ok: false, error: '奇迹槽无效' }
    const wonder = seat.wonders[slot]
    if (!wonder) return { ok: false, error: '该奇迹已建成' }
    if (!canAffordCard(next, seatIndex, { ...card, cost: wonder.cost, coinCost: wonder.coinCost ?? 0 })) {
      return { ok: false, error: '建奇迹资源不足' }
    }
    removeFromStructure(next, card.id)
    payCost(next, seatIndex, wonder.cost, wonder.coinCost ?? 0)
    seat.completedWonders.push(wonder)
    seat.wonders[slot] = null
    if (wonder.coins) seat.coins += wonder.coins
    if (wonder.science?.length) seat.science.push(...wonder.science)
    if (wonder.shields) {
      const dir = seatIndex === 0 ? 1 : -1
      next.militaryTrack = Math.max(0, Math.min(MILITARY_MAX, next.militaryTrack + wonder.shields * dir))
      events.push({ type: 'military', seatId: seat.id, track: next.militaryTrack })
    }
    events.push({ type: 'wonder', seatId, wonderId: wonder.id, name: wonder.name })
  } else {
    return { ok: false, error: '未知操作' }
  }

  endTurn(next, events)
  return { ok: true, game: next, events }
}

/** Test helper: force military track position. */
export function setMilitaryTrackForTest(game: WondersDuelGame, track: number): WondersDuelGame {
  const g = cloneGame(game)
  g.militaryTrack = Math.max(0, Math.min(MILITARY_MAX, track))
  return g
}

/** Test helper: inject science symbols. */
export function addScienceForTest(game: WondersDuelGame, seatId: string, symbols: ScienceSymbol[]): WondersDuelGame {
  const g = cloneGame(game)
  const seat = g.seats.find((s) => s.id === seatId)
  if (seat) seat.science.push(...symbols)
  return g
}
