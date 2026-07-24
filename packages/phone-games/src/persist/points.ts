export type PointsState = {
  total: number
  history: { at: string; delta: number; reason: string }[]
}

const POINTS_KEY = 'phone-games:points:v1'
const TUTORIAL_BONUS_FLAG = 'phone-games:points:tutorial-bonus-v1'
const SETTLED_PREFIX = 'phone-games:points:settled:'

/** Settlement: winner +3, everyone else +1. Feels rewarding without runaway inflation. */
export const POINTS_WIN = 3
export const POINTS_PARTICIPATE = 1
export const POINTS_TUTORIAL_BONUS = 3

function storage(): Storage | null {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

export function getPoints(): PointsState {
  const s = storage()
  if (!s) return { total: 0, history: [] }
  try {
    const raw = s.getItem(POINTS_KEY)
    if (!raw) return { total: 0, history: [] }
    return JSON.parse(raw) as PointsState
  } catch {
    return { total: 0, history: [] }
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
    total: Math.max(0, cur.total + delta),
    history: [{ at: new Date().toISOString(), delta, reason }, ...cur.history].slice(0, 40),
  }
  save(next)
  return next
}

/** One-time +3 after finishing on-table tutorial. */
export function grantTutorialBonus(): PointsState | null {
  const s = storage()
  if (!s) return null
  if (s.getItem(TUTORIAL_BONUS_FLAG) === '1') return null
  s.setItem(TUTORIAL_BONUS_FLAG, '1')
  return addPoints(POINTS_TUTORIAL_BONUS, '完成牌桌教学')
}

export function settleMatchPoints(opts: {
  gameId: string
  gameLabel: string
  winnerSeatId: string | null
  humanSeatId: string
}): PointsState | null {
  const s = storage()
  if (!s) return null
  const flag = SETTLED_PREFIX + opts.gameId
  if (s.getItem(flag) === '1') return null
  s.setItem(flag, '1')

  const won = opts.winnerSeatId === opts.humanSeatId
  if (won) {
    return addPoints(POINTS_WIN, `${opts.gameLabel}获胜`)
  }
  return addPoints(POINTS_PARTICIPATE, `${opts.gameLabel}参与`)
}
