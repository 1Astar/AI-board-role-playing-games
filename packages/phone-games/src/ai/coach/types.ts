export type CoachGameId =
  | 'rummikub'
  | 'uno'
  | 'joker'
  | 'kitten'
  | 'radish'
  | 'splendor'
  | 'monopoly'
  | 'monopolySpicy'
  | 'flip7'
  | 'hotel'
  | 'carcassonne'
  | 'machi'
  | 'wondersDuel'
  | 'burgundy'
  | 'detroit'

export type StyleSignals = {
  aggression?: number
  risk?: number
  vetoRate?: number
  handGreed?: number
  targetRich?: number
}

export type StyleProfile = {
  gamesPlayed: number
  signals: StyleSignals
  notes: string[]
  updatedAt: string
}

export type CoachStore = Partial<Record<CoachGameId, StyleProfile>>

export type StylePatch = Partial<StyleSignals> & { note?: string }
