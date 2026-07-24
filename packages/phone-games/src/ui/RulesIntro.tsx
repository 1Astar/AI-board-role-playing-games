import { useState, type CSSProperties, type ReactNode } from 'react'
import { theme } from './theme'

export type RuleStep = {
  title: string
  body: string
  example?: ReactNode
}

export function RulesIntro(props: {
  gameLabel: string
  steps: RuleStep[]
  onDone: () => void
  /** Always available */
  onSkip: () => void
  doneLabel?: string
}) {
  const { gameLabel, steps, onDone, onSkip, doneLabel = '理解了，开始玩' } = props
  const [step, setStep] = useState(0)
  const [asking, setAsking] = useState(false)
  const last = step >= steps.length - 1
  const current = steps[Math.min(step, steps.length - 1)]

  if (asking) {
    return (
      <div style={sheet}>
        <div style={title}>规则清楚了吗？</div>
        <p style={body}>可以开打了。随时可在大厅再看规则。</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" style={btnPrimary} onClick={onDone}>
            {doneLabel}
          </button>
          <button
            type="button"
            style={btnGhost}
            onClick={() => {
              setAsking(false)
              setStep(0)
            }}
          >
            再看一遍
          </button>
          <button type="button" style={btnSkip} onClick={onSkip}>
            跳过规则
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={sheet}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <div style={meta}>
          {gameLabel}规则 {step + 1}/{steps.length}
        </div>
        <button type="button" style={btnSkipInline} onClick={onSkip}>
          跳过
        </button>
      </div>
      <div style={title}>{current.title}</div>
      <p style={body}>{current.body}</p>
      {current.example}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <button
          type="button"
          style={{ ...btnGhost, opacity: step === 0 ? 0.4 : 1 }}
          disabled={step === 0}
          onClick={() => setStep((s) => s - 1)}
        >
          上一步
        </button>
        {!last ? (
          <button type="button" style={btnPrimary} onClick={() => setStep((s) => s + 1)}>
            下一步
          </button>
        ) : (
          <button type="button" style={btnPrimary} onClick={() => setAsking(true)}>
            我看完了
          </button>
        )}
      </div>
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
}

const title: CSSProperties = {
  fontFamily: theme.fontDisplay,
  fontWeight: 700,
  fontSize: 17,
  marginBottom: 6,
}

const body: CSSProperties = {
  margin: '0 0 10px',
  fontSize: 13,
  lineHeight: 1.5,
  color: theme.inkMuted,
}

const btnPrimary: CSSProperties = {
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

const btnGhost: CSSProperties = {
  border: '1px solid rgba(26,24,20,0.14)',
  background: '#fff',
  color: theme.ink,
  borderRadius: 11,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const btnSkip: CSSProperties = {
  ...btnGhost,
  border: 'none',
  background: 'transparent',
  color: theme.inkMuted,
  fontSize: 12,
}

const btnSkipInline: CSSProperties = {
  border: 'none',
  background: 'transparent',
  color: theme.inkMuted,
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  padding: '4px 0',
  fontFamily: theme.fontBody,
}
