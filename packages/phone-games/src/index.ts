// @star/phone-games — embeddable mini-games for "little phone" hosts
// Future MCP shape (not implemented in MVP): get_game_state / draw_card / play_card / end_round
// map to getState / applyAction({type:'draw'|'meld'|'append'|'endTurn'})

export {
  createDeck,
  createGame,
  applyAction,
  getState,
  listLegalActions,
  isValidGroup,
  tilePoints,
} from './engine/rummikub'
export type {
  Tile,
  TileColor,
  GameState,
  Action,
  PublicState,
  ApplyResult,
  GameEvent,
} from './engine/rummikub'

export { chooseAiAction } from './ai/rule-ai'
export { chooseUnoAiAction } from './ai/uno-ai'

export {
  DEFAULT_PERSONAS,
  resolveSeats,
  lineForPersona,
  candidateLinesForPersona,
} from './session/personas'
export type {
  Persona,
  PersonaTone,
  BanterMode,
  BanterEvent,
  SeatDraft,
  ResolvedSeat,
} from './session/personas'

export {
  startSession,
  playHuman,
  viewForHuman,
  runAiUntilHumanOrEnd,
  resolvePendingBanter,
  persistSession,
  fromSavedGame,
  toSavedGame,
} from './session/table-session'
export type { TableSession, BanterLine, PendingBanter, PlayResult } from './session/table-session'

export {
  createLocalSaveStore,
  createSyncedSaveStore,
} from './persist/save-store'
export type { SaveStore, SavedGame, SaveMeta } from './persist/save-store'

export {
  getPoints,
  addPoints,
  grantTutorialBonus,
  settleMatchPoints,
  POINTS_WIN,
  POINTS_PARTICIPATE,
  POINTS_TUTORIAL_BONUS,
} from './persist/points'
export type { PointsState } from './persist/points'

export {
  createUnoDeck,
  createUnoGame,
  applyUnoAction,
  getUnoState,
  canPlayOn,
  listUnoLegalPlays,
} from './engine/uno'
export type {
  UnoCard,
  UnoColor,
  UnoGame,
  UnoAction,
  UnoPublicState,
  UnoApplyResult,
} from './engine/uno'

export { startUnoSession, playUnoHuman, viewUno, runUnoAi } from './session/uno-session'
export type { UnoSession } from './session/uno-session'

export { GameShelf } from './ui/GameShelf'
export type { GameShelfProps } from './ui/GameShelf'
export { GameHub } from './ui/GameHub'
export type { GameId } from './ui/GameHub'
export { UnoApp } from './ui/UnoApp'
export { UnoTable } from './ui/UnoTable'
export { RummikubTable } from './ui/RummikubTable'
export { DealIntro } from './ui/DealIntro'
export { TutorialWizard, hasFinishedTutorial, markTutorialDone } from './ui/TutorialWizard'
export { BanterChoicePanel } from './ui/BanterChoicePanel'
export { TableCoach, getCoachTarget, coachHighlight } from './ui/TableCoach'
export { TileView } from './ui/TileView'
export { PersonaPanel } from './ui/PersonaPanel'
export { OpponentHandBacks } from './ui/OpponentHandBacks'
export { theme, ensureGameFonts } from './ui/theme'
