import { describe, expect, it } from 'vitest'
import { applyHotelAction, createHotelGame, GOODS } from '../src/engine/hotel'
import { startHotelSession, playHotelHuman } from '../src/session/hotel-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createHotelGame', () => {
  it('starts full rules: 7 rounds, staff, politics, emperor', () => {
    const g = createHotelGame({ seatCount: 2, seed: 'hotel-full' })
    expect(g.mode).toBe('full')
    expect(g.maxRounds).toBe(7)
    expect(g.turnsPerRound).toBe(2)
    expect(g.staffMarket.length).toBeGreaterThan(0)
    expect(g.politics).toHaveLength(3)
    expect(g.emperorTiles).toHaveLength(3)
    expect(g.seats[0].rooms.length).toBe(12)
    const diceSum = ([1, 2, 3, 4, 5, 6] as const).reduce((s, f) => s + g.dice[f], 0)
    expect(diceSum).toBe(10)
  })
})

describe('pick die / place / serve', () => {
  it('picks a die and gains goods by strength', () => {
    const g = createHotelGame({ seatCount: 2, seed: 'hotel-die' })
    const seat = g.seats[0]
    g.currentSeatIndex = 0
    g.dice = { 1: 3, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }
    const before = seat.goods.cake
    const r = applyHotelAction(g, seat.id, { type: 'pickDie', face: 1 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].goods.cake).toBe(before + 3)
    expect(r.game.dice[1]).toBe(2)
  })

  it('requires placing goods before serve', () => {
    const g = createHotelGame({ seatCount: 2, seed: 'hotel-place' })
    const seat = g.seats[0]
    g.currentSeatIndex = 0
    const guest = {
      id: 'g2',
      color: 'blue' as const,
      needs: { coffee: 1 },
      filled: { cake: 0, coffee: 0, wine: 0, strudel: 0 },
      vp: 4,
      money: 1,
      emperor: 0,
      name: '蓝客',
    }
    seat.cafe = [guest]
    seat.goods.coffee = 2
    seat.money = 5
    const fail = applyHotelAction(g, seat.id, { type: 'serve', guestId: 'g2' })
    expect(fail.ok).toBe(false)
    const place = applyHotelAction(g, seat.id, {
      type: 'placeGoods',
      guestId: 'g2',
      goods: { coffee: 1 },
    })
    expect(place.ok).toBe(true)
    if (!place.ok) return
    const room = place.game.seats[0].rooms.find((r) => r.color === 'blue' && r.prepared)!
    room.occupied = false
    const ok = applyHotelAction(place.game, seat.id, { type: 'serve', guestId: 'g2' })
    expect(ok.ok).toBe(true)
  })

  it('allows boost for +1 strength', () => {
    const g = createHotelGame({ seatCount: 2, seed: 'hotel-boost' })
    const seat = g.seats[0]
    g.currentSeatIndex = 0
    g.dice = { 1: 2, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }
    seat.money = 5
    const before = seat.goods.cake
    const r = applyHotelAction(g, seat.id, { type: 'pickDie', face: 1, boost: true })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].goods.cake).toBe(before + 3)
    expect(r.game.seats[0].money).toBe(4)
  })
})

describe('session', () => {
  it('opens with hotel line', async () => {
    const s = startHotelSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'hotel-sess',
    })
    expect(s.playLog[0]?.text).toContain('奥地利大饭店')
    const face = ([1, 2, 3, 4, 5, 6] as const).find((f) => s.game.dice[f] > 0)!
    const r = await playHotelHuman(s, { type: 'pickDie', face })
    expect(r.error).toBeUndefined()
  })
})
