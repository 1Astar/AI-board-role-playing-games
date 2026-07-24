import { beforeEach, describe, expect, it } from 'vitest'
import {
  begFromPersona,
  computeSettleLines,
  getPoints,
  settleMatchPoints,
  BIG_WIN_MARGIN,
  LAST_PLACE_PENALTY_HAND,
  type SettleSeat,
} from '../src/persist/points'

function memStorage() {
  const mem = new Map<string, string>()
  return {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  } as Storage
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memStorage(),
    configurable: true,
  })
})

function seats(partial: Partial<SettleSeat>[]): SettleSeat[] {
  return partial.map((p, i) => ({
    seatId: p.seatId ?? `s${i}`,
    displayName: p.displayName ?? `P${i}`,
    personaId: p.personaId ?? `persona-${i}`,
    kind: p.kind ?? (i === 0 ? 'human' : 'ai'),
    handCount: p.handCount ?? 0,
    isWinner: p.isWinner ?? false,
  }))
}

describe('computeSettleLines', () => {
  it('applies rank deltas and big-win double', () => {
    const lines = computeSettleLines(
      seats([
        { kind: 'human', isWinner: true, handCount: 0, displayName: '你' },
        { kind: 'ai', handCount: BIG_WIN_MARGIN, displayName: 'NPC', personaId: 'npc' },
      ]),
    )
    expect(lines[0].delta).toBe(12) // 6 * 2
    expect(lines[0].tags).toContain('大胜加倍')
    expect(lines[1].delta).toBe(-1) // 2p loser uses rank-3 slot
  })

  it('applies last-place extra penalty', () => {
    const lines = computeSettleLines(
      seats([
        { kind: 'human', isWinner: true, handCount: 0 },
        { kind: 'ai', handCount: 2, personaId: 'a' },
        { kind: 'ai', handCount: LAST_PLACE_PENALTY_HAND, personaId: 'b', displayName: '垫底' },
      ]),
    )
    const last = lines[lines.length - 1]
    expect(last.delta).toBe(-1 - 2) // 3rd place base −1 + 垫底倒扣
    expect(last.tags).toContain('垫底倒扣')
  })
})

describe('settleMatchPoints + begFromPersona', () => {
  it('credits human total and persona pockets; allows negative then beg', () => {
    const first = settleMatchPoints({
      gameId: 'g1',
      gameLabel: 'UNO',
      seats: seats([
        { kind: 'human', isWinner: false, handCount: LAST_PLACE_PENALTY_HAND, displayName: '你' },
        { kind: 'ai', isWinner: true, handCount: 0, personaId: 'rich', displayName: '有钱人设' },
      ]),
    })
    expect(first).not.toBeNull()
    // 2p: winner +6 (or +12 if margin), loser -1 or with penalty
    expect(getPoints().total).toBeLessThan(0)

    // Give the persona a fat pocket via another settle where they win big
    settleMatchPoints({
      gameId: 'g2',
      gameLabel: 'UNO',
      seats: seats([
        { kind: 'ai', isWinner: true, handCount: 0, personaId: 'rich', displayName: '有钱人设' },
        {
          kind: 'human',
          isWinner: false,
          handCount: BIG_WIN_MARGIN,
          displayName: '你',
        },
      ]),
    })

    const beforeBeg = getPoints()
    expect(beforeBeg.personaPockets.rich).toBeGreaterThan(0)
    expect(beforeBeg.total).toBeLessThan(0)

    const beg = begFromPersona({ personaId: 'rich', personaName: '有钱人设' })
    expect(beg.ok).toBe(true)
    if (!beg.ok) return
    expect(beg.transferred).toBeGreaterThan(0)
    expect(getPoints().total).toBeGreaterThanOrEqual(beforeBeg.total)
    expect(getPoints().personaPockets.rich).toBe(beforeBeg.personaPockets.rich - beg.transferred)
  })

  it('settles only once per gameId', () => {
    const seats2 = seats([
      { kind: 'human', isWinner: true, handCount: 0 },
      { kind: 'ai', handCount: 1, personaId: 'x' },
    ])
    expect(settleMatchPoints({ gameId: 'once', gameLabel: '拉密', seats: seats2 })).not.toBeNull()
    expect(settleMatchPoints({ gameId: 'once', gameLabel: '拉密', seats: seats2 })).toBeNull()
  })
})
