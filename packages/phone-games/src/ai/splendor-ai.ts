import {
  GEMS,
  TOKEN_LIMIT,
  canAfford,
  tokenCount,
  type DevCard,
  type Gem,
  type SplendorAction,
  type SplendorGame,
  type SplendorSeat,
} from '../engine/splendor'
import { styleConfidence, type StyleProfile } from './coach/style'

function affordableFromMarket(game: SplendorGame, seat: SplendorSeat): DevCard[] {
  const cards: DevCard[] = []
  for (const row of game.market) {
    for (const c of row) if (canAfford(seat, c)) cards.push(c)
  }
  for (const c of seat.reserved) if (canAfford(seat, c)) cards.push(c)
  return cards
}

export function chooseSplendorAiAction(
  game: SplendorGame,
  seatId: string,
  style?: StyleProfile,
): SplendorAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const greed = style?.signals.handGreed ?? 0.5
  const agg = style?.signals.aggression ?? 0.5

  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat) return { type: 'take3', gems: ['W', 'U', 'G'] }

  if (game.awaitingDiscard) {
    const discard: Partial<Record<Gem | 'gold', number>> = {}
    let over = tokenCount(seat) - TOKEN_LIMIT
    const order: (Gem | 'gold')[] = [...GEMS, 'gold']
    for (const g of order) {
      if (over <= 0) break
      const have = g === 'gold' ? seat.tokens.gold : seat.tokens[g]
      const give = Math.min(have, over)
      if (give > 0) {
        discard[g] = give
        over -= give
      }
    }
    return { type: 'discard', gems: discard }
  }

  const buys = affordableFromMarket(game, seat)
  if (buys.length > 0) {
    buys.sort((a, b) => {
      const aScore = a.points + (conf >= 0.5 && agg >= 0.55 ? a.tier * 0.1 : 0)
      const bScore = b.points + (conf >= 0.5 && agg >= 0.55 ? b.tier * 0.1 : 0)
      return bScore - aScore || b.tier - a.tier
    })
    const card = buys[0]
    const fromReserved = seat.reserved.some((c) => c.id === card.id)
    return { type: 'buy', cardId: card.id, from: fromReserved ? 'reserved' : 'market' }
  }

  const targets = game.market.flat()
  const need: Partial<Record<Gem, number>> = {}
  for (const c of targets.slice(0, 6)) {
    for (const g of GEMS) {
      const n = Math.max(0, c.cost[g] - seat.bonuses[g] - seat.tokens[g])
      if (n > 0) need[g] = (need[g] ?? 0) + n
    }
  }
  const hot = [...GEMS].sort((a, b) => (need[b] ?? 0) - (need[a] ?? 0))
  for (const g of hot) {
    if (game.bank[g] >= 4 && (need[g] ?? 0) > 0) return { type: 'take2', gem: g }
  }

  const take: Gem[] = []
  for (const g of hot) {
    if (take.length >= 3) break
    if (game.bank[g] > 0) take.push(g)
  }
  if (take.length === 0) {
    for (const g of GEMS) if (game.bank[g] > 0) take.push(g)
  }
  if (take.length >= 1) return { type: 'take3', gems: take.slice(0, 3) }

  if (seat.reserved.length < 3 && conf >= 0.5 && greed >= 0.55) {
    const top = game.market[0][0] ?? game.market[1][0] ?? game.market[2][0]
    if (top) return { type: 'reserve', cardId: top.id }
    return { type: 'reserveTop', tier: 1 }
  }

  return { type: 'take3', gems: ['W'] }
}
