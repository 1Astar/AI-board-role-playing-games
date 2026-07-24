import { describe, expect, it } from 'vitest'
import {
  applyJokerAction,
  createJokerRun,
  evaluateHand,
  scoreHand,
  STARTER_JOKERS,
  type PlayingCard,
} from '../src/engine/joker'

function c(id: string, suit: PlayingCard['suit'], rank: PlayingCard['rank']): PlayingCard {
  return { id, suit, rank }
}

describe('evaluateHand', () => {
  it('detects pair and flush', () => {
    expect(evaluateHand([c('1', 'H', 9), c('2', 'S', 9)]).kind).toBe('pair')
    expect(
      evaluateHand([
        c('a', 'H', 2),
        c('b', 'H', 5),
        c('c', 'H', 9),
        c('d', 'H', 11),
        c('e', 'H', 13),
      ]).kind,
    ).toBe('flush')
  })

  it('detects straight including wheel', () => {
    expect(
      evaluateHand([
        c('1', 'S', 14),
        c('2', 'H', 2),
        c('3', 'D', 3),
        c('4', 'C', 4),
        c('5', 'S', 5),
      ]).kind,
    ).toBe('straight')
  })
})

describe('scoreHand + jokers', () => {
  it('applies joker mult and greedy chips', () => {
    const cards = [c('1', 'H', 10), c('2', 'S', 10)]
    const base = scoreHand(cards, [])
    const withJ = scoreHand(
      cards,
      STARTER_JOKERS.filter((j) => j.id === 'joker' || j.id === 'greedy'),
    )
    expect(withJ.mult).toBe(base.mult + 4)
    expect(withJ.chips).toBe(base.chips + 6)
    expect(withJ.total).toBe(withJ.chips * withJ.mult)
  })
})

describe('createJokerRun / play', () => {
  it('plays a hand and reduces handsLeft', () => {
    const run = createJokerRun({ seed: 'joker-test-1' })
    expect(run.hand.length).toBe(8)
    expect(run.blind.handsLeft).toBe(4)
    expect(run.money).toBe(4)
    const ids = run.hand.slice(0, 2).map((x) => x.id)
    const next = applyJokerAction(run, { type: 'play', cardIds: ids })
    expect(next.ok).toBe(true)
    if (!next.ok) return
    expect(next.run.blind.handsLeft).toBe(3)
    expect(next.run.blind.roundScore).toBeGreaterThan(0)
    expect(next.run.hand.length).toBe(8)
  })
})

describe('shop', () => {
  it('opens shop after clearing a non-final blind and allows buy', () => {
    let run = createJokerRun({ seed: 'shop-1', jokerIds: ['joker'] })
    run = {
      ...run,
      blind: { ...run.blind, target: 1, handsLeft: 4, discardsLeft: 3, roundScore: 0, ante: 1 },
      money: 20,
    }
    const ids = run.hand.slice(0, 1).map((x) => x.id)
    const cleared = applyJokerAction(run, { type: 'play', cardIds: ids })
    expect(cleared.ok).toBe(true)
    if (!cleared.ok) return
    expect(cleared.run.status).toBe('shop')
    expect(cleared.run.shop?.offers.length).toBeGreaterThan(0)
    expect(cleared.run.money).toBeGreaterThan(20)

    const offer = cleared.run.shop!.offers[0]
    const bought = applyJokerAction(cleared.run, { type: 'buyJoker', jokerId: offer.jokerId })
    expect(bought.ok).toBe(true)
    if (!bought.ok) return
    expect(bought.run.jokers.some((j) => j.id === offer.jokerId)).toBe(true)

    const left = applyJokerAction(bought.run, { type: 'leaveShop' })
    expect(left.ok).toBe(true)
    if (!left.ok) return
    expect(left.run.status).toBe('playing')
    expect(left.run.blind.ante).toBe(2)
  })
})
