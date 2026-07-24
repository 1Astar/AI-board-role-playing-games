import type { CSSProperties } from 'react'
import type { SettleResult } from '../persist/points'
import { theme } from './theme'

export function MatchSettlePanel(props: {
  result: SettleResult
  onClose: () => void
}) {
  const { result, onClose } = props
  const human = result.lines.find((l) => l.kind === 'human')
  return (
    <div style={mask} role="dialog" aria-label="本局结算">
      <div style={card}>
        <div style={eyebrow}>{result.gameLabel} · 大输赢结算</div>
        <h2 style={title}>本局积分</h2>
        <p style={sub}>
          名次加减
          {result.lines.some((l) => l.tags.includes('大胜加倍')) ? ' · 含大胜加倍' : ''}
          {result.lines.some((l) => l.tags.includes('垫底倒扣')) ? ' · 含垫底倒扣' : ''}
        </p>
        <ul style={list}>
          {result.lines.map((l) => (
            <li key={l.seatId} style={row}>
              <span>
                <strong>
                  #{l.rank} {l.displayName}
                </strong>
                <span style={tags}>{l.tags.filter((t) => t !== `第${l.rank}名`).join(' · ')}</span>
              </span>
              <span style={{ color: l.delta >= 0 ? theme.feltDeep : theme.tile.red, fontWeight: 800 }}>
                {l.delta >= 0 ? `+${l.delta}` : l.delta}
              </span>
            </li>
          ))}
        </ul>
        <div style={humanBox}>
          你本局{' '}
          <strong style={{ color: (human?.delta ?? 0) >= 0 ? theme.feltDeep : theme.tile.red }}>
            {(human?.delta ?? 0) >= 0 ? `+${human?.delta ?? 0}` : human?.delta}
          </strong>
          {' · '}总积分 <strong>{result.state.total}</strong>
          {result.state.total < 0 ? '（负分可向人设讨要）' : ''}
        </div>
        <button type="button" style={btn} onClick={onClose}>
          知道了
        </button>
      </div>
    </div>
  )
}

const mask: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: 'rgba(10, 18, 14, 0.72)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  zIndex: 40,
}

const card: CSSProperties = {
  width: '100%',
  maxWidth: 360,
  background: theme.cream,
  color: theme.ink,
  borderRadius: 18,
  padding: 18,
  boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
  fontFamily: theme.fontBody,
}

const eyebrow: CSSProperties = {
  fontSize: 11,
  letterSpacing: '0.08em',
  fontWeight: 700,
  color: theme.inkMuted,
  marginBottom: 6,
}

const title: CSSProperties = {
  margin: 0,
  fontFamily: theme.fontDisplay,
  fontSize: 24,
}

const sub: CSSProperties = {
  margin: '6px 0 12px',
  fontSize: 12,
  color: theme.inkMuted,
}

const list: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}

const row: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: 10,
  fontSize: 13,
  padding: '8px 10px',
  borderRadius: 12,
  background: 'rgba(26,24,20,0.05)',
}

const tags: CSSProperties = {
  display: 'block',
  fontSize: 11,
  color: theme.inkMuted,
  fontWeight: 500,
  marginTop: 2,
}

const humanBox: CSSProperties = {
  marginTop: 12,
  fontSize: 13,
  lineHeight: 1.45,
}

const btn: CSSProperties = {
  marginTop: 14,
  width: '100%',
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 14px',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
