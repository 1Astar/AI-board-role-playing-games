/**
 * Host-facing MCP match layer: start / public state / legal / apply / auto AI turn.
 * All board games share one serializable Match envelope.
 */
import type { GameId } from '../ui/GameHub'
import { findBoardGame } from './catalog'
import {
  applyAction,
  createGame,
  getState,
  listLegalActions,
  type Action,
  type GameState,
} from '../engine/rummikub'
import { chooseAiAction } from '../ai/rule-ai'
import {
  applyUnoAction,
  createUnoGame,
  getUnoState,
  listUnoLegalPlays,
  type UnoAction,
  type UnoGame,
} from '../engine/uno'
import { chooseUnoAiAction } from '../ai/uno-ai'
import {
  applyJokerAction,
  createJokerRun,
  previewScore,
  type JokerAction,
  type JokerRun,
} from '../engine/joker'
import {
  applyKittenAction,
  createKittenGame,
  getKittenState,
  listKittenLegal,
  type KittenAction,
  type KittenGame,
} from '../engine/kitten'
import { chooseKittenAiAction } from '../ai/kitten-ai'
import {
  applySplendorAction,
  createSplendorGame,
  getSplendorState,
  type SplendorAction,
  type SplendorGame,
} from '../engine/splendor'
import { chooseSplendorAiAction } from '../ai/splendor-ai'
import {
  applyMonopolyAction,
  createMonopolyGame,
  getMonopolyState,
  type MonopolyAction,
  type MonopolyGame,
  type MonopolyMode,
} from '../engine/monopoly'
import { chooseMonopolyAiAction } from '../ai/monopoly-ai'
import {
  applyFlip7Action,
  createFlip7Game,
  getFlip7State,
  type Flip7Action,
  type Flip7Game,
} from '../engine/flip7'
import { chooseFlip7AiAction } from '../ai/flip7-ai'
import {
  applyHotelAction,
  createHotelGame,
  getHotelState,
  type HotelAction,
  type HotelGame,
} from '../engine/hotel'
import { chooseHotelAiAction } from '../ai/hotel-ai'
import {
  applyRadishAction,
  createRadishGame,
  getRadishState,
  type RadishAction,
  type RadishGame,
} from '../engine/radish'
import { chooseRadishAiAction } from '../ai/radish-ai'
import {
  applyCarcassonneAction,
  createCarcassonneGame,
  getCarcassonneState,
  type CarcassonneAction,
  type CarcassonneGame,
} from '../engine/carcassonne'
import { chooseCarcassonneAiAction } from '../ai/carcassonne-ai'
import {
  applyMachiAction,
  createMachiGame,
  getMachiState,
  type MachiAction,
  type MachiGame,
} from '../engine/machi'
import { chooseMachiAiAction } from '../ai/machi-ai'
import {
  applyWondersDuelAction,
  createWondersDuelGame,
  getWondersDuelState,
  type WondersDuelAction,
  type WondersDuelGame,
} from '../engine/wondersDuel'
import { chooseWondersDuelAiAction } from '../ai/wonders-duel-ai'
import {
  applyBurgundyAction,
  createBurgundyGame,
  getBurgundyState,
  type BurgundyAction,
  type BurgundyGame,
} from '../engine/burgundy'
import { chooseBurgundyAiAction } from '../ai/burgundy-ai'
import { resolveSeats, type Persona, type ResolvedSeat, type SeatDraft } from '../session/personas'
import { getPoints, settleMatchPoints, type SettleSeat } from '../persist/points'
import {
  bumpGamesPlayed,
  applySignalPatch,
} from '../ai/coach/style'
import type { CoachGameId } from '../ai/coach/types'
import { updatePersonaStyleProfile } from '../persist/coach-store'

export type McpMatch = {
  id: string
  gameId: GameId
  seats: ResolvedSeat[]
  humanSeatId: string
  companionSeatId: string | null
  status: 'playing' | 'finished'
  banter: Array<{ seatId: string; text: string; at: number }>
  createdAt: number
  updatedAt: number
  /** Engine payload — shape depends on gameId */
  engine: unknown
}

export type McpResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string }

function nowId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function defaultDrafts(seatCount = 2): SeatDraft[] {
  const n = Math.min(4, Math.max(2, Math.round(Number(seatCount) || 2)))
  const drafts: SeatDraft[] = [{ kind: 'human', displayName: '你' }]
  for (let i = 1; i < n; i++) {
    drafts.push({ kind: 'ai', personaId: i === 1 ? 'companion' : undefined })
  }
  return drafts
}

function bindSeatIds<T extends { id: string }>(engineSeats: T[], resolved: ResolvedSeat[]) {
  engineSeats.forEach((s, i) => {
    if (resolved[i]) s.id = resolved[i].id
  })
}

function companionSeat(seats: ResolvedSeat[]): ResolvedSeat | null {
  return (
    seats.find((s) => s.persona?.id === 'companion' || s.displayName === 'Companion') ||
    seats.find((s) => s.kind === 'ai') ||
    null
  )
}

export function startMcpMatch(opts: {
  gameId: string
  personas?: Persona[]
  seatCount?: number
  seed?: string
}): McpResult<McpMatch> {
  const meta = findBoardGame(opts.gameId)
  if (!meta) return { ok: false, error: `unknown_game:${opts.gameId}` }
  if (!meta.playable) {
    return { ok: false, error: `not_playable_via_mcp:${meta.id}（请 board_open 进桌游大厅）` }
  }
  const gameId = meta.id
  const seed = opts.seed || `${gameId}-${Date.now()}`
  const drafts = defaultDrafts(opts.seatCount)
  const seats = resolveSeats(drafts, opts.personas || [], seed)
  const human = seats.find((s) => s.kind === 'human') || seats[0]
  const companion = companionSeat(seats)

  let engine: unknown
  try {
    engine = createEngine(gameId, seats, seed)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }

  const match: McpMatch = {
    id: nowId('mcp'),
    gameId,
    seats,
    humanSeatId: human.id,
    companionSeatId: companion?.id || null,
    status: 'playing',
    banter: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    engine,
  }
  return { ok: true, data: match }
}

function createEngine(gameId: GameId, seats: ResolvedSeat[], seed: string): unknown {
  const n = seats.length
  switch (gameId) {
    case 'rummikub': {
      const game = createGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'uno': {
      const game = createUnoGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'joker':
      return createJokerRun({ seed })
    case 'kitten': {
      const game = createKittenGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'splendor': {
      const game = createSplendorGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'monopoly':
    case 'monopolySpicy': {
      const mode: MonopolyMode = gameId === 'monopolySpicy' ? 'spicy' : 'normal'
      const game = createMonopolyGame({ seatCount: n, seed, mode })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'flip7': {
      const game = createFlip7Game({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'hotel': {
      const game = createHotelGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'radish': {
      const game = createRadishGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'carcassonne': {
      const game = createCarcassonneGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'machi': {
      const game = createMachiGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    case 'wondersDuel': {
      const ids: [string, string] = [seats[0]?.id || 'seat-0', seats[1]?.id || 'seat-1']
      return createWondersDuelGame({ seed, seatIds: ids })
    }
    case 'burgundy': {
      const game = createBurgundyGame({ seatCount: n, seed })
      bindSeatIds(game.seats, seats)
      return game
    }
    default:
      throw new Error(`unsupported:${gameId}`)
  }
}

function touch(match: McpMatch, engine: unknown, finished = false): McpMatch {
  return {
    ...match,
    engine,
    status: finished ? 'finished' : match.status,
    updatedAt: Date.now(),
  }
}

function isFinished(gameId: GameId, engine: unknown): boolean {
  const g = engine as { status?: string; winnerSeatId?: string | null; finished?: boolean }
  if (g?.status === 'finished' || g?.finished === true) return true
  if (gameId === 'joker') {
    const run = engine as JokerRun
    return run?.status === 'won_run' || run?.status === 'lost'
  }
  return false
}

export function getMcpPublicState(match: McpMatch, viewerSeatId?: string): McpResult {
  const viewer = viewerSeatId || match.companionSeatId || match.humanSeatId
  try {
    const data = publicState(match, viewer)
    return {
      ok: true,
      data: {
        matchId: match.id,
        gameId: match.gameId,
        title: findBoardGame(match.gameId)?.title,
        status: match.status,
        seats: match.seats.map((s) => ({
          id: s.id,
          kind: s.kind,
          name: s.displayName,
          personaId: s.persona?.id,
        })),
        humanSeatId: match.humanSeatId,
        companionSeatId: match.companionSeatId,
        viewerSeatId: viewer,
        banter: match.banter.slice(-6),
        state: data,
      },
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function publicState(match: McpMatch, viewer: string): unknown {
  switch (match.gameId) {
    case 'rummikub':
      return getState(match.engine as GameState, viewer)
    case 'uno':
      return getUnoState(match.engine as UnoGame, viewer)
    case 'joker': {
      const run = match.engine as JokerRun
      return {
        money: run.money,
        status: run.status,
        jokers: run.jokers,
        handCount: run.hand?.length ?? 0,
        hand: run.hand,
        blind: run.blind,
        preview: (() => {
          try {
            const ids = (run.hand || []).slice(0, 5).map((c) => c.id)
            return ids.length ? previewScore(run, ids) : null
          } catch {
            return null
          }
        })(),
        shop: run.shop,
        lastScore: run.lastScore,
      }
    }
    case 'kitten':
      return getKittenState(match.engine as KittenGame, viewer)
    case 'splendor':
      return getSplendorState(match.engine as SplendorGame, viewer)
    case 'monopoly':
    case 'monopolySpicy':
      return getMonopolyState(match.engine as MonopolyGame, viewer)
    case 'flip7':
      return getFlip7State(match.engine as Flip7Game, viewer)
    case 'hotel':
      return getHotelState(match.engine as HotelGame, viewer)
    case 'radish':
      return getRadishState(match.engine as RadishGame, viewer)
    case 'carcassonne':
      return getCarcassonneState(match.engine as CarcassonneGame, viewer)
    case 'machi':
      return getMachiState(match.engine as MachiGame, viewer)
    case 'wondersDuel':
      return getWondersDuelState(match.engine as WondersDuelGame, viewer)
    case 'burgundy':
      return getBurgundyState(match.engine as BurgundyGame, viewer)
    default:
      throw new Error(`unsupported:${match.gameId}`)
  }
}

export function listMcpLegal(match: McpMatch, seatId?: string): McpResult {
  const sid = seatId || match.companionSeatId || match.humanSeatId
  if (match.status !== 'playing') return { ok: false, error: 'match_finished' }
  try {
    return { ok: true, data: { seatId: sid, ...legalBundle(match, sid) } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function legalBundle(match: McpMatch, seatId: string): { actions: unknown[]; schemaHint: string } {
  switch (match.gameId) {
    case 'rummikub':
      return {
        actions: listLegalActions(match.engine as GameState, seatId),
        schemaHint: '{type:"draw"|"meld"|"append"|"endTurn", ...}',
      }
    case 'uno': {
      const game = match.engine as UnoGame
      const plays = listUnoLegalPlays(game, seatId)
      const actions: UnoAction[] = plays.map((c) =>
        c.kind === 'wild' ? { type: 'play', cardId: c.id, chosenColor: 'red' } : { type: 'play', cardId: c.id },
      )
      actions.push({ type: 'draw' })
      if (game.awaitingColorChoice) {
        for (const color of ['red', 'yellow', 'green', 'blue'] as const) {
          actions.push({ type: 'chooseColor', color })
        }
      }
      return { actions, schemaHint: '{type:"play"|"draw"|"chooseColor", cardId?, chosenColor?/color?}' }
    }
    case 'kitten':
      return {
        actions: listKittenLegal(match.engine as KittenGame, seatId),
        schemaHint: '{type:"draw"|"play"|"pair"|"favor"|"nope"|"explode_resolve", ...}',
      }
    case 'joker':
      return {
        actions: [],
        schemaHint: '{type:"play"|"discard"|"buyJoker"|"sellJoker"|"rerollShop"|"leaveShop", cardIds?, jokerId?}',
      }
    case 'splendor':
      return {
        actions: [],
        schemaHint: '{type:"take3"|"take2"|"buy"|"reserve"|"noble", gems?, cardId?, nobleId?}',
      }
    case 'monopoly':
    case 'monopolySpicy':
      return {
        actions: [],
        schemaHint: '{type:"roll"|"buy"|"skipBuy"|"pay"|"drawCard"|"truth"|"task"|"safeWord"|"endTurn", ...}',
      }
    case 'flip7':
      return {
        actions: [],
        schemaHint: '{type:"flip"|"stay"|"bustAck"}',
      }
    case 'hotel':
      return {
        actions: [],
        schemaHint: '{type:"roll"|"assign"|"hire"|"politics"|"emperor"|"endRound", ...}',
      }
    case 'radish':
      return {
        actions: [],
        schemaHint: '{type:"draw"|"play"|"peek"|"shuffle"|"pass", cardId?}',
      }
    case 'carcassonne':
      return {
        actions: [],
        schemaHint: '{type:"placeTile"|"placeMeeple"|"passMeeple"|"endTurn", ...}',
      }
    case 'machi':
      return {
        actions: [],
        schemaHint: '{type:"roll"|"buy"|"pass", buildingId?}',
      }
    case 'wondersDuel':
      return {
        actions: [],
        schemaHint: '{type:"take"|"buildWonder"|"discard"|"chooseWonder", cardId?, wonderId?}',
      }
    case 'burgundy':
      return {
        actions: [],
        schemaHint: '{type:"take"|"place"|"pass", ...}',
      }
    default:
      return { actions: [], schemaHint: 'see engine action types' }
  }
}

export function applyMcpAction(
  match: McpMatch,
  seatId: string,
  action: unknown,
): McpResult<McpMatch> {
  if (match.status !== 'playing') return { ok: false, error: 'match_finished' }
  if (!action || typeof action !== 'object') return { ok: false, error: 'action_required' }
  try {
    const nextEngine = applyEngine(match.gameId, match.engine, seatId, action)
    const finished = isFinished(match.gameId, nextEngine)
    return { ok: true, data: touch(match, nextEngine, finished) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function applyEngine(gameId: GameId, engine: unknown, seatId: string, action: unknown): unknown {
  switch (gameId) {
    case 'rummikub': {
      const r = applyAction(engine as GameState, seatId, action as Action)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'uno': {
      const r = applyUnoAction(engine as UnoGame, seatId, action as UnoAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'joker': {
      const r = applyJokerAction(engine as JokerRun, action as JokerAction)
      if (!r.ok) throw new Error(r.error)
      return r.run
    }
    case 'kitten': {
      const r = applyKittenAction(engine as KittenGame, seatId, action as KittenAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'splendor': {
      const r = applySplendorAction(engine as SplendorGame, seatId, action as SplendorAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'monopoly':
    case 'monopolySpicy': {
      const r = applyMonopolyAction(engine as MonopolyGame, seatId, action as MonopolyAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'flip7': {
      const r = applyFlip7Action(engine as Flip7Game, seatId, action as Flip7Action)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'hotel': {
      const r = applyHotelAction(engine as HotelGame, seatId, action as HotelAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'radish': {
      const r = applyRadishAction(engine as RadishGame, seatId, action as RadishAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'carcassonne': {
      const r = applyCarcassonneAction(engine as CarcassonneGame, seatId, action as CarcassonneAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'machi': {
      const r = applyMachiAction(engine as MachiGame, seatId, action as MachiAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'wondersDuel': {
      const r = applyWondersDuelAction(engine as WondersDuelGame, seatId, action as WondersDuelAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    case 'burgundy': {
      const r = applyBurgundyAction(engine as BurgundyGame, seatId, action as BurgundyAction)
      if (!r.ok) throw new Error(r.error)
      return r.game
    }
    default:
      throw new Error(`unsupported:${gameId}`)
  }
}

/** Auto-pick a legal/AI action for the given seat (companion / AI turn helper). */
export function autoPlayMcpSeat(match: McpMatch, seatId?: string): McpResult<{ match: McpMatch; action: unknown }> {
  const sid = seatId || match.companionSeatId
  if (!sid) return { ok: false, error: 'no_companion_seat' }
  if (match.status !== 'playing') return { ok: false, error: 'match_finished' }
  let action: unknown
  try {
    action = chooseEngineAction(match.gameId, match.engine, sid)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  if (!action) return { ok: false, error: 'no_ai_action' }
  const applied = applyMcpAction(match, sid, action)
  if (!applied.ok) return applied
  return { ok: true, data: { match: applied.data, action } }
}

function chooseEngineAction(gameId: GameId, engine: unknown, seatId: string): unknown {
  switch (gameId) {
    case 'rummikub':
      return chooseAiAction(engine as GameState, seatId)
    case 'uno':
      return chooseUnoAiAction(engine as UnoGame, seatId)
    case 'kitten':
      return chooseKittenAiAction(engine as KittenGame, seatId)
    case 'splendor':
      return chooseSplendorAiAction(engine as SplendorGame, seatId)
    case 'monopoly':
    case 'monopolySpicy':
      return chooseMonopolyAiAction(engine as MonopolyGame, seatId)
    case 'flip7':
      return chooseFlip7AiAction(engine as Flip7Game, seatId)
    case 'hotel':
      return chooseHotelAiAction(engine as HotelGame, seatId)
    case 'radish':
      return chooseRadishAiAction(engine as RadishGame, seatId)
    case 'carcassonne':
      return chooseCarcassonneAiAction(engine as CarcassonneGame, seatId)
    case 'machi':
      return chooseMachiAiAction(engine as MachiGame, seatId)
    case 'wondersDuel':
      return chooseWondersDuelAiAction(engine as WondersDuelGame, seatId)
    case 'burgundy':
      return chooseBurgundyAiAction(engine as BurgundyGame, seatId)
    case 'joker':
      return {
        type: 'play',
        cardIds: ((engine as JokerRun).hand || []).slice(0, 5).map((c) => c.id),
      }
    default:
      return null
  }
}

export function appendMcpBanter(match: McpMatch, seatId: string, text: string): McpMatch {
  const line = String(text || '').trim().slice(0, 200)
  if (!line) return match
  return {
    ...match,
    banter: [...match.banter, { seatId, text: line, at: Date.now() }].slice(-40),
    updatedAt: Date.now(),
  }
}

export function getMcpPointsSnapshot() {
  try {
    const p = getPoints()
    return {
      total: p.total,
      history: (p.history || []).slice(-8),
      personaPockets: p.personaPockets || {},
    }
  } catch {
    return { total: 0, history: [], personaPockets: {} }
  }
}

function engineHandCount(engine: unknown, seatId: string): number {
  const seats = (engine as { seats?: Array<{ id: string; hand?: unknown[] }> })?.seats
  if (!Array.isArray(seats)) return 0
  const seat = seats.find((s) => s.id === seatId)
  return Array.isArray(seat?.hand) ? seat.hand.length : 0
}

function engineWinnerId(engine: unknown): string | null {
  const g = engine as { winnerSeatId?: string | null; status?: string }
  if (g.winnerSeatId) return g.winnerSeatId
  return null
}

export function settleSeatsFromMcpMatch(match: McpMatch): SettleSeat[] {
  if (match.gameId === 'joker') {
    const run = match.engine as JokerRun
    const won = run.status === 'won_run'
    return [
      {
        seatId: match.humanSeatId,
        displayName: match.seats.find((s) => s.id === match.humanSeatId)?.displayName || '你',
        personaId: 'human',
        kind: 'human',
        handCount: run.hand?.length ?? 0,
        isWinner: won,
      },
    ]
  }
  const winner = engineWinnerId(match.engine)
  return match.seats.map((s) => ({
    seatId: s.id,
    displayName: s.displayName,
    personaId: s.persona?.id || s.id,
    kind: s.kind,
    handCount: engineHandCount(match.engine, s.id),
    isWinner: winner ? winner === s.id : false,
  }))
}

/** Settle table points (+ host heart hook) when MCP match finishes. */
export function settleMcpMatchIfFinished(match: McpMatch) {
  if (match.status !== 'finished' && !isFinished(match.gameId, match.engine)) {
    return { ok: false as const, error: 'not_finished' }
  }
  const meta = findBoardGame(match.gameId)
  const result = settleMatchPoints({
    gameId: match.id,
    gameLabel: meta?.title || match.gameId,
    seats: settleSeatsFromMcpMatch(match),
  })
  return { ok: true as const, result }
}

const COACH_GAMES = new Set<string>([
  'rummikub',
  'uno',
  'joker',
  'kitten',
  'radish',
  'splendor',
  'monopoly',
  'monopolySpicy',
  'flip7',
  'hotel',
  'carcassonne',
  'machi',
  'wondersDuel',
  'burgundy',
])

/** Grow the companion AI's own style memory after it plays a turn. */
export function noteCompanionStyleAfterAction(match: McpMatch, action: unknown) {
  if (!COACH_GAMES.has(match.gameId)) return null
  const gameId = match.gameId as CoachGameId
  const type = String((action as { type?: string })?.type || 'move')
  return updatePersonaStyleProfile('companion', gameId, (p) =>
    bumpGamesPlayed(
      applySignalPatch(p, {
        note: `出过 ${type}`,
        aggression: type === 'play' || type === 'take' || type === 'buy' ? 0.62 : 0.45,
        risk: type === 'draw' || type === 'flip' ? 0.55 : 0.48,
      }),
    ),
  )
}

