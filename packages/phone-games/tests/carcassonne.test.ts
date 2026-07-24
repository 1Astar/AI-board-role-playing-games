import { describe, expect, it } from 'vitest'
import {
  applyCarcassonneAction,
  canPlaceTile,
  createCarcassonneGame,
  listValidPlacements,
  START_TILE,
} from '../src/engine/carcassonne'
import { playCarcassonneHuman, startCarcassonneSession } from '../src/session/carcassonne-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createCarcassonneGame', () => {
  it('places start tile and deals ~20 tiles', () => {
    const g = createCarcassonneGame({ seatCount: 2, seed: 'carc-deal' })
    expect(g.seats).toHaveLength(2)
    expect(g.seats.every((s) => s.meeples === 7)).toBe(true)
    expect(g.board['0,0']?.tile.id).toBe(START_TILE.id)
    expect(g.deck.length).toBeLessThan(21)
    expect(g.currentTile).not.toBeNull()
  })
})

describe('placement', () => {
  it('allows placing adjacent with matching edges', () => {
    const g = createCarcassonneGame({ seatCount: 2, seed: 'carc-adj' })
    const seatId = g.seats[0].id
    const tile = g.currentTile!
    const spots = listValidPlacements(g.board, tile)
    expect(spots.length).toBeGreaterThan(0)
    const spot = spots[0]
    const r = applyCarcassonneAction(g, seatId, {
      type: 'place',
      x: spot.x,
      y: spot.y,
      rotation: spot.rotation,
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.board[`${spot.x},${spot.y}`]).toBeDefined()
  })

  it('rejects mismatched edges', () => {
    const g = createCarcassonneGame({ seatCount: 2, seed: 'carc-bad' })
    const tile = g.currentTile!
    expect(canPlaceTile(g.board, tile, 1, 0, 0)).toBe(false)
    const r = applyCarcassonneAction(g, g.seats[0].id, { type: 'place', x: 1, y: 0, rotation: 0 })
    expect(r.ok).toBe(false)
  })
})

describe('score / finish smoke', () => {
  it('can play through placements until deck empties', () => {
    const g = createCarcassonneGame({ seatCount: 2, seed: 'carc-finish' })
    let cur = g
    let guard = 0
    while (cur.status === 'playing' && guard < 200) {
      guard += 1
      const seatId = cur.seats[cur.currentSeatIndex].id
      if (cur.phase === 'place' && cur.currentTile) {
        const spots = listValidPlacements(cur.board, cur.currentTile)
        if (spots.length === 0) {
          const rot = applyCarcassonneAction(cur, seatId, { type: 'rotate' })
          if (rot.ok) cur = rot.game
          continue
        }
        const spot = spots[0]
        const r = applyCarcassonneAction(cur, seatId, {
          type: 'place',
          x: spot.x,
          y: spot.y,
          rotation: spot.rotation,
        })
        expect(r.ok).toBe(true)
        if (!r.ok) break
        cur = r.game
      } else if (cur.phase === 'meeple') {
        const r = applyCarcassonneAction(cur, seatId, { type: 'skipMeeple' })
        expect(r.ok).toBe(true)
        if (!r.ok) break
        cur = r.game
      }
    }
    expect(cur.status).toBe('finished')
    expect(cur.winnerSeatIds.length).toBeGreaterThan(0)
  })
})

describe('session', () => {
  it('starts with rules opener', async () => {
    const s = startCarcassonneSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'carc-sess',
    })
    expect(s.playLog.some((e) => e.text.includes('已交代规则'))).toBe(true)
    expect(s.playLog.some((e) => e.text.includes('铺地图'))).toBe(true)
    const rotated = await playCarcassonneHuman(s, { type: 'rotate' })
    expect(rotated.error).toBeUndefined()
  })
})
