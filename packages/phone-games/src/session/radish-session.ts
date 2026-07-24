import {
  applyRadishAction,
  createRadishGame,
  getRadishState,
  radishLabel,
  type RadishAction,
  type RadishEvent,
  type RadishGame,
  type RadishPublicState,
} from '../engine/radish'
import { chooseRadishAiAction } from '../ai/radish-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeRadishHuman,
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

export type RadishSession = {
  game: RadishGame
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
    id: `rlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: RadishEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'played')
      out.push(log(seats, ev.seatId, 'played', `${name} 打出 ${radishLabel(ev.kind)}`))
    else if (ev.type === 'drew') {
      if (ev.kind === 'poop') out.push(log(seats, ev.seatId, 'drew', `${name} 摸到了……粑粑！`))
      else out.push(log(seats, ev.seatId, 'drew', `${name} 摸了一张牌`))
    } else if (ev.type === 'cleaned')
      out.push(log(seats, ev.seatId, 'clean', `${name} 扫除成功，把粑粑塞回去`))
    else if (ev.type === 'pooped') out.push(log(seats, ev.seatId, 'poop', `${name} 踩到粑粑，出局了`))
    else if (ev.type === 'peeked')
      out.push(log(seats, ev.seatId, 'peek', `${name} 看穿了牌堆顶 ${ev.count} 张`))
    else if (ev.type === 'divined')
      out.push(
        log(
          seats,
          ev.seatId,
          'divine',
          ev.index == null ? `${name} 占卜：暂时没有粑粑？` : `${name} 占卜：第 ${ev.index + 1} 张是粑粑`,
        ),
      )
    else if (ev.type === 'inserted')
      out.push(log(seats, ev.seatId, 'insert', `${name} 把粑粑塞回第 ${ev.index} 位`))
    else if (ev.type === 'vetoed') out.push(log(seats, ev.seatId, 'veto', `${name} 否决了！`))
    else if (ev.type === 'swapped') {
      const a = seats.find((s) => s.id === ev.a)?.displayName ?? ev.a
      const b = seats.find((s) => s.id === ev.b)?.displayName ?? ev.b
      out.push(log(seats, ev.a, 'swap', `${a} 与 ${b} 交换了手牌`))
    } else if (ev.type === 'tookCard') {
      const a = seats.find((s) => s.id === ev.to)?.displayName ?? ev.to
      out.push(log(seats, ev.to, 'demand', `${a} 索要到一张牌`))
    } else if (ev.type === 'commanded') {
      const a = seats.find((s) => s.id === ev.to)?.displayName ?? ev.to
      out.push(log(seats, ev.from, 'cmd', `${a} 被指使出/摸 ${ev.turns} 次`))
    } else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 活到了最后`))
    else if (ev.type === 'needTarget') out.push(log(seats, ev.seatId, 'target', `${name} 需要选择目标`))
    else if (ev.type === 'needVeto') out.push(log(seats, ev.seatId, 'veto?', `${name}：是否否决？`))
    else if (ev.type === 'needGive') out.push(log(seats, ev.seatId, 'give', `${name} 请交出一张牌`))
  }
  return out
}

function eventsToBanter(session: RadishSession, events: RadishEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'pooped' && ev.type !== 'won' && ev.type !== 'cleaned') continue
    const seat = session.seats.find((s) => s.id === ('seatId' in ev ? ev.seatId : ''))
    if (!seat || (seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'won' ? 'won' : 'played',
      seatId: seat.id,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startRadishSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): RadishSession {
  const seed = opts.seed ?? `radish-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createRadishGame({ seatCount: seats.length, seed })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('radish')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '萝萝牌开局——别踩粑粑；没扫除就只能出局。'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewRadish(session: RadishSession): RadishPublicState {
  return getRadishState(session.game, session.humanSeatId)
}

function withEvents(session: RadishSession, game: RadishGame, events: RadishEvent[]): RadishSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

function actorForAwaiting(game: RadishGame): string | null {
  const a = game.awaiting
  if (!a) return null
  if (a.type === 'insert') return a.seatId
  if (a.type === 'veto') return a.toSeatId
  if (a.type === 'give') return a.fromSeatId
  if (a.type === 'pickTarget') return a.seatId
  return null
}

export async function runRadishAi(
  session: RadishSession,
  maxSteps = 48,
  opts?: { onChooseAiAction?: AiActionRequest<RadishAction>['onChooseAiAction'] },
): Promise<RadishSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const actorId = actorForAwaiting(cur.game) ?? cur.seats[cur.game.currentSeatIndex]?.id
    if (!actorId) break
    const actor = cur.seats.find((s) => s.id === actorId)
    if (!actor || actor.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('radish', {
      id: actor.persona.id,
      name: actor.displayName,
      tone: actor.persona.tone,
      prompt: actor.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'radish',
      rulesBrief: getRulesBrief('radish'),
      styleSummary,
      persona: { id: actor.persona.id, name: actor.displayName, prompt: actor.persona.prompt },
      seatId: actorId,
      heuristic: () => chooseRadishAiAction(cur.game, actorId, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyRadishAction(cur.game, actorId, a).ok,
    })
    const result = applyRadishAction(cur.game, actorId, action)
    if (!result.ok) break
    recordPersonaPlay(actor.persona.id, 'radish', observeRadishHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playRadishHuman(
  session: RadishSession,
  action: RadishAction,
  opts?: { onChooseAiAction?: AiActionRequest<RadishAction>['onChooseAiAction'] },
): Promise<{ session: RadishSession; error?: string }> {
  const result = applyRadishAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeRadishHuman(action)
  if (patch) {
    updateStyleProfile('radish', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runRadishAi(next, 48, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('radish', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'radish')
  }
  return { session: next }
}
