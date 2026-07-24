import { describe, expect, it } from 'vitest'
import {
  createUnoGame,
  applyUnoAction,
  getUnoState,
  canPlayOn,
  createUnoDeck,
} from '../src/engine/uno'

describe('uno deck', () => {
  it('has 108 cards', () => {
    expect(createUnoDeck('s')).toHaveLength(108)
  })
})

describe('canPlayOn', () => {
  it('allows same color or same value', () => {
    const top = { id: '1', kind: 'number' as const, color: 'red' as const, value: 5 }
    expect(canPlayOn(top, { id: '2', kind: 'number', color: 'red', value: 9 })).toBe(true)
    expect(canPlayOn(top, { id: '3', kind: 'number', color: 'blue', value: 5 })).toBe(true)
    expect(canPlayOn(top, { id: '4', kind: 'number', color: 'blue', value: 9 })).toBe(false)
    expect(canPlayOn(top, { id: 'w', kind: 'wild', color: null, value: 'wild' })).toBe(true)
  })
})

describe('createUnoGame', () => {
  it('deals 7 to each of 2-4 players and flips a number start card', () => {
    const g = createUnoGame({ seatCount: 2, seed: 'deal' })
    expect(g.seats).toHaveLength(2)
    expect(g.seats[0].hand).toHaveLength(7)
    expect(g.seats[1].hand).toHaveLength(7)
    expect(g.discard.length).toBe(1)
    expect(g.discard[0].kind).toBe('number')
    expect(g.currentColor).toBe(g.discard[0].color)
  })
})

describe('applyUnoAction', () => {
  it('draws and passes turn when no play', () => {
    const g = createUnoGame({ seatCount: 2, seed: 'draw-turn' })
    const seat = g.seats[0].id
    const before = g.seats[0].hand.length
    const next = applyUnoAction(g, seat, { type: 'draw' })
    expect(next.ok).toBe(true)
    if (!next.ok) return
    expect(next.game.seats[0].hand.length).toBe(before + 1)
    expect(next.game.currentSeatIndex).toBe(1)
  })

  it('plays a matching card onto discard', () => {
    const g = createUnoGame({ seatCount: 2, seed: 'play' })
    const top = g.discard[0]
    // force a matching card into hand
    const match = {
      id: 'force',
      kind: 'number' as const,
      color: top.color!,
      value: ((typeof top.value === 'number' ? top.value : 0) + 1) % 10,
    }
    // same color different number still matches by color
    g.seats[0].hand = [match, ...g.seats[0].hand.slice(1)]
    const next = applyUnoAction(g, g.seats[0].id, { type: 'play', cardId: 'force' })
    expect(next.ok).toBe(true)
    if (!next.ok) return
    expect(next.game.discard.at(-1)?.id).toBe('force')
  })

  it('hides other hands in getUnoState', () => {
    const g = createUnoGame({ seatCount: 2, seed: 'fog' })
    const view = getUnoState(g, g.seats[0].id)
    expect(view.seats[0].hand?.length).toBe(7)
    expect(view.seats[1].hand).toBeUndefined()
    expect(view.seats[1].handCount).toBe(7)
  })
})
