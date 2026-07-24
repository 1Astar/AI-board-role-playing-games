import { describe, expect, it } from 'vitest'
import { resolveSeats, DEFAULT_PERSONAS } from '../src/session/personas'
import { createLocalSaveStore } from '../src/persist/save-store'
import { startSession, toSavedGame, fromSavedGame } from '../src/session/table-session'

describe('resolveSeats', () => {
  it('fills empty AI seats with unique default personas', () => {
    const seats = resolveSeats(
      [{ kind: 'human', displayName: '你' }, { kind: 'ai' }, { kind: 'ai' }, { kind: 'ai' }],
      [{ id: 'alice', name: 'Alice', tone: 'tease' }],
      'seed-a',
    )
    expect(seats).toHaveLength(4)
    expect(seats[0].kind).toBe('human')
    const ids = seats.map((s) => s.persona.id)
    expect(new Set(ids).size).toBe(4)
  })

  it('uses host persona when personaId provided', () => {
    const seats = resolveSeats(
      [
        { kind: 'human' },
        { kind: 'ai', personaId: 'alice' },
      ],
      [{ id: 'alice', name: 'Alice', tone: 'tease' }],
      'seed-b',
    )
    expect(seats[1].persona.name).toBe('Alice')
  })
})

describe('local save store', () => {
  it('round-trips a session', async () => {
    const mem = new Map<string, string>()
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: 0,
    } as Storage
    const store = createLocalSaveStore(storage)
    const session = startSession({
      seatDrafts: [{ kind: 'human' }, { kind: 'ai' }],
      personas: DEFAULT_PERSONAS,
      seed: 'save-1',
    })
    await store.save('rummikub:t', toSavedGame(session, 'rummikub:t'))
    const loaded = await store.load('rummikub:t')
    expect(loaded).not.toBeNull()
    const restored = fromSavedGame(loaded!)
    expect(restored.game.seats[0].hand.length).toBe(14)
    const list = await store.list()
    expect(list.some((m) => m.slotId === 'rummikub:t')).toBe(true)
  })
})
