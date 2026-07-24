/** 大富翁 — 20 格环板，正常 / 涩涩双内容包。灵感来自 spicy-monopoly 节奏。 */

import {
  CARD_DEFS,
  flavorNote,
  pickTask,
  pickTruth,
  type CardEffect,
  type Flavor,
  type MonopolyMode,
} from './monopoly-content'

export type { MonopolyMode, Flavor }

export type TileKind = 'start' | 'task' | 'truth' | 'chance' | 'shop' | 'jail' | 'mystery'

const SPECIAL: Record<number, TileKind> = {
  0: 'start',
  4: 'truth',
  5: 'chance',
  8: 'mystery',
  10: 'jail',
  12: 'shop',
  14: 'truth',
  15: 'chance',
  17: 'mystery',
  19: 'shop',
}

export const BOARD: TileKind[] = Array.from({ length: 20 }, (_, i) => SPECIAL[i] ?? 'task')
export const TILE_LABEL: Record<TileKind, string> = {
  start: '起点',
  task: '任务',
  truth: '真心话',
  chance: '抽卡',
  shop: '商店',
  jail: '监狱',
  mystery: '未知',
}

export const ROUNDS_PER_PLAYER = 12
export const SHOP_COST = 3
export const MAX_HAND = 3
export const START_COINS = 5
export const RENT = 2
export const DUEL_STAKE = 3

export type HandCard = { uid: string; effect: CardEffect; name: string; desc: string }

export type MonopolySeat = {
  id: string
  pos: number
  coins: number
  rollsLeft: number
  jailTurns: number
  hand: HandCard[]
  jailFree: number
  extraRoll: boolean
}

export type PendingPrompt =
  | {
      kind: 'task' | 'truth'
      seatId: string
      text: string
      coins: number
      intensity: number
      claimTile: boolean
      tileIndex: number
      serve?: boolean
    }
  | { kind: 'rent'; seatId: string; ownerId: string; amount: number }
  | { kind: 'shop'; seatId: string }
  | { kind: 'duel'; seatId: string; otherId: string }

export type MonopolyGame = {
  id: string
  seed: string
  mode: MonopolyMode
  flavor: Flavor
  seats: MonopolySeat[]
  /** tile index → owner seat id */
  owners: (string | null)[]
  currentSeatIndex: number
  pending: PendingPrompt | null
  usedTaskIds: string[]
  usedTruthIds: string[]
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  turn: number
  flavorBlurb: string
  lastDice: number | null
}

export type MonopolyAction =
  | { type: 'roll' }
  | { type: 'resolve'; choice: 'done' | 'skip' | 'pay' | 'serve' | 'buy' | 'pass' | 'win_duel' | 'lose_duel' }
  | { type: 'playCard'; cardUid: string }
  | { type: 'stop404' }

export type MonopolyEvent =
  | { type: 'rolled'; seatId: string; dice: number; tile: TileKind; pos: number }
  | { type: 'prompt'; seatId: string; text: string }
  | { type: 'coins'; seatId: string; delta: number; reason: string }
  | { type: 'claimed'; seatId: string; tile: number }
  | { type: 'card'; seatId: string; name: string }
  | { type: 'playedCard'; seatId: string; name: string }
  | { type: 'jailed'; seatId: string }
  | { type: 'stopped'; seatId: string }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }

export type MonopolyApplyResult =
  | { ok: true; game: MonopolyGame; events: MonopolyEvent[] }
  | { ok: false; error: string }

export type MonopolyPublicState = {
  id: string
  mode: MonopolyMode
  flavor: Flavor
  flavorBlurb: string
  board: TileKind[]
  owners: (string | null)[]
  seats: Array<{
    id: string
    pos: number
    coins: number
    rollsLeft: number
    jailTurns: number
    hand: HandCard[]
    ownedCount: number
  }>
  currentSeatIndex: number
  pending: PendingPrompt | null
  lastDice: number | null
  winnerSeatId: string | null
  status: MonopolyGame['status']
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

let cardSeq = 0
function drawCard(rand: () => number): HandCard {
  const def = CARD_DEFS[Math.floor(rand() * CARD_DEFS.length)]
  cardSeq += 1
  return { uid: `c-${cardSeq}-${Math.floor(rand() * 1e6)}`, effect: def.effect, name: def.name, desc: def.desc }
}

function emptySeat(id: string): MonopolySeat {
  return {
    id,
    pos: 0,
    coins: START_COINS,
    rollsLeft: ROUNDS_PER_PLAYER,
    jailTurns: 0,
    hand: [],
    jailFree: 0,
    extraRoll: false,
  }
}

function cloneGame(game: MonopolyGame): MonopolyGame {
  return structuredClone ? structuredClone(game) : (JSON.parse(JSON.stringify(game)) as MonopolyGame)
}

function opponent(game: MonopolyGame, seatId: string): MonopolySeat {
  return game.seats.find((s) => s.id !== seatId) ?? game.seats[0]
}

function addCoins(game: MonopolyGame, seatId: string, delta: number, reason: string, events: MonopolyEvent[]) {
  const seat = game.seats.find((s) => s.id === seatId)!
  seat.coins = Math.max(0, seat.coins + delta)
  events.push({ type: 'coins', seatId, delta, reason })
}

function giveCard(game: MonopolyGame, seat: MonopolySeat, rand: () => number, events: MonopolyEvent[]) {
  const card = drawCard(rand)
  if (seat.hand.length >= MAX_HAND) {
    seat.hand.shift()
  }
  seat.hand.push(card)
  events.push({ type: 'card', seatId: seat.id, name: card.name })
}

function sendJail(game: MonopolyGame, seat: MonopolySeat, events: MonopolyEvent[]) {
  if (seat.jailFree > 0) {
    seat.jailFree -= 1
    events.push({ type: 'prompt', seatId: seat.id, text: '出狱卡生效，潇洒走过监狱。' })
    return
  }
  const jailIdx = BOARD.findIndex((t) => t === 'jail')
  seat.pos = jailIdx >= 0 ? jailIdx : 10
  seat.jailTurns = 1
  events.push({ type: 'jailed', seatId: seat.id })
}

function checkEnd(game: MonopolyGame, events: MonopolyEvent[]) {
  if (game.seats.every((s) => s.rollsLeft <= 0) && !game.pending) {
    game.status = 'finished'
    const sorted = [...game.seats].sort((a, b) => b.coins - a.coins)
    game.winnerSeatId = sorted[0].id
    events.push({ type: 'won', seatId: sorted[0].id })
  }
}

function endTurn(game: MonopolyGame, seatId: string, events: MonopolyEvent[]) {
  game.pending = null
  const seat = game.seats.find((s) => s.id === seatId)!
  if (seat.extraRoll) {
    seat.extraRoll = false
    events.push({ type: 'turnEnded', seatId })
    checkEnd(game, events)
    return
  }
  game.currentSeatIndex = (game.currentSeatIndex + 1) % game.seats.length
  game.turn += 1
  events.push({ type: 'turnEnded', seatId })
  checkEnd(game, events)
}

function landOn(
  game: MonopolyGame,
  seat: MonopolySeat,
  rand: () => number,
  events: MonopolyEvent[],
) {
  const kind = BOARD[seat.pos]
  const opp = opponent(game, seat.id)

  if (kind === 'start') {
    addCoins(game, seat.id, 1, '经过起点', events)
    endTurn(game, seat.id, events)
    return
  }

  if (kind === 'jail') {
    sendJail(game, seat, events)
    if (seat.jailTurns > 0) {
      const text =
        game.mode === 'spicy'
          ? '🔒 进监狱：被关 1 轮，任对方口头差遣（可跳过）。'
          : '🔒 进监狱：休息 1 轮，下回合不能掷骰。'
      events.push({ type: 'prompt', seatId: seat.id, text })
    }
    endTurn(game, seat.id, events)
    return
  }

  if (kind === 'shop') {
    game.pending = { kind: 'shop', seatId: seat.id }
    events.push({ type: 'prompt', seatId: seat.id, text: `商店：花 ${SHOP_COST} 币摸一张功能卡？` })
    return
  }

  if (kind === 'chance') {
    giveCard(game, seat, rand, events)
    endTurn(game, seat.id, events)
    return
  }

  if (kind === 'mystery') {
    if (rand() < 0.4) {
      const roll = rand()
      if (roll < 0.33) addCoins(game, seat.id, 3, '发财', events)
      else if (roll < 0.66) addCoins(game, seat.id, 2, '捡钱', events)
      else giveCard(game, seat, rand, events)
      endTurn(game, seat.id, events)
    } else {
      const roll = rand()
      if (roll < 0.34) {
        const n = Math.min(3, seat.coins)
        seat.coins -= n
        opp.coins += n
        events.push({ type: 'coins', seatId: seat.id, delta: -n, reason: '罚款' })
        endTurn(game, seat.id, events)
      } else if (roll < 0.5) {
        sendJail(game, seat, events)
        endTurn(game, seat.id, events)
      } else if (roll < 0.75) {
        seat.pos = (seat.pos + 15) % 20
        events.push({ type: 'prompt', seatId: seat.id, text: '未知格：倒退 5 格。' })
        endTurn(game, seat.id, events)
      } else {
        const used = new Set(game.usedTaskIds)
        const task = pickTask(game.mode, game.flavor, rand, used)
        game.usedTaskIds.push(task.id)
        game.pending = {
          kind: 'task',
          seatId: seat.id,
          text: `超级：${task.text}`,
          coins: task.coins + 2,
          intensity: task.intensity,
          claimTile: false,
          tileIndex: seat.pos,
        }
        events.push({ type: 'prompt', seatId: seat.id, text: game.pending.text })
      }
    }
    return
  }

  if (kind === 'truth') {
    const used = new Set(game.usedTruthIds)
    const truth = pickTruth(game.mode, game.flavor, rand, used)
    game.usedTruthIds.push(truth.id)
    game.pending = {
      kind: 'truth',
      seatId: seat.id,
      text: truth.text,
      coins: truth.coins,
      intensity: truth.intensity,
      claimTile: false,
      tileIndex: seat.pos,
    }
    events.push({ type: 'prompt', seatId: seat.id, text: `真心话：${truth.text}` })
    return
  }

  // task tile
  const ownerId = game.owners[seat.pos]
  if (ownerId && ownerId !== seat.id) {
    game.pending = { kind: 'rent', seatId: seat.id, ownerId, amount: RENT }
    events.push({
      type: 'prompt',
      seatId: seat.id,
      text:
        game.mode === 'spicy'
          ? `对方地盘：交 ${RENT} 币过路费，或「听差遣」用身体抵（选听差遣会发一道任务）。`
          : `对方地盘：交 ${RENT} 币过路费，或认栽听对方一句差遣（口头）。`,
    })
    return
  }

  const used = new Set(game.usedTaskIds)
  const task = pickTask(game.mode, game.flavor, rand, used)
  game.usedTaskIds.push(task.id)
  game.pending = {
    kind: 'task',
    seatId: seat.id,
    text: task.text,
    coins: task.coins,
    intensity: task.intensity,
    claimTile: !ownerId,
    tileIndex: seat.pos,
  }
  events.push({ type: 'prompt', seatId: seat.id, text: `任务：${task.text}` })
}

export function createMonopolyGame(opts: {
  seatCount?: number
  seed?: string
  mode?: MonopolyMode
  flavor?: Flavor
}): MonopolyGame {
  const seatCount = Math.min(2, Math.max(2, opts.seatCount ?? 2))
  const seed = opts.seed ?? `mono-${Date.now()}`
  const mode = opts.mode ?? 'normal'
  const flavor = opts.flavor ?? 'medium'
  return {
    id: `monopoly-${seed}`,
    seed,
    mode,
    flavor,
    seats: Array.from({ length: seatCount }, (_, i) => emptySeat(`seat-${i}`)),
    owners: Array.from({ length: 20 }, () => null),
    currentSeatIndex: 0,
    pending: null,
    usedTaskIds: [],
    usedTruthIds: [],
    winnerSeatId: null,
    status: 'playing',
    turn: 0,
    flavorBlurb: flavorNote(mode, flavor),
    lastDice: null,
  }
}

export function getMonopolyState(game: MonopolyGame, viewerSeatId: string): MonopolyPublicState {
  return {
    id: game.id,
    mode: game.mode,
    flavor: game.flavor,
    flavorBlurb: game.flavorBlurb,
    board: [...BOARD],
    owners: [...game.owners],
    seats: game.seats.map((s) => ({
      id: s.id,
      pos: s.pos,
      coins: s.coins,
      rollsLeft: s.rollsLeft,
      jailTurns: s.jailTurns,
      hand: s.hand.map((c) => ({ ...c })),
      ownedCount: game.owners.filter((o) => o === s.id).length,
    })),
    currentSeatIndex: game.currentSeatIndex,
    pending: game.pending ? { ...game.pending } : null,
    lastDice: game.lastDice,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

function applyCardEffect(
  game: MonopolyGame,
  seat: MonopolySeat,
  effect: CardEffect,
  rand: () => number,
  events: MonopolyEvent[],
) {
  const opp = opponent(game, seat.id)
  if (effect === 'push_back') {
    opp.pos = (opp.pos + 17) % 20
    events.push({ type: 'prompt', seatId: opp.id, text: '被回退 3 格。' })
  } else if (effect === 'send_jail') {
    sendJail(game, opp, events)
  } else if (effect === 'jail_free') {
    seat.jailFree += 1
  } else if (effect === 'double_roll') {
    seat.extraRoll = true
  } else if (effect === 'steal') {
    const n = Math.min(3, opp.coins)
    opp.coins -= n
    seat.coins += n
    events.push({ type: 'coins', seatId: seat.id, delta: n, reason: '抢劫' })
  } else if (effect === 'gamble') {
    const win = rand() < 0.5
    const n = 3
    if (win) {
      const take = Math.min(n, opp.coins)
      opp.coins -= take
      seat.coins += take
      events.push({ type: 'coins', seatId: seat.id, delta: take, reason: '赌赢' })
    } else {
      const give = Math.min(n, seat.coins)
      seat.coins -= give
      opp.coins += give
      events.push({ type: 'coins', seatId: seat.id, delta: -give, reason: '赌输' })
    }
  } else if (effect === 'collect_rent') {
    const count = game.owners.filter((o) => o === seat.id).length
    const n = Math.min(count, opp.coins)
    opp.coins -= n
    seat.coins += n
    events.push({ type: 'coins', seatId: seat.id, delta: n, reason: `收租×${count}` })
  } else if (effect === 'extort') {
    const n = Math.min(2, opp.coins)
    opp.coins -= n
    seat.coins += n
    events.push({ type: 'coins', seatId: seat.id, delta: n, reason: '敲诈' })
  }
}

export function applyMonopolyAction(
  game: MonopolyGame,
  seatId: string,
  action: MonopolyAction,
): MonopolyApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: MonopolyEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat) return { ok: false, error: '座位不存在' }
  const rand = mulberry32(`${next.seed}-${next.turn}-${seatId}-${action.type}`)

  if (action.type === 'stop404') {
    next.status = 'finished'
    next.winnerSeatId = opponent(next, seatId).id
    events.push({ type: 'stopped', seatId })
    events.push({ type: 'won', seatId: next.winnerSeatId })
    return { ok: true, game: next, events }
  }

  if (action.type === 'playCard') {
    if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }
    if (next.pending) return { ok: false, error: '先处理当前事件' }
    const idx = seat.hand.findIndex((c) => c.uid === action.cardUid)
    if (idx < 0) return { ok: false, error: '没有这张卡' }
    const [card] = seat.hand.splice(idx, 1)
    events.push({ type: 'playedCard', seatId, name: card.name })
    applyCardEffect(next, seat, card.effect, rand, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'resolve') {
    const p = next.pending
    if (!p || p.seatId !== seatId) return { ok: false, error: '没有待处理事件' }

    if (p.kind === 'shop') {
      if (action.choice === 'buy') {
        if (seat.coins < SHOP_COST) return { ok: false, error: '币不够' }
        seat.coins -= SHOP_COST
        events.push({ type: 'coins', seatId, delta: -SHOP_COST, reason: '买卡' })
        giveCard(next, seat, rand, events)
      }
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }

    if (p.kind === 'rent') {
      const owner = next.seats.find((s) => s.id === p.ownerId)!
      if (action.choice === 'pay') {
        const n = Math.min(p.amount, seat.coins)
        seat.coins -= n
        owner.coins += n
        events.push({ type: 'coins', seatId, delta: -n, reason: '过路费' })
        endTurn(next, seatId, events)
        return { ok: true, game: next, events }
      }
      if (action.choice === 'serve') {
        const used = new Set(next.usedTaskIds)
        const task = pickTask(next.mode, next.flavor, rand, used)
        next.usedTaskIds.push(task.id)
        next.pending = {
          kind: 'task',
          seatId,
          text: `差遣：${task.text}`,
          coins: 0,
          intensity: task.intensity,
          claimTile: false,
          tileIndex: seat.pos,
          serve: true,
        }
        events.push({ type: 'prompt', seatId, text: next.pending.text })
        return { ok: true, game: next, events }
      }
      return { ok: false, error: '选 交费 或 听差遣' }
    }

    if (p.kind === 'duel') {
      const other = next.seats.find((s) => s.id === p.otherId)!
      const winner = action.choice === 'win_duel' ? seat : other
      const loser = winner.id === seat.id ? other : seat
      const n = Math.min(DUEL_STAKE, loser.coins)
      loser.coins -= n
      winner.coins += n
      events.push({ type: 'coins', seatId: winner.id, delta: n, reason: '对决获胜' })
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }

    if (p.kind === 'task' || p.kind === 'truth') {
      if (action.choice === 'skip') {
        endTurn(next, seatId, events)
        return { ok: true, game: next, events }
      }
      if (action.choice !== 'done') return { ok: false, error: '请完成或跳过' }
      if (p.coins > 0) addCoins(next, seatId, p.coins, p.kind === 'truth' ? '真心话' : '任务', events)
      if (p.claimTile) {
        next.owners[p.tileIndex] = seatId
        events.push({ type: 'claimed', seatId, tile: p.tileIndex })
      }
      // same-tile duel check after claim resolve — check positions
      const opp = opponent(next, seatId)
      if (opp.pos === seat.pos && BOARD[seat.pos] !== 'start' && BOARD[seat.pos] !== 'jail') {
        next.pending = { kind: 'duel', seatId, otherId: opp.id }
        events.push({
          type: 'prompt',
          seatId,
          text:
            next.mode === 'spicy'
              ? '⚔️ 同格对决：比谁先破功。你赢选「我对决赢了」，否则选输。'
              : '⚔️ 同格对决：剪刀石头布或比反应。选你赢还是输。',
        })
        return { ok: true, game: next, events }
      }
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }

    return { ok: false, error: '未知待办' }
  }

  if (action.type === 'roll') {
    if (next.pending) return { ok: false, error: '先处理当前事件' }
    if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }
    if (seat.rollsLeft <= 0 && !seat.extraRoll) return { ok: false, error: '你的掷骰次数用完了' }

    if (seat.jailTurns > 0) {
      seat.jailTurns -= 1
      if (!seat.extraRoll) seat.rollsLeft = Math.max(0, seat.rollsLeft - 1)
      events.push({ type: 'prompt', seatId, text: '监狱回合：本轮跳过移动。' })
      endTurn(next, seatId, events)
      return { ok: true, game: next, events }
    }

    const dice = 1 + Math.floor(rand() * 6)
    next.lastDice = dice
    if (!seat.extraRoll) seat.rollsLeft = Math.max(0, seat.rollsLeft - 1)
    seat.pos = (seat.pos + dice) % 20
    const kind = BOARD[seat.pos]
    events.push({ type: 'rolled', seatId, dice, tile: kind, pos: seat.pos })

    // duel if land on opponent before resolving tile? spicy does after land
    landOn(next, seat, rand, events)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}

/** Fix messy mystery fine path — clean helper used only if we simplify mystery. */
export function tileEmoji(kind: TileKind): string {
  return (
    {
      start: '🏁',
      task: '🎯',
      truth: '💬',
      shop: '🛒',
      jail: '🔒',
      chance: '🎴',
      mystery: '❓',
    } as const
  )[kind]
}
