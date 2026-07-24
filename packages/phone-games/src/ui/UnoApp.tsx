import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import { startUnoSession, type UnoSession } from '../session/uno-session'
import type { UnoAction } from '../engine/uno'
import { UnoTable } from './UnoTable'
import { theme } from './theme'
import { settleMatchPoints, type SettleResult } from '../persist/points'
import { settleSeatsFromUno } from '../persist/settle-seats'
import { RulesIntro } from './RulesIntro'
import { CoachRulesGate } from './CoachRulesGate'
import { hasFinishedUnoRules, markUnoRulesDone, UNO_RULE_STEPS } from './gameRules'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function UnoApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: (result: SettleResult) => void
  onChooseAiAction?: AiActionRequest<UnoAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(defaultSeatCount)
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, defaultSeatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [promptEdits, setPromptEdits] = useState<Record<string, string>>({})
  const [session, setSession] = useState<UnoSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  /** none | first-time before deal | reopen from lobby */
  const [rulesView, setRulesView] = useState<'none' | 'gate' | 'browse'>('none')

  useEffect(() => {
    setAiPicks((prev) => {
      const need = Math.max(0, seatCount - 1)
      if (prev.length === need) return prev
      if (prev.length < need) return [...prev, ...Array(need - prev.length).fill('')]
      return prev.slice(0, need)
    })
  }, [seatCount])

  function start() {
    const drafts: SeatDraft[] = [
      { kind: 'human', displayName: humanSeat?.displayName ?? '你', personaId: humanSeat?.personaId },
    ]
    for (let i = 0; i < seatCount - 1; i++) {
      drafts.push({ kind: 'ai', personaId: aiPicks[i] || undefined })
    }
    const list = catalog.map((p) => ({
      ...p,
      prompt: promptEdits[p.id] ?? p.prompt,
      banterMode: banterModes[p.id] ?? p.banterMode ?? 'auto',
    }))
    setSession(startUnoSession({ seatDrafts: drafts, personas: list }))
  }

  function closeRules(andStart: boolean) {
    markUnoRulesDone()
    setRulesView('none')
    if (andStart) start()
  }

  function requestStart() {
    if (!rulesReady) return
    start()
  }

  if (session) {
    return (
      <UnoTable
        session={session}
        onChooseAiAction={onChooseAiAction}
        onChange={(next) => {
          setSession(next)
          if (next.game.status === 'finished') {
            const result = settleMatchPoints({
              gameId: next.game.id,
              gameLabel: 'UNO',
              seats: settleSeatsFromUno(next),
            })
            if (result) onSettled?.(result)
          }
        }}
        onExit={() => {
          setSession(null)
          setRulesReady(false)
        }}
      />
    )
  }

  if (rulesView !== 'none') {
    const willStart = rulesView === 'gate'
    return (
      <div>
        <button
          type="button"
          style={backBtn}
          onClick={() => {
            if (rulesView === 'browse') setRulesView('none')
            else {
              markUnoRulesDone()
              setRulesView('none')
            }
          }}
        >
          ← 返回设置
        </button>
        <h2 style={h2}>UNO 规则</h2>
        <p style={hint}>首次开局前会看一遍；随时可点「跳过」。</p>
        <RulesIntro
          gameLabel="UNO"
          steps={UNO_RULE_STEPS}
          doneLabel={willStart ? '理解了，开始玩' : '返回设置'}
          onDone={() => closeRules(willStart)}
          onSkip={() => closeRules(willStart)}
        />
      </div>
    )
  }

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>UNO</h2>
      <p style={hint}>2～4 人。选人设入座，同色同数就能出。首次点开始会先出规则（可跳过）。</p>

      <section style={panel}>
        <div style={label}>人数</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {[2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSeatCount(n)}
              style={{
                ...chip,
                background: seatCount === n ? theme.ink : 'rgba(255,255,255,0.55)',
                color: seatCount === n ? theme.cream : theme.ink,
              }}
            >
              {n} 人
            </button>
          ))}
        </div>
      </section>

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={label}>座位</div>
        <div style={seatLine}>
          <strong>座位 1</strong>
          <span>{humanSeat?.displayName ?? '你'}（人类）</span>
        </div>
        {aiPicks.map((pick, i) => {
          const selected = catalog.find((p) => p.id === pick)
          const mode = selected ? (banterModes[selected.id] ?? selected.banterMode ?? 'auto') : 'auto'
          return (
            <div key={i} style={{ marginTop: 10 }}>
              <div style={seatLine}>
                <strong>座位 {i + 2}</strong>
                <select
                  value={pick}
                  onChange={(e) => setAiPicks((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))}
                  style={select}
                >
                  <option value="">随机人设</option>
                  {catalog.map((p) => (
                    <option key={p.id} value={p.id} disabled={aiPicks.includes(p.id) && p.id !== pick}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {selected && (
                <>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    {BANTER_OPTS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBanterModes((m) => ({ ...m, [selected.id]: opt.id }))}
                        style={{
                          ...chip,
                          flex: 1,
                          background: mode === opt.id ? theme.feltDeep : 'rgba(255,255,255,0.7)',
                          color: mode === opt.id ? theme.cream : theme.inkMuted,
                          fontSize: 12,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={promptEdits[selected.id] ?? selected.prompt ?? ''}
                    onChange={(e) => setPromptEdits((p) => ({ ...p, [selected.id]: e.target.value }))}
                    rows={2}
                    style={prompt}
                    placeholder="人物 prompt"
                  />
                </>
              )}
            </div>
          )
        })}
      </section>

      {!rulesReady ? (
        <CoachRulesGate
          gameLabel="UNO"
          steps={getRuleSteps('uno')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={primary} onClick={requestStart}>
          开始 UNO
        </button>
      )}
      <button type="button" style={secondary} onClick={() => setRulesView('browse')}>
        规则说明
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

const hint: CSSProperties = { margin: '0 0 14px', fontSize: 13, color: 'rgba(244,239,230,0.7)' }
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
  padding: '10px 0',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  flex: 1,
}
const seatLine: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  color: theme.ink,
}
const select: CSSProperties = {
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: '8px 10px',
  background: theme.cream,
  fontFamily: theme.fontBody,
}
const prompt: CSSProperties = {
  width: '100%',
  marginTop: 8,
  boxSizing: 'border-box',
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: 8,
  fontSize: 12,
  fontFamily: theme.fontBody,
  resize: 'vertical',
}
const primary: CSSProperties = {
  marginTop: 16,
  width: '100%',
  border: 'none',
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: '13px 16px',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
const secondary: CSSProperties = {
  marginTop: 10,
  width: '100%',
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 16px',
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