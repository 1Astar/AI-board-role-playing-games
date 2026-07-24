import { describe, expect, it } from 'vitest'
import { applyKittenAction, createKittenGame } from '../src/engine/kitten'
import { startKittenSession, playKittenHuman } from '../src/session/kitten-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createKittenGame', () => {
  it('deals defuse to each seat and hides exploding until draw pile', () => {
    const g = createKittenGame({ seatCount: 3, seed: 'kit-deal' })
    expect(g.seats).toHaveLength(3)
    for (const s of g.seats) {
      expect(s.hand.some((c) => c.kind === 'defuse')).toBe(true)
      expect(s.hand.some((c) => c.kind === 'exploding')).toBe(false)
    }
    expect(g.deck.some((c) => c.kind === 'exploding')).toBe(true)
  })
})

describe('explode / defuse', () => {
  it('explodes without defuse', () => {
    const g = createKittenGame({ seatCount: 2, seed: 'kit-boom' })
    const seat = g.seats[0]
    seat.hand = seat.hand.filter((c) => c.kind !== 'defuse')
    g.deck = [{ id: 'ek', kind: 'exploding' }, ...g.deck]
    const r = applyKittenAction(g, seat.id, { type: 'draw' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].alive).toBe(false)
    expect(r.events.some((e) => e.type === 'exploded')).toBe(true)
  })

  it('defuses and awaits insert', () => {
    const g = createKittenGame({ seatCount: 2, seed: 'kit-def' })
    const seat = g.seats[0]
    if (!seat.hand.some((c) => c.kind === 'defuse')) {
      seat.hand.push({ id: 'd1', kind: 'defuse' })
    }
    g.deck = [{ id: 'ek2', kind: 'exploding' }, ...g.deck]
    const r = applyKittenAction(g, seat.id, { type: 'draw' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].alive).toBe(true)
    expect(r.game.awaitingInsert?.seatId).toBe(seat.id)
    const ins = applyKittenAction(r.game, seat.id, { type: 'insert', index: 0 })
    expect(ins.ok).toBe(true)
    if (!ins.ok) return
    expect(ins.game.deck[0]?.kind).toBe('exploding')
  })
})

describe('session opener', () => {
  it('starts with the boom line in play log', async () => {
    const s = startKittenSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'kit-sess',
    })
    expect(s.playLog[0]?.text).toContain('炸飞')
    expect(s.playLog.some((e) => e.kind === 'rules')).toBe(true)
    const draw = await playKittenHuman(s, { type: 'draw' })
    expect(draw.error).toBeUndefined()
  })
})
