import { describe, expect, it } from 'vitest'
import { applyUnoAction, createUnoGame } from '../src/engine/uno'
import { applyAction, createGame, isValidGroup } from '../src/engine/rummikub'
import {
  formatUnoCard,
  rummikubEventsToPlayLog,
  unoEventsToPlayLog,
} from '../src/session/play-log'
import { startUnoSession, playUnoHuman } from '../src/session/uno-session'
import { startSession, playHuman } from '../src/session/table-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('formatUnoCard', () => {
  it('labels number, action and wild cards in Chinese', () => {
    expect(formatUnoCard({ id: '1', kind: 'number', color: 'red', value: 5 })).toBe('红5')
    expect(formatUnoCard({ id: '2', kind: 'action', color: 'blue', value: 'skip' })).toBe('蓝禁')
    expect(formatUnoCard({ id: '3', kind: 'wild', color: null, value: 'wild4' })).toBe('万能+4')
  })
})

describe('unoEventsToPlayLog', () => {
  it('records who played which card without exposing hands', () => {
    const g = createUnoGame({ seatCount: 2, seed: 'plog-uno' })
    const top = g.discard[0]
    const match = {
      id: 'force',
      kind: 'number' as const,
      color: top.color!,
      value: 7,
    }
    g.seats[0].hand = [match]
    g.seats[0].id = 'human'
    g.seats[1].id = 'npc'
    const result = applyUnoAction(g, 'human', { type: 'play', cardId: 'force' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const seats = [
      { id: 'human', kind: 'human' as const, displayName: '你', persona: DEFAULT_PERSONAS[0] },
      { id: 'npc', kind: 'ai' as const, displayName: 'NPC', persona: DEFAULT_PERSONAS[1] },
    ]
    const log = unoEventsToPlayLog(seats, result.events)
    expect(log.some((e) => e.text.includes('你 出了') && e.text.includes('7'))).toBe(true)
    expect(JSON.stringify(log)).not.toMatch(/hand/)
  })
})

describe('rummikubEventsToPlayLog', () => {
  it('records melded tile groups', () => {
    const g = createGame({ seatCount: 2, seed: 'plog-rum' })
    g.seats[0].id = 'human'
    g.seats[1].id = 'npc'
    // Force a valid initial meld of 30+ in hand
    const tiles = [
      { id: 'a', kind: 'number' as const, color: 'red' as const, value: 10 },
      { id: 'b', kind: 'number' as const, color: 'blue' as const, value: 10 },
      { id: 'c', kind: 'number' as const, color: 'yellow' as const, value: 10 },
    ]
    expect(isValidGroup(tiles)).toBe(true)
    g.seats[0].hand = tiles
    const result = applyAction(g, 'human', { type: 'meld', groups: [['a', 'b', 'c']] })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.events[0].type).toBe('played')
    if (result.events[0].type === 'played') {
      expect(result.events[0].groups[0]).toHaveLength(3)
    }
    const seats = [
      { id: 'human', kind: 'human' as const, displayName: '你', persona: DEFAULT_PERSONAS[0] },
      { id: 'npc', kind: 'ai' as const, displayName: 'NPC', persona: DEFAULT_PERSONAS[1] },
    ]
    const log = rummikubEventsToPlayLog(seats, result.events)
    expect(log[0].text).toContain('你 下桌')
    expect(log[0].text).toContain('红10')
  })
})

describe('session playLog accumulation', () => {
  it('appends UNO play log on human play', async () => {
    const session = startUnoSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'sess-uno-log',
    })
    expect(session.playLog.some((e) => e.kind === 'rules')).toBe(true)
    const top = session.game.discard[0]
    const match = {
      id: 'force2',
      kind: 'number' as const,
      color: top.color!,
      value: 3,
    }
    session.game.seats[0].hand = [match, ...session.game.seats[0].hand]
    const { session: next, error } = await playUnoHuman(session, { type: 'play', cardId: 'force2' })
    expect(error).toBeUndefined()
    expect(next.playLog.length).toBeGreaterThan(session.playLog.length)
    expect(next.playLog.some((e) => e.text.match(/出了/))).toBe(true)
  })

  it('appends rummikub play log on meld', async () => {
    const session = startSession({
      seatDrafts: [{ kind: 'human', displayName: '你' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS.map((p) => ({ ...p, banterMode: 'silent' as const })),
      seed: 'sess-rum-log',
    })
    const tiles = [
      { id: 'x1', kind: 'number' as const, color: 'red' as const, value: 11 },
      { id: 'x2', kind: 'number' as const, color: 'blue' as const, value: 11 },
      { id: 'x3', kind: 'number' as const, color: 'black' as const, value: 11 },
    ]
    session.game.seats[0].hand = tiles
    const { session: next, error } = await playHuman(session, { type: 'meld', groups: [['x1', 'x2', 'x3']] })
    expect(error).toBeUndefined()
    expect(next.playLog.some((e) => e.text.includes('下桌'))).toBe(true)
  })
})
