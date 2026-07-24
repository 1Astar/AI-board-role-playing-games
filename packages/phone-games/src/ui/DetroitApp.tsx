import { useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playDetroitAiStep,
  playDetroitHuman,
  runDetroitAiToEnd,
  startDetroitSession,
  viewDetroit,
  type DetroitSession,
} from '../session/detroit-session'
import type { DetroitAction } from '../engine/detroit'
import { DETROIT_AI_PLAYER_SOURCE, DETROIT_AI_PLAYER_URL } from './DetroitLinks'
import { openExternalUrl } from './cedarLinks'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export { DETROIT_AI_PLAYER_URL, DETROIT_AI_PLAYER_SOURCE }

export function DetroitApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  onBack: () => void
  onChooseAiAction?: AiActionRequest<DetroitAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, onBack, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [aiPick, setAiPick] = useState('')
  const [banterMode, setBanterMode] = useState<BanterMode>('auto')
  const [control, setControl] = useState<'human' | 'ai'>('human')
  const [session, setSession] = useState<DetroitSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function start() {
    const list = catalog.map((p) => ({
      ...p,
      banterMode: p.id === aiPick ? banterMode : p.banterMode ?? 'auto',
    }))
    setSession(
      startDetroitSession({
        personas: list,
        humanSeat,
        aiPersonaId: aiPick || undefined,
        control,
      }),
    )
    setError(null)
  }

  async function choose(choiceId: string) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playDetroitHuman(session, { type: 'choose', choiceId }, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setSession(result.session)
    } finally {
      setActing(false)
    }
  }

  async function aiStep() {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playDetroitAiStep(session, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setSession(result.session)
    } finally {
      setActing(false)
    }
  }

  async function aiRunAll() {
    if (!session || acting) return
    setActing(true)
    try {
      const next = await runDetroitAiToEnd(session, { onChooseAiAction })
      setSession(next)
      setError(null)
    } finally {
      setActing(false)
    }
  }

  if (session) {
    const view = viewDetroit(session)
    const aiName = session.seats.find((s) => s.id === session.aiPersonaId)?.displayName ?? 'AI'

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              {view.title}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)', marginTop: 4 }}>
              {session.control === 'ai' ? `${aiName} 在选` : '你来选'} · {DETROIT_AI_PLAYER_SOURCE}
            </div>
          </div>
          <button
            type="button"
            style={backBtn}
            onClick={() => {
              setSession(null)
              setRulesReady(false)
              onBack()
            }}
          >
            返回
          </button>
        </header>

        <p style={{ margin: 0, fontSize: 12, color: 'rgba(244,239,230,0.65)', lineHeight: 1.4 }}>
          {view.rolePrompt}
        </p>

        <section style={storyBox}>
          {view.status === 'finished' && view.ending ? (
            <>
              <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 20, marginBottom: 8 }}>
                {view.ending.title}
              </div>
              <p style={{ margin: 0, lineHeight: 1.55, color: theme.ink }}>{view.ending.body}</p>
            </>
          ) : (
            <p style={{ margin: 0, lineHeight: 1.55, color: theme.ink, whiteSpace: 'pre-wrap' }}>{view.context}</p>
          )}
        </section>

        {view.status === 'playing' && session.control === 'human' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {view.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                style={choiceBtn}
                disabled={acting}
                onClick={() => void choose(c.id)}
              >
                {c.text}
              </button>
            ))}
          </div>
        )}

        {view.status === 'playing' && session.control === 'ai' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={{ ...primary, flex: 1 }} disabled={acting} onClick={() => void aiStep()}>
              让 {aiName} 选一步
            </button>
            <button type="button" style={{ ...chip, flex: 1 }} disabled={acting} onClick={() => void aiRunAll()}>
              自动跑完
            </button>
          </div>
        )}

        {view.status === 'finished' && (
          <button
            type="button"
            style={primary}
            onClick={() => {
              setSession(null)
              setRulesReady(false)
            }}
          >
            再来一局
          </button>
        )}

        {error && <div style={{ color: '#ef9a9a', fontSize: 12 }}>{error}</div>}

        <div style={{ fontSize: 11, color: 'rgba(244,239,230,0.55)', lineHeight: 1.4 }}>{view.attribution}</div>

        <PlayLogStrip entries={session.playLog} limit={10} maxHeight={120} />

        <button type="button" style={secondary} onClick={() => openExternalUrl(DETROIT_AI_PLAYER_URL)}>
          完整 32 章项目 GitHub ↗
        </button>
      </div>
    )
  }

  if (!rulesReady) {
    return (
      <div>
        <button type="button" style={backBtn} onClick={onBack}>
          ← 游戏大厅
        </button>
        <CoachRulesGate
          gameLabel="底特律变人 · AI"
          steps={getRuleSteps('detroit')}
          onConfirm={() => setRulesReady(true)}
        />
      </div>
    )
  }

  return (
    <div>
      <button
        type="button"
        style={backBtn}
        onClick={() => {
          setRulesReady(false)
          onBack()
        }}
      >
        ← 游戏大厅
      </button>
      <h2 style={h2}>底特律变人 · AI</h2>
      <p style={hint}>
        内嵌精简「人质」章。可自己点选项，或看人设怎么选。完整工程见 {DETROIT_AI_PLAYER_SOURCE}。
      </p>

      <section style={panel}>
        <div style={label}>谁来选</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(
            [
              ['human', '我自己玩'],
              ['ai', '人设代打'],
            ] as const
          ).map(([id, lab]) => (
            <button
              key={id}
              type="button"
              onClick={() => setControl(id)}
              style={{
                ...chip,
                flex: 1,
                background: control === id ? theme.ink : 'rgba(255,255,255,0.55)',
                color: control === id ? theme.cream : theme.ink,
              }}
            >
              {lab}
            </button>
          ))}
        </div>
      </section>

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={label}>人设（代打 / 同席）</div>
        <select value={aiPick} onChange={(e) => setAiPick(e.target.value)} style={select}>
          <option value="">随机人设</option>
          {catalog.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {aiPick && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            {BANTER_OPTS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBanterMode(opt.id)}
                style={{
                  ...chip,
                  flex: 1,
                  background: banterMode === opt.id ? theme.feltDeep : 'rgba(255,255,255,0.7)',
                  color: banterMode === opt.id ? theme.cream : theme.inkMuted,
                  fontSize: 12,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <button type="button" style={{ ...primary, marginTop: 16, width: '100%' }} onClick={start}>
        上屋顶
      </button>
    </div>
  )
}

function mergePersonas(host: Persona[]): Persona[] {
  const hostIds = new Set(host.map((p) => p.id))
  return [...host, ...DEFAULT_PERSONAS.filter((p) => !hostIds.has(p.id))]
}

const h2: CSSProperties = {
  margin: '10px 0 6px',
  fontFamily: theme.fontDisplay,
  fontSize: 28,
  color: theme.cream,
}
const hint: CSSProperties = { margin: '0 0 14px', fontSize: 13, color: 'rgba(244,239,230,0.7)', lineHeight: 1.45 }
const panel: CSSProperties = {
  background: 'rgba(244,239,230,0.92)',
  borderRadius: 16,
  padding: 14,
}
const label: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  color: theme.inkMuted,
  marginBottom: 10,
}
const chip: CSSProperties = {
  border: 'none',
  borderRadius: 12,
  padding: '10px 12px',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const select: CSSProperties = {
  width: '100%',
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: '8px 10px',
  background: theme.cream,
  fontFamily: theme.fontBody,
}
const primary: CSSProperties = {
  border: 'none',
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
const secondary: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.35)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const backBtn: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 12px',
  fontSize: 12,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const storyBox: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 14,
}
const choiceBtn: CSSProperties = {
  border: 'none',
  borderRadius: 12,
  padding: '12px 14px',
  background: 'rgba(244,239,230,0.92)',
  color: theme.ink,
  fontWeight: 600,
  fontSize: 13,
  textAlign: 'left',
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  lineHeight: 1.4,
}
