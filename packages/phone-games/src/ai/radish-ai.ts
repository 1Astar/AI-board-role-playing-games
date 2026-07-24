import type { RadishAction, RadishGame } from '../engine/radish'
import { styleConfidence, type StyleProfile } from './coach/style'

export function chooseRadishAiAction(
  game: RadishGame,
  seatId: string,
  style?: StyleProfile,
): RadishAction {
  const conf = style ? styleConfidence(style.gamesPlayed) : 1
  const agg = style?.signals.aggression ?? 0.5
  const risk = style?.signals.risk ?? 0.5
  const vetoRate = style?.signals.vetoRate

  const scaled = (base: number, boost = 1) => base * conf * boost

  const awaiting = game.awaiting
  if (awaiting?.type === 'insert' && awaiting.seatId === seatId) {
    const idx =
      conf > 0 && risk >= 0.6
        ? Math.min(1, game.deck.length)
        : Math.min(Math.floor(game.deck.length / 2), game.deck.length)
    return { type: 'insert', index: idx }
  }
  if (awaiting?.type === 'veto' && awaiting.toSeatId === seatId) {
    const base = 0.55
    const chance = conf > 0 && vetoRate != null ? base * (1 - conf) + vetoRate * conf : base
    const use = Math.random() < chance
    return { type: 'veto', use }
  }
  if (awaiting?.type === 'give' && awaiting.fromSeatId === seatId) {
    const seat = game.seats.find((s) => s.id === seatId)!
    const prefer = seat.hand.find((c) => c.kind === 'skip' || c.kind === 'shuffle' || c.kind === 'reverse')
    const card = prefer ?? seat.hand.find((c) => c.kind !== 'clean' && c.kind !== 'veto') ?? seat.hand[0]
    return { type: 'give', cardId: card.id }
  }
  if (awaiting?.type === 'pickTarget' && awaiting.seatId === seatId) {
    const others = game.seats.filter((s) => s.alive && s.id !== seatId)
    const richest = [...others].sort((a, b) => b.hand.length - a.hand.length)[0]
    if (awaiting.effect === 'command' && Math.random() < scaled(0.25)) {
      return { type: 'pickTarget', targetSeatId: seatId }
    }
    return { type: 'pickTarget', targetSeatId: richest?.id ?? others[0]?.id ?? seatId }
  }

  const seat = game.seats.find((s) => s.id === seatId)
  if (!seat || !seat.alive) return { type: 'draw' }

  const hasClean = seat.hand.some((c) => c.kind === 'clean')
  const skip = seat.hand.find((c) => c.kind === 'skip')
  const peek = seat.hand.find((c) => c.kind === 'peek' || c.kind === 'divine')
  const shuffle = seat.hand.find((c) => c.kind === 'shuffle')

  if (game.divineIndex === 0 && skip) return { type: 'play', cardId: skip.id }
  if (game.peek?.some((c) => c.kind === 'poop') && skip) return { type: 'play', cardId: skip.id }
  if (game.peek?.[0]?.kind === 'poop' && shuffle) return { type: 'play', cardId: shuffle.id }

  if (!hasClean && peek && Math.random() < scaled(0.5, 0.5 + risk)) {
    return { type: 'play', cardId: peek.id }
  }

  const attack = seat.hand.find((c) => c.kind === 'command' || c.kind === 'demand' || c.kind === 'exchange')
  const attackBoost = conf >= 0.5 ? 0.5 + agg : 1
  if (attack && seat.hand.length >= 4 && Math.random() < scaled(0.35, attackBoost)) {
    return { type: 'play', cardId: attack.id }
  }
  if (skip && seat.hand.length > 5 && Math.random() < scaled(0.4)) {
    return { type: 'play', cardId: skip.id }
  }

  return { type: 'draw' }
}
