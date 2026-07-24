/** 奥地利大饭店 — Grand Austria Hotel 核心规则（手机实现）。 */

export type HotelMode = 'full'

export type Good = 'cake' | 'coffee' | 'wine' | 'strudel'
export const GOODS: Good[] = ['cake', 'coffee', 'wine', 'strudel']
export type RoomColor = 'red' | 'yellow' | 'blue'
export const ROOM_COLORS: RoomColor[] = ['red', 'yellow', 'blue']
export type GuestColor = RoomColor | 'green'

export function goodLabel(g: Good): string {
  return { cake: '蛋糕', coffee: '咖啡', wine: '葡萄酒', strudel: '卷饼' }[g]
}
export function colorLabel(c: GuestColor): string {
  return { red: '红', yellow: '黄', blue: '蓝', green: '绿(任意)' }[c]
}
export function modeLabel(_m?: HotelMode): string {
  return '奥地利大饭店'
}

export type Guest = {
  id: string
  color: GuestColor
  needs: Partial<Record<Good, number>>
  /** full: items already on the guest card */
  filled: Partial<Record<Good, number>>
  vp: number
  money: number
  emperor: number
  name: string
}

export type Room = {
  id: string
  color: RoomColor
  floor: 1 | 2 | 3 | 4
  col: number
  prepared: boolean
  occupied: boolean
}

export type StaffCard = {
  id: string
  name: string
  cost: number
  text: string
  /** once-per-round usable */
  once: boolean
  usedThisRound: boolean
  effect: 'cake1' | 'money2' | 'emperor1' | 'vp2serve' | 'prepFree' | 'endVp3'
}

export type Politics = {
  id: string
  text: string
  check: 'red3' | 'occupy6' | 'money12' | 'serve5' | 'emperor8'
  vp: number
  done: string[] // seat ids who claimed
}

export type EmperorTile = {
  id: string
  letter: 'A' | 'B' | 'C'
  reward: string
  rewardKind: 'money5' | 'vp3' | 'emperor2'
  penalty: string
  penaltyKind: 'loseVp3' | 'loseMoney4' | 'discardGuest'
}

export type HotelSeat = {
  id: string
  money: number
  goods: Record<Good, number>
  cafe: Guest[]
  rooms: Room[]
  points: number
  emperor: number
  staff: StaffCard[]
  servedCount: number
  turnsThisRound: number
  /** full: free prep charges from staff */
  freePrep: number
}

export type HotelGame = {
  id: string
  seed: string
  mode: HotelMode
  seats: HotelSeat[]
  market: Guest[]
  guestDeck: Guest[]
  staffMarket: StaffCard[]
  staffDeck: StaffCard[]
  politics: Politics[]
  emperorTiles: EmperorTile[]
  dice: Record<1 | 2 | 3 | 4 | 5 | 6, number>
  currentSeatIndex: number
  startPlayerIndex: number
  round: number
  maxRounds: number
  turnsPerRound: number
  dicePerRound: number
  winnerSeatId: string | null
  status: 'playing' | 'finished'
  turn: number
}

export type HotelAction =
  | { type: 'takeGuest'; guestId: string }
  | { type: 'pickDie'; face: 1 | 2 | 3 | 4 | 5 | 6; boost?: boolean; emperorSpend?: number }
  | { type: 'serve'; guestId: string }
  | { type: 'placeGoods'; guestId: string; goods: Partial<Record<Good, number>> }
  | { type: 'hireStaff'; staffId: string }
  | { type: 'useStaff'; staffId: string }
  | { type: 'claimPolitics'; politicsId: string }
  | { type: 'pass' }

export type HotelEvent =
  | { type: 'guestTaken'; seatId: string; guestId: string; name: string }
  | { type: 'diePicked'; seatId: string; face: number; strength: number; detail: string }
  | { type: 'served'; seatId: string; guestId: string; vp: number }
  | { type: 'staffHired'; seatId: string; name: string }
  | { type: 'staffUsed'; seatId: string; name: string }
  | { type: 'politics'; seatId: string; text: string; vp: number }
  | { type: 'emperorScore'; round: number; detail: string }
  | { type: 'finalScore'; detail: string }
  | { type: 'roundStart'; round: number }
  | { type: 'roundEnd'; round: number }
  | { type: 'won'; seatId: string }
  | { type: 'turnEnded'; seatId: string }
  | { type: 'passed'; seatId: string }

export type HotelApplyResult =
  | { ok: true; game: HotelGame; events: HotelEvent[] }
  | { ok: false; error: string }

export const CAFE_MAX = 3
export const START_MONEY = 10
export const MAX_ROUNDS = 7
export const MAX_ROUNDS_FULL = 7

function mulberry32(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let t = h >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

let gid = 0
function nid(p: string) {
  gid += 1
  return `${p}-${gid}`
}

function emptyGoods(): Record<Good, number> {
  return { cake: 0, coffee: 0, wine: 0, strudel: 0 }
}

function cloneGame(game: HotelGame): HotelGame {
  return structuredClone ? structuredClone(game) : (JSON.parse(JSON.stringify(game)) as HotelGame)
}

function diceCount(players: number): number {
  if (players <= 2) return 10
  if (players === 3) return 12
  return 14
}

function emptyDice(): HotelGame['dice'] {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }
}

function rollDice(count: number, rand: () => number): HotelGame['dice'] {
  const dice = emptyDice()
  for (let i = 0; i < count; i++) {
    const face = (1 + Math.floor(rand() * 6)) as 1 | 2 | 3 | 4 | 5 | 6
    dice[face] += 1
  }
  return dice
}

function totalDice(dice: HotelGame['dice']): number {
  return (Object.values(dice) as number[]).reduce((a, b) => a + b, 0)
}

function buildGuestPool(): Guest[] {
  const names = [
    '音乐家', '画家', '贵族夫人', '咖啡商人', '宫廷侍从', '诗人', '军官', '糕点师',
    '游客', '银行家', '歌手', '建筑师', '外交官', '记者', '教授', '舞者',
    '子爵', '调酒师', '剧院经理', '记者', '侯爵', '小提琴手', '旅人', '议员',
  ]
  const colors: GuestColor[] = ['red', 'yellow', 'blue', 'green']
  const guests: Guest[] = []
  for (let i = 0; i < 40; i++) {
    const color = colors[i % 4]
    const needCount = 1 + (i % 3)
    const needs: Partial<Record<Good, number>> = {}
    for (let k = 0; k < needCount; k++) {
      const g = GOODS[(i + k) % 4]
      needs[g] = (needs[g] ?? 0) + 1
    }
    guests.push({
      id: nid('guest'),
      color,
      needs,
      filled: emptyGoods(),
      vp: 2 + needCount + (color === 'green' ? 1 : 0) + (i % 4),
      money: needCount,
      emperor: i % 3 === 0 ? 1 : 0,
      name: names[i % names.length],
    })
  }
  return guests
}

/** Hotel board: 3 colors × 4 rooms (floors 1-4). */
function buildRooms(): Room[] {
  const floors = [1, 2, 3, 4] as const
  const rooms: Room[] = []
  for (const color of ROOM_COLORS) {
    floors.forEach((floor, col) => {
      rooms.push({
        id: nid(`room-${color}`),
        color,
        floor,
        col,
        prepared: floor === 1,
        occupied: false,
      })
    })
  }
  return rooms
}

function buildStaffDeck(): StaffCard[] {
  const defs: Omit<StaffCard, 'id' | 'usedThisRound'>[] = [
    { name: '糕点助手', cost: 3, text: '立刻 +2 蛋糕', once: false, effect: 'cake1' },
    { name: '出纳', cost: 3, text: '立刻 +2 克朗', once: false, effect: 'money2' },
    { name: '礼宾', cost: 4, text: '立刻 +1 皇帝', once: false, effect: 'emperor1' },
    { name: '客房主管', cost: 4, text: '获得 1 次免费收拾', once: false, effect: 'prepFree' },
    { name: '明星侍者', cost: 5, text: '每次安顿客人额外 +2 分', once: false, effect: 'vp2serve' },
    { name: '资深管家', cost: 6, text: '终局 +3 分', once: false, effect: 'endVp3' },
    { name: '临时帮厨', cost: 2, text: '本回合可再用：+1 蛋糕', once: true, effect: 'cake1' },
    { name: '跑堂', cost: 2, text: '本回合可再用：+2 克朗', once: true, effect: 'money2' },
  ]
  return defs.map((d) => ({ ...d, id: nid('staff'), usedThisRound: false }))
}

function buildPolitics(): Politics[] {
  return [
    { id: nid('pol'), text: '住满 3 间红房', check: 'red3', vp: 5, done: [] },
    { id: nid('pol'), text: '累计安顿 5 位客人', check: 'serve5', vp: 5, done: [] },
    { id: nid('pol'), text: '持有 12 克朗', check: 'money12', vp: 4, done: [] },
    { id: nid('pol'), text: '占用 6 间房', check: 'occupy6', vp: 6, done: [] },
    { id: nid('pol'), text: '皇帝轨 ≥ 8', check: 'emperor8', vp: 5, done: [] },
  ]
}

function buildEmperorTiles(rand: () => number): EmperorTile[] {
  const pool: Omit<EmperorTile, 'id'>[] = [
    { letter: 'A', reward: '+5 克朗', rewardKind: 'money5', penalty: '−3 分', penaltyKind: 'loseVp3' },
    { letter: 'A', reward: '+3 分', rewardKind: 'vp3', penalty: '−4 克朗', penaltyKind: 'loseMoney4' },
    { letter: 'B', reward: '+2 皇帝', rewardKind: 'emperor2', penalty: '失去一位咖啡馆客人', penaltyKind: 'discardGuest' },
    { letter: 'B', reward: '+5 克朗', rewardKind: 'money5', penalty: '−3 分', penaltyKind: 'loseVp3' },
    { letter: 'C', reward: '+3 分', rewardKind: 'vp3', penalty: '−4 克朗', penaltyKind: 'loseMoney4' },
    { letter: 'C', reward: '+5 克朗', rewardKind: 'money5', penalty: '失去一位咖啡馆客人', penaltyKind: 'discardGuest' },
  ]
  const by = (L: 'A' | 'B' | 'C') => shuffle(pool.filter((p) => p.letter === L), rand)[0]
  return [by('A'), by('B'), by('C')].map((t) => ({ ...t, id: nid('emp') }))
}

function refillMarket(game: HotelGame) {
  while (game.market.length < 5 && game.guestDeck.length > 0) {
    game.market.push(game.guestDeck.shift()!)
  }
}

function refillStaff(game: HotelGame) {
  while (game.staffMarket.length < 4 && game.staffDeck.length > 0) {
    game.staffMarket.push(game.staffDeck.shift()!)
  }
}

function guestComplete(guest: Guest): boolean {
  return GOODS.every((g) => (guest.filled[g] ?? 0) >= (guest.needs[g] ?? 0))
}

function vacantRoom(seat: HotelSeat, color: GuestColor): Room | null {
  const cands = seat.rooms.filter(
    (r) => r.prepared && !r.occupied && (color === 'green' || r.color === color),
  )
  cands.sort((a, b) => a.floor - b.floor)
  return cands[0] ?? null
}

function floorCost(floor: number): number {
  return Math.max(0, floor - 1) // 1→0, 2→1, 3→2, 4→3
}

function roomAdjacencyOk(seat: HotelSeat, room: Room): boolean {
  if (room.floor === 1) return true
  // must have prepared room of same color on lower floor, or any adjacent prepared
  const lower = seat.rooms.find((r) => r.color === room.color && r.floor === room.floor - 1 && r.prepared)
  if (lower) return true
  return seat.rooms.some(
    (r) =>
      r.prepared &&
      r.color === room.color &&
      Math.abs(r.floor - room.floor) + Math.abs(r.col - room.col) === 1,
  )
}

function prepareRooms(seat: HotelSeat, strength: number): string {
  let done = 0
  const unprepared = seat.rooms.filter((r) => !r.prepared).sort((a, b) => a.floor - b.floor)
  for (const room of unprepared) {
    if (done >= strength) break
    if (!roomAdjacencyOk(seat, room)) continue
    const cost = floorCost(room.floor)
    if (seat.freePrep > 0) {
      seat.freePrep -= 1
      room.prepared = true
      done += 1
      continue
    }
    if (seat.money < cost) continue
    seat.money -= cost
    room.prepared = true
    done += 1
  }
  return done > 0 ? `收拾了 ${done} 间房` : '没有可收拾的房间或钱不够'
}

function applyDie(
  seat: HotelSeat,
  face: number,
  strength: number,
  emperorSpend: number,
): string {
  if (face >= 1 && face <= 4) {
    const g = GOODS[face - 1]
    let n = strength
    if (seat.staff.some((s) => s.effect === 'cake1' && g === 'cake' && !s.once)) n += 1
    seat.goods[g] += n
    return `+${n} ${goodLabel(g)}`
  }
  if (face === 5) {
    return prepareRooms(seat, strength)
  }
  const emp = Math.max(0, Math.min(strength, emperorSpend))
  const mon = strength - emp
  seat.emperor += emp
  seat.money += mon
  if (seat.emperor > 12) {
    const over = seat.emperor - 12
    seat.emperor = 12
    seat.points += over
  }
  return `+${mon} 克朗` + (emp ? `、+${emp} 皇帝` : '')
}

function emperorTrackVp(pos: number): number {
  // approx: 0→0, 1-2→1, 3-4→2, 5-6→3, 7-8→4, 9+→5
  if (pos <= 0) return 0
  if (pos <= 2) return 1
  if (pos <= 4) return 2
  if (pos <= 6) return 3
  if (pos <= 8) return 4
  return 5
}

function applyEmperorTile(seat: HotelSeat, tile: EmperorTile, reward: boolean) {
  const kind = reward ? tile.rewardKind : tile.penaltyKind
  if (kind === 'money5') seat.money += 5
  else if (kind === 'vp3') seat.points += 3
  else if (kind === 'emperor2') seat.emperor += 2
  else if (kind === 'loseVp3') seat.points -= 3
  else if (kind === 'loseMoney4') seat.money = Math.max(0, seat.money - 4)
  else if (kind === 'discardGuest' && seat.cafe.length > 0) seat.cafe.shift()
}

function doEmperorScoring(game: HotelGame, events: HotelEvent[]) {
  const idx = game.round === 3 ? 0 : game.round === 5 ? 1 : 2
  const tile = game.emperorTiles[idx]
  const retreat = game.round === 3 ? 3 : game.round === 5 ? 5 : 7
  const bits: string[] = []
  for (const seat of game.seats) {
    const vp = emperorTrackVp(seat.emperor)
    seat.points += vp
    seat.emperor = Math.max(0, seat.emperor - retreat)
    if (seat.emperor >= 3) {
      applyEmperorTile(seat, tile, true)
      bits.push(`${seat.id}+赏`)
    } else if (seat.emperor === 0) {
      applyEmperorTile(seat, tile, false)
      bits.push(`${seat.id}+罚`)
    }
  }
  events.push({
    type: 'emperorScore',
    round: game.round,
    detail: `皇帝检阅（退 ${retreat}）：${tile.reward} / 罚 ${tile.penalty} · ${bits.join(' ')}`,
  })
}

export function politicsMet(seat: HotelSeat, p: Politics): boolean {
  if (p.check === 'red3') return seat.rooms.filter((r) => r.color === 'red' && r.occupied).length >= 3
  if (p.check === 'occupy6') return seat.rooms.filter((r) => r.occupied).length >= 6
  if (p.check === 'money12') return seat.money >= 12
  if (p.check === 'serve5') return seat.servedCount >= 5
  if (p.check === 'emperor8') return seat.emperor >= 8
  return false
}

function finalScoring(game: HotelGame, events: HotelEvent[]) {
  const bits: string[] = []
  for (const seat of game.seats) {
    let add = 0
    for (const s of seat.staff) {
      if (s.effect === 'endVp3') add += 3
    }
    for (const r of seat.rooms) {
      if (r.occupied) add += r.floor
    }
    const leftovers =
      GOODS.reduce((n, g) => n + seat.goods[g], 0) + seat.money
    add += leftovers
    const cafePen = seat.cafe.length * 5
    seat.points += add - cafePen
    bits.push(`${seat.id}+${add}-罚${cafePen}`)
  }
  events.push({ type: 'finalScore', detail: `终局结算：${bits.join(' · ')}` })
}

function endGame(game: HotelGame, events: HotelEvent[]) {
  finalScoring(game, events)
  game.status = 'finished'
  const sorted = [...game.seats].sort((a, b) => b.points - a.points || b.money - a.money)
  game.winnerSeatId = sorted[0].id
  events.push({ type: 'won', seatId: sorted[0].id })
}

function startRound(game: HotelGame, rand: () => number, events: HotelEvent[]) {
  game.dice = rollDice(game.dicePerRound, rand)
  for (const s of game.seats) {
    s.turnsThisRound = 0
    for (const st of s.staff) st.usedThisRound = false
  }
  events.push({ type: 'roundStart', round: game.round })
}

function roundShouldEnd(game: HotelGame): boolean {
  if (totalDice(game.dice) === 0) return true
  return game.seats.every((s) => s.turnsThisRound >= game.turnsPerRound)
}

function afterTurn(game: HotelGame, seatId: string, events: HotelEvent[]) {
  const seat = game.seats.find((s) => s.id === seatId)!
  seat.turnsThisRound += 1
  events.push({ type: 'turnEnded', seatId })

  if (roundShouldEnd(game)) {
    events.push({ type: 'roundEnd', round: game.round })
    if (game.round === 3 || game.round === 5 || game.round === 7) {
      doEmperorScoring(game, events)
    }

    if (game.round >= game.maxRounds) {
      endGame(game, events)
      return
    }
    game.round += 1
    game.startPlayerIndex = (game.startPlayerIndex + 1) % game.seats.length
    game.currentSeatIndex = game.startPlayerIndex
    startRound(game, mulberry32(`${game.seed}-r${game.round}`), events)
    return
  }

  const n = game.seats.length
  for (let i = 0; i < n; i++) {
    game.currentSeatIndex = (game.currentSeatIndex + 1) % n
    const s = game.seats[game.currentSeatIndex]
    if (s.turnsThisRound < game.turnsPerRound) break
  }
  game.turn += 1
}

function serveGuest(game: HotelGame, seat: HotelSeat, guestId: string, events: HotelEvent[]): string | null {
  const guest = seat.cafe.find((g) => g.id === guestId)
  if (!guest) return '咖啡馆里没有这位客人'
  if (!guestComplete(guest)) return '客人餐点还没摆齐（先把厨房餐点放到客人卡上）'
  const room = vacantRoom(seat, guest.color)
  if (!room) return '没有匹配的空房（先收拾房间）'

  seat.cafe = seat.cafe.filter((g) => g.id !== guestId)
  room.occupied = true
  let vp = guest.vp
  if (seat.staff.some((s) => s.effect === 'vp2serve')) vp += 2
  seat.points += vp
  seat.money += guest.money
  seat.emperor += guest.emperor + 1
  seat.servedCount += 1

  const same = seat.rooms.filter((r) => r.color === room.color)
  if (same.every((r) => r.occupied)) {
    seat.points += 4
    seat.emperor += 1
    if (room.color === 'yellow') seat.emperor += 1
    if (room.color === 'blue') seat.money += 2
    if (room.color === 'red') seat.points += 2
  }
  events.push({ type: 'served', seatId: seat.id, guestId, vp })
  return null
}

export function createHotelGame(opts: { seatCount: number; seed?: string; mode?: HotelMode }): HotelGame {
  const mode: HotelMode = 'full'
  const seatCount = Math.min(4, Math.max(2, opts.seatCount))
  const seed = opts.seed ?? `hotel-${Date.now()}`
  const rand = mulberry32(seed)
  const deck = shuffle(buildGuestPool(), rand)
  const staffDeck = shuffle(buildStaffDeck(), rand)
  const game: HotelGame = {
    id: `hotel-${seed}`,
    seed,
    mode,
    seats: Array.from({ length: seatCount }, (_, i) => ({
      id: `seat-${i}`,
      money: START_MONEY,
      goods: emptyGoods(),
      cafe: [],
      rooms: buildRooms(),
      points: 0,
      emperor: 0,
      staff: [],
      servedCount: 0,
      turnsThisRound: 0,
      freePrep: 0,
    })),
    market: [],
    guestDeck: deck,
    staffMarket: [],
    staffDeck,
    politics: shuffle(buildPolitics(), rand).slice(0, 3),
    emperorTiles: buildEmperorTiles(rand),
    dice: emptyDice(),
    currentSeatIndex: 0,
    startPlayerIndex: 0,
    round: 1,
    maxRounds: MAX_ROUNDS,
    turnsPerRound: 2,
    dicePerRound: diceCount(seatCount),
    winnerSeatId: null,
    status: 'playing',
    turn: 0,
  }
  refillMarket(game)
  refillStaff(game)
  for (const seat of game.seats) {
    if (game.market.length > 0) {
      seat.cafe.push(game.market.shift()!)
      refillMarket(game)
    }
  }
  startRound(game, mulberry32(seed + '-r1'), [])
  return game
}

export function getHotelState(game: HotelGame, viewerSeatId: string) {
  return {
    id: game.id,
    mode: game.mode,
    seats: game.seats.map((s) => ({
      ...s,
      goods: { ...s.goods },
      cafe: s.cafe.map((g) => ({
        ...g,
        needs: { ...g.needs },
        filled: { ...g.filled },
      })),
      rooms: s.rooms.map((r) => ({ ...r })),
      staff: s.staff.map((st) => ({ ...st })),
    })),
    market: game.market.map((g) => ({ ...g, needs: { ...g.needs }, filled: { ...g.filled } })),
    staffMarket: game.staffMarket.map((s) => ({ ...s })),
    politics: game.politics.map((p) => ({ ...p, done: [...p.done] })),
    emperorTiles: game.emperorTiles.map((t) => ({ ...t })),
    dice: { ...game.dice },
    diceLeft: totalDice(game.dice),
    currentSeatIndex: game.currentSeatIndex,
    round: game.round,
    maxRounds: game.maxRounds,
    turnsPerRound: game.turnsPerRound,
    winnerSeatId: game.winnerSeatId,
    status: game.status,
    viewerSeatId,
  }
}

export type HotelPublicState = ReturnType<typeof getHotelState>

export function applyHotelAction(
  game: HotelGame,
  seatId: string,
  action: HotelAction,
): HotelApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  const next = cloneGame(game)
  const events: HotelEvent[] = []
  const seat = next.seats.find((s) => s.id === seatId)
  if (!seat) return { ok: false, error: '座位不存在' }
  if (next.seats[next.currentSeatIndex]?.id !== seatId) return { ok: false, error: '还没轮到你' }
    if (seat.turnsThisRound >= next.turnsPerRound && action.type !== 'serve' && action.type !== 'placeGoods' && action.type !== 'claimPolitics' && action.type !== 'useStaff' && action.type !== 'hireStaff') {
    return { ok: false, error: '本回合行动次数已用完' }
  }

  if (action.type === 'pass') {
    events.push({ type: 'passed', seatId })
    seat.turnsThisRound = next.turnsPerRound - 1
    afterTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  if (action.type === 'takeGuest') {
    if (seat.cafe.length >= CAFE_MAX) return { ok: false, error: '咖啡馆座位满了' }
    const idx = next.market.findIndex((g) => g.id === action.guestId)
    if (idx < 0) return { ok: false, error: '客人不在队列' }
    const [guest] = next.market.splice(idx, 1)
    guest.filled = emptyGoods()
    seat.cafe.push(guest)
    refillMarket(next)
    events.push({ type: 'guestTaken', seatId, guestId: guest.id, name: guest.name })
    return { ok: true, game: next, events }
  }

  if (action.type === 'placeGoods') {
    const guest = seat.cafe.find((g) => g.id === action.guestId)
    if (!guest) return { ok: false, error: '没有这位客人' }
    let moving = 0
    for (const g of GOODS) {
      const n = action.goods[g] ?? 0
      if (n < 0) return { ok: false, error: '数量无效' }
      if (seat.goods[g] < n) return { ok: false, error: `${goodLabel(g)}不够` }
      const room = Math.max(0, (guest.needs[g] ?? 0) - (guest.filled[g] ?? 0))
      if (n > room) return { ok: false, error: '超过客人需要' }
      moving += n
    }
    if (moving === 0) return { ok: false, error: '没有放置任何餐点' }
    const cost = Math.ceil(moving / 3) // 1 krone per up to 3 items
    if (seat.money < cost) return { ok: false, error: `搬餐需要 ${cost} 克朗` }
    seat.money -= cost
    for (const g of GOODS) {
      const n = action.goods[g] ?? 0
      seat.goods[g] -= n
      guest.filled[g] = (guest.filled[g] ?? 0) + n
    }
    return { ok: true, game: next, events }
  }

  if (action.type === 'serve') {
    const err = serveGuest(next, seat, action.guestId, events)
    if (err) return { ok: false, error: err }
    return { ok: true, game: next, events }
  }

  if (action.type === 'hireStaff') {
    const idx = next.staffMarket.findIndex((s) => s.id === action.staffId)
    if (idx < 0) return { ok: false, error: '员工不在市场' }
    const card = next.staffMarket[idx]
    if (seat.money < card.cost) return { ok: false, error: '克朗不够' }
    seat.money -= card.cost
    next.staffMarket.splice(idx, 1)
    const hired = { ...card, usedThisRound: false }
    seat.staff.push(hired)
    // immediate passive hire effects
    if (hired.effect === 'cake1' && !hired.once) seat.goods.cake += 2
    if (hired.effect === 'money2' && !hired.once) seat.money += 2
    if (hired.effect === 'emperor1' && !hired.once) seat.emperor += 1
    if (hired.effect === 'prepFree' && !hired.once) seat.freePrep += 1
    refillStaff(next)
    events.push({ type: 'staffHired', seatId, name: hired.name })
    return { ok: true, game: next, events }
  }

  if (action.type === 'useStaff') {
    const card = seat.staff.find((s) => s.id === action.staffId)
    if (!card) return { ok: false, error: '没有这名员工' }
    if (!card.once) return { ok: false, error: '这名员工是常驻效果，无需主动使用' }
    if (card.usedThisRound) return { ok: false, error: '本回合已用过' }
    card.usedThisRound = true
    if (card.effect === 'cake1') seat.goods.cake += 1
    if (card.effect === 'money2') seat.money += 2
    if (card.effect === 'emperor1') seat.emperor += 1
    events.push({ type: 'staffUsed', seatId, name: card.name })
    return { ok: true, game: next, events }
  }

  if (action.type === 'claimPolitics') {
    const p = next.politics.find((x) => x.id === action.politicsId)
    if (!p) return { ok: false, error: '没有该目标' }
    if (p.done.includes(seatId)) return { ok: false, error: '你已领取过' }
    if (!politicsMet(seat, p)) return { ok: false, error: '尚未达成' }
    p.done.push(seatId)
    seat.points += p.vp
    events.push({ type: 'politics', seatId, text: p.text, vp: p.vp })
    return { ok: true, game: next, events }
  }

  if (action.type === 'pickDie') {
    const face = action.face
    let strength = next.dice[face]
    if (!strength || strength <= 0) return { ok: false, error: '这一面没有骰子了' }
    if (action.boost) {
      if (seat.money < 1) return { ok: false, error: '强化需要 1 克朗' }
      seat.money -= 1
      strength += 1
    }
    next.dice[face] -= 1
    const empSpend = face === 6 ? (action.emperorSpend ?? 0) : 0
    const detail = applyDie(seat, face, strength, empSpend)
    events.push({
      type: 'diePicked',
      seatId,
      face,
      strength,
      detail: detail + (action.boost ? '（强化）' : ''),
    })
    afterTurn(next, seatId, events)
    return { ok: true, game: next, events }
  }

  return { ok: false, error: '未知操作' }
}

export function needsText(guest: Guest): string {
  return GOODS.filter((g) => (guest.needs[g] ?? 0) > 0)
    .map((g) => {
      const need = guest.needs[g] ?? 0
      const have = guest.filled[g] ?? 0
      return have > 0 ? `${goodLabel(g)}${have}/${need}` : `${goodLabel(g)}×${need}`
    })
    .join(' ')
}

/** Face → action hint for UI */
export const FACE_HINT: Record<number, string> = {
  1: '蛋糕',
  2: '咖啡',
  3: '葡萄酒',
  4: '卷饼',
  5: '收拾房间',
  6: '克朗/皇帝',
}
