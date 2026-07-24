import { describe, expect, it } from 'vitest'
import {
  applyMachiAction,
  createMachiGame,
  forceMachiRoll,
  machiLabel,
} from '../src/engine/machi'
import { playMachiHuman, startMachiSession } from '../src/session/machi-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createMachiGame', () => {
  it('starts with wheat, bakery, and 3 coins', () => {
    const g = createMachiGame({ seatCount: 2, seed: 'mk-deal' })
    expect(g.seats).toHaveLength(2)
    for (const s of g.seats) {
      expect(s.establishments.wheat).toBe(1)
      expect(s.establishments.bakery).toBe(1)
      expect(s.coins).toBe(3)
    }
    expect(g.phase).toBe('roll')
  })
})

describe('roll activates', () => {
  it('activates bakery on sum 2', () => {
    const g = createMachiGame({ seatCount: 2, seed: 'mk-roll' })
    const seat = g.seats[0]
    const r = forceMachiRoll(g, seat.id, [2])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.lastSum).toBe(2)
    expect(r.game.seats[0].coins).toBeGreaterThan(3)
    expect(r.events.some((e) => e.type === 'income' && e.card === 'bakery')).toBe(true)
    expect(r.game.phase).toBe('buy')
  })
})

describe('buy landmark', () => {
  it('can buy train station with enough coins', () => {
    const g = createMachiGame({ seatCount: 2, seed: 'mk-buy' })
    const seat = g.seats[0]
    seat.coins = 5
    g.phase = 'buy'
    const r = applyMachiAction(g, seat.id, { type: 'buy', target: 'station' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].landmarks.station).toBe(true)
    expect(r.game.seats[0].coins).toBe(1)
    expect(r.events.some((e) => e.type === 'bought' && e.target === 'station')).toBe(true)
  })
})

describe('win condition', () => {
  it('wins when all four landmarks are built', () => {
    const g = createMachiGame({ seatCount: 2, seed: 'mk-win' })
    const seat = g.seats[0]
    seat.coins = 60
    seat.landmarks = { station: true, mall: true, tower: true, park: false }
    g.phase = 'buy'
    const r = applyMachiAction(g, seat.id, { type: 'buy', target: 'park' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.status).toBe('finished')
    expect(r.game.winnerSeatId).toBe(seat.id)
    expect(r.events.some((e) => e.type === 'won')).toBe(true)
  })
})

describe('labels + session', () => {
  it('labels station as 火车站', () => {
    expect(machiLabel('station')).toBe('火车站')
  })

  it('starts with machi opener', async () => {
    const s = startMachiSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'mk-sess',
    })
    expect(s.playLog.some((e) => e.text.includes('经营咱们自己的小城市'))).toBe(true)
    expect(s.playLog.some((e) => e.text.includes('已交代规则'))).toBe(true)
    const rolled = await playMachiHuman(s, { type: 'roll' })
    expect(rolled.error).toBeUndefined()
  })
})
