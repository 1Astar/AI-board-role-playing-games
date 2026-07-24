import type { CSSProperties } from 'react'
import { theme } from './theme'

/** Face-down cards so you can see how many they hold — not the faces (hidden info). */
export function OpponentHandBacks(props: {
  count: number
  variant: 'uno' | 'rummikub'
  compact?: boolean
}) {
  const { count, variant, compact } = props
  const show = Math.min(count, compact ? 10 : 14)
  const extra = count - show

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginTop: 6 }} aria-label={`对方手牌 ${count} 张（牌背）`}>
      {Array.from({ length: show }).map((_, i) => (
        <div
          key={i}
          style={{
            ...(variant === 'uno' ? unoBack : tileBack),
            marginLeft: i === 0 ? 0 : variant === 'uno' ? -14 : -18,
            zIndex: i,
          }}
        />
      ))}
      {extra > 0 && (
        <span style={{ marginLeft: 6, fontSize: 10, opacity: 0.7, fontWeight: 600 }}>+{extra}</span>
      )}
    </div>
  )
}

const unoBack: CSSProperties = {
  width: 28,
  height: 40,
  borderRadius: 5,
  background: `linear-gradient(145deg, ${theme.ink}, #333)`,
  border: '1px solid rgba(255,255,255,0.25)',
  boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
  flexShrink: 0,
}

const tileBack: CSSProperties = {
  width: 22,
  height: 30,
  borderRadius: 4,
  background: `linear-gradient(160deg, #2a4a3a, ${theme.feltDeep})`,
  border: `1px solid ${theme.cream}`,
  boxShadow: '0 1px 1px rgba(0,0,0,0.2)',
  flexShrink: 0,
}
