import { describe, expect, it } from 'vitest'
import {
  createDeck,
  isValidGroup,
  createGame,
  applyAction,
  getState,
  tilePoints,
} from '../src/engine/rummikub'

describe('deck', () => {
  it('has 106 tiles: 2 decks of 52 + 2 jokers', () => {
    const deck = createDeck('seed-1')
    expect(deck).toHaveLength(106)
    expect(deck.filter((t) => t.kind === 'joker')).toHaveLength(2)
  })
})

describe('isValidGroup', () => {
  it('accepts a run of 3+ same color', () => {
    expect(
      isValidGroup([
        { id: 'a', kind: 'number', color: 'red', value: 1 },
        { id: 'b', kind: 'number', color: 'red', value: 2 },
        { id: 'c', kind: 'number', color: 'red', value: 3 },
      ]),
    ).toBe(true)
  })

  it('accepts a set of 3+ same value different colors', () => {
    expect(
      isValidGroup([
        { id: 'a', kind: 'number', color: 'red', value: 7 },
        { id: 'b', kind: 'number', color: 'blue', value: 7 },
        { id: 'c', kind: 'number', color: 'black', value: 7 },
      ]),
    ).toBe(true)
  })

  it('rejects duplicate colors in a set', () => {
    expect(
      isValidGroup([
        { id: 'a', kind: 'number', color: 'red', value: 7 },
        { id: 'b', kind: 'number', color: 'red', value: 7 },
        { id: 'c', kind: 'number', color: 'blue', value: 7 },
      ]),
    ).toBe(false)
  })

  it('allows joker to fill a run', () => {
    expect(
      isValidGroup([
        { id: 'a', kind: 'number', color: 'blue', value: 4 },
        { id: 'j', kind: 'joker', color: null, value: null },
        { id: 'c', kind: 'number', color: 'blue', value: 6 },
      ]),
    ).toBe(true)
  })
})

describe('createGame', () => {
  it('deals 14 tiles to each of 2-4 seats', () => {
    const game = createGame({ seatCount: 3, seed: 'deal' })
    expect(game.seats).toHaveLength(3)
    for (const seat of game.seats) {
      expect(seat.hand).toHaveLength(14)
    }
    expect(game.stock.length).toBe(106 - 14 * 3)
    expect(game.currentSeatIndex).toBe(0)
  })
})

describe('applyAction', () => {
  it('draws one tile and ends turn when player has not melded this turn', () => {
    const game = createGame({ seatCount: 2, seed: 'draw' })
    const seatId = game.seats[0].id
    const before = game.seats[0].hand.length
    const stockBefore = game.stock.length
    const next = applyAction(game, seatId, { type: 'draw' })
    expect(next.ok).toBe(true)
    if (!next.ok) return
    expect(next.game.seats[0].hand.length).toBe(before + 1)
    expect(next.game.stock.length).toBe(stockBefore - 1)
    expect(next.game.currentSeatIndex).toBe(1)
  })

  it('rejects actions from wrong seat', () => {
    const game = createGame({ seatCount: 2, seed: 'turn' })
    const other = game.seats[1].id
    const next = applyAction(game, other, { type: 'draw' })
    expect(next.ok).toBe(false)
  })

  it('hides other hands in getState', () => {
    const game = createGame({ seatCount: 2, seed: 'fog' })
    const view = getState(game, game.seats[0].id)
    expect(view.seats[0].hand?.length).toBe(14)
    expect(view.seats[1].hand).toBeUndefined()
    expect(view.seats[1].handCount).toBe(14)
  })
})

describe('tilePoints', () => {
  it('scores face value and joker as 30', () => {
    expect(tilePoints({ id: '1', kind: 'number', color: 'red', value: 12 })).toBe(12)
    expect(tilePoints({ id: 'j', kind: 'joker', color: null, value: null })).toBe(30)
  })
})
