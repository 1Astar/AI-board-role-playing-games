/** Flip 7 — push-your-luck to 200. Official-ish 94-card deck. */

export type Flip7Card =
  | { id: string; kind: 'number'; value: number }
  | { id: string; kind: 'mod'; mod: 2 | 4 | 6 | 8 | 10 | 'x2' }
  | { id: string; kind: 'action'; action: 'flip3' | 'freeze' | 'secondChance' }

export type Flip7SeatStatus = 'active' | 'stayed' | 'busted'

export type Flip7Seat = {
  id: string
  numbers: number[]
  mods: Array<2 | 4 | 6 | 8 | 10 | 'x2'>
  secondChance: boolean
  status: Flip7SeatStatus
  totalScore: number
  lastRoundScore: number
}

export type Flip7Awaiting =
  | { type: 'pickTarget'; seatId: string; action: 'freeze' | 'flip3' | 'giveSecondChance' }
  | null

export type Flip7Game = {
  id: string
  seed: string
  seats: Flip7Seat[]
  deck: Flip7Card[]
  discard: Flip7Card[]
  currentSeatIndex: number
  dealerIndex: number
  awaiting: Flip7Awaiting
  /** Cards still to force-draw for flip3 (seat already chosen). */
  flip3Remaining: { seatId: string; left: number } | null
  round: number
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  lastFlip: Flip7Card | null
  flip7SeatId: string | null
  /** Opening deal interrupted by target pick. */
  dealLeft: number | null
  dealNext: number | null
}

export type Flip7Action =
  | { type: 'hit' }
  | { type: 'stay' }
  | { type: 'pickTarget'; targetSeatId: string }

export type Flip7Event =
  | { type: 'flipped'; seatId: string; card: Flip7Card }
  | { type: 'busted'; seatId: string }
  | { type: 'stayed'; seatId: string; roundScore: number }
  | { type: 'flip7'; seatId: string; roundScore: number }
  | { type: 'secondChanceUsed'; seatId: string }
  | { type: 'needTarget'; seatId: string; action: string }
  | { type: 'frozen'; seatId: string; bySeatId: string }
  | { type: 'roundScored'; scores: Array<{ seatId: string; roundScore: number; total: number }> }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type Flip7ApplyResult =
  | { ok: true; game: Flip7Game; events: Flip7Event[] }
  | { ok: false; error: string }

export const WIN_SCORE = 200
export const FLIP7_BONUS = 15

export function cardLabel(c: Flip7Card): string {
  if (c.kind === 'number') return String(c.value)
  if (c.kind === 'mod') return c.mod === 'x2' ? '×2' : `+${c.mod}`
  return { flip3: '再翻三', freeze: '冻结', secondChance: '第二次机会' }[c.action]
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

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

let idSeq = 0
function cid(prefix: string): string {
  idSeq += 1
  return `${prefix}-${idSeq}`
}

export function buildFlip7Deck(): Flip7Card[] {
  const cards: Flip7Card[] = []
  for (let n = 12; n >= 1; n--) {
    for (let i = 0; i < n; i++) cards.push({ id: cid(`n${n}`), kind: 'number', value: n })
  }
  cards.push({ id: cid('n0'), kind: 'number', value: 0 })
  for (const m of [2, 4, 6, 8, 10] as const) {
    cards.push({ id: cid(`m${m}`), kind: 'mod', mod: m })
  }
  cards.push({ id: cid('mx2'), kind: 'mod', mod: 'x2' })
  for (let i = 0; i < 3; i++) {
    cards.push({ id: cid('a3'), kind: 'action', action: 'flip3' })
    cards.push({ id: cid('af'), kind: 'action', action: 'freeze' })
    cards.push({ id: cid('asc'), kind: 'action', action: 'secondChance' })
  }
  return cards
}

export function scoreLine(seat: Flip7Seat, isFlip7: boolean): number {
  if (seat.status === 'busted') return 0
  let sum = seat.numbers.reduce((a, b) => a + b, 0)
  if (seat.mods.includes('x2')) sum *= 2
  for (const m of seat.mods) {
    if (m !== 'x2') sum += m
  }
  if (isFlip7 || seat.numbers.length >= 7) sum += FLIP7_BONUS
  return sum
}

function cloneGame(game: Flip7Game): Flip7Game {
  return structuredClone ? structuredClone(game) : (JSON.parse(JSON.stringify(game)) as Flip7Game)
}

function emptySeat(id: string): Flip7Seat {
  return {
    id,
    numbers: [],
    mods: [],
    secondChance: false,
    status: 'active',
    totalScore: 0,
    lastRoundScore: 0,
  }
}

function ensureDeck(game: Flip7Game, rand: () => number) {
  if (game.deck.length > 0) return
  game.deck = shuffle(game.discard, rand)
  game.discard = []
}

function drawOne(game: Flip7Game, rand: () => number): Flip7Card {
  ensureDeck(game, rand)
  const card = game.deck.shift()
  if (!card) {
    // emergency rebuild
    game.deck = shuffle(buildFlip7Deck(), rand)
    return game.deck.shift()!
  }
  return card
}

function activeSeats(game: Flip7Game): Flip7Seat[] {
  return game.seats.filter((s) => s.status === 'active')
}

function advanceTurn(game: Flip7Game) {
  const n = game.seats.length
  for (let i = 0; i < n; i++) {
    game.currentSeatIndex = (game.currentSeatIndex + 1) % n
    if (game.seats[game.currentSeatIndex].status === 'active') return
  }
}

function roundShouldEnd(game: Flip7Game): boolean {
  if (game.flip7SeatId) return true
  return activeSeats(game).length === 0
}

function finishRound(game: Flip7Game, events: Flip7Event[]) {
  const scores: Flip7Event extends { type: 'roundScored'; scores: infer S } ? S : never = []
  for (const seat of game.seats) {
    const isFlip7 = game.flip7SeatId === seat.id || seat.numbers.length >= 7
    const roundScore = scoreLine(seat, isFlip7 && seat.status !== 'busted')
    seat.lastRoundScore = roundScore
    seat.totalScore += roundScore
    scores.push({ seatId: seat.id, roundScore, total: seat.totalScore })
  }
  events.push({ type: 'roundScored', scores })

  const reached = game.seats.filter((s) => s.totalScore >= WIN_SCORE)
  if (reached.length > 0) {
    reached.sort((a, b) => b.totalScore - a.totalScore)
    game.status = 'finished'
    game.winnerSeatId = reached[0].id
    events.push({ type: 'won', seatId: reached[0].id })
    return
  }

  // new round
  for (const seat of game.seats) {
    for (const n of seat.numbers) game.discard.push({ id: cid('dn'), kind: 'number', value: n })
    for (const m of seat.mods) game.discard.push({ id: cid('dm'), kind: 'mod', mod: m })
    if (seat.secondChance) game.discard.push({ id: cid('dsc'), kind: 'action', action: 'secondChance' })
    seat.numbers = []
    seat.mods = []
    seat.secondChance = false
    seat.status = 'active'
    seat.lastRoundScore = 0
  }
  game.flip7SeatId = null
  game.flip3Remaining = null
  game.awaiting = null
  game.lastFlip = null
  game.dealLeft = null
  game.dealNext = null
  game.round += 1
  game.dealerIndex = (game.dealerIndex + 1) % game.seats.length
  game.currentSeatIndex = (game.dealerIndex + 1) % game.seats.length
  // opening deal: one card each starting left of dealer
  const rand = mulberry32(`${game.seed}-r${game.round}-deal`)
  dealOpening(game, rand, events)
}

function dealOpening(game: Flip7Game, rand: () => number, events: Flip7Event[]) {
  const n = game.seats.length
  let idx = (game.dealerIndex + 1) % n
  for (let i = 0; i < n; i++) {
    const seat = game.seats[idx]
    if (seat.status !== 'active') {
      idx = (idx + 1) % n
      continue
    }
    applyFlipToSeat(game, seat, drawOne(game, rand), rand, events, true)
    if (game.awaiting || game.flip3Remaining) {
      game.dealLeft = n - i - 1
      game.dealNext = (idx + 1) % n
      return
    }
    if (game.flip7SeatId || roundShouldEnd(game)) {
      finishRound(game, events)
      return
    }
    idx = (idx + 1) % n
  }
  game.currentSeatIndex = (game.dealerIndex + 1) % n
  while (game.seats[game.currentSeatIndex].status !== 'active' && activeSeats(game).length > 0) {
    advanceTurn(game)
  }
}

function resumeAfterTarget(game: Flip7Game, rand: () => number, events: Flip7Event[]) {
  if (game.dealLeft != null && game.dealLeft > 0 && game.dealNext != null) {
    let left = game.dealLeft
    let idx = game.dealNext
    game.dealLeft = null
    game.dealNext = null
    const n = game.seats.length
    while (left > 0) {
      const seat = game.seats[idx]
      if (seat.status === 'active') {
        applyFlipToSeat(game, seat, drawOne(game, rand), rand, events, true)
        left -= 1
        if (game.awaiting || game.flip3Remaining) {
          game.dealLeft = left
          game.dealNext = (idx + 1) % n
          return
        }
        if (game.flip7SeatId || roundShouldEnd(game)) {
          finishRound(game, events)
          return
        }
      } else left -= 1
      idx = (idx + 1) % n
    }
  }
  if (game.flip3Remaining && game.flip3Remaining.left > 0) {
    continueFlip3(game, rand, events)
    return
  }
  if (roundShouldEnd(game)) {
    finishRound(game, events)
    return
  }
  if (game.seats[game.currentSeatIndex].status !== 'active') advanceTurn(game)
}

function continueFlip3(game: Flip7Game, rand: () => number, events: Flip7Event[]) {
  const job = game.flip3Remaining
  if (!job) return
  const seat = game.seats.find((s) => s.id === job.seatId)
  if (!seat || seat.status !== 'active') {
    game.flip3Remaining = null
    resumeAfterTarget(game, rand, events)
    return
  }
  while (job.left > 0 && seat.status === 'active' && !game.awaiting) {
    job.left -= 1
    applyFlipToSeat(game, seat, drawOne(game, rand), rand, events, false)
    if (game.awaiting) {
      game.flip3Remaining = job.left > 0 ? { ...job } : null
      return
    }
  }
  game.flip3Remaining = null
  if (game.flip7SeatId || roundShouldEnd(game)) {
    finishRound(game, events)
    return
  }
  resumeAfterTarget(game, rand, events)
}

function otherActiveTargets(game: Flip7Game, selfId: string): Flip7Seat[] {
  return game.seats.filter((s) => s.id !== selfId && s.status === 'active')
}

function applyFlipToSeat(
  game: Flip7Game,
  seat: Flip7Seat,
  card: Flip7Card,
  _rand: () => number,
  events: Flip7Event[],
  _fromDeal: boolean,
) {
  game.lastFlip = card
  events.push({ type: 'flipped', seatId: seat.id, card })

  if (card.kind === 'number') {
    if (seat.numbers.includes(card.value)) {
      if (seat.secondChance) {
        seat.secondChance = false
        game.discard.push(card)
        game.discard.push({ id: cid('scu'), kind: 'action', action: 'secondChance' })
        events.push({ type: 'secondChanceUsed', seatId: seat.id })
        return
      }
      seat.status = 'busted'
      game.discard.push(card)
      events.push({ type: 'busted', seatId: seat.id })
      return
    }
    seat.numbers.push(card.value)
    if (seat.numbers.length >= 7) {
      game.flip7SeatId = seat.id
      const roundScore = scoreLine({ ...seat, status: 'stayed' }, true)
      events.push({ type: 'flip7', seatId: seat.id, roundScore })
      // force others to stay for scoring — finishRound handles
      for (const s of game.seats) {
        if (s.status === 'active' && s.id !== seat.id) s.status = 'stayed'
      }
      seat.status = 'stayed'
    }
    return
  }

  if (card.kind === 'mod') {
    seat.mods.push(card.mod)
    return
  }

  // action
  if (card.action === 'secondChance') {
    if (!seat.secondChance) {
      seat.secondChance = true
      return
    }
    // must give to another player
    const targets = otherActiveTargets(game, seat.id)
    if (targets.length === 0) {
      game.discard.push(card)
      return
    }
    game.awaiting = { type: 'pickTarget', seatId: seat.id, action: 'giveSecondChance' }
    events.push({ type: 'needTarget', seatId: seat.id, action: 'giveSecondChance' })
    return
  }

  if (card.action === 'freeze' || card.action === 'flip3') {
    const targets = otherActiveTargets(game, seat.id)
    if (targets.length === 0) {
      game.discard.push(card)
      return
    }
    game.awaiting = {
      type: 'pickTarget',
      seatId: seat.id,
      action: card.action === 'freeze' ? 'freeze' : 'flip3',
    }
    events.push({ type: 'needTarget', seatId: seat.id, action: card.action })
    return
  }
}

export function createFlip7Game(opts: { seatCount: number; seed?: string }): Flip7Game {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `flip7-${Date.now()}`
  const rand = mulberry32(seed)
  const game: Flip7Game = {
    id: `flip7-${seed}`,
    seed,
    seats: Array.from({ length: seatCount }, (_, i) => emptySeat(`seat-${i}`)),
    deck: shuffle(buildFlip7Deck(), rand),
    discard: [],
    currentSeatIndex: 1 % seatCount,
    dealerIndex: 0,
    awaiting: null,
    flip3Remaining: null,
    round: 1,
    winnerSeatId: null,
    status: 'playing',
    lastFlip: null,
    flip7SeatId: null,
    dealLeft: null,
    dealNext: null,
  }
  const events: Flip7Event[] = []
  dealOpening(game, mulberry32(seed + '-open'), events)
  return game
}

export function getFlip7State(game: Flip7Game, viewerSeatId: string) {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      numbers: [...s.numbers],
      mods: [...s.mods],
      secondChance: s.secondChance,
      status: s.status,
      totalScore: s.totalScore,
      lastRoundScore: s.lastRoundScore,
      lineScore: scoreLine(s, s.numbers.length >= 7),
    })),
    deckCount: game.deck.length,
    currentSeatIndex: game.currentSeatIndex,
    awaiting: game.awaiting,
    flip3Remaining: game.flip3Remaining,
    round: game.round,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    lastFlip: game.lastFlip,
    flip7SeatId: game.flip7SeatId,
    viewerSeatId,
    winScore: WIN_SCORE,
  }
}

export type Flip7PublicState = ReturnType<typeof getFlip7State>

export function applyFlip7Action(
  game: Flip7Game,
  seatId: string,
  action: Flip7Action,
): Flip7ApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: Flip7Event[] = []
  const rand = mulberry32(`${next.seed}-${next.round}-${next.deck.length}-${action.type}-${seatId}`)

  if (next.awaiting) {
    if (action.type !== 'pickTarget') return { ok: false, error: '先选一个目标' }
    if (next.awaiting.seatId !== seatId) return { ok: false, error: '不是你在选目标' }
    const target = next.seats.find((s) => s.id === action.targetSeatId)
    if (!target || target.id === seatId) return { ok: false, error: '目标无效' }
    if (target.status !== 'active' && next.awaiting.action !== 'giveSecondChance') {
      return { ok: false, error: '对方已出局' }
    }
    const kind = next.awaiting.action
    next.awaiting = null
    if (kind === 'freeze') {
      if (target.status !== 'active') return { ok: false, error: '无法冻结' }
      target.status = 'stayed'
      const rs = scoreLine(target, false)
      events.push({ type: 'frozen', seatId: target.id, bySeatId: seatId })
      events.push({ type: 'stayed', seatId: target.id, roundScore: rs })
      if (roundShouldEnd(next)) {
        finishRound(next, events)
        return { ok: true, game: next, events }
      }
      resumeAfterTarget(next, rand, events)
      return { ok: true, game: next, events }
    }
    if (kind === 'giveSecondChance') {
      if (target.secondChance) {
        // target already has one — discard
        next.discard.push({ id: cid('scd'), kind: 'action', action: 'secondChance' })
      } else {
        target.secondChance = true
      }
      resumeAfterTarget(next, rand, events)
      return { ok: true, game: next, events }
    }
    if (kind === 'flip3') {
      next.flip3Remaining = { seatId: target.id, left: 3 }
      continueFlip3(next, rand, events)
      return { ok: true, game: next, events }
    }
    return { ok: false, error: '未知目标动作' }
  }

  if (next.flip3Remaining) return { ok: false, error: '强制翻牌进行中' }

  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat) return { ok: false, error: '座位不存在' }
  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }
  if (seat.status !== 'active') return { ok: false, error: '你这轮已出局' }

  if (action.type === 'stay') {
    if (seat.numbers.length === 0 && seat.mods.length === 0) {
      return { ok: false, error: '至少有一张牌才能停' }
    }
    seat.status = 'stayed'
    const rs = scoreLine(seat, false)
    events.push({ type: 'stayed', seatId, roundScore: rs })
    events.push({ type: 'turnEnded', seatId })
    if (roundShouldEnd(next)) {
      finishRound(next, events)
      return { ok: true, game: next, events }
    }
    advanceTurn(next)
    return { ok: true, game: next, events }
  }

  if (action.type === 'hit') {
    const card = drawOne(next, rand)
    applyFlipToSeat(next, seat, card, rand, events, false)
    if (next.awaiting) return { ok: true, game: next, events }
    if (next.flip7SeatId || roundShouldEnd(next)) {
      finishRound(next, events)
      return { ok: true, game: next, events }
    }
    events.push({ type: 'turnEnded', seatId })
    if (seat.status === 'active') advanceTurn(next)
    else {
      if (roundShouldEnd(next)) {
        finishRound(next, events)
        return { ok: true, game: next, events }
      }
      advanceTurn(next)
    }
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}
