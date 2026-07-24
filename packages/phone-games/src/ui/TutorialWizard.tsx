import { useState, type CSSProperties } from 'react'
import { theme } from './theme'
import { grantTutorialBonus } from '../persist/points'
import { RUMMIKUB_RULE_STEPS } from './gameRules'

export const TUTORIAL_STORAGE_KEY = 'phone-games:rummikub:table-tutorial-v2'

export function hasFinishedTutorial(storage: Storage = globalThis.localStorage): boolean {
  try {
    return storage.getItem(TUTORIAL_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markTutorialDone(storage: Storage = globalThis.localStorage) {
  try {
    storage.setItem(TUTORIAL_STORAGE_KEY, '1')
  } catch {
    /* ignore */
  }
  grantTutorialBonus()
}

export function TutorialWizard(props: {
  onBackToLobby: () => void
  onUnderstoodStart: () => void
}) {
  const { onBackToLobby, onUnderstoodStart } = props
  const [step, setStep] = useState(0)
  const [asking, setAsking] = useState(false)
  const steps = RUMMIKUB_RULE_STEPS
  const last = step >= steps.length - 1
  const current = steps[Math.min(step, steps.length - 1)]

  function finishAndStart() {
    markTutorialDone()
    onUnderstoodStart()
  }

  if (asking) {
    return (
      <div style={wrap}>
        <div style={heading}>玩法清楚了吗？</div>
        <p style={body}>确认理解后开始洗牌；也可以再看一遍，或跳过直接开打。</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          <button type="button" style={btnPrimary} onClick={finishAndStart}>
            理解了，开始玩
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
          <button type="button" style={btnGhost} onClick={finishAndStart}>
            跳过规则，直接开打
          </button>
          <button type="button" style={btnGhost} onClick={onBackToLobby}>
            先回大厅
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={wrap}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(244,239,230,0.5)' }}>
          玩法教学 {step + 1} / {steps.length}
        </div>
        <button type="button" style={skipInline} onClick={finishAndStart}>
          跳过
        </button>
      </div>
      <div style={heading}>{current.title}</div>
      <div style={card}>
        <p style={{ ...body, color: theme.ink, margin: '0 0 8px' }}>{current.body}</p>
        {current.example}
      </div>

      <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'space-between', marginTop: 18 }}>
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

const wrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  minHeight: 420,
  padding: 4,
  fontFamily: theme.fontBody,
}

const heading: CSSProperties = {
  fontFamily: theme.fontDisplay,
  fontWeight: 700,
  fontSize: 24,
  marginBottom: 10,
  color: theme.cream,
  letterSpacing: '-0.02em',
}

const body: CSSProperties = {
  fontSize: 14,
  lineHeight: 1.55,
  margin: '0 0 16px',
  color: 'rgba(244,239,230,0.78)',
}

const card: CSSProperties = {
  background: 'rgba(244,239,230,0.94)',
  borderRadius: 14,
  padding: 14,
}

const btnPrimary: CSSProperties = {
  border: 'none',
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: '11px 16px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}

const btnGhost: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 12,
  padding: '11px 16px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const skipInline: CSSProperties = {
  border: 'none',
  background: 'transparent',
  color: 'rgba(244,239,230,0.55)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  padding: '4px 0',
}
