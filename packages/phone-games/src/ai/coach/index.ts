export type {
  CoachGameId,
  CoachStore,
  StylePatch,
  StyleProfile,
  StyleSignals,
} from './types'

export {
  applySignalPatch,
  bumpGamesPlayed,
  emptyProfile,
  formatStyleSummary,
  styleConfidence,
} from './style'

export { getRuleSteps, getRulesBrief, type CoachRuleStep } from './rules'

export { resolveAiAction, type AiActionRequest } from './resolve'

export {
  MAX_MIMIC_WEIGHT,
  blendAiPlayStyle,
  bumpAllAiPersonasOnFinish,
  bumpPersonaMatch,
  formatAiStyleSummary,
  personaIntrinsicSignals,
  recordPersonaPlay,
  resolveAiCoachStyle,
} from './play-style'

export { getStyleProfile, updateStyleProfile, getPersonaStyleProfile, updatePersonaStyleProfile } from '../../persist/coach-store'

export {
  observeBurgundyHuman,
  observeCarcassonneHuman,
  observeDetroitHuman,
  observeFlip7Human,
  observeHotelHuman,
  observeKittenHuman,
  observeMachiHuman,
  observeMonopolyHuman,
  observeRadishHuman,
  observeRummikubHuman,
  observeSplendorHuman,
  observeUnoHuman,
  observeWondersDuelHuman,
} from './observe'
