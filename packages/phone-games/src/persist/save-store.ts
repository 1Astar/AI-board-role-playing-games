import type { GameState } from '../engine/rummikub'
import type { ResolvedSeat } from './personas'

export type SavedGame = {
  version: 1
  slotId: string
  updatedAt: string
  game: GameState
  seats: ResolvedSeat[]
  humanSeatId: string
}

export type SaveMeta = {
  slotId: string
  updatedAt: string
  status: GameState['status']
  seatCount: number
}

export type SaveStore = {
  load(slotId: string): Promise<SavedGame | null>
  save(slotId: string, game: SavedGame): Promise<void>
  list(): Promise<SaveMeta[]>
}

const PREFIX = 'phone-games:save:'

export function createLocalSaveStore(storage: Storage = globalThis.localStorage): SaveStore {
  return {
    async load(slotId) {
      const raw = storage.getItem(PREFIX + slotId)
      if (!raw) return null
      try {
        return JSON.parse(raw) as SavedGame
      } catch {
        return null
      }
    },
    async save(slotId, game) {
      const payload: SavedGame = { ...game, slotId, updatedAt: new Date().toISOString() }
      storage.setItem(PREFIX + slotId, JSON.stringify(payload))
      const index = await this.list()
      const next = [
        { slotId, updatedAt: payload.updatedAt, status: payload.game.status, seatCount: payload.seats.length },
        ...index.filter((m) => m.slotId !== slotId),
      ]
      storage.setItem(PREFIX + '__index__', JSON.stringify(next))
    },
    async list() {
      const raw = storage.getItem(PREFIX + '__index__')
      if (!raw) return []
      try {
        return JSON.parse(raw) as SaveMeta[]
      } catch {
        return []
      }
    },
  }
}

/** Local-first wrapper: write local immediately, sync remote in background. LWW by updatedAt. */
export function createSyncedSaveStore(local: SaveStore, remote: SaveStore): SaveStore {
  return {
    async load(slotId) {
      const [a, b] = await Promise.all([local.load(slotId), remote.load(slotId).catch(() => null)])
      if (!a) return b
      if (!b) return a
      return a.updatedAt >= b.updatedAt ? a : b
    },
    async save(slotId, game) {
      await local.save(slotId, game)
      void remote.save(slotId, game).catch(() => undefined)
    },
    async list() {
      const [a, b] = await Promise.all([local.list(), remote.list().catch(() => [])])
      const map = new Map<string, SaveMeta>()
      for (const m of [...a, ...b]) {
        const prev = map.get(m.slotId)
        if (!prev || m.updatedAt >= prev.updatedAt) map.set(m.slotId, m)
      }
      return [...map.values()].sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1))
    },
  }
}
