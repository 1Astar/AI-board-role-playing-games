import {
  applyKittenAction,
  createKittenGame,
  getKittenState,
  kittenLabel,
  type KittenAction,
  type KittenEvent,
  type KittenGame,
  type KittenPublicState,
} from '../engine/kitten'
import { chooseKittenAiAction } from '../ai/kitten-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeKittenHuman,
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

export type KittenSession = {
  game: KittenGame
  seats: ResolvedSeat[]
  humanSeatId: string
  banter: BanterLine[]
  playLog: PlayLogEntry[]
}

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
    id: `klog-${Date.now()}-${logSeq}`,
    at: new Date().toISOString(),
    seatId,
    name,
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: KittenEvent[]): PlayLogEntry[] {
  const lines: PlayLogEntry[] = []
  for (const ev of events) {
    if (ev.type === 'played') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      lines.push(logLine(seats, ev.seatId, 'played', `${name} 打出 ${kittenLabel(ev.kind)}`))
    } else if (ev.type === 'drew') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      if (ev.kind === 'exploding') {
        lines.push(logLine(seats, ev.seatId, 'drew', `${name} 摸到了……爆炸猫！`))
      } else {
        lines.push(logLine(seats, ev.seatId, 'drew', `${name} 摸了一张牌`))
      }
    } else if (ev.type === 'defused') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      lines.push(logLine(seats, ev.seatId, 'defused', `${name} 拆弹成功，猫暂时忍住了`))
    } else if (ev.type === 'exploded') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      lines.push(logLine(seats, ev.seatId, 'exploded', `${name} 被一只猫炸飞了`))
    } else if (ev.type === 'won') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      lines.push(logLine(seats, ev.seatId, 'won', `${name} 活到了最后`))
    } else if (ev.type === 'inserted') {
      const name = seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId
      lines.push(logLine(seats, ev.seatId, 'inserted', `${name} 把猫塞回了牌堆`))
    }
  }
  return lines
}

function eventsToBanter(session: KittenSession, events: KittenEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'exploded' && ev.type !== 'defused' && ev.type !== 'won' && ev.type !== 'played') continue
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat) continue
    if ((seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'exploded' ? 'lost' : ev.type === 'won' ? 'won' : 'played',
      seatId: ev.seatId,
    }
    const text =
      ev.type === 'exploded'
        ? lineForPersona(seat.persona, banterEvent) ?? '……喵？'
        : lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startKittenSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): KittenSession {
  const seed = opts.seed ?? `kitten-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createKittenGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('kitten')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      logLine(seats, null, 'start', '我想看你被一只猫炸飞。'),
      logLine(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewKitten(session: KittenSession): KittenPublicState {
  return getKittenState(session.game, session.humanSeatId)
}

function withEvents(session: KittenSession, game: KittenGame, events: KittenEvent[]): KittenSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runKittenAi(
  session: KittenSession,
  maxSteps = 24,
  opts?: { onChooseAiAction?: AiActionRequest<KittenAction>['onChooseAiAction'] },
): Promise<KittenSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    if (cur.game.awaitingInsert) {
      const seat = cur.seats.find((s) => s.id === cur.game.awaitingInsert!.seatId)
      if (!seat || seat.kind === 'human') break
    } else {
      const seat = cur.seats[cur.game.currentSeatIndex]
      if (!seat || seat.kind === 'human' || !cur.game.seats.find((s) => s.id === seat.id)?.alive) break
    }
    const actorId = cur.game.awaitingInsert?.seatId ?? cur.seats[cur.game.currentSeatIndex].id
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('kitten', {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'kitten',
      rulesBrief: getRulesBrief('kitten'),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseKittenAiAction(cur.game, actorId, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyKittenAction(cur.game, actorId, a).ok,
    })
    const result = applyKittenAction(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, 'kitten', observeKittenHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playKittenHuman(
  session: KittenSession,
  action: KittenAction,
  opts?: { onChooseAiAction?: AiActionRequest<KittenAction>['onChooseAiAction'] },
): Promise<{ session: KittenSession; error?: string }> {
  const result = applyKittenAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeKittenHuman(action)
  if (patch) {
    updateStyleProfile('kitten', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runKittenAi(next, 24, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('kitten', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'kitten')
  }
  return { session: next }
}
