import { describe, expect, it } from 'vitest'
import { applyMonopolyAction, createMonopolyGame, BOARD } from '../src/engine/monopoly'
import { packStats, SPICY_TASKS, SPICY_TRUTHS } from '../src/engine/monopoly-content'
import { startMonopolySession, playMonopolyHuman } from '../src/session/monopoly-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('createMonopolyGame', () => {
  it('builds a 20-tile dual-seat board', () => {
    const g = createMonopolyGame({ seed: 'mono-deal', mode: 'normal' })
    expect(BOARD).toHaveLength(20)
    expect(g.seats).toHaveLength(2)
    expect(g.seats[0].coins).toBe(5)
    expect(g.mode).toBe('normal')
  })
})

describe('adult pack in package', () => {
  it('ships a non-trivial spicy task library', () => {
    const spicy = packStats('spicy')
    expect(spicy.tasks).toBeGreaterThanOrEqual(30)
    expect(spicy.truths).toBeGreaterThanOrEqual(10)
    expect(SPICY_TASKS.some((t) => t.intensity >= 5)).toBe(true)
    expect(SPICY_TRUTHS.some((t) => /高潮|性幻想|kink/.test(t.text))).toBe(true)
    expect(packStats('normal').tasks).toBeGreaterThanOrEqual(12)
  })
})

describe('roll / resolve', () => {
  it('rolls and may open a pending prompt', () => {
    const g = createMonopolyGame({ seed: 'mono-roll', mode: 'normal' })
    const seat = g.seats[0]
    const r = applyMonopolyAction(g, seat.id, { type: 'roll' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.events.some((e) => e.type === 'rolled')).toBe(true)
    expect(r.game.lastDice).toBeGreaterThanOrEqual(1)
  })

  it('completes a forced task pending', () => {
    const g = createMonopolyGame({ seed: 'mono-task', mode: 'normal' })
    const seat = g.seats[0]
    g.pending = {
      kind: 'task',
      seatId: seat.id,
      text: '测试任务',
      coins: 2,
      intensity: 1,
      claimTile: true,
      tileIndex: 1,
    }
    const r = applyMonopolyAction(g, seat.id, { type: 'resolve', choice: 'done' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.game.seats[0].coins).toBe(7)
    expect(r.game.owners[1]).toBe(seat.id)
  })
})

describe('spicy opener + 404', () => {
  it('starts with adult line and can stop with 404', async () => {
    const s = startMonopolySession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'mono-spicy',
      mode: 'spicy',
      flavor: 'light',
    })
    expect(s.playLog[0]?.text).toContain('成人向')
    expect(s.game.mode).toBe('spicy')
    const stop = await playMonopolyHuman(s, { type: 'stop404' })
    expect(stop.error).toBeUndefined()
    expect(stop.session.game.status).toBe('finished')
  })
})

describe('清版 session', () => {
  it('opens with clean line and can roll', async () => {
    const s = startMonopolySession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'mono-norm',
      mode: 'normal',
    })
    expect(s.playLog[0]?.text).toContain('清版')
    const roll = await playMonopolyHuman(s, { type: 'roll' })
    expect(roll.error).toBeUndefined()
  })
})
