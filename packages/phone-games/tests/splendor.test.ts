import { describe, expect, it } from 'vitest'
import {
  applySplendorAction,
  createSplendorGame,
  TOKEN_LIMIT,
  WIN_POINTS,
} from '../src/engine/splendor'
import { startSplendorSession, playSplendorHuman } from '../src/session/splendor-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createSplendorGame', () => {
  it('sets bank, market rows, and nobles for seat count', () => {
    const g = createSplendorGame({ seatCount: 3, seed: 'gem-deal' })
    expect(g.seats).toHaveLength(3)
    expect(g.nobles).toHaveLength(4)
    expect(g.market[0]).toHaveLength(4)
    expect(g.market[1]).toHaveLength(4)
    expect(g.market[2]).toHaveLength(4)
    expect(g.bank.gold).toBeGreaterThan(0)
  })
})

describe('take / buy', () => {
  it('takes three different gems', () => {
    const g = createSplendorGame({ seatCount: 2, seed: 'gem-take3' })
    const seat = g.seats[0]
    const r = applySplendorAction(g, seat.id, { type: 'take3', gems: ['W', 'U', 'G'] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].tokens.W).toBe(1)
    expect(r.game.seats[0].tokens.U).toBe(1)
    expect(r.game.seats[0].tokens.G).toBe(1)
    expect(r.events.some((e) => e.type === 'took')).toBe(true)
  })

  it('buys an affordable market card', () => {
    const g = createSplendorGame({ seatCount: 2, seed: 'gem-buy' })
    const seat = g.seats[0]
    const card = g.market[0][0]
    seat.tokens = { W: 5, U: 5, G: 5, R: 5, B: 5, gold: 5 }
    const r = applySplendorAction(g, seat.id, { type: 'buy', cardId: card.id, from: 'market' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].cards.some((c) => c.id === card.id)).toBe(true)
    expect(r.game.seats[0].bonuses[card.bonus]).toBeGreaterThanOrEqual(1)
    expect(r.events.some((e) => e.type === 'bought')).toBe(true)
  })

  it('forces discard when over token limit', () => {
    const g = createSplendorGame({ seatCount: 2, seed: 'gem-over' })
    const seat = g.seats[0]
    seat.tokens = { W: 3, U: 3, G: 3, R: 0, B: 0, gold: 0 }
    const r = applySplendorAction(g, seat.id, { type: 'take3', gems: ['W', 'U', 'G'] })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.awaitingDiscard).toBe(true)
    const drop = applySplendorAction(r.game, seat.id, {
      type: 'discard',
      gems: { W: 1, U: 1 },
    })
    expect(drop.ok).toBe(true)
    if (!drop.ok) return
    expect(drop.game.awaitingDiscard).toBe(false)
    const me = drop.game.seats[0]
    expect(me.tokens.W + me.tokens.U + me.tokens.G + me.tokens.R + me.tokens.B + me.tokens.gold).toBeLessThanOrEqual(
      TOKEN_LIMIT,
    )
  })
})

describe('win', () => {
  it('ends when a seat reaches win points after buy', () => {
    const g = createSplendorGame({ seatCount: 2, seed: 'gem-win' })
    const seat = g.seats[0]
    const card = g.market[0][0]
    seat.tokens = { W: 5, U: 5, G: 5, R: 5, B: 5, gold: 5 }
    seat.points = WIN_POINTS
    const r = applySplendorAction(g, seat.id, { type: 'buy', cardId: card.id, from: 'market' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.status).toBe('finished')
    expect(r.game.winnerSeatId).toBe(seat.id)
  })
})

describe('session opener', () => {
  it('starts with the gem line in play log', async () => {
    const s = startSplendorSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'gem-sess',
    })
    expect(s.playLog[0]?.text).toContain('攒宝石')
    const take = await playSplendorHuman(s, { type: 'take3', gems: ['W', 'U', 'G'] })
    expect(take.error).toBeUndefined()
  })
})
