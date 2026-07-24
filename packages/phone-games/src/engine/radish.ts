/** 萝萝牌 / 萝卜牌 — Exploding-Kittens-like with radish cards (per 玩法攻略). */

export type RadishKind =
  | 'poop' // 粑粑
  | 'clean' // 扫除
  | 'skip' // 跳过
  | 'reverse' // 转向
  | 'shuffle' // 洗牌
  | 'peek' // 看穿
  | 'divine' // 占卜
  | 'command' // 指使
  | 'demand' // 索要
  | 'exchange' // 交换
  | 'veto' // 否决

export type RadishCard = { id: string; kind: RadishKind }

export type RadishSeat = {
  id: string
  hand: RadishCard[]
  alive: boolean
}

export type RadishAwaiting =
  | { type: 'insert'; seatId: string; card: RadishCard }
  | {
      type: 'veto'
      fromSeatId: string
      toSeatId: string
      effect: 'demand' | 'command' | 'exchange'
      /** for command: how many turns to impose if not vetoed */
      turns?: number
    }
  | { type: 'give'; fromSeatId: string; toSeatId: string } // demand: from gives to to
  | { type: 'pickTarget'; seatId: string; effect: 'command' | 'demand' | 'exchange' }

export type RadishGame = {
  id: string
  seed: string
  seats: RadishSeat[]
  deck: RadishCard[]
  discard: RadishCard[]
  currentSeatIndex: number
  direction: 1 | -1
  pendingTurns: number
  awaiting: RadishAwaiting | null
  peek: RadishCard[] | null
  divineIndex: number | null // 0-based from top, or null if none
  /** who last commanded whom — for 指使 rebound */
  lastCommandFrom: string | null
  winnerSeatId: string | null
  status: 'playing' | 'finished'
}

export type RadishAction =
  | { type: 'play'; cardId: string; targetSeatId?: string }
  | { type: 'draw' }
  | { type: 'insert'; index: number }
  | { type: 'veto'; use: boolean }
  | { type: 'give'; cardId: string }
  | { type: 'pickTarget'; targetSeatId: string }

export type RadishEvent =
  | { type: 'played'; seatId: string; kind: RadishKind }
  | { type: 'drew'; seatId: string; kind: RadishKind }
  | { type: 'cleaned'; seatId: string }
  | { type: 'pooped'; seatId: string }
  | { type: 'peeked'; seatId: string; count: number }
  | { type: 'divined'; seatId: string; index: number | null }
  | { type: 'inserted'; seatId: string; index: number }
  | { type: 'vetoed'; seatId: string }
  | { type: 'swapped'; a: string; b: string }
  | { type: 'tookCard'; from: string; to: string }
  | { type: 'commanded'; from: string; to: string; turns: number }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }
  | { type: 'needTarget'; seatId: string; effect: string }
  | { type: 'needVeto'; seatId: string }
  | { type: 'needGive'; seatId: string }

export type RadishApplyResult =
  | { ok: true; game: RadishGame; events: RadishEvent[] }
  | { ok: false; error: string }

export function radishLabel(kind: RadishKind): string {
  return {
    poop: '粑粑',
    clean: '扫除',
    skip: '跳过',
    reverse: '转向',
    shuffle: '洗牌',
    peek: '看穿',
    divine: '占卜',
    command: '指使',
    demand: '索要',
    exchange: '交换',
    veto: '否决',
  }[kind]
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

function cloneGame(g: RadishGame): RadishGame {
  return structuredClone ? structuredClone(g) : (JSON.parse(JSON.stringify(g)) as RadishGame)
}

let cid = 0
function mk(kind: RadishKind): RadishCard {
  cid += 1
  return { id: `r${cid}`, kind }
}

/** Deck counts from 攻略（粑粑/扫除会按人数调整）. */
export function buildRadishPool(): RadishCard[] {
  const cards: RadishCard[] = []
  for (let i = 0; i < 5; i++) cards.push(mk('skip'))
  for (let i = 0; i < 3; i++) cards.push(mk('reverse'))
  for (let i = 0; i < 3; i++) cards.push(mk('shuffle'))
  for (let i = 0; i < 4; i++) cards.push(mk('peek'))
  for (let i = 0; i < 4; i++) cards.push(mk('divine'))
  for (let i = 0; i < 4; i++) cards.push(mk('command'))
  for (let i = 0; i < 3; i++) cards.push(mk('demand'))
  for (let i = 0; i < 3; i++) cards.push(mk('exchange'))
  for (let i = 0; i < 3; i++) cards.push(mk('veto'))
  for (let i = 0; i < 5; i++) cards.push(mk('clean'))
  // poop added at deal time
  return cards
}

function aliveSeats(game: RadishGame): RadishSeat[] {
  return game.seats.filter((s) => s.alive)
}

function nextAliveIndex(game: RadishGame, from: number): number {
  const n = game.seats.length
  let i = from
  for (let k = 0; k < n; k++) {
    i = (i + game.direction + n) % n
    if (game.seats[i].alive) return i
  }
  return from
}

function endTurn(game: RadishGame, seatId: string, events: RadishEvent[]) {
  game.peek = null
  game.divineIndex = null
  if (game.pendingTurns > 1) {
    game.pendingTurns -= 1
    events.push({ type: 'turnEnded', seatId })
    return
  }
  game.pendingTurns = 1
  game.currentSeatIndex = nextAliveIndex(game, game.currentSeatIndex)
  game.lastCommandFrom = null
  events.push({ type: 'turnEnded', seatId })
}

function checkWin(game: RadishGame, events: RadishEvent[]) {
  const alive = aliveSeats(game)
  if (alive.length === 1) {
    game.status = 'finished'
    game.winnerSeatId = alive[0].id
    events.push({ type: 'won', seatId: alive[0].id })
  }
}

function applyEffect(
  game: RadishGame,
  fromId: string,
  effect: 'demand' | 'command' | 'exchange',
  toId: string,
  turns: number,
  events: RadishEvent[],
) {
  if (effect === 'exchange') {
    const a = game.seats.find((s) => s.id === fromId)!
    const b = game.seats.find((s) => s.id === toId)!
    const tmp = a.hand
    a.hand = b.hand
    b.hand = tmp
    events.push({ type: 'swapped', a: fromId, b: toId })
    endTurn(game, fromId, events)
    return
  }
  if (effect === 'demand') {
    game.awaiting = { type: 'give', fromSeatId: toId, toSeatId: fromId }
    events.push({ type: 'needGive', seatId: toId })
    return
  }
  // command
  const toIdx = game.seats.findIndex((s) => s.id === toId)
  game.currentSeatIndex = toIdx
  game.pendingTurns = turns
  game.lastCommandFrom = fromId
  events.push({ type: 'commanded', from: fromId, to: toId, turns })
}

function startTargetedEffect(
  game: RadishGame,
  fromId: string,
  effect: 'demand' | 'command' | 'exchange',
  toId: string,
  events: RadishEvent[],
) {
  let imposed = 2
  if (effect === 'command' && game.lastCommandFrom === toId) imposed = 3

  const target = game.seats.find((s) => s.id === toId)!
  const hasVeto = target.hand.some((c) => c.kind === 'veto')
  if (hasVeto && toId !== fromId) {
    game.awaiting = {
      type: 'veto',
      fromSeatId: fromId,
      toSeatId: toId,
      effect,
      turns: imposed,
    }
    events.push({ type: 'needVeto', seatId: toId })
    return
  }
  applyEffect(game, fromId, effect, toId, imposed, events)
}

export function createRadishGame(opts: { seatCount: number; seed?: string }): RadishGame {
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `radish-${Date.now()}`
  const rand = mulberry32(seed)
  cid = 0
  const pool = shuffle(buildRadishPool(), rand)
  const cleans = pool.filter((c) => c.kind === 'clean')
  const rest = pool.filter((c) => c.kind !== 'clean')

  const seats: RadishSeat[] = Array.from({ length: seatCount }, (_, i) => ({
    id: `seat-${i}`,
    hand: [] as RadishCard[],
    alive: true,
  }))

  // each gets 1 clean + 4 random
  for (let i = 0; i < seatCount; i++) {
    seats[i].hand.push(cleans[i] ?? mk('clean'))
  }
  let leftoverClean = cleans.slice(seatCount)
  let drawPile = shuffle([...rest, ...leftoverClean], rand)
  for (let i = 0; i < seatCount; i++) {
    for (let k = 0; k < 4; k++) {
      const c = drawPile.shift()
      if (c) seats[i].hand.push(c)
    }
  }

  const poopCount = Math.min(3, seatCount - 1)
  const poops = Array.from({ length: poopCount }, () => mk('poop'))
  const deck = shuffle([...drawPile, ...poops], rand)

  return {
    id: `radish-${seed}`,
    seed,
    seats,
    deck,
    discard: [],
    currentSeatIndex: 0,
    direction: 1,
    pendingTurns: 1,
    awaiting: null,
    peek: null,
    divineIndex: null,
    lastCommandFrom: null,
    winnerSeatId: null,
    status: 'playing',
  }
}

export function getRadishState(game: RadishGame, viewerSeatId: string) {
  return {
    id: game.id,
    seats: game.seats.map((s) => ({
      id: s.id,
      alive: s.alive,
      handCount: s.hand.length,
      hand: s.id === viewerSeatId ? s.hand.map((c) => ({ ...c })) : undefined,
    })),
    deckCount: game.deck.length,
    discardTop: game.discard[game.discard.length - 1] ?? null,
    currentSeatIndex: game.currentSeatIndex,
    direction: game.direction,
    pendingTurns: game.pendingTurns,
    awaiting: game.awaiting
      ? {
          type: game.awaiting.type,
          seatId:
            game.awaiting.type === 'insert'
              ? game.awaiting.seatId
              : game.awaiting.type === 'veto'
                ? game.awaiting.toSeatId
                : game.awaiting.type === 'give'
                  ? game.awaiting.fromSeatId
                  : game.awaiting.seatId,
          effect:
            game.awaiting.type === 'veto' || game.awaiting.type === 'pickTarget'
              ? game.awaiting.effect
              : undefined,
          fromSeatId: 'fromSeatId' in game.awaiting ? game.awaiting.fromSeatId : undefined,
          toSeatId: 'toSeatId' in game.awaiting ? game.awaiting.toSeatId : undefined,
        }
      : null,
    peek: game.peek && game.seats[game.currentSeatIndex]?.id === viewerSeatId ? game.peek : null,
    divineIndex:
      game.divineIndex != null && game.seats[game.currentSeatIndex]?.id === viewerSeatId
        ? game.divineIndex
        : null,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

export type RadishPublicState = ReturnType<typeof getRadishState>

export function applyRadishAction(
  game: RadishGame,
  seatId: string,
  action: RadishAction,
): RadishApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: RadishEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat || !seat.alive) return { ok: false, error: '你已出局' }

  // ——— awaiting insert ———
  if (next.awaiting?.type === 'insert') {
    if (next.awaiting.seatId !== seatId) return { ok: false, error: '等别人塞粑粑' }
    if (action.type !== 'insert') return { ok: false, error: '请选择塞回牌堆的位置' }
    const idx = Math.max(0, Math.min(action.index, next.deck.length))
    next.deck.splice(idx, 0, next.awaiting.card)
    next.awaiting = null
    events.push({ type: 'inserted', seatId, index: idx })
    endTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  // ——— awaiting veto ———
  if (next.awaiting?.type === 'veto') {
    if (next.awaiting.toSeatId !== seatId) return { ok: false, error: '轮到对方决定是否否决' }
    if (action.type !== 'veto') return { ok: false, error: '请选择是否否决' }
    const aw = next.awaiting
    if (action.use) {
      const vi = seat.hand.findIndex((c) => c.kind === 'veto')
      if (vi < 0) return { ok: false, error: '没有否决牌' }
      next.discard.push(...seat.hand.splice(vi, 1))
      events.push({ type: 'vetoed', seatId })
      next.awaiting = null
      endTurn(next, aw.fromSeatId, events)
      return { ok: true, game: next, events }
    }
    next.awaiting = null
    applyEffect(next, aw.fromSeatId, aw.effect, aw.toSeatId, aw.turns ?? 2, events)
    return { ok: true, game: next, events }
  }

  // ——— awaiting give ———
  if (next.awaiting?.type === 'give') {
    if (next.awaiting.fromSeatId !== seatId) return { ok: false, error: '等对方交牌' }
    if (action.type !== 'give') return { ok: false, error: '请选一张牌交出' }
    const ci = seat.hand.findIndex((c) => c.id === action.cardId)
    if (ci < 0) return { ok: false, error: '没有这张牌' }
    const giveAw = next.awaiting
    const [card] = seat.hand.splice(ci, 1)
    const receiver = next.seats.find((s) => s.id === giveAw.toSeatId)!
    receiver.hand.push(card)
    events.push({ type: 'tookCard', from: seatId, to: giveAw.toSeatId })
    next.awaiting = null
    endTurn(next, giveAw.toSeatId, events)
    return { ok: true, game: next, events }
  }

  // ——— awaiting pick target ———
  if (next.awaiting?.type === 'pickTarget') {
    if (next.awaiting.seatId !== seatId) return { ok: false, error: '等别人选目标' }
    if (action.type !== 'pickTarget') return { ok: false, error: '请选择目标' }
    const effect = next.awaiting.effect
    next.awaiting = null
    startTargetedEffect(next, seatId, effect, action.targetSeatId, events)
    return { ok: true, game: next, events }
  }

  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }

  if (action.type === 'draw') {
    const card = next.deck.shift()
    if (!card) return { ok: false, error: '牌堆空了' }
    events.push({ type: 'drew', seatId, kind: card.kind })
    if (card.kind === 'poop') {
      const cleanIdx = seat.hand.findIndex((c) => c.kind === 'clean')
      if (cleanIdx >= 0) {
        next.discard.push(...seat.hand.splice(cleanIdx, 1))
        events.push({ type: 'cleaned', seatId })
        next.awaiting = { type: 'insert', seatId, card }
        return { ok: true, game: next, events }
      }
      seat.alive = false
      next.discard.push(card)
      events.push({ type: 'pooped', seatId })
      checkWin(next, events)
      if (next.status === 'playing') {
        next.pendingTurns = 1
        next.currentSeatIndex = nextAliveIndex(next, next.currentSeatIndex)
      }
      return { ok: true, game: next, events }
    }
    seat.hand.push(card)
    endTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'play') {
    const ci = seat.hand.findIndex((c) => c.id === action.cardId)
    if (ci < 0) return { ok: false, error: '没有这张牌' }
    const [card] = seat.hand.splice(ci, 1)
    if (card.kind === 'clean' || card.kind === 'poop' || card.kind === 'veto') {
      seat.hand.splice(ci, 0, card)
      return { ok: false, error: `${radishLabel(card.kind)}不能这样打出` }
    }
    next.discard.push(card)
    events.push({ type: 'played', seatId, kind: card.kind })

    if (card.kind === 'skip') {
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }
    if (card.kind === 'reverse') {
      next.direction = next.direction === 1 ? -1 : 1
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }
    if (card.kind === 'shuffle') {
      next.deck = shuffle(next.deck, mulberry32(`${next.seed}-sh-${next.deck.length}`))
      next.peek = null
      next.divineIndex = null
      return { ok: true, game: next, events }
    }
    if (card.kind === 'peek') {
      next.peek = next.deck.slice(0, 3).map((c) => ({ ...c }))
      events.push({ type: 'peeked', seatId, count: next.peek.length })
      return { ok: true, game: next, events }
    }
    if (card.kind === 'divine') {
      const idx = next.deck.findIndex((c) => c.kind === 'poop')
      next.divineIndex = idx >= 0 ? idx : null
      events.push({ type: 'divined', seatId, index: next.divineIndex })
      return { ok: true, game: next, events }
    }

    // targeted
    const effect = card.kind as 'command' | 'demand' | 'exchange'
    const targets =
      effect === 'command'
        ? next.seats.filter((s) => s.alive)
        : next.seats.filter((s) => s.alive && s.id !== seatId)

    if (action.targetSeatId) {
      if (!targets.some((s) => s.id === action.targetSeatId)) {
        seat.hand.push(card)
        next.discard.pop()
        return { ok: false, error: '目标无效' }
      }
      startTargetedEffect(next, seatId, effect, action.targetSeatId, events)
      return { ok: true, game: next, events }
    }

    if (targets.length === 1) {
      startTargetedEffect(next, seatId, effect, targets[0].id, events)
      return { ok: true, game: next, events }
    }

    next.awaiting = { type: 'pickTarget', seatId, effect }
    events.push({ type: 'needTarget', seatId, effect })
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}
