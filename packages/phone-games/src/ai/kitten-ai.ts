import { listKittenLegal, type KittenAction, type KittenGame } from '../engine/kitten'
import { styleConfidence, type StyleProfile } from './coach/style'

/** Simple AI: play skip/attack if threatened by short deck, else future/shuffle, else draw. */
export function chooseKittenAiAction(
  game: KittenGame,
  seatId: string,
  style?: StyleProfile,
): KittenAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const agg = style?.signals.aggression ?? 0.5
  const risk = style?.signals.risk ?? 0.5

  const legal = listKittenLegal(game, seatId)
  if (legal.length === 0) return { type: 'draw' }

  if (game.awaitingInsert?.seatId === seatId) {
    const inserts = legal.filter((a) => a.type === 'insert') as Extract<KittenAction, { type: 'insert' }>[]
    const riskyIdx = Math.floor(inserts.length * 0.7)
    const safeIdx = inserts.length - 1
    const idx =
      conf > 0 && risk >= 0.6
        ? (inserts[riskyIdx] ?? inserts[safeIdx] ?? { type: 'insert', index: 0 }).index
        : (inserts[safeIdx] ?? inserts[0] ?? { type: 'insert', index: 0 }).index
    return { type: 'insert', index: idx }
  }

  const seat = game.seats.find((s) => s.id === seatId)
  const plays = legal.filter((a) => a.type === 'play') as Extract<KittenAction, { type: 'play' }>[]

  const byKind = (kind: string) =>
    plays.find((p) => seat?.hand.find((c) => c.id === p.cardId)?.kind === kind)

  if (game.pendingTurns > 1) {
    const skip = byKind('skip')
    if (skip) return skip
    const attack = byKind('attack')
    if (attack) return attack
  }

  if (game.deck.length <= 3) {
    const future = byKind('future')
    if (future) return future
    const shuffle = byKind('shuffle')
    if (shuffle) return shuffle
    const skip = byKind('skip')
    if (skip) return skip
  }

  const attackBoost = conf >= 0.5 ? 0.5 + agg : 1
  if (Math.random() < 0.35 * attackBoost) {
    const future = byKind('future')
    if (future) return future
  }

  return { type: 'draw' }
}
