import type { CSSProperties } from 'react'
import { theme } from './theme'

export type GameId = 'rummikub' | 'uno'

const GAMES: {
  id: GameId
  title: string
  en: string
  blurb: string
  accent: string
  ready: boolean
}[] = [
  {
    id: 'rummikub',
    title: '拉密',
    en: 'Rummikub',
    blurb: '组顺组刻，首次 30 分下场，边算边吵。',
    accent: theme.tile.red,
    ready: true,
  },
  {
    id: 'uno',
    title: 'UNO',
    en: 'Uno',
    blurb: '同色同数就能甩，禁牌翻转 +2，最后一张喊胜利。',
    accent: theme.tile.blue,
    ready: true,
  },
]

export function GameHub(props: {
  onSelect: (id: GameId) => void
  hostPersonaCount: number
  localPersonaCount: number
  hostNames: string[]
  onManagePersonas: () => void
  points: number
}) {
  const { onSelect, hostPersonaCount, localPersonaCount, hostNames, onManagePersonas, points } = props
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
              {g.id === 'uno' ? 'U' : 'R'}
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
