import { useState, type CSSProperties, type ReactNode } from 'react'
import { theme } from './theme'
import { markTutorialDone } from './TutorialWizard'
import { RummikubGroupExamples } from './RuleExamples'

export type CoachTarget = 'seats' | 'table' | 'hand' | 'actions' | 'status'

const STEPS: { target: CoachTarget; title: string; body: string; example?: ReactNode }[] = [
  {
    target: 'status',
    title: '这是牌桌',
    body: '上面显示轮到谁。你的回合才能点选和下牌；对手回合时按钮会灰掉。',
  },
  {
    target: 'seats',
    title: '座位与手牌数',
    body: '每人一块名牌。括号「你」是人类座位；数字是对方还剩几张（看不到具体牌）。',
  },
  {
    target: 'table',
    title: '桌面区',
    body: '大家下过的合法组会摆在这里。你初次下场后，可以把牌「追加」到已有组上。',
  },
  {
    target: 'hand',
    title: '你的手牌 · 合法组',
    body: '点选牌会抬起。凑成下面任一种组就能下桌：',
    example: <RummikubGroupExamples />,
  },
  {
    target: 'actions',
    title: '三个关键动作',
    body: '「下桌」打出选中组（首次合计 ≥30 分）；没法下就「摸牌结束」；本回合下过牌后点「结束回合」。',
  },
]

export function TableCoach(props: {
  step: number
  onStepChange: (step: number) => void
  onFinished: () => void
  onReplay: () => void
}) {
  const { step, onStepChange, onFinished, onReplay } = props
  const [asking, setAsking] = useState(false)
  const last = step >= STEPS.length - 1
  const current = STEPS[Math.min(step, STEPS.length - 1)]

  function finish() {
    markTutorialDone()
    onFinished()
  }

  if (asking) {
    return (
      <div style={sheet}>
        <div style={title}>理解这张牌桌了吗？</div>
        <p style={body}>确认后教学关闭，可以正式开打。</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" style={btnPrimary} onClick={finish}>
            理解了，开始玩
          </button>
          <button
            type="button"
            style={btnGhost}
            onClick={() => {
              setAsking(false)
              onReplay()
            }}
          >
            再看一遍
          </button>
          <button type="button" style={btnSkip} onClick={finish}>
            跳过教学
          </button>
        </div>
      </div>
    )
  }

  return (
    <div style={sheet}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <div style={meta}>
          牌桌教学 {step + 1}/{STEPS.length}
        </div>
        <button type="button" style={btnSkipInline} onClick={finish}>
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
          onClick={() => onStepChange(step - 1)}
        >
          上一步
        </button>
        {!last ? (
          <button type="button" style={btnPrimary} onClick={() => onStepChange(step + 1)}>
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

export function coachHighlight(active: boolean): CSSProperties {
  if (!active) return { transition: 'box-shadow 0.2s ease, transform 0.2s ease' }
  return {
    position: 'relative',
    zIndex: 2,
    boxShadow: `0 0 0 3px ${theme.cream}, 0 0 0 6px ${theme.tile.yellow}`,
    borderRadius: 14,
    transform: 'scale(1.01)',
    transition: 'box-shadow 0.2s ease, transform 0.2s ease',
  }
}

export function getCoachTarget(step: number): CoachTarget | null {
  if (step < 0 || step >= STEPS.length) return null
  return STEPS[step].target
}

const sheet: CSSProperties = {
  flexShrink: 0,
  background: 'rgba(244,239,230,0.98)',
  borderRadius: 16,
  padding: 14,
  border: '1px solid rgba(26,24,20,0.08)',
  fontFamily: theme.fontBody,
  color: theme.ink,
  zIndex: 10,
  maxHeight: '42%',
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
