import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

export const DATA_DIR = process.env.PHONE_GAMES_MCP_DIR
  || path.join(os.homedir(), '.phone-games-mcp')

const MATCH_FILE = () => path.join(DATA_DIR, 'match.json')
const INVITE_FILE = () => path.join(DATA_DIR, 'pending-invite.json')
const LS_FILE = () => path.join(DATA_DIR, 'localStorage.json')

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

export function installLocalStoragePolyfill() {
  ensureDir()
  let store: Record<string, string> = {}
  try {
    if (fs.existsSync(LS_FILE())) {
      store = JSON.parse(fs.readFileSync(LS_FILE(), 'utf8')) || {}
    }
  } catch {
    store = {}
  }
  const persist = () => {
    try {
      fs.writeFileSync(LS_FILE(), JSON.stringify(store, null, 2), 'utf8')
    } catch {
      /* ignore */
    }
  }
  const g = globalThis as typeof globalThis & { localStorage?: Storage }
  if (!g.localStorage) {
    g.localStorage = {
      get length() {
        return Object.keys(store).length
      },
      clear() {
        store = {}
        persist()
      },
      getItem(key: string) {
        return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
      },
      key(index: number) {
        return Object.keys(store)[index] ?? null
      },
      removeItem(key: string) {
        delete store[key]
        persist()
      },
      setItem(key: string, value: string) {
        store[key] = String(value)
        persist()
      },
    } as Storage
  }
}

export function loadMatch<T = unknown>(): T | null {
  try {
    if (!fs.existsSync(MATCH_FILE())) return null
    return JSON.parse(fs.readFileSync(MATCH_FILE(), 'utf8')) as T
  } catch {
    return null
  }
}

export function saveMatch(match: unknown | null) {
  ensureDir()
  if (match == null) {
    try {
      fs.unlinkSync(MATCH_FILE())
    } catch {
      /* ignore */
    }
    return
  }
  fs.writeFileSync(MATCH_FILE(), JSON.stringify(match, null, 2), 'utf8')
}

export function saveInvite(invite: unknown) {
  ensureDir()
  fs.writeFileSync(INVITE_FILE(), JSON.stringify(invite, null, 2), 'utf8')
}

export function readInvite(): unknown | null {
  try {
    if (!fs.existsSync(INVITE_FILE())) return null
    return JSON.parse(fs.readFileSync(INVITE_FILE(), 'utf8'))
  } catch {
    return null
  }
}
