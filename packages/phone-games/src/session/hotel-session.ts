import {
  applyHotelAction,
  createHotelGame,
  getHotelState,
  modeLabel,
  type HotelAction,
  type HotelEvent,
  type HotelGame,
  type HotelMode,
  type HotelPublicState,
} from '../engine/hotel'
import { chooseHotelAiAction } from '../ai/hotel-ai'
import {
  applySignalPatch,
  bumpAllAiPersonasOnFinish,
  bumpGamesPlayed,
  getRulesBrief,
  observeHotelHuman,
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

export type HotelSession = {
  game: HotelGame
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
    id: `hlog-${Date.now()}-${seq}`,
    at: new Date().toISOString(),
    seatId,
    name: seatId ? seats.find((s) => s.id === seatId)?.displayName ?? seatId : '系统',
    kind,
    text,
  }
}

function eventsToLog(seats: ResolvedSeat[], events: HotelEvent[]): PlayLogEntry[] {
  const out: PlayLogEntry[] = []
  for (const ev of events) {
    const name = 'seatId' in ev ? seats.find((s) => s.id === ev.seatId)?.displayName ?? ev.seatId : ''
    if (ev.type === 'guestTaken')
      out.push(log(seats, ev.seatId, 'guest', `${name} 请来了「${ev.name}」`))
    else if (ev.type === 'diePicked')
      out.push(log(seats, ev.seatId, 'die', `${name} 拿了 ${ev.face} 点×${ev.strength}：${ev.detail}`))
    else if (ev.type === 'served')
      out.push(log(seats, ev.seatId, 'serve', `${name} 安顿好客人（+${ev.vp} 分）`))
    else if (ev.type === 'staffHired')
      out.push(log(seats, ev.seatId, 'staff', `${name} 雇佣了「${ev.name}」`))
    else if (ev.type === 'staffUsed')
      out.push(log(seats, ev.seatId, 'staff', `${name} 使用了「${ev.name}」`))
    else if (ev.type === 'politics')
      out.push(log(seats, ev.seatId, 'pol', `${name} 完成政治：${ev.text}（+${ev.vp}）`))
    else if (ev.type === 'emperorScore')
      out.push(log(seats, null, 'emp', ev.detail))
    else if (ev.type === 'finalScore') out.push(log(seats, null, 'final', ev.detail))
    else if (ev.type === 'roundStart')
      out.push(log(seats, null, 'round', `第 ${ev.round} 回合，骰子已掷好`))
    else if (ev.type === 'roundEnd')
      out.push(log(seats, null, 'round', `第 ${ev.round} 回合结束`))
    else if (ev.type === 'passed') out.push(log(seats, ev.seatId, 'pass', `${name} 跳过本回合`))
    else if (ev.type === 'won') out.push(log(seats, ev.seatId, 'won', `${name} 成为最佳饭店老板`))
  }
  return out
}

function eventsToBanter(session: HotelSession, events: HotelEvent[]): BanterLine[] {
  const lines: BanterLine[] = []
  for (const ev of events) {
    if (ev.type !== 'served' && ev.type !== 'won') continue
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

export function startHotelSession(opts: {
  seatDrafts: SeatDraft[]
  personas?: Persona[]
  seed?: string
  mode?: HotelMode
}): HotelSession {
  const seed = opts.seed ?? `hotel-${Date.now()}`
  const mode: HotelMode = 'full'
  const seats = resolveSeats(opts.seatDrafts, opts.personas ?? [], seed)
  const game = createHotelGame({ seatCount: seats.length, seed, mode })
  game.seats.forEach((s, i) => {
    s.id = seats[i].id
  })
  const human = seats.find((s) => s.kind === 'human') ?? seats[0]
  const brief = getRulesBrief('hotel')
  return {
    game,
    seats,
    humanSeatId: human.id,
    banter: [],
    playLog: [
      log(
        seats,
        null,
        'start',
        '欢迎光临奥地利大饭店——7 回合、员工、政治、皇帝检阅；客人点单，房间要先收拾好。',
      ),
      log(seats, null, 'rules', `已交代规则：${brief.slice(0, 80)}…`),
    ],
  }
}

export function viewHotel(session: HotelSession): HotelPublicState {
  return getHotelState(session.game, session.humanSeatId)
}

function withEvents(session: HotelSession, game: HotelGame, events: HotelEvent[]): HotelSession {
  return {
    ...session,
    game,
    banter: [...session.banter, ...eventsToBanter(session, events)],
    playLog: [...session.playLog, ...eventsToLog(session.seats, events)],
  }
}

const TURN_ACTIONS = new Set(['pickDie', 'pass'])

export async function runHotelAi(
  session: HotelSession,
  maxSteps = 64,
  opts?: { onChooseAiAction?: AiActionRequest<HotelAction>['onChooseAiAction'] },
): Promise<HotelSession> {
  let cur = session
  for (let i = 0; i < maxSteps; i++) {
    if (cur.game.status !== 'playing') break
    const seat = cur.seats[cur.game.currentSeatIndex]
    if (!seat || seat.kind === 'human') break
    const { style, styleSummary } = resolveAiCoachStyle('hotel', {
      id: seat.persona.id,
      name: seat.displayName,
      tone: seat.persona.tone,
      prompt: seat.persona.prompt,
    })
    const action = await resolveAiAction({
      gameId: 'hotel',
      rulesBrief: getRulesBrief('hotel'),
      styleSummary,
      persona: { id: seat.persona.id, name: seat.displayName, prompt: seat.persona.prompt },
      seatId: seat.id,
      heuristic: () => chooseHotelAiAction(cur.game, seat.id, style),
      onChooseAiAction: opts?.onChooseAiAction,
      isLegal: (a) => applyHotelAction(cur.game, seat.id, a).ok,
    })
    const result = applyHotelAction(cur.game, seat.id, action)
    if (!result.ok) {
      if (action.type === 'claimPolitics') {
        const fallback = chooseHotelAiAction(
          { ...cur.game, politics: cur.game.politics.map((p) => ({ ...p, done: [...p.done, seat.id] })) },
          seat.id,
          style,
        )
        const fallbackAction =
          fallback.type === 'claimPolitics' ? { type: 'pickDie', face: 1 } : fallback
        const r2 = applyHotelAction(cur.game, seat.id, fallbackAction)
        if (!r2.ok) break
        recordPersonaPlay(seat.persona.id, 'hotel', observeHotelHuman(fallbackAction))
        cur = withEvents(cur, r2.game, r2.events)
        continue
      }
      break
    }
    recordPersonaPlay(seat.persona.id, 'hotel', observeHotelHuman(action))
    cur = withEvents(cur, result.game, result.events)
  }
  return cur
}

export async function playHotelHuman(
  session: HotelSession,
  action: HotelAction,
  opts?: { onChooseAiAction?: AiActionRequest<HotelAction>['onChooseAiAction'] },
): Promise<{ session: HotelSession; error?: string }> {
  const result = applyHotelAction(session.game, session.humanSeatId, action)
  if (!result.ok) return { session, error: result.error }
  const patch = observeHotelHuman(action)
  if (patch) {
    updateStyleProfile('hotel', (p) => applySignalPatch(p, patch))
  }
  const wasPlaying = session.game.status === 'playing'
  let next = withEvents(session, result.game, result.events)
  if (
    TURN_ACTIONS.has(action.type) ||
    next.seats[next.game.currentSeatIndex]?.id !== session.humanSeatId ||
    next.game.status === 'finished'
  ) {
    next = await runHotelAi(next, 64, opts)
  }
  if (wasPlaying && next.game.status === 'finished') {
    updateStyleProfile('hotel', bumpGamesPlayed)
    bumpAllAiPersonasOnFinish(next.seats, 'hotel')
  }
  return { session: next }
}

export { modeLabel }
