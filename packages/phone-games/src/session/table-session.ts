import {
  applyAction,
  createGame,
  getState,
  type Action,
  type GameEvent,
  type GameState,
  type PublicState,
} from '../engine/rummikub'
import { chooseAiAction } from '../ai/rule-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeRummikubHuman,
  recordPersonaPlay,
  resolveAiAction,
  resolveAiCoachStyle,
  type AiActionRequest,
} from '../ai/coach'
import { updateStyleProfile } from '../persist/coach-store'
import {
  candidateLinesForPersona,
  lineForPersona,
  resolveSeats,
  type BanterEvent,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { SavedGame, SaveStore } from '../persist/save-store'
import { rummikubEventsToPlayLog, type PlayLogEntry } from './play-log'

export type BanterLine = { seatId: string; name: string; text: string; at: string }

export type PendingBanter = {
  seatId: string
  displayName: string
  event: BanterEvent
  candidates: string[]
}

export type TableSession = {
  game: GameState
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  playLog: PlayLogEntry[]
  pendingBanter?: PendingBanter
}

export type PlayResult = { session: TableSession; error?: string }

let logSeq = 0
function logLine(
  seats: ResolvedSeat[],
  seatId: string | null,
  kind: string,
  text: string,
): PlayLogEntry {
  logSeq += 1
  const name = seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统'
  return {
    id: `rlog-${Date.now()}-${logSeq}`,
    at: new Date().toISOString(),
    seatId,
    name,
    kind,
    text,
  }
}

export function startSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): TableSession {
  const seed = opts.seed ?? `s-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('rummikub')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      logLine(seats, null, 'start', '拉密开局——把手牌组成合法组，先下完为胜。'),
      logLine(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewForHuman(session: TableSession): PublicState {
  return getState(session.game, session.humanSeatId)
}

export async function playHuman(
  session: TableSession,
  action: Action,
  opts?: { onChooseAiAction?: AiActionRequest<Action>['onChooseAiAction'] },
): Promise<PlayResult> {
  if (session.pendingBanter) return { session, error: '先让角色选完要不要说话' }
  const result = applyAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeRummikubHuman(action)
  if (patch) {
    updateStyleProfile('rummikub', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next: TableSession = {
    ...session,
    game: result.game,
    banter: [...session.banter, ...autoBanterFromEvents(session, result.events)],
    playLog: [...session.playLog, ...rummikubEventsToPlayLog(session.seats, result.events)],
    pendingBanter: undefined,
  }
  next = await advanceAi(next, 12, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('rummikub', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'rummikub')
  }
  return { session: next }
}

/** Continue after the host picks a line (or null = silent). */
export async function resolvePendingBanter(
  session: TableSession,
  text: string | null,
  opts?: { onChooseAiAction?: AiActionRequest<Action>['onChooseAiAction'] },
): Promise<TableSession> {
  const pending = session.pendingBanter
  if (!pending) return session
  let next: TableSession = { ...session, pendingBanter: undefined }
  if (text) {
    next = {
      ...next,
      banter: [
        ...next.banter,
        { seatId: pending.seatId, name: pending.displayName, text, at: new Date().toISOString() },
      ],
    }
  }
  return advanceAi(next, 12, opts)
}

export async function runAiUntilHumanOrEnd(
  session: TableSession,
  maxSteps = 12,
  opts?: { onChooseAiAction?: AiActionRequest<Action>['onChooseAiAction'] },
): Promise<TableSession> {
  return advanceAi({ ...session, pendingBanter: undefined }, maxSteps, opts)
}

async function advanceAi(
  session: TableSession,
  maxSteps = 12,
  opts?: { onChooseAiAction?: AiActionRequest<Action>['onChooseAiAction'] },
): Promise<TableSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.pendingBanter) break
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (seat.kind === 'human') break

    const { style, styleSummary } = resolveAiCoachStyle('rummikub', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'rummikub',
      rulesBrief: getRulesBrief('rummikub'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseAiAction(cur.game, seat.id, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyAction(cur.game, seat.id, a).ok,
    })
    let result = applyAction(cur.game, seat.id, action)
    let appliedAction: Action = action
    if (!result.ok) {
      appliedAction = cur.game.turnHadMeld ? { type: 'endTurn' } : { type: 'draw' }
      result = applyAction(cur.game, seat.id, appliedAction)
      if (!result.ok) break
    }
    recordPersonaPlay(seat.persona.id, 'rummikub', observeRummikubHuman(appliedAction))

    const speakEvents = result.events.filter((e) => e.type === 'drew' || e.type === 'played' || e.type === 'appended' || e.type === 'won')
    const mode = seat.persona.banterMode ?? 'auto'

    const playLog = [...cur.playLog, ...rummikubEventsToPlayLog(cur.seats, result.events)]

    if (mode === 'choose' && speakEvents.length > 0) {
      const ev = speakEvents[0]
      const banterEvent = toBanterEvent(ev)
      const candidates = candidateLinesForPersona(seat.persona, banterEvent)
      cur = {
        ...cur,
        game: result.game,
        banter: [...cur.banter, ...autoBanterFromEvents(cur, result.events.filter((e) => e.seatId !== seat.id))],
        playLog,
        pendingBanter: {
          seatId: seat.id,
          displayName: seat.displayName,
          event: banterEvent,
          candidates: candidates.length > 0 ? candidates : ['……', '哼。', '看我的。'],
        },
      }
      break
    }

    cur = {
      ...cur,
      game: result.game,
      banter: [...cur.banter, ...autoBanterFromEvents(cur, result.events)],
      playLog,
      pendingBanter: undefined,
    }
  }
  return cur
}

function toBanterEvent(ev: GameEvent): BanterEvent {
  return {
    type:
      ev.type === 'played' || ev.type === 'appended'
        ? ev.type === 'played'
          ? 'played'
          : 'appended'
        : (ev.type as BanterEvent['type']),
    seatId: ev.seatId,
    reason: ev.type === 'failed_meld' ? ev.reason : undefined,
  }
}

function autoBanterFromEvents(session: TableSession, events: GameEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat) continue
    const mode = seat.persona.banterMode ?? 'auto'
    if (mode === 'silent' || mode === 'choose') continue
    const banterEvent = toBanterEvent(ev)
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) {
      lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
    }
  }
  const win = events.find((e) => e.type === 'won')
  if (win) {
    for (const seat of session.seats) {
      if (seat.id === win.seatId) continue
      const mode = seat.persona.banterMode ?? 'auto'
      if (mode === 'silent' || mode === 'choose') continue
      const text = lineForPersona(seat.persona, { type: 'lost', seatId: seat.id })
      if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
    }
  }
  return lines
}

export function toSavedGame(session: TableSession, slotId: string): SavedGame {
  return {
    version: 1,
    slotId,
    updatedAt: new Date().toISOString(),
    game: session.game,
    seats: session.seats,
    humanSeatId: session.humanSeatId,
  }
}

export async function persistSession(store: SaveStore, session: TableSession, slotId: string) {
  await store.save(slotId, toSavedGame(session, slotId))
}

export function fromSavedGame(saved: SavedGame): TableSession {
  return {
    game: saved.game,
    seats: saved.seats,
    humanSeatId: saved.humanSeatId,
    banter: [],
    playLog: [],
  }
}
