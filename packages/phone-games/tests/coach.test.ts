import { describe, expect, it, beforeEach, vi } from 'vitest'
import {
  applySignalPatch,
  formatStyleSummary,
  styleConfidence,
  emptyProfile,
} from '../src/ai/coach/style'
import { getRulesBrief, getRuleSteps } from '../src/ai/coach/rules'
import { resolveAiAction } from '../src/ai/coach/resolve'
import { observeRadishHuman } from '../src/ai/coach/observe'
import {
  blendAiPlayStyle,
  MAX_MIMIC_WEIGHT,
  personaIntrinsicSignals,
} from '../src/ai/coach/play-style'
import type { CoachGameId } from '../src/ai/coach/types'
import { loadCoachStore, saveCoachStore, getStyleProfile } from '../src/persist/coach-store'
import { chooseRadishAiAction } from '../src/ai/radish-ai'
import { createRadishGame } from '../src/engine/radish'

const ALL: CoachGameId[] = [
  'rummikub',
  'uno',
  'joker',
  'kitten',
  'radish',
  'splendor',
  'monopoly',
  'monopolySpicy',
  'flip7',
  'hotel',
  'carcassonne',
  'machi',
  'wondersDuel',
  'burgundy',
  'detroit',
]

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

describe('styleConfidence', () => {
  it('ramps to 1 over 8 games', () => {
    expect(styleConfidence(0)).toBe(0)
    expect(styleConfidence(4)).toBe(0.5)
    expect(styleConfidence(8)).toBe(1)
    expect(styleConfidence(99)).toBe(1)
  })
})

describe('applySignalPatch', () => {
  it('EMA-updates aggression', () => {
    let p = emptyProfile()
    p = applySignalPatch(p, { aggression: 1 })
    expect(p.signals.aggression).toBeGreaterThan(0.5)
    p = applySignalPatch(p, { aggression: 0 })
    expect(p.signals.aggression).toBeLessThan(1)
  })
})

describe('rules briefs', () => {
  it('every game has steps and a non-empty brief', () => {
    for (const id of ALL) {
      expect(getRuleSteps(id).length).toBeGreaterThanOrEqual(3)
      expect(getRulesBrief(id).length).toBeGreaterThan(10)
    }
  })
})

describe('resolveAiAction', () => {
  it('uses heuristic when no hook', async () => {
    const action = await resolveAiAction({
      gameId: 'radish',
      rulesBrief: 'x',
      styleSummary: 'y',
      persona: { id: 'p', name: 'n' },
      seatId: 's0',
      heuristic: () => ({ type: 'draw' }),
    })
    expect(action).toEqual({ type: 'draw' })
  })

  it('falls back when hook returns null', async () => {
    const action = await resolveAiAction({
      gameId: 'radish',
      rulesBrief: 'x',
      styleSummary: 'y',
      persona: { id: 'p', name: 'n' },
      seatId: 's0',
      heuristic: () => ({ type: 'draw' }),
      onChooseAiAction: async () => null,
    })
    expect(action).toEqual({ type: 'draw' })
  })

  it('falls back on timeout', async () => {
    const action = await resolveAiAction({
      gameId: 'radish',
      rulesBrief: 'x',
      styleSummary: 'y',
      persona: { id: 'p', name: 'n' },
      seatId: 's0',
      heuristic: () => ({ type: 'draw' }),
      timeoutMs: 30,
      onChooseAiAction: () => new Promise(() => {}),
    })
    expect(action).toEqual({ type: 'draw' })
  })

  it('falls back when hook returns illegal action', async () => {
    const action = await resolveAiAction({
      gameId: 'radish',
      rulesBrief: 'x',
      styleSummary: 'y',
      persona: { id: 'p', name: 'n' },
      seatId: 's0',
      heuristic: () => ({ type: 'draw' }),
      isLegal: () => false,
      onChooseAiAction: async () => ({ type: 'play', cardId: 'x' }),
    })
    expect(action).toEqual({ type: 'draw' })
  })
})

describe('observeRadishHuman', () => {
  it('maps draw/play/veto/insert to patches', () => {
    expect(observeRadishHuman({ type: 'draw' })?.risk).toBe(0.7)
    expect(observeRadishHuman({ type: 'play' })?.aggression).toBe(0.55)
    expect(observeRadishHuman({ type: 'veto', use: true })?.vetoRate).toBe(1)
    expect(observeRadishHuman({ type: 'insert', index: 0 })?.risk).toBe(0.8)
    expect(observeRadishHuman({ type: 'insert', index: 5 })?.risk).toBe(0.3)
    expect(observeRadishHuman({ type: 'give' })).toBeNull()
  })
})

describe('chooseRadishAiAction style bias', () => {
  const legal = ['draw', 'play', 'insert', 'veto', 'give', 'pickTarget'] as const

  it('plays skip when peek shows poop on top (rules before style)', () => {
    const game = createRadishGame({ seatCount: 2, seed: 'coach-poop-guard' })
    const seat = game.seats[0]
    seat.hand = [
      { id: 'pk', kind: 'peek' },
      { id: 'sk', kind: 'skip' },
      { id: 'x1', kind: 'reverse' },
      { id: 'x2', kind: 'reverse' },
    ]
    game.peek = [{ id: 'p-top', kind: 'poop' }, { id: 'c1', kind: 'clean' }]
    const action = chooseRadishAiAction(game, seat.id, emptyProfile())
    expect(action).toEqual({ type: 'play', cardId: 'sk' })
  })

  it('without style uses pre-bias aggressiveness (conf=1)', () => {
    const game = createRadishGame({ seatCount: 2, seed: 'coach-no-style' })
    const seat = game.seats[0]
    seat.hand = [
      { id: 'cl', kind: 'clean' },
      { id: 'cmd', kind: 'command' },
      { id: 'f1', kind: 'reverse' },
      { id: 'f2', kind: 'reverse' },
      { id: 'f3', kind: 'reverse' },
    ]
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
    try {
      const action = chooseRadishAiAction(game, seat.id)
      expect(action).toEqual({ type: 'play', cardId: 'cmd' })
    } finally {
      randomSpy.mockRestore()
    }
  })

  it('novice profile returns legal actions only', () => {
    const game = createRadishGame({ seatCount: 3, seed: 'coach-rad-bias' })
    const seatId = game.seats[game.currentSeatIndex].id
    const novice = emptyProfile()

    for (let i = 0; i < 24; i++) {
      const action = chooseRadishAiAction(game, seatId, novice)
      expect(legal).toContain(action.type)
      if (action.type === 'play') {
        const seat = game.seats.find((s) => s.id === seatId)!
        expect(seat.hand.some((c) => c.id === action.cardId)).toBe(true)
      }
    }
  })
})

describe('blendAiPlayStyle', () => {
  it('caps mimic and keeps persona distinct from pure human copy', () => {
    const human = {
      ...emptyProfile(),
      gamesPlayed: 20,
      signals: { aggression: 1, risk: 1, vetoRate: 1, handGreed: 1, targetRich: 1 },
    }
    const personaSelf = emptyProfile()
    const persona = { id: 'npc-quiet', tone: 'gentle' as const, prompt: '容易紧张' }
    const blended = blendAiPlayStyle({ human, personaSelf, persona })
    const intrinsic = personaIntrinsicSignals(persona)
    // Not a full copy of human=1
    expect(blended.signals.aggression!).toBeLessThan(0.95)
    // Pulled toward gentle intrinsic
    expect(blended.signals.aggression!).toBeLessThan(0.7)
    expect(intrinsic.aggression!).toBeLessThan(0.5)
    expect(MAX_MIMIC_WEIGHT).toBe(0.4)
  })

  it('chaos intrinsic is more aggressive than gentle', () => {
    const g = personaIntrinsicSignals({ id: 'a', tone: 'gentle' })
    const c = personaIntrinsicSignals({ id: 'b', tone: 'chaos' })
    expect(c.aggression!).toBeGreaterThan(g.aggression!)
    expect(c.risk!).toBeGreaterThan(g.risk!)
  })
})

