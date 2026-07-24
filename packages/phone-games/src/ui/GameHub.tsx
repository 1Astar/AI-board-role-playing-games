import type { CSSProperties } from 'react'
import { theme } from './theme'

export type GameId =
  | 'rummikub'
  | 'uno'
  | 'joker'
  | 'kitten'
  | 'splendor'
  | 'monopoly'
  | 'monopolySpicy'
  | 'flip7'
  | 'hotel'
  | 'radish'
  | 'carcassonne'
  | 'machi'
  | 'wondersDuel'
  | 'burgundy'
  | 'detroit'

const GAMES: {
  id: GameId
  title: string
  en: string
  blurb: string
  accent: string
  ready: boolean
  mark: string
}[] = [
  {
    id: 'rummikub',
    title: '拉密',
    en: 'Rummikub',
    blurb: '组顺组刻，首次 30 分上场，边算边吵。',
    accent: theme.tile.red,
    ready: true,
    mark: 'R',
  },
  {
    id: 'uno',
    title: 'UNO',
    en: 'Uno',
    blurb: '同色同数就能甩，禁牌翻转 +2，最后一张喊胜利。',
    accent: theme.tile.blue,
    ready: true,
    mark: 'U',
  },
  {
    id: 'joker',
    title: '小丑牌',
    en: 'Joker Run',
    blurb: '牌型筹码 × 倍率，过盲进店买小丑。',
    accent: theme.tile.black,
    ready: true,
    mark: 'J',
  },
  {
    id: 'kitten',
    title: '爆炸猫咪',
    en: 'Boom Cat',
    blurb: '我想看你被一只猫炸飞。拆弹或出局。',
    accent: '#e65100',
    ready: true,
    mark: '猫',
  },
  {
    id: 'splendor',
    title: '璀璨宝石',
    en: 'Splendor',
    blurb: '一起攒宝石、抢贵族，玩起来很舒服。',
    accent: '#f9a825',
    ready: true,
    mark: '宝',
  },
  {
    id: 'monopoly',
    title: '清版大富翁',
    en: 'Monopoly',
    blurb: '掷骰占格、抽卡收租。整蛊真心话，不含成人内容。',
    accent: '#2e7d32',
    ready: true,
    mark: '清',
  },
  {
    id: 'monopolySpicy',
    title: '涩涩大富翁',
    en: 'Spicy · 18+',
    blurb: '明确成人向：包内涩涩任务库 · 轻/中/重 · 可喊 404。',
    accent: '#c62828',
    ready: true,
    mark: '18',
  },
  {
    id: 'flip7',
    title: 'Flip 7',
    en: 'Flip Seven',
    blurb: '敢翻就翻，重复就爆，凑齐七张独一数——加点运气。',
    accent: '#00897b',
    ready: true,
    mark: '7',
  },
  {
    id: 'hotel',
    title: '奥地利大饭店',
    en: 'Grand Austria Hotel',
    blurb: '掷骰备餐安顿客人：员工、政治、皇帝检阅，7 回合经营。',
    accent: '#5d4037',
    ready: true,
    mark: '店',
  },
  {
    id: 'radish',
    title: '萝萝牌',
    en: 'Radish Cards',
    blurb: '别踩粑粑；扫除塞回去，指使索要交换可否决。',
    accent: '#c2185b',
    ready: true,
    mark: '萝',
  },
  {
    id: 'carcassonne',
    title: '卡卡颂',
    en: 'Carcassonne',
    blurb: '铺地图、抢地盘，人设也能一起入座。',
    accent: '#6d4c41',
    ready: true,
    mark: '颂',
  },
  {
    id: 'machi',
    title: '骰子街',
    en: 'Machi Koro',
    blurb: '经营咱们自己的小城市。',
    accent: '#00897b',
    ready: true,
    mark: '街',
  },
  {
    id: 'wondersDuel',
    title: '七大奇迹：对决',
    en: '7 Wonders Duel',
    blurb: '咱俩各建一个小文明。',
    accent: '#f9a825',
    ready: true,
    mark: '奇',
  },
  {
    id: 'burgundy',
    title: '勃艮第城堡',
    en: 'Castles of Burgundy',
    blurb: '掷骰拿地块，填满勃艮第领地。',
    accent: '#ad1457',
    ready: true,
    mark: '堡',
  },
  {
    id: 'detroit',
    title: '底特律变人 · AI',
    en: 'detroit-ai-player',
    blurb: '内嵌人质精简章 · @Baba88611',
    accent: '#37474f',
    ready: true,
    mark: '城',
  },
]

export function GameHub(props: {
  onSelect: (id: GameId) => void
  hostPersonaCount: number
  localPersonaCount: number
  hostNames: string[]
  onManagePersonas: () => void
  onOpenLibrary: () => void
  points: number
}) {
  const {
    onSelect,
    hostPersonaCount,
    localPersonaCount,
    hostNames,
    onManagePersonas,
    onOpenLibrary,
    points,
  } = props
  return (
    <div>
      <header style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ display: 'inline-flex', gap: 3 }} aria-hidden>
              {[theme.tile.red, theme.tile.blue, theme.tile.yellow, theme.tile.black].map((c) => (
                <span
                  key={c}
                  style={{ width: 8, height: 10, borderRadius: 2, background: c }}
                />
              ))}
            </span>
            <span style={eyebrow}>PHONE GAMES</span>
          </div>
          <div style={pointsPill} title="所有游戏共用的总积分">
            积分 {points}
          </div>
        </div>
        <h1 style={title}>小游戏</h1>
        <p style={subtitle}>先选游戏 · 看对手状态才好玩</p>
      </header>

      <button type="button" style={personaCard} onClick={onManagePersonas}>
        <div style={{ textAlign: 'left', flex: 1 }}>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 16, color: theme.ink }}>
            人设
          </div>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginTop: 4, lineHeight: 1.4 }}>
            {hostPersonaCount > 0
              ? `宿主已接入：${hostNames.join('、')}`
              : '尚未接入宿主人设'}
            {localPersonaCount > 0 ? ` · 本机临时 ${localPersonaCount} 位` : ''}
          </div>
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: theme.feltDeep }}>管理 ›</div>
      </button>

      <button type="button" style={libraryCard} onClick={onOpenLibrary}>
        <div
          style={{
            width: 44,
            height: 58,
            borderRadius: 8,
            background: theme.cream,
            border: `2px solid ${theme.tile.yellow}`,
            color: theme.tile.yellow,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: theme.fontDisplay,
            fontWeight: 800,
            fontSize: 16,
            flexShrink: 0,
          }}
        >
          库
        </div>
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.ink }}>
            游戏库
            <span style={{ marginLeft: 8, fontSize: 12, color: theme.inkMuted, fontFamily: theme.fontBody }}>
              CEDAR 外链
            </span>
          </div>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginTop: 4, lineHeight: 1.4 }}>
            海龟汤 / 钓鱼 / 底特律AI / 生态… 一键跳转门户
          </div>
        </div>
        <div style={{ fontSize: 18, color: theme.inkMuted }}>›</div>
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            disabled={!g.ready}
            onClick={() => onSelect(g.id)}
            style={{
              ...gameCard,
              opacity: g.ready ? 1 : 0.45,
              cursor: g.ready ? 'pointer' : 'not-allowed',
              borderColor: g.accent,
            }}
          >
            <div
              style={{
                width: 44,
                height: 58,
                borderRadius: 8,
                background: theme.cream,
                border: `2px solid ${g.accent}`,
                color: g.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: theme.fontDisplay,
                fontWeight: 800,
                fontSize: 18,
                flexShrink: 0,
              }}
            >
              {g.mark}
            </div>
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.ink }}>
                {g.title}
                <span style={{ marginLeft: 8, fontSize: 12, color: theme.inkMuted, fontFamily: theme.fontBody }}>
                  {g.en}
                </span>
              </div>
              <div style={{ fontSize: 12, color: theme.inkMuted, marginTop: 4, lineHeight: 1.4 }}>{g.blurb}</div>
            </div>
            <div style={{ fontSize: 18, color: theme.inkMuted }}>›</div>
          </button>
        ))}
      </div>

      <p style={{ margin: '16px 0 0', fontSize: 11, color: 'rgba(244,239,230,0.55)', lineHeight: 1.45 }}>
        内置只有通用 NPC。自定义角色用宿主{' '}
        <code style={{ color: 'rgba(244,239,230,0.8)' }}>personas=&#123;[...]&#125;</code> 接入。
      </p>
    </div>
  )
}

const title: CSSProperties = {
  margin: 0,
  fontFamily: theme.fontDisplay,
  fontSize: 34,
  fontWeight: 700,
  letterSpacing: '-0.03em',
  color: theme.cream,
  lineHeight: 1.1,
}

const subtitle: CSSProperties = {
  margin: '8px 0 0',
  fontSize: 13,
  color: 'rgba(244,239,230,0.72)',
}

const eyebrow: CSSProperties = {
  fontSize: 10,
  letterSpacing: '0.14em',
  color: 'rgba(244,239,230,0.55)',
  fontWeight: 600,
}

const gameCard: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  width: '100%',
  boxSizing: 'border-box',
  background: 'rgba(244,239,230,0.94)',
  borderRadius: 16,
  padding: 14,
  border: '2px solid',
  fontFamily: theme.fontBody,
}

const personaCard: CSSProperties = {
  ...gameCard,
  border: '1px solid rgba(26,24,20,0.08)',
  cursor: 'pointer',
  marginBottom: 10,
}

const libraryCard: CSSProperties = {
  ...gameCard,
  borderColor: theme.tile.yellow,
  cursor: 'pointer',
  marginBottom: 4,
}

const pointsPill: CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: theme.ink,
  background: theme.cream,
  padding: '5px 10px',
  borderRadius: 999,
  fontFamily: theme.fontBody,
}
