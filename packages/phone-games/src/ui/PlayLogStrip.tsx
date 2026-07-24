import type { CSSProperties } from 'react'
import type { PlayLogEntry } from '../session/play-log'
import { theme } from './theme'

export function PlayLogStrip(props: {
  entries: PlayLogEntry[]
  /** How many recent lines to show */
  limit?: number
  maxHeight?: number
}) {
  const { entries, limit = 8, maxHeight = 88 } = props
  const shown = entries.slice(-limit)
  if (shown.length === 0) {
    return (
      <section style={{ ...wrap, maxHeight }} aria-label="出牌流水">
        <div style={label}>出牌流水</div>
        <div style={{ opacity: 0.55 }}>还没有出牌记录</div>
      </section>
    )
  }
  return (
    <section style={{ ...wrap, maxHeight }} aria-label="出牌流水">
      <div style={label}>出牌流水</div>
      {shown.map((e) => (
        <div key={e.id} style={{ lineHeight: 1.35 }}>
          {e.text}
        </div>
      ))}
    </section>
  )
}

const wrap: CSSProperties = {
  overflow: 'auto',
  fontSize: 12,
  color: 'rgba(244,239,230,0.9)',
  background: 'rgba(0,0,0,0.18)',
  borderRadius: 12,
  padding: '8px 10px',
  fontFamily: theme.fontBody,
}

const label: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.04em',
  color: 'rgba(244,239,230,0.55)',
  marginBottom: 4,
  fontFamily: theme.fontDisplay,
}
