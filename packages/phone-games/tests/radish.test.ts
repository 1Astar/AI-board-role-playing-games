import { describe, expect, it } from 'vitest'
import { applyRadishAction, createRadishGame, radishLabel } from '../src/engine/radish'
import { playRadishHuman, startRadishSession } from '../src/session/radish-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createRadishGame', () => {
  it('deals clean to each seat and buries poops in the deck', () => {
    const g = createRadishGame({ seatCount: 3, seed: 'rad-deal' })
    expect(g.seats).toHaveLength(3)
    for (const s of g.seats) {
      expect(s.hand.some((c) => c.kind === 'clean')).toBe(true)
      expect(s.hand.some((c) => c.kind === 'poop')).toBe(false)
    }
    expect(g.deck.filter((c) => c.kind === 'poop')).toHaveLength(2)
  })
})

describe('poop / clean', () => {
  it('eliminates without clean', () => {
    const g = createRadishGame({ seatCount: 2, seed: 'rad-boom' })
    const seat = g.seats[0]
    seat.hand = seat.hand.filter((c) => c.kind !== 'clean')
    g.deck = [{ id: 'p1', kind: 'poop' }, ...g.deck]
    const r = applyRadishAction(g, seat.id, { type: 'draw' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].alive).toBe(false)
    expect(r.events.some((e) => e.type === 'pooped')).toBe(true)
  })

  it('cleans and awaits insert', () => {
    const g = createRadishGame({ seatCount: 2, seed: 'rad-clean' })
    const seat = g.seats[0]
    if (!seat.hand.some((c) => c.kind === 'clean')) {
      seat.hand.push({ id: 'c1', kind: 'clean' })
    }
    g.deck = [{ id: 'p2', kind: 'poop' }, ...g.deck]
    const r = applyRadishAction(g, seat.id, { type: 'draw' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].alive).toBe(true)
    expect(r.game.awaiting?.type).toBe('insert')
    const ins = applyRadishAction(r.game, seat.id, { type: 'insert', index: 0 })
    expect(ins.ok).toBe(true)
    if (!ins.ok) return
    expect(ins.game.deck[0]?.kind).toBe('poop')
  })
})

describe('peek / divine / veto', () => {
  it('peek shows top three without ending turn', () => {
    const g = createRadishGame({ seatCount: 2, seed: 'rad-peek' })
    const seat = g.seats[0]
    seat.hand.push({ id: 'pk', kind: 'peek' })
    const r = applyRadishAction(g, seat.id, { type: 'play', cardId: 'pk' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.peek?.length).toBeLessThanOrEqual(3)
    expect(r.game.currentSeatIndex).toBe(0)
  })

  it('demand can be vetoed', () => {
    const g = createRadishGame({ seatCount: 2, seed: 'rad-veto' })
    const a = g.seats[0]
    const b = g.seats[1]
    a.hand.push({ id: 'dm', kind: 'demand' })
    b.hand = [{ id: 'vt', kind: 'veto' }, { id: 'sk', kind: 'skip' }]
    const r = applyRadishAction(g, a.id, { type: 'play', cardId: 'dm', targetSeatId: b.id })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.awaiting?.type).toBe('veto')
    const v = applyRadishAction(r.game, b.id, { type: 'veto', use: true })
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.events.some((e) => e.type === 'vetoed')).toBe(true)
    expect(v.game.awaiting).toBeNull()
  })
})

describe('labels + session', () => {
  it('labels poop as 粑粑', () => {
    expect(radishLabel('poop')).toBe('粑粑')
  })

  it('starts with radish opener', async () => {
    const s = startRadishSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'rad-sess',
    })
    expect(s.playLog.some((e) => e.text.includes('已交代规则'))).toBe(true)
    const draw = await playRadishHuman(s, { type: 'draw' })
    expect(draw.error).toBeUndefined()
  })
})
