import type { PersonaTone } from '../../session/personas'
import {
  getPersonaStyleProfile,
  getStyleProfile,
  updatePersonaStyleProfile,
} from '../../persist/coach-store'
import {
  applySignalPatch,
  emptyProfile,
  styleConfidence,
} from './style'
import type { CoachGameId, StylePatch, StyleProfile, StyleSignals } from './types'

/** Cap how much the AI copies the human — rest is its own voice. */
export const MAX_MIMIC_WEIGHT = 0.4

const SIGNAL_KEYS = ['aggression', 'risk', 'vetoRate', 'handGreed', 'targetRich'] as const

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Stable personality bias from tone (+ light id/prompt drift). */
export function personaIntrinsicSignals(persona: {
  id: string
  tone?: PersonaTone
  prompt?: string
}): StyleSignals {
  const byTone: Record<PersonaTone, StyleSignals> = {
    tease: { aggression: 0.62, risk: 0.55, vetoRate: 0.48, handGreed: 0.42, targetRich: 0.66 },
    gentle: { aggression: 0.34, risk: 0.32, vetoRate: 0.58, handGreed: 0.52, targetRich: 0.38 },
    chaos: { aggression: 0.72, risk: 0.78, vetoRate: 0.36, handGreed: 0.3, targetRich: 0.58 },
    deadpan: { aggression: 0.48, risk: 0.44, vetoRate: 0.62, handGreed: 0.56, targetRich: 0.5 },
  }
  const out: StyleSignals = { ...(byTone[persona.tone ?? 'tease'] ?? byTone.tease) }
  const h = hashStr(persona.id || 'npc')
  for (let i = 0; i < SIGNAL_KEYS.length; i++) {
    const key = SIGNAL_KEYS[i]
    const jitter = (((h >>> (i * 5)) % 21) - 10) / 100
    out[key] = clamp01((out[key] ?? 0.5) + jitter)
  }
  const prompt = (persona.prompt ?? '').toLowerCase()
  if (/稳|谨慎|保守|小心/.test(prompt)) {
    out.risk = clamp01((out.risk ?? 0.5) - 0.12)
    out.aggression = clamp01((out.aggression ?? 0.5) - 0.08)
  }
  if (/狂|冲|赌|狠|赢你/.test(prompt)) {
    out.risk = clamp01((out.risk ?? 0.5) + 0.12)
    out.aggression = clamp01((out.aggression ?? 0.5) + 0.1)
  }
  if (/懒|困|慢/.test(prompt)) {
    out.handGreed = clamp01((out.handGreed ?? 0.5) + 0.08)
    out.aggression = clamp01((out.aggression ?? 0.5) - 0.06)
  }
  return out
}

function mixSignal(
  human: number | undefined,
  self: number | undefined,
  intrinsic: number,
  mimicW: number,
  selfFormedW: number,
): number {
  const h = human ?? intrinsic
  const s = self ?? intrinsic
  const own = s * selfFormedW + intrinsic * (1 - selfFormedW)
  return clamp01(h * mimicW + own * (1 - mimicW))
}

/**
 * Blend: learn from human (capped) + persona's own evolved habits + intrinsic tone.
 * Result is what heuristics / LLM summaries should use for this AI seat.
 */
export function blendAiPlayStyle(opts: {
  human: StyleProfile
  personaSelf: StyleProfile
  persona: { id: string; tone?: PersonaTone; prompt?: string }
}): StyleProfile {
  const { human, personaSelf, persona } = opts
  const intrinsic = personaIntrinsicSignals(persona)
  const mimicW = styleConfidence(human.gamesPlayed) * MAX_MIMIC_WEIGHT
  const selfFormedW = 0.35 + 0.55 * styleConfidence(personaSelf.gamesPlayed)

  const signals: StyleSignals = {}
  for (const key of SIGNAL_KEYS) {
    signals[key] = mixSignal(
      human.signals[key],
      personaSelf.signals[key],
      intrinsic[key] ?? 0.5,
      mimicW,
      selfFormedW,
    )
  }

  // AI agency: not stuck as eternal novice even if human is new
  const gamesPlayed = Math.max(
    3,
    personaSelf.gamesPlayed,
    Math.floor(human.gamesPlayed * 0.5),
  )

  const notes = [
    ...personaSelf.notes.slice(-2).map((n) => `我:${n}`),
    ...human.notes.slice(-2).map((n) => `学你:${n}`),
  ].slice(-6)

  return {
    gamesPlayed,
    signals,
    notes,
    updatedAt: new Date().toISOString(),
  }
}

export function formatAiStyleSummary(
  gameId: CoachGameId,
  human: StyleProfile,
  personaSelf: StyleProfile,
  persona: { id: string; name?: string; tone?: PersonaTone },
  blended: StyleProfile,
): string {
  const mimicPct = Math.round(styleConfidence(human.gamesPlayed) * MAX_MIMIC_WEIGHT * 100)
  const selfPct = 100 - mimicPct
  const name = persona.name ?? persona.id
  const s = blended.signals
  return [
    `${name} 打${gameId}：自身风格约 ${selfPct}%（人设+自己习惯），向你学约 ${mimicPct}%`,
    s.aggression != null ? `攻 ${s.aggression.toFixed(2)}` : null,
    s.risk != null ? `险 ${s.risk.toFixed(2)}` : null,
    s.vetoRate != null ? `否 ${s.vetoRate.toFixed(2)}` : null,
    `你局数 ${human.gamesPlayed} · 我局数 ${personaSelf.gamesPlayed}`,
    ...blended.notes.slice(-2),
  ]
    .filter(Boolean)
    .join('；')
}

export function resolveAiCoachStyle(
  gameId: CoachGameId,
  persona: { id: string; name?: string; tone?: PersonaTone; prompt?: string },
  storage: Storage = globalThis.localStorage,
): { style: StyleProfile; styleSummary: string; human: StyleProfile; personaSelf: StyleProfile } {
  const human = getStyleProfile(gameId, storage)
  const personaSelf = getPersonaStyleProfile(persona.id, gameId, storage)
  const style = blendAiPlayStyle({ human, personaSelf, persona })
  return {
    style,
    styleSummary: formatAiStyleSummary(gameId, human, personaSelf, persona, style),
    human,
    personaSelf,
  }
}

/** After an AI seat successfully acts — grow its own habits (not the human profile). */
export function recordPersonaPlay(
  personaId: string,
  gameId: CoachGameId,
  patch: StylePatch | null,
  storage: Storage = globalThis.localStorage,
): void {
  if (!patch || !personaId) return
  updatePersonaStyleProfile(personaId, gameId, (p) => applySignalPatch(p, patch), storage)
}

/** End of match: persona gains a “games played” toward forming its own style. */
export function bumpPersonaMatch(
  personaId: string,
  gameId: CoachGameId,
  storage: Storage = globalThis.localStorage,
): void {
  if (!personaId) return
  updatePersonaStyleProfile(
    personaId,
    gameId,
    (p) => ({
      ...p,
      gamesPlayed: p.gamesPlayed + 1,
      updatedAt: new Date().toISOString(),
    }),
    storage,
  )
}

export function bumpAllAiPersonasOnFinish(
  seats: { kind: string; persona: { id: string } }[],
  gameId: CoachGameId,
  storage: Storage = globalThis.localStorage,
): void {
  for (const s of seats) {
    if (s.kind === 'ai') bumpPersonaMatch(s.persona.id, gameId, storage)
  }
}

/** @internal test helper */
export function __emptyForTest(): StyleProfile {
  return emptyProfile()
}
