import { type CSSProperties } from 'react'
import { theme } from './theme'

export function CoachRulesGate(props: {
  gameLabel: string
  steps: { title: string; body: string }[]
  onConfirm: () => void
}) {
  const { gameLabel, steps, onConfirm } = props

  return (
    <div style={sheet}>
      <div style={meta}>开前速览</div>
      <div style={heading}>{gameLabel}</div>
      <ul style={list}>
        {steps.map((step) => (
          <li key={step.title} style={item}>
            <span style={bulletTitle}>{step.title}</span>
            <span style={bulletSep}> — </span>
            <span style={bulletBody}>{step.body}</span>
          </li>
        ))}
      </ul>
      <button type="button" style={btnPrimary} onClick={onConfirm}>
        知道了，开打
      </button>
    </div>
  )
}

const sheet: CSSProperties = {
  flexShrink: 0,
  background: 'rgba(244,239,230,0.98)',
  borderRadius: 16,
  padding: 14,
  border: '1px solid rgba(26,24,20,0.08)',
  fontFamily: theme.fontBody,
  color: theme.ink,
  maxHeight: '70%',
  overflow: 'auto',
}

const meta: CSSProperties = {
  fontSize: 11,
  letterSpacing: '0.08em',
  color: theme.inkMuted,
  fontWeight: 600,
  marginBottom: 4,
}

const heading: CSSProperties = {
  fontFamily: theme.fontDisplay,
  fontWeight: 700,
  fontSize: 17,
  marginBottom: 10,
}

const list: CSSProperties = {
  margin: '0 0 12px',
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}

const item: CSSProperties = {
  fontSize: 13,
  lineHeight: 1.5,
}

const bulletTitle: CSSProperties = {
  fontWeight: 700,
  color: theme.ink,
}

const bulletSep: CSSProperties = {
  color: theme.inkMuted,
}

const bulletBody: CSSProperties = {
  color: theme.inkMuted,
}

const btnPrimary: CSSProperties = {
  width: '100%',
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 11,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
