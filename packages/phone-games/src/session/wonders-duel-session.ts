import {
  applyWondersDuelAction,
  createWondersDuelGame,
  getWondersDuelState,
  type WondersDuelAction,
  type WondersDuelEvent,
  type WondersDuelGame,
  type WondersDuelPublicState,
} from '../engine/wondersDuel'
import { chooseWondersDuelAiAction } from '../ai/wonders-duel-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeWondersDuelHuman,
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

export type WondersDuelSession = {
  game: WondersDuelGame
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
    id: `wdlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: WondersDuelEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'took') out.push(log(seats, ev.seatId, 'take', `${name} 建造「${ev.name}」`))
    else if (ev.type === 'discarded')
      out.push(log(seats, ev.seatId, 'discard', `${name} 弃牌换 ${ev.coins} 金币`))
    else if (ev.type === 'wonder')
      out.push(log(seats, ev.seatId, 'wonder', `${name} 完成奇迹「${ev.name}」`))
    else if (ev.type === 'military')
      out.push(log(seats, ev.seatId, 'mil', `军事棋移至 ${ev.track}`))
    else if (ev.type === 'scienceWin') out.push(log(seats, ev.seatId, 'sci', `${name} 科技胜利！`))
    else if (ev.type === 'militaryWin') out.push(log(seats, ev.seatId, 'milwin', `${name} 军事压制胜利！`))
    else if (ev.type === 'ageAdvanced') out.push(log(seats, null, 'age', `进入时代 ${ev.age}`))
    else if (ev.type === 'scored')
      out.push(
        log(
          seats,
          null,
          'score',
          ev.scores.map((s) => `${seats.find((x) => x.id === s.seatId)?.displayName ?? s.seatId} ${s.vp} 分`).join(' · '),
        ),
      )
    else if (ev.type === 'won') {
      const reason =
        ev.reason === 'military' ? '军事' : ev.reason === 'science' ? '科技' : '胜利点'
      out.push(log(seats, ev.seatId, 'won', `${name} 以${reason}胜出`))
    }
  }
  return out
}

function eventsToBanter(session: WondersDuelSession, events: WondersDuelEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'wonder' && ev.type !== 'won' && ev.type !== 'scienceWin' && ev.type !== 'militaryWin')
      continue
    const seat = session.seats.find((s) => s.id === ev.seatId)
    if (!seat || (seat.persona.banterMode ?? 'auto') !== 'auto') continue
    const banterEvent: BanterEvent = {
      type: ev.type === 'won' || ev.type === 'scienceWin' || ev.type === 'militaryWin' ? 'won' : 'played',
      seatId: ev.seatId,
    }
    const text = lineForPersona(seat.persona, banterEvent)
    if (text) lines.push({ seatId: seat.id, name: seat.displayName, text, at: new Date().toISOString() })
  }
  return lines
}

export function startWondersDuelSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
}): WondersDuelSession {
  if (opts.seatDrafts.length !== 2) {
    throw new Error('七大奇迹：对决仅支持 2 人对战')
  }
  const seed = opts.seed ?? `wd-${Date.now()}`
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  if (seats.length !== 2) throw new Error('需要恰好 2 名玩家')
  const game = createWondersDuelGame({
    seed,
    seatIds: [seats[0].id, seats[1].id],
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('wondersDuel')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(seats, null, 'start', '咱俩各建一个小文明'),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 72)}…`),
    ],
  }
}

export function viewWondersDuel(session: WondersDuelSession): WondersDuelPublicState {
  return getWondersDuelState(session.game, session.humanSeatId)
}

function withEvents(
  session: WondersDuelSession,
  game: WondersDuelGame,
  events: WondersDuelEvent[],
): WondersDuelSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

export async function runWondersDuelAi(
  session: WondersDuelSession,
  maxSteps = 64,
  opts?: { onChooseAiAction?: AiActionRequest<WondersDuelAction>['onChooseAiAction'] },
): Promise<WondersDuelSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (!seat || seat.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('wondersDuel', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'wondersDuel',
      rulesBrief: getRulesBrief('wondersDuel'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseWondersDuelAiAction(cur.game, seat.id),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyWondersDuelAction(cur.game, seat.id, a).ok,
    })
    const result = applyWondersDuelAction(cur.game, seat.id, action)
    if (!result.ok) break
    recordPersonaPlay(seat.persona.id, 'wondersDuel', observeWondersDuelHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playWondersDuelHuman(
  session: WondersDuelSession,
  action: WondersDuelAction,
  opts?: { onChooseAiAction?: AiActionRequest<WondersDuelAction>['onChooseAiAction'] },
): Promise<{ session: WondersDuelSession; error?: string }> {
  const result = applyWondersDuelAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeWondersDuelHuman(action)
  if (patch) {
    updateStyleProfile('wondersDuel', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  next = await runWondersDuelAi(next, 64, opts)
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('wondersDuel', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'wondersDuel')
  }
  return { session: next }
}
