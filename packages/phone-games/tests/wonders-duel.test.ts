import { describe, expect, it } from 'vitest'
import {
  addScienceForTest,
  applyWondersDuelAction,
  computeSeatVp,
  createWondersDuelGame,
  hasScienceWin,
  setMilitaryTrackForTest,
} from '../src/engine/wondersDuel'
import { startWondersDuelSession, playWondersDuelHuman } from '../src/session/wonders-duel-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createWondersDuelGame', () => {
  it('creates exactly 2 seats with structure and wonders', () => {
    const g = createWondersDuelGame({ seed: 'wd-deal' })
    expect(g.seats).toHaveLength(2)
    expect(g.structure.length).toBeGreaterThan(0)
    expect(g.structure.length).toBeLessThanOrEqual(6)
    expect(g.seats[0].wonders.filter(Boolean)).toHaveLength(4)
    expect(g.seats[1].wonders.filter(Boolean)).toHaveLength(4)
    expect(g.militaryTrack).toBe(4)
  })
})

describe('take card', () => {
  it('takes a free brown card and advances turn', () => {
    const g = createWondersDuelGame({ seed: 'wd-take' })
    const seat = g.seats[g.currentSeatIndex]
    const free = g.structure.find((c) => Object.keys(c.cost).length === 0 && !c.coinCost)
    expect(free).toBeTruthy()
    if (!free) return
    const r = applyWondersDuelAction(g, seat.id, { type: 'take', cardId: free.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[g.currentSeatIndex].built.some((c) => c.id === free.id)).toBe(true)
    expect(r.game.currentSeatIndex).not.toBe(g.currentSeatIndex)
    expect(r.events.some((e) => e.type === 'took')).toBe(true)
  })

  it('discards for coins', () => {
    const g = createWondersDuelGame({ seed: 'wd-disc' })
    const seat = g.seats[g.currentSeatIndex]
    const before = seat.coins
    const card = g.structure[0]
    const r = applyWondersDuelAction(g, seat.id, { type: 'discard', cardId: card.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[g.currentSeatIndex].coins).toBeGreaterThan(before)
    expect(r.events.some((e) => e.type === 'discarded')).toBe(true)
  })
})

describe('victory paths', () => {
  it('military win when track reaches end', () => {
    let g = createWondersDuelGame({ seed: 'wd-mil' })
    g = setMilitaryTrackForTest(g, 1)
    const seat = g.seats[1]
    const red = g.structure.find((c) => (c.shields ?? 0) > 0)
    if (!red) {
      g.structure.push({
        id: 'mil-test',
        age: 1,
        name: '测试军',
        color: 'red',
        cost: {},
        shields: 2,
      })
    }
    const card = g.structure.find((c) => (c.shields ?? 0) > 0)!
    g.seats[1].production = { wood: 5, clay: 5, stone: 5, ore: 5, glass: 5, papyrus: 5 }
    g.seats[1].coins = 20
    g.currentSeatIndex = 1
    const r = applyWondersDuelAction(g, seat.id, { type: 'take', cardId: card.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.status).toBe('finished')
    expect(r.game.winReason).toBe('military')
    expect(r.game.winnerSeatId).toBe(seat.id)
  })

  it('science win with 6 unique symbols', () => {
    const g = createWondersDuelGame({ seed: 'wd-sci6' })
    const seat = g.seats[0]
    const symbols = ['wheel', 'compass', 'tablet', 'gear', 'mortar', 'sundial'] as const
    let cur = addScienceForTest(g, seat.id, [...symbols])
    cur.seats[0].science = [...symbols]
    expect(hasScienceWin(cur.seats[0])).toBe(true)
    const card = cur.structure[0]
    const r = applyWondersDuelAction(cur, seat.id, { type: 'discard', cardId: card.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.status).toBe('finished')
    expect(r.game.winReason).toBe('science')
  })

  it('science win with 2 matching pairs', () => {
    const g = createWondersDuelGame({ seed: 'wd-sci-pair' })
    const seat = g.seats[0]
    let cur = addScienceForTest(g, seat.id, ['wheel', 'wheel', 'compass', 'compass'])
    expect(hasScienceWin(cur.seats[0])).toBe(true)
    const card = cur.structure[0]
    const r = applyWondersDuelAction(cur, seat.id, { type: 'discard', cardId: card.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.winReason).toBe('science')
  })

  it('points win after exhausting age 3', () => {
    const g = createWondersDuelGame({ seed: 'wd-vp' })
    g.age = 3
    g.structure = []
    g.decks = [[], [], []]
    g.seats[0].built = [{ id: 'b1', age: 3, name: '大庙', color: 'blue', cost: {}, vp: 10 }]
    g.seats[1].built = [{ id: 'b2', age: 3, name: '小庙', color: 'blue', cost: {}, vp: 3 }]
    expect(computeSeatVp(g, 0)).toBeGreaterThan(computeSeatVp(g, 1))
    const cardless = g
    const seat = cardless.seats[cardless.currentSeatIndex]
    const fake = { id: 'x', age: 3 as const, name: 'X', color: 'brown' as const, cost: {} }
    cardless.structure = [fake]
    const r = applyWondersDuelAction(cardless, seat.id, { type: 'discard', cardId: 'x' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.status).toBe('finished')
    expect(r.game.winReason).toBe('points')
    expect(r.game.winnerSeatId).toBe(cardless.seats[0].id)
  })
})

describe('session', () => {
  it('starts with civilization blurb and handles human take', async () => {
    const s = startWondersDuelSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'wd-sess',
    })
    expect(s.seats).toHaveLength(2)
    expect(s.playLog[0]?.text).toContain('咱俩各建一个小文明')
    const card = s.game.structure.find((c) => !c.coinCost && Object.keys(c.cost).length === 0)
    expect(card).toBeTruthy()
    if (!card) return
    const result = await playWondersDuelHuman(s, { type: 'take', cardId: card.id })
    expect(result.error).toBeUndefined()
    expect(result.session.game.turn).toBeGreaterThan(0)
  })

  it('rejects non-2-player setup', () => {
    expect(() =>
      startWondersDuelSession({
        seatDrafts: [{ kind: 'human' }],
        personas: DEFAULT_PERSONAS,
      }),
    ).toThrow(/2/)
  })
})
