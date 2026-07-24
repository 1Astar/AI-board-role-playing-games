/** 骰子街 / Machi Koro — simplified city-building dice game. */

export type MachiColor = 'blue' | 'green' | 'red'

export type MachiEstablishment =
  | 'wheat'
  | 'ranch'
  | 'forest'
  | 'mine'
  | 'bakery'
  | 'store'
  | 'cheese'
  | 'furniture'
  | 'cafe'
  | 'restaurant'

export type MachiLandmark = 'station' | 'mall' | 'tower' | 'park'

export type MachiCardTarget = MachiEstablishment | MachiLandmark

export type MachiSeat = {
  id: string
  coins: number
  establishments: Record<MachiEstablishment, number>
  landmarks: Record<MachiLandmark, boolean>
}

export type MachiPhase = 'roll' | 'reroll' | 'buy'

export type MachiGame = {
  id: string
  seed: string
  seats: MachiSeat[]
  market: Record<MachiEstablishment, number>
  currentSeatIndex: number
  phase: MachiPhase
  /** Dice chosen this turn (1 or 2). */
  diceCount: 1 | 2
  lastDice: number[]
  lastSum: number | null
  usedReroll: boolean
  extraTurnPending: boolean
  rollNonce: number
  winnerSeatId: string | null
  status: 'playing' | 'finished'
}

export type MachiAction =
  | { type: 'roll'; dice?: 1 | 2 }
  | { type: 'reroll'; use: boolean }
  | { type: 'buy'; target: MachiCardTarget }
  | { type: 'pass' }

export type MachiEvent =
  | { type: 'rolled'; seatId: string; dice: number[]; sum: number }
  | { type: 'rerolled'; seatId: string; dice: number[]; sum: number }
  | { type: 'income'; seatId: string; from: 'bank' | 'players'; amount: number; card: MachiEstablishment }
  | { type: 'paid'; seatId: string; toSeatId: string; amount: number; card: MachiEstablishment }
  | { type: 'bought'; seatId: string; target: MachiCardTarget; cost: number }
  | { type: 'passed'; seatId: string }
  | { type: 'extraTurn'; seatId: string }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type MachiApplyResult =
  | { ok: true; game: MachiGame; events: MachiEvent[] }
  | { ok: false; error: string }

type CardDef = {
  name: string
  color: MachiColor
  cost: number
  /** Inclusive activation sums on one die (or sum when rolling two). */
  activates: number[]
  baseIncome: number
  /** Multiply income by count of these establishments owned by earner. */
  multiplyBy?: MachiEstablishment[]
  /** Take from each other player per card owned. */
  fromOthers?: true
}

export const ESTABLISHMENTS: MachiEstablishment[] = [
  'wheat',
  'ranch',
  'forest',
  'mine',
  'bakery',
  'store',
  'cheese',
  'furniture',
  'cafe',
  'restaurant',
]

export const LANDMARKS: MachiLandmark[] = ['station', 'mall', 'tower', 'park']

const CARD: Record<MachiEstablishment, CardDef> = {
  wheat: { name: '小麦田', color: 'blue', cost: 1, activates: [1, 2], baseIncome: 1 },
  ranch: { name: '牧场', color: 'blue', cost: 1, activates: [5], baseIncome: 1 },
  forest: { name: '森林', color: 'blue', cost: 3, activates: [5], baseIncome: 1 },
  mine: { name: '矿场', color: 'blue', cost: 6, activates: [9], baseIncome: 5 },
  bakery: { name: '面包店', color: 'green', cost: 1, activates: [2, 3], baseIncome: 1 },
  store: { name: '便利店', color: 'green', cost: 2, activates: [4], baseIncome: 3 },
  cheese: {
    name: '奶酪工厂',
    color: 'green',
    cost: 5,
    activates: [7],
    baseIncome: 3,
    multiplyBy: ['ranch', 'forest'],
  },
  furniture: {
    name: '家具工厂',
    color: 'green',
    cost: 3,
    activates: [8],
    baseIncome: 3,
    multiplyBy: ['mine', 'forest'],
  },
  cafe: { name: '咖啡馆', color: 'red', cost: 2, activates: [3], baseIncome: 1, fromOthers: true },
  restaurant: { name: '餐厅', color: 'red', cost: 3, activates: [9, 10], baseIncome: 2, fromOthers: true },
}

const LANDMARK_DEF: Record<MachiLandmark, { name: string; cost: number }> = {
  station: { name: '火车站', cost: 4 },
  mall: { name: '购物商场', cost: 10 },
  tower: { name: '广播电视塔', cost: 22 },
  park: { name: '游乐园', cost: 16 },
}

export function machiLabel(target: MachiCardTarget): string {
  if (target in CARD) return CARD[target as MachiEstablishment].name
  return LANDMARK_DEF[target as MachiLandmark].name
}

export function machiCost(target: MachiCardTarget): number {
  if (target in CARD) return CARD[target as MachiEstablishment].cost
  return LANDMARK_DEF[target as MachiLandmark].cost
}

export function machiColor(target: MachiEstablishment): MachiColor {
  return CARD[target].color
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

function cloneGame(g: MachiGame): MachiGame {
  return structuredClone ? structuredClone(g) : (JSON.parse(JSON.stringify(g)) as MachiGame)
}

function emptyEstablishments(): Record<MachiEstablishment, number> {
  return {
    wheat: 0,
    ranch: 0,
    forest: 0,
    mine: 0,
    bakery: 0,
    store: 0,
    cheese: 0,
    furniture: 0,
    cafe: 0,
    restaurant: 0,
  }
}

function emptyLandmarks(): Record<MachiLandmark, boolean> {
  return { station: false, mall: false, tower: false, park: false }
}

function rollDice(game: MachiGame, count: 1 | 2): number[] {
  const rand = mulberry32(`${game.seed}-r${game.rollNonce}`)
  game.rollNonce += 1
  const dice: number[] = []
  for (let i = 0; i < count; i++) dice.push(1 + Math.floor(rand() * 6))
  return dice
}

function hasAllLandmarks(seat: MachiSeat): boolean {
  return LANDMARKS.every((l) => seat.landmarks[l])
}

function mallBonus(seat: MachiSeat, est: MachiEstablishment): number {
  if (!seat.landmarks.mall) return 0
  if (est === 'bakery' || est === 'store') return 1
  return 0
}

function incomeForCard(seat: MachiSeat, est: MachiEstablishment, count: number): number {
  const def = CARD[est]
  let per = def.baseIncome + mallBonus(seat, est)
  if (def.multiplyBy) {
    const mult = def.multiplyBy.reduce((n, k) => n + seat.establishments[k], 0)
    per = def.baseIncome * Math.max(mult, 0)
  }
  return per * count
}

function activateCards(game: MachiGame, rollerId: string, sum: number, events: MachiEvent[]) {
  const roller = game.seats.find((s) => s.id === rollerId)!
  const others = game.seats.filter((s) => s.id !== rollerId)

  // Red — roller collects from others
  for (const est of ESTABLISHMENTS) {
    const def = CARD[est]
    if (def.color !== 'red' || !def.fromOthers || !def.activates.includes(sum)) continue
    const owned = roller.establishments[est]
    if (owned <= 0) continue
    for (const other of others) {
      const pay = incomeForCard(roller, est, owned)
      const actual = Math.min(other.coins, pay)
      if (actual <= 0) continue
      other.coins -= actual
      roller.coins += actual
      events.push({ type: 'paid', seatId: other.id, toSeatId: rollerId, amount: actual, card: est })
    }
    events.push({ type: 'income', seatId: rollerId, from: 'players', amount: 0, card: est })
  }

  // Blue — everyone with matching cards
  for (const seat of game.seats) {
    for (const est of ESTABLISHMENTS) {
      const def = CARD[est]
      if (def.color !== 'blue' || !def.activates.includes(sum)) continue
      const owned = seat.establishments[est]
      if (owned <= 0) continue
      const gain = incomeForCard(seat, est, owned)
      seat.coins += gain
      events.push({ type: 'income', seatId: seat.id, from: 'bank', amount: gain, card: est })
    }
  }

  // Green — roller only
  for (const est of ESTABLISHMENTS) {
    const def = CARD[est]
    if (def.color !== 'green' || !def.activates.includes(sum)) continue
    const owned = roller.establishments[est]
    if (owned <= 0) continue
    const gain = incomeForCard(roller, est, owned)
    roller.coins += gain
    events.push({ type: 'income', seatId: rollerId, from: 'bank', amount: gain, card: est })
  }
}

function checkWin(game: MachiGame, seatId: string, events: MachiEvent[]) {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || !hasAllLandmarks(seat)) return
  game.status = 'finished'
  game.winnerSeatId = seatId
  events.push({ type: 'won', seatId })
}

function beginTurn(game: MachiGame) {
  game.phase = 'roll'
  game.diceCount = 1
  game.lastDice = []
  game.lastSum = null
  game.usedReroll = false
  game.extraTurnPending = false
}

function endTurn(game: MachiGame, seatId: string, events: MachiEvent[]) {
  if (game.extraTurnPending && game.status === 'playing') {
    game.extraTurnPending = false
    beginTurn(game)
    events.push({ type: 'extraTurn', seatId })
    return
  }
  game.currentSeatIndex = (game.currentSeatIndex + 1) % game.seats.length
  beginTurn(game)
  events.push({ type: 'turnEnded', seatId })
}

function afterRoll(game: MachiGame, seatId: string, dice: number[], events: MachiEvent[]) {
  game.lastDice = dice
  game.lastSum = dice.reduce((a, b) => a + b, 0)
  const seat = game.seats.find((s) => s.id === seatId)!
  if (seat.landmarks.tower && !game.usedReroll) {
    game.phase = 'reroll'
    return
  }
  activateCards(game, seatId, game.lastSum, events)
  game.phase = 'buy'
}

export function createMachiGame(opts: { seatCount: number; seed?: string }): MachiGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `machi-${Date.now()}`
  const seats: MachiSeat[] = Array.from({ length: seatCount }, (_, i) => ({
    id: `seat-${i}`,
    coins: 3,
    establishments: { ...emptyEstablishments(), wheat: 1, bakery: 1 },
    landmarks: emptyLandmarks(),
  }))
  const market = emptyEstablishments()
  for (const est of ESTABLISHMENTS) {
    if (est === 'wheat' || est === 'bakery') continue
    market[est] = seatCount
  }
  return {
    id: `machi-${seed}`,
    seed,
    seats,
    market,
    currentSeatIndex: 0,
    phase: 'roll',
    diceCount: 1,
    lastDice: [],
    lastSum: null,
    usedReroll: false,
    extraTurnPending: false,
    rollNonce: 0,
    winnerSeatId: null,
    status: 'playing',
  }
}

export function getMachiState(game: MachiGame, viewerSeatId: string) {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      coins: s.coins,
      establishments: { ...s.establishments },
      landmarks: { ...s.landmarks },
      landmarkCount: LANDMARKS.filter((l) => s.landmarks[l]).length,
    })),
    market: { ...game.market },
    currentSeatIndex: game.currentSeatIndex,
    phase: game.phase,
    diceCount: game.diceCount,
    lastDice: [...game.lastDice],
    lastSum: game.lastSum,
    usedReroll: game.usedReroll,
    extraTurnPending: game.extraTurnPending,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

export type MachiPublicState = ReturnType<typeof getMachiState>

export function listBuyOptions(game: MachiGame, seatId: string): MachiCardTarget[] {
  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return []
  const out: MachiCardTarget[] = []
  for (const est of ESTABLISHMENTS) {
    if (game.market[est] <= 0) continue
    if (machiCost(est) > seat.coins) continue
    out.push(est)
  }
  for (const lm of LANDMARKS) {
    if (seat.landmarks[lm]) continue
    if (machiCost(lm) > seat.coins) continue
    out.push(lm)
  }
  return out
}

export function applyMachiAction(
  game: MachiGame,
  seatId: string,
  action: MachiAction,
): MachiApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: MachiEvent[] = []
  const actorIdx = next.seats.findIndex((s) => s.id === seatId)
  if (actorIdx < 0) return { ok: false, error: '无效座位' }
  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }

  const seat = next.seats[actorIdx]

  if (action.type === 'roll') {
    if (next.phase !== 'roll') return { ok: false, error: '当前不能掷骰' }
    let count: 1 | 2 = 1
    if (seat.landmarks.station) {
      if (action.dice !== 1 && action.dice !== 2) return { ok: false, error: '请选择掷 1 或 2 颗骰' }
      count = action.dice
    } else if (action.dice != null && action.dice !== 1) {
      return { ok: false, error: '未建火车站，只能掷 1 颗骰' }
    }
    next.diceCount = count
    const dice = rollDice(next, count)
    events.push({ type: 'rolled', seatId, dice, sum: dice.reduce((a, b) => a + b, 0) })
    if (count === 2 && dice[0] === dice[1] && seat.landmarks.park) {
      next.extraTurnPending = true
    }
    afterRoll(next, seatId, dice, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'reroll') {
    if (next.phase !== 'reroll') return { ok: false, error: '当前不能重掷' }
    if (!seat.landmarks.tower) return { ok: false, error: '未建广播电视塔' }
    if (action.use) {
      next.usedReroll = true
      const dice = rollDice(next, next.diceCount)
      events.push({ type: 'rerolled', seatId, dice, sum: dice.reduce((a, b) => a + b, 0) })
      next.lastDice = dice
      next.lastSum = dice.reduce((a, b) => a + b, 0)
      if (next.diceCount === 2 && dice[0] === dice[1] && seat.landmarks.park) {
        next.extraTurnPending = true
      } else if (next.diceCount === 2 && dice[0] !== dice[1]) {
        next.extraTurnPending = false
      }
      activateCards(next, seatId, next.lastSum, events)
      next.phase = 'buy'
      return { ok: true, game: next, events }
    }
    next.usedReroll = true
    activateCards(next, seatId, next.lastSum!, events)
    next.phase = 'buy'
    return { ok: true, game: next, events }
  }

  if (action.type === 'buy') {
    if (next.phase !== 'buy') return { ok: false, error: '当前不能购买' }
    const target = action.target
    const cost = machiCost(target)
    if (seat.coins < cost) return { ok: false, error: '金币不足' }
    if (target in CARD) {
      const est = target as MachiEstablishment
      if (next.market[est] <= 0) return { ok: false, error: '供应已空' }
      next.market[est] -= 1
      seat.establishments[est] += 1
    } else {
      const lm = target as MachiLandmark
      if (seat.landmarks[lm]) return { ok: false, error: '已有该地标' }
      seat.landmarks[lm] = true
    }
    seat.coins -= cost
    events.push({ type: 'bought', seatId, target, cost })
    checkWin(next, seatId, events)
    if (next.status === 'playing') endTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'pass') {
    if (next.phase !== 'buy') return { ok: false, error: '当前不能跳过' }
    events.push({ type: 'passed', seatId })
    endTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}

/** Test helper — force dice values then run activation + buy phase entry. */
export function forceMachiRoll(game: MachiGame, seatId: string, dice: number[]): MachiApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  if (game.seats[game.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }
  if (game.phase !== 'roll') return { ok: false, error: '当前不能掷骰' }
  const next = cloneGame(game)
  const events: MachiEvent[] = []
  const count = dice.length === 2 ? 2 : 1
  next.diceCount = count
  const sum = dice.reduce((a, b) => a + b, 0)
  events.push({ type: 'rolled', seatId, dice: [...dice], sum })
  const seat = next.seats.find((s) => s.id === seatId)!
  if (count === 2 && dice[0] === dice[1] && seat.landmarks.park) next.extraTurnPending = true
  next.lastDice = [...dice]
  next.lastSum = sum
  activateCards(next, seatId, sum, events)
  next.phase = 'buy'
  next.usedReroll = true
  return { ok: true, game: next, events }
}
