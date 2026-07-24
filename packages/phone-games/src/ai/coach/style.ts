import type { CoachGameId, StylePatch, StyleProfile, StyleSignals } from './types'

const EMA = 0.25
const NOVICE_GAMES = 8

export function emptyProfile(): StyleProfile {
  return { gamesPlayed: 0, signals: {}, notes: [], updatedAt: new Date().toISOString() }
}

export function styleConfidence(gamesPlayed: number): number {
  return Math.min(1, Math.max(0, gamesPlayed / NOVICE_GAMES))
}

function blend(prev: number | undefined, next: number): number {
  const p = prev ?? 0.5
  return p * (1 - EMA) + next * EMA
}

export function applySignalPatch(profile: StyleProfile, patch: StylePatch): StyleProfile {
  const signals: StyleSignals = { ...profile.signals }
  for (const key of ['aggression', 'risk', 'vetoRate', 'handGreed', 'targetRich'] as const) {
    const v = patch[key]
    if (typeof v === 'number') signals[key] = blend(signals[key], Math.min(1, Math.max(0, v)))
  }
  const notes = [...profile.notes]
  if (patch.note) {
    notes.push(patch.note)
    while (notes.length > 8) notes.shift()
  }
  return { ...profile, signals, notes, updatedAt: new Date().toISOString() }
}

export function bumpGamesPlayed(profile: StyleProfile): StyleProfile {
  return {
    ...profile,
    gamesPlayed: profile.gamesPlayed + 1,
    updatedAt: new Date().toISOString(),
  }
}

export function formatStyleSummary(gameId: CoachGameId, profile: StyleProfile): string {
  const c = styleConfidence(profile.gamesPlayed)
  const s = profile.signals
  const parts = [
    `${gameId} 对局 ${profile.gamesPlayed}（把握 ${Math.round(c * 100)}%）`,
    s.aggression != null ? `攻击倾向 ${s.aggression.toFixed(2)}` : null,
    s.risk != null ? `冒险 ${s.risk.toFixed(2)}` : null,
    s.vetoRate != null ? `否决 ${s.vetoRate.toFixed(2)}` : null,
    s.handGreed != null ? `留牌 ${s.handGreed.toFixed(2)}` : null,
    s.targetRich != null ? `盯大手牌 ${s.targetRich.toFixed(2)}` : null,
    ...profile.notes.slice(-3),
  ].filter(Boolean)
  return parts.join('；')
}
