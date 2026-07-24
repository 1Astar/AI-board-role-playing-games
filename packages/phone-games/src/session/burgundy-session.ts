import {
  applyBurgundyAction,
  colorLabel,
  createBurgundyGame,
  getBurgundyState,
  type BurgundyAction,
  type BurgundyEvent,
  type BurgundyGame,
  type BurgundyPublicState,
} from '../engine/burgundy'
import { chooseBurgundyAiAction } from '../ai/burgundy-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeBurgundyHuman,
  recordPersonaPlay,
  resolveAiAction,
  resolveAiCoachStyle,
  type AiActionRequest,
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

export type BurgundySession = {
  game: BurgundyGame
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
    id: `blog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: BurgundyEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'rolled')
      out.push(log(seats, ev.seatId, 'roll', `${name} 掷出 ${ev.dice[0]} / ${ev.dice[1]}`))
    else if (ev.type === 'took')
      out.push(
        log(seats, ev.seatId, 'take', `${name} 拿了 ${colorLabel(ev.color)}${ev.value}`),
      )
    else if (ev.type === 'placed')
      out.push(
        log(
          seats,
          ev.seatId,
          'place',
          `${name} 放置板块（+${ev.points} 分${ev.coins ? ` · +${ev.coins} 银币` : ''}）`,
        ),
      )
    else if (ev.type === 'phaseEnded') out.push(log(seats, null, 'phase', `进入第 ${ev.phase} 阶段`))
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 总分最高，胜出`))
  }
  return out
}

function eventsToBanter(session: BurgundySession, events: BurgundyEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'placed' && ev.type !== 'won') continue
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

export function startBurgundySession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): BurgundySession {
  const seed = opts.seed ?? `burgundy-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createBurgundyGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('burgundy')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '勃艮第城堡——掷骰、填格、攒分，六阶段见分晓。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewBurgundy(session: BurgundySession): BurgundyPublicState {
  return getBurgundyState(session.game, session.humanSeatId)
}

function withEvents(session: BurgundySession, game: BurgundyGame, events: BurgundyEvent[]): BurgundySession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runBurgundyAi(
  session: BurgundySession,
  maxSteps = 96,
  opts?: { onChooseAiAction?: AiActionRequest<BurgundyAction>['onChooseAiAction'] },
): Promise<BurgundySession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (!seat || seat.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('burgundy', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'burgundy',
      rulesBrief: getRulesBrief('burgundy'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseBurgundyAiAction(cur.game, seat.id),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyBurgundyAction(cur.game, seat.id, a).ok,
    })
    const result = applyBurgundyAction(cur.game, seat.id, action)
    if (!result.ok) break
    recordPersonaPlay(seat.persona.id, 'burgundy', observeBurgundyHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playBurgundyHuman(
  session: BurgundySession,
  action: BurgundyAction,
  opts?: { onChooseAiAction?: AiActionRequest<BurgundyAction>['onChooseAiAction'] },
): Promise<{ session: BurgundySession; error?: string }> {
  const result = applyBurgundyAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeBurgundyHuman(action)
  if (patch) {
    updateStyleProfile('burgundy', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runBurgundyAi(next, 96, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('burgundy', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'burgundy')
  }
  return { session: next }
}
