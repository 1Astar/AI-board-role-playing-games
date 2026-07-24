export type PointsHistoryItem = {
  at: string
  delta: number
  reason: string
}

export type PointsState = {
  /** Human total — may go negative (then can beg personas). */
  total: number
  history: PointsHistoryItem[]
  /** AI persona wallets (personaId → points earned at the table). */
  personaPockets: Record<string, number>
}

export type SettleSeat = {
  seatId: string
  displayName: string
  personaId: string
  kind: 'human' | 'ai'
  handCount: number
  isWinner: boolean
}

export type SettleLine = {
  seatId: string
  displayName: string
  kind: 'human' | 'ai'
  personaId: string
  rank: number
  baseDelta: number
  delta: number
  tags: string[]
}

export type SettleResult = {
  state: PointsState
  lines: SettleLine[]
  humanDelta: number
  gameLabel: string
}

const POINTS_KEY = 'phone-games:points:v1'
const TUTORIAL_BONUS_FLAG = 'phone-games:points:tutorial-bonus-v1'
const SETTLED_PREFIX = 'phone-games:points:settled:'

/** Rank → base delta for seats 1..4 (名次加减). */
export const RANK_DELTAS = [6, 2, -1, -3] as const

/** Legacy aliases (1st / non-1st rough feel). Prefer RANK_DELTAS. */
export const POINTS_WIN = RANK_DELTAS[0]
export const POINTS_PARTICIPATE = RANK_DELTAS[1]
export const POINTS_TUTORIAL_BONUS = 3

/** Runner-up leftover at/above this → winner score ×2（大胜加倍）. */
export const BIG_WIN_MARGIN = 5

/** Last place leftover at/above this → extra −2（垫底倒扣）. */
export const LAST_PLACE_EXTRA_PENALTY = 2
export const LAST_PLACE_PENALTY_HAND = 8

function storage(): Storage | null {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

function emptyState(): PointsState {
  return { total: 0, history: [], personaPockets: {} }
}

export function getPoints(): PointsState {
  const s = storage()
  if (!s) return emptyState()
  try {
    const raw = s.getItem(POINTS_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<PointsState>
    return {
      total: typeof parsed.total === 'number' ? parsed.total : 0,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      personaPockets:
        parsed.personaPockets && typeof parsed.personaPockets === 'object'
          ? { ...parsed.personaPockets }
          : {},
    }
  } catch {
    return emptyState()
  }
}

function save(state: PointsState) {
  const s = storage()
  if (!s) return
  s.setItem(POINTS_KEY, JSON.stringify(state))
}

export function addPoints(delta: number, reason: string): PointsState {
  const cur = getPoints()
  const next: PointsState = {
    total: cur.total + delta,
    history: [{ at: new Date().toISOString(), delta, reason }, ...cur.history].slice(0, 40),
    personaPockets: { ...cur.personaPockets },
  }
  save(next)
  return next
}

function addPersonaPocket(state: PointsState, personaId: string, delta: number): PointsState {
  if (!personaId || delta === 0) return state
  const cur = state.personaPockets[personaId] ?? 0
  return {
    ...state,
    personaPockets: {
      ...state.personaPockets,
      [personaId]: cur + delta,
    },
  }
}

/** One-time +3 after finishing on-table tutorial. */
export function grantTutorialBonus(): PointsState | null {
  const s = storage()
  if (!s) return null
  if (s.getItem(TUTORIAL_BONUS_FLAG) === '1') return null
  s.setItem(TUTORIAL_BONUS_FLAG, '1')
  const state = addPoints(POINTS_TUTORIAL_BONUS, '完成牌桌教学')
  try {
    tutorialBonusHook?.(POINTS_TUTORIAL_BONUS)
  } catch {
    /* ignore */
  }
  return state
}

let tutorialBonusHook: ((delta: number) => void) | null = null

export function setTutorialBonusHook(hook: ((delta: number) => void) | null) {
  tutorialBonusHook = hook
}

/** Sort seats into ranks: winner first, then fewer leftover cards = better. */
export function rankSettleSeats(seats: SettleSeat[]): SettleSeat[] {
  const winner = seats.find((s) => s.isWinner)
  const rest = seats
    .filter((s) => !s.isWinner)
    .sort((a, b) => a.handCount - b.handCount || a.seatId.localeCompare(b.seatId))
  return winner ? [winner, ...rest] : [...rest]
}

export function computeSettleLines(seats: SettleSeat[]): SettleLine[] {
  const ranked = rankSettleSeats(seats)
  const n = ranked.length
  const runnerUpHand = ranked[1]?.handCount ?? 0
  const bigWin = Boolean(ranked[0]?.isWinner && runnerUpHand >= BIG_WIN_MARGIN)

  return ranked.map((seat, i) => {
    const rank = i + 1
    let baseDelta = RANK_DELTAS[Math.min(i, RANK_DELTAS.length - 1)] ?? 0
    // For 2p: ranks map to +6 / -1 (skip the soft +2) so losses sting a bit.
    if (n === 2 && i === 1) baseDelta = RANK_DELTAS[2]
    const tags: string[] = [`第${rank}名`]
    let delta = baseDelta

    if (i === 0 && bigWin && delta > 0) {
      delta *= 2
      tags.push('大胜加倍')
    }
    if (i === n - 1 && n >= 2 && seat.handCount >= LAST_PLACE_PENALTY_HAND) {
      delta -= LAST_PLACE_EXTRA_PENALTY
      tags.push('垫底倒扣')
    }
    if (delta < 0) tags.push('倒扣')
    else if (delta > 0) tags.push('加分')

    return {
      seatId: seat.seatId,
      displayName: seat.displayName,
      kind: seat.kind,
      personaId: seat.personaId,
      rank,
      baseDelta,
      delta,
      tags,
    }
  })
}

/**
 * Rank-based settlement with double / last-place penalty.
 * Human delta hits `total` (can go negative); AI deltas hit persona pockets.
 */
export function settleMatchPoints(opts: {
  gameId: string
  gameLabel: string
  seats: SettleSeat[]
}): SettleResult | null {
  const s = storage()
  if (!s) return null
  const flag = SETTLED_PREFIX + opts.gameId
  if (s.getItem(flag) === '1') return null
  s.setItem(flag, '1')

  const lines = computeSettleLines(opts.seats)
  let state = getPoints()
  let humanDelta = 0

  for (const line of lines) {
    const reason = `${opts.gameLabel}·${line.tags.join('·')}（${line.displayName}）`
    if (line.kind === 'human') {
      humanDelta += line.delta
      state = {
        total: state.total + line.delta,
        history: [{ at: new Date().toISOString(), delta: line.delta, reason }, ...state.history].slice(
          0,
          40,
        ),
        personaPockets: { ...state.personaPockets },
      }
    } else {
      state = addPersonaPocket(state, line.personaId, line.delta)
      state = {
        ...state,
        history: [
          {
            at: new Date().toISOString(),
            delta: line.delta,
            reason: `${reason} → 人设口袋`,
          },
          ...state.history,
        ].slice(0, 40),
      }
    }
  }

  save(state)
  const result: SettleResult = { state, lines, humanDelta, gameLabel: opts.gameLabel }
  try {
    settleHook?.(result, { gameId: opts.gameId })
  } catch {
    /* host hook must not break table points */
  }
  return result
}

type SettleHook = (
  result: SettleResult,
  meta: { gameId: string },
) => void

let settleHook: SettleHook | null = null

/** Host apps register to mirror humanDelta into their own currency (e.g. hearts). */
export function setSettleMatchPointsHook(hook: SettleHook | null) {
  settleHook = hook
}

export type BegResult =
  | { ok: true; state: PointsState; transferred: number; line: string }
  | { ok: false; error: string }

/**
 * When human total is negative, beg a persona to transfer from their pocket.
 * Transfers min(ask, pocket, |debt|).
 */
export function begFromPersona(opts: {
  personaId: string
  personaName: string
  amount?: number
}): BegResult {
  const state = getPoints()
  if (state.total >= 0) return { ok: false, error: '你现在不欠分，不用讨要' }
  const pocket = state.personaPockets[opts.personaId] ?? 0
  if (pocket <= 0) return { ok: false, error: `${opts.personaName} 口袋是空的` }

  const debt = Math.abs(state.total)
  const want = opts.amount ?? debt
  const transferred = Math.max(0, Math.min(want, pocket, debt))
  if (transferred <= 0) return { ok: false, error: '没法转移' }

  const next: PointsState = {
    total: state.total + transferred,
    personaPockets: {
      ...state.personaPockets,
      [opts.personaId]: pocket - transferred,
    },
    history: [
      {
        at: new Date().toISOString(),
        delta: transferred,
        reason: `向${opts.personaName}讨要 +${transferred}`,
      },
      ...state.history,
    ].slice(0, 40),
  }
  save(next)
  return {
    ok: true,
    state: next,
    transferred,
    line: `${opts.personaName} 转给你 ${transferred} 分`,
  }
}

export function listPersonaPockets(): { personaId: string; points: number }[] {
  const pockets = getPoints().personaPockets
  return Object.entries(pockets)
    .map(([personaId, points]) => ({ personaId, points }))
    .filter((x) => x.points !== 0)
    .sort((a, b) => b.points - a.points)
}
