import { describe, expect, it } from 'vitest'
import {
  applyFlip7Action,
  buildFlip7Deck,
  createFlip7Game,
  scoreLine,
  WIN_SCORE,
} from '../src/engine/flip7'
import { startFlip7Session, playFlip7Human } from '../src/session/flip7-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('deck', () => {
  it('has 94 cards', () => {
    expect(buildFlip7Deck()).toHaveLength(94)
  })
})

describe('createFlip7Game', () => {
  it('deals opening cards to seats', () => {
    const g = createFlip7Game({ seatCount: 2, seed: 'f7-deal' })
    expect(g.seats).toHaveLength(2)
    // after opening deal, seats usually have something unless all actions pending
    expect(g.deck.length).toBeLessThan(94)
  })
})

describe('bust / stay', () => {
  it('busts on duplicate number without second chance', () => {
    const g = createFlip7Game({ seatCount: 2, seed: 'f7-bust' })
    const seat = g.seats[0]
    seat.numbers = [7]
    seat.status = 'active'
    seat.secondChance = false
    g.currentSeatIndex = 0
    g.awaiting = null
    g.flip3Remaining = null
    g.deck = [{ id: 'dup', kind: 'number', value: 7 }, ...g.deck]
    const r = applyFlip7Action(g, seat.id, { type: 'hit' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].status).toBe('busted')
    expect(r.events.some((e) => e.type === 'busted')).toBe(true)
  })

  it('scores number sum then x2 then plus mods', () => {
    const seat = {
      id: 'a',
      numbers: [3, 4, 12],
      mods: ['x2' as const, 10 as const],
      secondChance: false,
      status: 'stayed' as const,
      totalScore: 0,
      lastRoundScore: 0,
    }
    // (3+4+12)=19 *2 =38 +10 =48
    expect(scoreLine(seat, false)).toBe(48)
  })
})

describe('session', () => {
  it('opens with flip line and can act', async () => {
    const s = startFlip7Session({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'f7-sess',
    })
    expect(s.playLog[0]?.text).toContain('Flip 7')
    expect(WIN_SCORE).toBe(200)
    if (s.game.awaiting?.seatId === s.humanSeatId) {
      const other = s.seats.find((x) => x.id !== s.humanSeatId)!
      const r = await playFlip7Human(s, { type: 'pickTarget', targetSeatId: other.id })
      expect(r.error).toBeUndefined()
    } else if (s.seats[s.game.currentSeatIndex]?.id === s.humanSeatId) {
      const r = await playFlip7Human(s, { type: 'hit' })
      expect(r.error).toBeUndefined()
    }
  })
})
