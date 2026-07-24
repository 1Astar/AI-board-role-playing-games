import {
  applyDetroitAction,
  createDetroitGame,
  getDetroitState,
  type DetroitAction,
  type DetroitGame,
  type DetroitPublicState,
} from '../engine/detroit'
import { chooseDetroitAiAction } from '../ai/detroit-ai'
import {
  applySignalPatch,
  getRulesBrief,
  observeDetroitHuman,
  resolveAiAction,
  type AiActionRequest,
} from '../ai/coach'
import { updateStyleProfile } from '../persist/coach-store'
import {
  resolveSeats,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { PlayLogEntry } from './play-log'

export type DetroitSession = {
  game: DetroitGame
  seats: ResolvedSeat[]
  humanSeatId: string
  /** human = you tap; ai = persona plays, you watch */
  control: 'human' | 'ai'
  playLog: PlayLogEntry[]
  aiPersonaId: string
}

let seq = 0
function log(seats: ResolvedSeat[], kind: string, text: string, seatId: string | null = null): PlayLogEntry {
  seq += 1
  return {
    id: `dlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? '玩家' : '系统',
    kind,
    text,
  }
}

export function startDetroitSession(opts: {
  personas?: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  aiPersonaId?: string
  control?: 'human' | 'ai'
  seed?: string
}): DetroitSession {
  const control = opts.control ?? 'human'
  const drafts: SeatDraft[] = [
    { kind: 'human', displayName: opts.humanSeat?.displayName ?? '你', personaId: opts.humanSeat?.personaId },
    { kind: 'ai', personaId: opts.aiPersonaId },
  ]
  const seats = resolveSeats(drafts, opts.personas ?? [], opts.seed ?? `detroit-${Date.now()}`)
  const ai = seats.find((s) => s.kind === 'ai') ?? seats[1]
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const game = createDetroitGame({ actor: control })
  const brief = getRulesBrief('detroit')
  return {
    game,
    seats,
    humanSeatId: human.id,
    control,
    aiPersonaId: ai.id,
    playLog: [
      log(seats, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
      log(seats, 'start', `开局《人质（精简）》· ${control === 'ai' ? `${ai.displayName} 主控` : '你主控'}`),
    ],
  }
}

export function viewDetroit(session: DetroitSession): DetroitPublicState {
  return getDetroitState(session.game)
}

export async function playDetroitHuman(
  session: DetroitSession,
  action: DetroitAction,
  opts?: { onChooseAiAction?: AiActionRequest<DetroitAction>['onChooseAiAction'] },
): Promise<{ session: DetroitSession; error?: string }> {
  if (session.control === 'ai') {
    return { session, error: '当前是人设代打，点「让 AI 选一步」' }
  }
  const prev = getDetroitState(session.game)
  const result = applyDetroitAction(session.game, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeDetroitHuman(action)
  if (patch) updateStyleProfile('detroit', (p) => applySignalPatch(p, patch))
  const label = prev.choices.find((c) => c.id === action.choiceId)?.text ?? action.choiceId
  let next: DetroitSession = {
    ...session,
    game: result.game,
    playLog: [...session.playLog, log(session.seats, 'choose', `你选择：${label}`, session.humanSeatId)],
  }
  if (result.game.status === 'finished') {
    const end = getDetroitState(result.game).ending
    next = {
      ...next,
      playLog: [...next.playLog, log(session.seats, 'end', `结局：${end?.title ?? ''}`)],
    }
  }
  void opts
  return { session: next }
}

export async function playDetroitAiStep(
  session: DetroitSession,
  opts?: { onChooseAiAction?: AiActionRequest<DetroitAction>['onChooseAiAction'] },
): Promise<{ session: DetroitSession; error?: string }> {
  if (session.game.status !== 'playing') return { session, error: '已结束' }
  const ai = session.seats.find((s) => s.id === session.aiPersonaId) ?? session.seats.find((s) => s.kind === 'ai')
  if (!ai) return { session, error: '没有 AI 座位' }

  const prev = getDetroitState(session.game)
  const action = await resolveAiAction({
    gameId: 'detroit',
    rulesBrief: getRulesBrief('detroit'),
    styleSummary: `人设 ${ai.displayName}（${ai.persona.tone ?? 'tease'}）正在玩人质章`,
    persona: { id: ai.persona.id, name: ai.displayName, prompt: ai.persona.prompt },
    seatId: ai.id,
    heuristic: () => chooseDetroitAiAction(session.game, ai.persona),
    onChooseAiAction: opts?.onChooseAiAction,
    isLegal: (a) => applyDetroitAction(session.game, a).ok,
  })

  const result = applyDetroitAction(session.game, action)
  if (!result.ok) return { session, error: result.error }
  const label = prev.choices.find((c) => c.id === action.choiceId)?.text ?? action.choiceId
  let next: DetroitSession = {
    ...session,
    game: result.game,
    playLog: [...session.playLog, log(session.seats, 'ai', `${ai.displayName} 选择：${label}`, ai.id)],
  }
  if (result.game.status === 'finished') {
    const end = getDetroitState(result.game).ending
    next = {
      ...next,
      playLog: [...next.playLog, log(session.seats, 'end', `结局：${end?.title ?? ''}`)],
    }
  }
  return { session: next }
}

/** Auto-run AI until chapter ends (watch mode). */
export async function runDetroitAiToEnd(
  session: DetroitSession,
  opts?: { onChooseAiAction?: AiActionRequest<DetroitAction>['onChooseAiAction']; maxSteps?: number },
): Promise<DetroitSession> {
  let cur = session
  const max = opts?.maxSteps ?? 24
  for (let i = 0; i < max; i++) {
    if (cur.game.status !== 'playing') break
    const step = await playDetroitAiStep(cur, opts)
    if (step.error) break
    cur = step.session
  }
  return cur
}
