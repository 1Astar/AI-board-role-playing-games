import { emptyProfile } from '../ai/coach/style'
import type { CoachGameId, CoachStore, StyleProfile } from '../ai/coach/types'

const KEY = 'phone-games:coach:style:v1'
const PERSONA_KEY = 'phone-games:coach:style:persona:v1'

export function loadCoachStore(storage: Storage = globalThis.localStorage): CoachStore {
  try {
    const raw = storage.getItem(KEY)
    if (!raw) return {}
    return JSON.parse(raw) as CoachStore
  } catch {
    return {}
  }
}

export function saveCoachStore(store: CoachStore, storage: Storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(store))
  } catch {
    /* ignore */
  }
}

export function getStyleProfile(
  gameId: CoachGameId,
  storage: Storage = globalThis.localStorage,
): StyleProfile {
  return loadCoachStore(storage)[gameId] ?? emptyProfile()
}

export function updateStyleProfile(
  gameId: CoachGameId,
  updater: (p: StyleProfile) => StyleProfile,
  storage: Storage = globalThis.localStorage,
): StyleProfile {
  const store = loadCoachStore(storage)
  const next = updater(store[gameId] ?? emptyProfile())
  store[gameId] = next
  saveCoachStore(store, storage)
  return next
}

type PersonaStyleStore = Record<string, CoachStore>

function loadPersonaStore(storage: Storage = globalThis.localStorage): PersonaStyleStore {
  try {
    const raw = storage.getItem(PERSONA_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as PersonaStyleStore
  } catch {
    return {}
  }
}

function savePersonaStore(store: PersonaStyleStore, storage: Storage = globalThis.localStorage) {
  try {
    storage.setItem(PERSONA_KEY, JSON.stringify(store))
  } catch {
    /* ignore */
  }
}

/** AI personas keep a separate style memory from the human. */
export function getPersonaStyleProfile(
  personaId: string,
  gameId: CoachGameId,
  storage: Storage = globalThis.localStorage,
): StyleProfile {
  const pid = String(personaId || '').trim()
  if (!pid) return emptyProfile()
  return loadPersonaStore(storage)[pid]?.[gameId] ?? emptyProfile()
}

export function updatePersonaStyleProfile(
  personaId: string,
  gameId: CoachGameId,
  updater: (p: StyleProfile) => StyleProfile,
  storage: Storage = globalThis.localStorage,
): StyleProfile {
  const pid = String(personaId || '').trim()
  if (!pid) return emptyProfile()
  const root = loadPersonaStore(storage)
  const bag = { ...(root[pid] || {}) }
  const next = updater(bag[gameId] ?? emptyProfile())
  bag[gameId] = next
  root[pid] = bag
  savePersonaStore(root, storage)
  return next
}
