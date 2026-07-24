import { describe, expect, it } from 'vitest'
import {
  PHASE_COUNT,
  STORAGE_LIMIT,
  applyBurgundyAction,
  canPlaceTile,
  createBurgundyGame,
  legalBurgundyActions,
} from '../src/engine/burgundy'
import { chooseBurgundyAiAction } from '../src/ai/burgundy-ai'
import { playBurgundyHuman, startBurgundySession } from '../src/session/burgundy-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createBurgundyGame', () => {
  it('builds seats, depot, and start castle', () => {
    const g = createBurgundyGame({ seatCount: 3, seed: 'burg-create' })
    expect(g.seats).toHaveLength(3)
    expect(g.phase).toBe(1)
    expect(g.depot.length).toBeGreaterThan(0)
    for (const seat of g.seats) {
      expect(seat.board.find((c) => c.q === 0 && c.r === 0)?.tile?.color).toBe('castle')
      expect(seat.awaitingRoll).toBe(true)
    }
  })
})

describe('roll / take / place', () => {
  it('rolls two dice on seat', () => {
    const g = createBurgundyGame({ seatCount: 2, seed: 'burg-roll' })
    const seat = g.seats[0]
    const r = applyBurgundyAction(g, seat.id, { type: 'roll' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].dice).toHaveLength(2)
    expect(r.game.seats[0].awaitingRoll).toBe(false)
    expect(r.events.some((e) => e.type === 'rolled')).toBe(true)
  })

  it('takes a matching-value tile into storage', () => {
    const g = createBurgundyGame({ seatCount: 2, seed: 'burg-take' })
    const seat = g.seats[0]
    let cur = g
    let rolled = applyBurgundyAction(cur, seat.id, { type: 'roll' })
    expect(rolled.ok).toBe(true)
    if (!rolled.ok) return
    cur = rolled.game
    const die = cur.seats[0].dice[0]
    const tile = cur.depot.find((t) => t.value === die)
    expect(tile).toBeTruthy()
    const take = applyBurgundyAction(cur, seat.id, { type: 'take', die, tileId: tile!.id })
    expect(take.ok).toBe(true)
    if (!take.ok) return
    expect(take.game.seats[0].storage.some((t) => t.id === tile!.id)).toBe(true)
    expect(take.events.some((e) => e.type === 'took')).toBe(true)
  })

  it('places a stored tile on a matching adjacent hex', () => {
    const g = createBurgundyGame({ seatCount: 2, seed: 'burg-place' })
    const seat = g.seats[0]
    const target = seat.board.find((c) => c.color === 'animal' && !c.tile)!
    const tile = { id: 'test-animal', color: 'animal' as const, value: 3 as const }
    seat.storage = [tile]
    seat.dice = [3, 5]
    seat.awaitingRoll = false
    expect(canPlaceTile(seat, tile, target.q, target.r)).toBe(true)
    const place = applyBurgundyAction(g, seat.id, {
      type: 'place',
      die: 3,
      storageIndex: 0,
      q: target.q,
      r: target.r,
    })
    expect(place.ok).toBe(true)
    if (!place.ok) return
    const cell = place.game.seats[0].board.find((c) => c.q === target.q && c.r === target.r)
    expect(cell?.tile?.id).toBe(tile.id)
    expect(place.events.some((e) => e.type === 'placed')).toBe(true)
  })

  it('respects storage limit', () => {
    const g = createBurgundyGame({ seatCount: 2, seed: 'burg-limit' })
    const seat = g.seats[0]
    seat.storage = [
      { id: 'a', color: 'mine', value: 1 },
      { id: 'b', color: 'ship', value: 2 },
      { id: 'c', color: 'building', value: 3 },
    ]
    seat.dice = [4, 5]
    seat.awaitingRoll = false
    const tile = g.depot.find((t) => t.value === 4)
    expect(tile).toBeTruthy()
    const take = applyBurgundyAction(g, seat.id, { type: 'take', die: 4, tileId: tile!.id })
    expect(take.ok).toBe(false)
    if (take.ok) return
    expect(take.error).toContain('储存')
    expect(STORAGE_LIMIT).toBe(3)
  })
})

describe('finish phases smoke', () => {
  it('plays through six phases and finishes', () => {
    let g = createBurgundyGame({ seatCount: 2, seed: 'burg-phases' })
    let guard = 0
    while (g.status === 'playing' && guard < 500) {
      guard += 1
      const seat = g.seats[g.currentSeatIndex]
      const action = chooseBurgundyAiAction(g, seat.id)
      const result = applyBurgundyAction(g, seat.id, action)
      expect(result.ok).toBe(true)
      if (!result.ok) return
      g = result.game
    }
    expect(guard).toBeLessThan(500)
    expect(g.phase).toBe(PHASE_COUNT)
    expect(g.status).toBe('finished')
    expect(g.winnerSeatId).toBeTruthy()
  })
})

describe('session', () => {
  it('starts with burgundy line and accepts a human roll', async () => {
    const s = startBurgundySession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'burg-sess',
    })
    expect(s.playLog[0]?.text).toContain('勃艮第')
    const legal = legalBurgundyActions(s.game, s.humanSeatId)
    expect(legal.some((a) => a.type === 'roll')).toBe(true)
    const rolled = await playBurgundyHuman(s, { type: 'roll' })
    expect(rolled.error).toBeUndefined()
    expect(rolled.session.game.seats.find((x) => x.id === s.humanSeatId)?.awaitingRoll).toBe(false)
  })
})
