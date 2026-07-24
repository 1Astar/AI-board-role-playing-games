import type { CSSProperties } from 'react'
import { begFromPersona, listPersonaPockets } from '../persist/points'
import type { Persona } from '../session/personas'
import { theme } from './theme'

export function BegPointsBar(props: {
  humanTotal: number
  personas: Persona[]
  onDone: (nextTotal: number, message: string) => void
}) {
  const { humanTotal, personas, onDone } = props
  if (humanTotal >= 0) return null

  const pockets = listPersonaPockets().filter((p) => p.points > 0)
  const named = pockets.map((p) => {
    const persona = personas.find((x) => x.id === p.personaId)
    return {
      ...p,
      name: persona?.name ?? p.personaId,
    }
  })

  if (named.length === 0) {
    return (
      <section style={wrap} aria-label="负分讨要">
        <div style={label}>负分讨要</div>
        <div style={{ fontSize: 12, color: theme.inkMuted, lineHeight: 1.4 }}>
          你现在 {humanTotal} 分。人设口袋还没攒到分，先赢一局让 TA 们进账，再来讨要转移。
        </div>
      </section>
    )
  }

  return (
    <section style={wrap} aria-label="负分讨要">
      <div style={label}>负分讨要</div>
      <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>
        欠 {Math.abs(humanTotal)} 分。点人设，从 TA 口袋转到你账上。
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {named.map((p) => (
          <button
            key={p.personaId}
            type="button"
            style={rowBtn}
            onClick={() => {
              const res = begFromPersona({ personaId: p.personaId, personaName: p.name })
              if (!res.ok) {
                onDone(humanTotal, res.error)
                return
              }
              onDone(res.state.total, res.line)
            }}
          >
            <span>
              向 <strong>{p.name}</strong> 讨要
            </span>
            <span style={{ fontWeight: 700, color: theme.feltDeep }}>口袋 {p.points}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

const wrap: CSSProperties = {
  marginTop: 12,
  background: 'rgba(244,239,230,0.92)',
  borderRadius: 16,
  padding: 14,
  fontFamily: theme.fontBody,
}

const label: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  color: theme.inkMuted,
  marginBottom: 8,
}

const rowBtn: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  border: '1px solid rgba(26,24,20,0.1)',
  background: theme.cream,
  borderRadius: 12,
  padding: '10px 12px',
  fontSize: 13,
  color: theme.ink,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  textAlign: 'left',
}
