import {
  applyMonopolyAction,
  createMonopolyGame,
  getMonopolyState,
  TILE_LABEL,
  type Flavor,
  type MonopolyAction,
  type MonopolyEvent,
  type MonopolyGame,
  type MonopolyMode,
  type MonopolyPublicState,
} from '../engine/monopoly'
import { chooseMonopolyAiAction } from '../ai/monopoly-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeMonopolyHuman,
  recordPersonaPlay,
  resolveAiAction,
  resolveAiCoachStyle,
  type AiActionRequest,
  type CoachGameId,
} from '../ai/coach'
import { updateStyleProfile } from '../persist/coach-store'
import {
  lineForPersona,
  resolveSeats,
  type BanterEvent,
  type Persona,
  type ResolvedSeat,
  type SeatDraft,
} from './personas'
import type { BanterLine } from './table-session'
import type { PlayLogEntry } from './play-log'

export type MonopolySession = {
  game: MonopolyGame
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  playLog: PlayLogEntry[]
}

let seq = 0
function log(
  seats: ResolvedSeat[],
  seatId: string | null,
  kind: string,
  text: string,
): PlayLogEntry {
  seq += 1
  return {
    id: `mlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: MonopolyEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'rolled')
      out.push(log(seats, ev.seatId, 'rolled', `${name} 掷出 ${ev.dice}，到 ${TILE_LABEL[ev.tile]}`))
    else if (ev.type === 'prompt') out.push(log(seats, ev.seatId, 'prompt', ev.text))
    else if (ev.type === 'coins')
      out.push(log(seats, ev.seatId, 'coins', `${name} ${ev.delta >= 0 ? '+' : ''}${ev.delta} 币（${ev.reason}）`))
    else if (ev.type === 'claimed') out.push(log(seats, ev.seatId, 'claimed', `${name} 占下第 ${ev.tile} 格`))
    else if (ev.type === 'card') out.push(log(seats, ev.seatId, 'card', `${name} 摸到「${ev.name}」`))
    else if (ev.type === 'playedCard') out.push(log(seats, ev.seatId, 'card', `${name} 打出「${ev.name}」`))
    else if (ev.type === 'jailed') out.push(log(seats, ev.seatId, 'jail', `${name} 进监狱`))
    else if (ev.type === 'stopped') out.push(log(seats, ev.seatId, 'stop', `${name} 喊了 404，全场停`))
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 币最多，通吃`))
  }
  return out
}

function eventsToBanter(session: MonopolySession, events: MonopolyEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'won' && ev.type !== 'claimed' && ev.type !== 'jailed') continue
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat || (seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'won' ? 'won' : 'played',
      seatId: ev.seatId,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startMonopolySession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
  mode?: MonopolyMode
  flavor?: Flavor
}): MonopolySession {
  const seed = opts.seed ?? `mono-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts.slice(0, 2), opts.personas ?? [], seed)
  if (seats.length < 2) {
    throw new Error('大富翁需要 2 个座位')
  }
  const game = createMonopolyGame({
    seatCount: 2,
    seed,
    mode: opts.mode ?? 'normal',
    flavor: opts.flavor ?? 'medium',
  })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const opener =
    game.mode === 'spicy'
      ? '【成人向】涩涩大富翁——任务已写进包里。掷骰、踩格、攒币；双方自愿。喊 404 立刻停。'
      : '清版大富翁开局——掷骰占格、抽卡收租，轻松一局比谁币多。'
  const coachId: CoachGameId = game.mode === 'spicy' ? 'monopolySpicy' : 'monopoly'
  const brief = getRulesBrief(coachId)
  return {
    game,
    seats: seats.slice(0, 2),
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', opener),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

function coachGameId(session: MonopolySession): CoachGameId {
  return session.game.mode === 'spicy' ? 'monopolySpicy' : 'monopoly'
}

export function viewMonopoly(session: MonopolySession): MonopolyPublicState {
  return getMonopolyState(session.game, session.humanSeatId)
}

function withEvents(session: MonopolySession, game: MonopolyGame, events: MonopolyEvent[]): MonopolySession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runMonopolyAi(
  session: MonopolySession,
  maxSteps = 48,
  opts?: { onChooseAiAction?: AiActionRequest<MonopolyAction>['onChooseAiAction'] },
): Promise<MonopolySession> {
  let cur = session
  const gameId = coachGameId(cur)
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const pending = cur.game.pending
    if (pending && pending.seatId === cur.humanSeatId) break
    const seat = cur.seats[cur.game.currentSeatIndex]
    const actorId = pending?.seatId ?? seat?.id
    if (!actorId) break
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle(gameId, {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId,
      rulesBrief: getRulesBrief(gameId),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseMonopolyAiAction(cur.game, actorId, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyMonopolyAction(cur.game, actorId, a).ok,
    })
    const result = applyMonopolyAction(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, gameId, observeMonopolyHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playMonopolyHuman(
  session: MonopolySession,
  action: MonopolyAction,
  opts?: { onChooseAiAction?: AiActionRequest<MonopolyAction>['onChooseAiAction'] },
): Promise<{ session: MonopolySession; error?: string }> {
  const gameId = coachGameId(session)
  const result = applyMonopolyAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeMonopolyHuman(action)
  if (patch) {
    updateStyleProfile(gameId, (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runMonopolyAi(next, 48, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile(gameId, bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, gameId)
  }
  return { session: next }
}
