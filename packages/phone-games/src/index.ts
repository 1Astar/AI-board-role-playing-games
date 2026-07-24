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
  rummikubEventsToPlayLog,
  unoEventsToPlayLog,
  formatTile,
  formatGroup,
  formatUnoCard,
} from './session/play-log'
export type { PlayLogEntry } from './session/play-log'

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
  setSettleMatchPointsHook,
  setTutorialBonusHook,
  computeSettleLines,
  rankSettleSeats,
  begFromPersona,
  listPersonaPockets,
  POINTS_WIN,
  POINTS_PARTICIPATE,
  POINTS_TUTORIAL_BONUS,
  RANK_DELTAS,
  BIG_WIN_MARGIN,
  LAST_PLACE_EXTRA_PENALTY,
  LAST_PLACE_PENALTY_HAND,
} from './persist/points'
export type {
  PointsState,
  PointsHistoryItem,
  SettleSeat,
  SettleLine,
  SettleResult,
  BegResult,
} from './persist/points'
export { settleSeatsFromRummikub, settleSeatsFromUno } from './persist/settle-seats'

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
  UnoEvent,
} from './engine/uno'

export { startUnoSession, playUnoHuman, viewUno, runUnoAi } from './session/uno-session'
export type { UnoSession } from './session/uno-session'

export {
  createStdDeck,
  createJokerRun,
  applyJokerAction,
  evaluateHand,
  scoreHand,
  previewScore,
  rollShopOffers,
  getJoker,
  STARTER_JOKERS,
  JOKER_CATALOG,
  MAX_JOKERS,
  rankLabel,
  suitGlyph,
} from './engine/joker'
export type {
  Suit,
  Rank,
  PlayingCard,
  HandKind,
  HandScore,
  JokerDef,
  JokerRun,
  JokerAction,
  BlindState,
  ShopState,
  ShopOffer,
} from './engine/joker'

export {
  createKittenGame,
  applyKittenAction,
  getKittenState,
  listKittenLegal,
  kittenLabel,
  createKittenDeck,
} from './engine/kitten'
export type {
  KittenKind,
  KittenCard,
  KittenGame,
  KittenAction,
  KittenEvent,
  KittenPublicState,
} from './engine/kitten'
export { chooseKittenAiAction } from './ai/kitten-ai'
export {
  startKittenSession,
  playKittenHuman,
  viewKitten,
  runKittenAi,
} from './session/kitten-session'
export type { KittenSession } from './session/kitten-session'

export {
  createSplendorGame,
  applySplendorAction,
  getSplendorState,
  canAfford,
  tokenCount,
  gemLabel,
  WIN_POINTS,
  TOKEN_LIMIT,
  GEMS,
} from './engine/splendor'
export type {
  Gem,
  DevCard,
  Noble,
  SplendorSeat,
  SplendorGame,
  SplendorAction,
  SplendorEvent,
  SplendorPublicState,
} from './engine/splendor'
export { chooseSplendorAiAction } from './ai/splendor-ai'
export {
  startSplendorSession,
  playSplendorHuman,
  viewSplendor,
  runSplendorAi,
} from './session/splendor-session'
export type { SplendorSession } from './session/splendor-session'

export {
  createMonopolyGame,
  applyMonopolyAction,
  getMonopolyState,
  BOARD,
  TILE_LABEL,
  tileEmoji,
  ROUNDS_PER_PLAYER,
} from './engine/monopoly'
export { SPICY_TASKS, SPICY_TRUTHS, NORMAL_TASKS, packStats, flavorNote } from './engine/monopoly-content'
export type {
  MonopolyMode,
  Flavor,
  MonopolyGame,
  MonopolyAction,
  MonopolyEvent,
  MonopolyPublicState,
} from './engine/monopoly'
export { chooseMonopolyAiAction } from './ai/monopoly-ai'
export {
  startMonopolySession,
  playMonopolyHuman,
  viewMonopoly,
  runMonopolyAi,
} from './session/monopoly-session'
export type { MonopolySession } from './session/monopoly-session'

export {
  createFlip7Game,
  applyFlip7Action,
  getFlip7State,
  buildFlip7Deck,
  cardLabel,
  scoreLine,
  WIN_SCORE,
  FLIP7_BONUS,
} from './engine/flip7'
export type {
  Flip7Card,
  Flip7Game,
  Flip7Action,
  Flip7Event,
  Flip7PublicState,
} from './engine/flip7'
export { chooseFlip7AiAction } from './ai/flip7-ai'
export {
  startFlip7Session,
  playFlip7Human,
  viewFlip7,
  runFlip7Ai,
} from './session/flip7-session'
export type { Flip7Session } from './session/flip7-session'

export {
  createHotelGame,
  applyHotelAction,
  getHotelState,
  goodLabel,
  colorLabel,
  needsText,
  modeLabel,
  FACE_HINT,
  MAX_ROUNDS,
  MAX_ROUNDS_FULL,
} from './engine/hotel'
export type {
  Good,
  Guest,
  HotelGame,
  HotelAction,
  HotelEvent,
  HotelPublicState,
  HotelMode,
} from './engine/hotel'
export { chooseHotelAiAction } from './ai/hotel-ai'
export {
  startHotelSession,
  playHotelHuman,
  viewHotel,
  runHotelAi,
} from './session/hotel-session'
export type { HotelSession } from './session/hotel-session'

export {
  createRadishGame,
  applyRadishAction,
  getRadishState,
  buildRadishPool,
  radishLabel,
} from './engine/radish'
export type {
  RadishKind,
  RadishCard,
  RadishGame,
  RadishAction,
  RadishEvent,
  RadishPublicState,
} from './engine/radish'
export { chooseRadishAiAction } from './ai/radish-ai'
export {
  startRadishSession,
  playRadishHuman,
  viewRadish,
  runRadishAi,
} from './session/radish-session'
export type { RadishSession } from './session/radish-session'

export {
  createDetroitGame,
  applyDetroitAction,
  getDetroitState,
  getDetroitChapter,
  HOSTAGE_LITE,
} from './engine/detroit'
export type {
  DetroitGame,
  DetroitAction,
  DetroitPublicState,
  DetroitChapter,
} from './engine/detroit'
export { chooseDetroitAiAction } from './ai/detroit-ai'
export {
  startDetroitSession,
  playDetroitHuman,
  playDetroitAiStep,
  runDetroitAiToEnd,
  viewDetroit,
} from './session/detroit-session'
export type { DetroitSession } from './session/detroit-session'

export {
  createCarcassonneGame,
  applyCarcassonneAction,
  getCarcassonneState,
  edgeLabel,
} from './engine/carcassonne'
export type {
  CarcassonneGame,
  CarcassonneAction,
  CarcassonneEvent,
  CarcassonnePublicState,
} from './engine/carcassonne'
export { chooseCarcassonneAiAction } from './ai/carcassonne-ai'
export {
  startCarcassonneSession,
  playCarcassonneHuman,
  viewCarcassonne,
  runCarcassonneAi,
} from './session/carcassonne-session'
export type { CarcassonneSession } from './session/carcassonne-session'

export {
  createMachiGame,
  applyMachiAction,
  getMachiState,
  machiLabel,
} from './engine/machi'
export type {
  MachiGame,
  MachiAction,
  MachiEvent,
  MachiPublicState,
} from './engine/machi'
export { chooseMachiAiAction } from './ai/machi-ai'
export {
  startMachiSession,
  playMachiHuman,
  viewMachi,
  runMachiAi,
} from './session/machi-session'
export type { MachiSession } from './session/machi-session'

export {
  createWondersDuelGame,
  applyWondersDuelAction,
  getWondersDuelState,
} from './engine/wondersDuel'
export type {
  WondersDuelGame,
  WondersDuelAction,
  WondersDuelEvent,
  WondersDuelPublicState,
} from './engine/wondersDuel'
export { chooseWondersDuelAiAction } from './ai/wonders-duel-ai'
export {
  startWondersDuelSession,
  playWondersDuelHuman,
  viewWondersDuel,
  runWondersDuelAi,
} from './session/wonders-duel-session'
export type { WondersDuelSession } from './session/wonders-duel-session'

export {
  createBurgundyGame,
  applyBurgundyAction,
  getBurgundyState,
  colorLabel as burgundyColorLabel,
} from './engine/burgundy'
export type {
  BurgundyGame,
  BurgundyAction,
  BurgundyEvent,
  BurgundyPublicState,
} from './engine/burgundy'
export { chooseBurgundyAiAction } from './ai/burgundy-ai'
export {
  startBurgundySession,
  playBurgundyHuman,
  viewBurgundy,
  runBurgundyAi,
} from './session/burgundy-session'
export type { BurgundySession } from './session/burgundy-session'

export { GameShelf } from './ui/GameShelf'
export type { GameShelfProps } from './ui/GameShelf'
export { GameHub } from './ui/GameHub'
export type { GameId } from './ui/GameHub'
export { CEDAR_HUB_URL, CEDAR_FEATURED, CEDAR_BIND_STEPS, openExternalUrl } from './ui/cedarLinks'
export type { CedarLink } from './ui/cedarLinks'
export { GameLibraryPanel } from './ui/GameLibraryPanel'
export { UnoApp } from './ui/UnoApp'
export { JokerApp } from './ui/JokerApp'
export { KittenApp } from './ui/KittenApp'
export { SplendorApp } from './ui/SplendorApp'
export { MonopolyApp } from './ui/MonopolyApp'
export { Flip7App } from './ui/Flip7App'
export { HotelApp } from './ui/HotelApp'
export { RadishApp } from './ui/RadishApp'
export { CarcassonneApp } from './ui/CarcassonneApp'
export { MachiApp } from './ui/MachiApp'
export { WondersDuelApp } from './ui/WondersDuelApp'
export { BurgundyApp } from './ui/BurgundyApp'
export { DetroitApp } from './ui/DetroitApp'
export {
  DETROIT_AI_PLAYER_URL,
  DETROIT_AI_PLAYER_SOURCE,
} from './ui/DetroitLinks'
export { UnoTable } from './ui/UnoTable'
export { RummikubTable } from './ui/RummikubTable'
export { PlayLogStrip } from './ui/PlayLogStrip'
export { MatchSettlePanel } from './ui/MatchSettlePanel'
export { BegPointsBar } from './ui/BegPointsBar'
export { DealIntro } from './ui/DealIntro'
export { TutorialWizard, hasFinishedTutorial, markTutorialDone } from './ui/TutorialWizard'
export { BanterChoicePanel } from './ui/BanterChoicePanel'
export { TableCoach, getCoachTarget, coachHighlight } from './ui/TableCoach'
export { TileView } from './ui/TileView'
export { PersonaPanel } from './ui/PersonaPanel'
export { OpponentHandBacks } from './ui/OpponentHandBacks'
export { theme, ensureGameFonts } from './ui/theme'

export {
  getRulesBrief,
  getRuleSteps,
  resolveAiAction,
  formatStyleSummary,
  getStyleProfile,
  updateStyleProfile,
  getPersonaStyleProfile,
  updatePersonaStyleProfile,
  applySignalPatch,
  bumpGamesPlayed,
  resolveAiCoachStyle,
  blendAiPlayStyle,
  formatAiStyleSummary,
  recordPersonaPlay,
  bumpAllAiPersonasOnFinish,
  MAX_MIMIC_WEIGHT,
  personaIntrinsicSignals,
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
} from './ai/coach'
export type { CoachGameId, StyleProfile, AiActionRequest } from './ai/coach'
export { CoachRulesGate } from './ui/CoachRulesGate'

export { listBoardGames, findBoardGame, BOARD_GAME_CATALOG } from './mcp/catalog'
export type { BoardGameCatalogEntry } from './mcp/catalog'
export {
  startMcpMatch,
  getMcpPublicState,
  listMcpLegal,
  applyMcpAction,
  autoPlayMcpSeat,
  appendMcpBanter,
  getMcpPointsSnapshot,
  settleMcpMatchIfFinished,
  settleSeatsFromMcpMatch,
  noteCompanionStyleAfterAction,
} from './mcp'
export type { McpMatch, McpResult } from './mcp'
