import type { CSSProperties } from 'react'
import type { PendingBanter } from '../session/table-session'

export function BanterChoicePanel(props: {
  pending: PendingBanter
  onPick: (text: string | null) => void
}) {
  const { pending, onPick } = props
  return (
    <div style={overlay}>
      <div style={sheet}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>{pending.displayName} 想说点什么？</div>
        <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 12 }}>
          牌已经打出。可选一句台词，或安静地只出牌。
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {pending.candidates.map((line) => (
            <button key={line} type="button" style={opt} onClick={() => onPick(line)}>
              {line}
            </button>
          ))}
          <button type="button" style={silent} onClick={() => onPick(null)}>
            不说，只出牌
          </button>
        </div>
      </div>
    </div>
  )
}

const overlay: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: 'rgba(0,0,0,0.35)',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  padding: 12,
  zIndex: 20,
}

const sheet: CSSProperties = {
  width: '100%',
  background: '#fff',
  borderRadius: 16,
  padding: 14,
  boxShadow: '0 -8px 32px rgba(0,0,0,0.18)',
}

const opt: CSSProperties = {
  textAlign: 'left',
  border: '1px solid #e5e5e5',
  background: '#fafafa',
  borderRadius: 12,
  padding: '10px 12px',
  fontSize: 13,
  cursor: 'pointer',
}

const silent: CSSProperties = {
  ...opt,
  background: '#111',
  color: '#fff',
  border: 'none',
  textAlign: 'center',
}
