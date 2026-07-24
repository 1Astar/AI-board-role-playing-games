import { CAFE_MAX, GOODS, politicsMet, type HotelAction, type HotelGame, type HotelSeat } from '../engine/hotel'
import { styleConfidence, type StyleProfile } from './coach/style'

function guestReady(seat: HotelSeat, guestId: string): boolean {
  const guest = seat.cafe.find((g) => g.id === guestId)
  if (!guest) return false
  const roomOk = seat.rooms.some(
    (r) => r.prepared && !r.occupied && (guest.color === 'green' || r.color === guest.color),
  )
  if (!roomOk) return false
  return GOODS.every((g) => (guest.filled[g] ?? 0) >= (guest.needs[g] ?? 0))
}

export function chooseHotelAiAction(
  game: HotelGame,
  seatId: string,
  style?: StyleProfile,
): HotelAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const risk = style?.signals.risk ?? 0.5
  const greed = style?.signals.handGreed ?? 0.5

  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return { type: 'pickDie', face: 1 }

  for (const g of seat.cafe) {
    if (guestReady(seat, g.id)) return { type: 'serve', guestId: g.id }
  }

  for (const p of game.politics) {
    if (!p.done.includes(seatId) && politicsMet(seat, p)) {
      return { type: 'claimPolitics', politicsId: p.id }
    }
  }

  for (const guest of seat.cafe) {
    const put: Partial<Record<(typeof GOODS)[number], number>> = {}
    let moving = 0
    for (const g of GOODS) {
      const need = Math.max(0, (guest.needs[g] ?? 0) - (guest.filled[g] ?? 0))
      const give = Math.min(need, seat.goods[g])
      if (give > 0) {
        put[g] = give
        moving += give
      }
    }
    if (moving > 0 && seat.money >= Math.ceil(moving / 3)) {
      return { type: 'placeGoods', guestId: guest.id, goods: put }
    }
  }

  const once = seat.staff.find((s) => s.once && !s.usedThisRound)
  if (once && Math.random() < (conf >= 0.5 ? 0.2 + risk * 0.2 : 0.3)) {
    return { type: 'useStaff', staffId: once.id }
  }

  const hireChance = conf >= 0.5 ? 0.15 + greed * 0.2 : 0.25
  if (seat.money >= 3 && game.staffMarket.length > 0 && Math.random() < hireChance) {
    const cheap = [...game.staffMarket].sort((a, b) => a.cost - b.cost)[0]
    if (cheap && seat.money >= cheap.cost) return { type: 'hireStaff', staffId: cheap.id }
  }

  const guestChance = conf >= 0.5 ? 0.3 + greed * 0.15 : 0.4
  if (seat.cafe.length < CAFE_MAX && game.market.length > 0 && Math.random() < guestChance) {
    const easy = [...game.market].sort((a, b) => {
      const da = GOODS.reduce((s, g) => s + (a.needs[g] ?? 0), 0)
      const db = GOODS.reduce((s, g) => s + (b.needs[g] ?? 0), 0)
      return da - db || b.vp - a.vp
    })[0]
    if (easy) return { type: 'takeGuest', guestId: easy.id }
  }

  const need: Partial<Record<string, number>> = {}
  for (const guest of seat.cafe) {
    for (const g of GOODS) {
      const have = (guest.filled[g] ?? 0) + seat.goods[g]
      const miss = Math.max(0, (guest.needs[g] ?? 0) - have)
      if (miss > 0) need[g] = (need[g] ?? 0) + miss
    }
  }
  const faceForGood: Record<string, 1 | 2 | 3 | 4> = {
    cake: 1,
    coffee: 2,
    wine: 3,
    strudel: 4,
  }
  for (const g of Object.keys(need)) {
    const f = faceForGood[g]
    if (f && game.dice[f] > 0) return { type: 'pickDie', face: f }
  }

  const vacant = seat.rooms.filter((r) => !r.prepared).length
  if (vacant > 0 && game.dice[5] > 0) return { type: 'pickDie', face: 5 }
  if (game.dice[6] > 0) {
    const emp = seat.emperor < game.round + 2 ? 1 : 0
    return { type: 'pickDie', face: 6, emperorSpend: emp }
  }

  for (const f of [1, 2, 3, 4, 5, 6] as const) {
    if (game.dice[f] > 0) return { type: 'pickDie', face: f }
  }
  return { type: 'pass' }
}
