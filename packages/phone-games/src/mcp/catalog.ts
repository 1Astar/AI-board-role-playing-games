import type { GameId } from '../ui/GameHub'

export type BoardGameCatalogEntry = {
  id: GameId
  title: string
  en: string
  adult: boolean
  /** false = list/open only; start/apply via MCP not wired */
  playable: boolean
  blurb: string
}

export const BOARD_GAME_CATALOG: BoardGameCatalogEntry[] = [
  { id: 'rummikub', title: '拉密', en: 'Rummikub', adult: false, playable: true, blurb: '组顺组刻，首次 30 分上场' },
  { id: 'uno', title: 'UNO', en: 'Uno', adult: false, playable: true, blurb: '同色同数，禁/转/+2/万能' },
  { id: 'joker', title: '小丑牌', en: 'Joker Run', adult: false, playable: true, blurb: '牌型筹码 × 倍率，过盲买小丑' },
  { id: 'kitten', title: '爆炸猫咪', en: 'Boom Cat', adult: false, playable: true, blurb: '摸猫拆弹，拆不了出局' },
  { id: 'splendor', title: '璀璨宝石', en: 'Splendor', adult: false, playable: true, blurb: '攒宝石抢贵族，先到 15 声望' },
  { id: 'monopoly', title: '清版大富翁', en: 'Monopoly', adult: false, playable: true, blurb: '掷骰占格、整蛊真心话（非成人）' },
  {
    id: 'monopolySpicy',
    title: '涩涩大富翁',
    en: 'Spicy Monopoly',
    adult: true,
    playable: true,
    blurb: '18+：涩涩任务库 · 轻/中/重 · 可喊 404',
  },
  { id: 'flip7', title: 'Flip 7', en: 'Flip Seven', adult: false, playable: true, blurb: '敢翻就翻，重复就爆，先到 200' },
  { id: 'hotel', title: '奥地利大饭店', en: 'Grand Austria Hotel', adult: false, playable: true, blurb: '掷骰经营饭店' },
  { id: 'radish', title: '萝萝牌', en: 'Radish', adult: false, playable: true, blurb: '别踩粑粑；扫除/指使/交换' },
  { id: 'carcassonne', title: '卡卡颂', en: 'Carcassonne', adult: false, playable: true, blurb: '铺地图、抢地盘' },
  { id: 'machi', title: '骰子街', en: 'Machi Koro', adult: false, playable: true, blurb: '经营小城市' },
  { id: 'wondersDuel', title: '七大奇迹：对决', en: '7 Wonders Duel', adult: false, playable: true, blurb: '两人各建文明' },
  { id: 'burgundy', title: '勃艮第城堡', en: 'Castles of Burgundy', adult: false, playable: true, blurb: '掷骰拿地块填领地' },
  {
    id: 'detroit',
    title: '底特律变人 · AI',
    en: 'detroit-ai-player',
    adult: false,
    playable: false,
    blurb: '外链叙事分支；请用桌游大厅打开（MCP 不遥控）',
  },
]

export function listBoardGames(): BoardGameCatalogEntry[] {
  return BOARD_GAME_CATALOG.map((g) => ({ ...g }))
}

export function findBoardGame(id: string): BoardGameCatalogEntry | null {
  const key = String(id || '').trim()
  return BOARD_GAME_CATALOG.find((g) => g.id === key) || null
}
