import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playMachiHuman,
  startMachiSession,
  viewMachi,
  type MachiSession,
} from '../session/machi-session'
import {
  LANDMARKS,
  listBuyOptions,
  machiColor,
  machiCost,
  machiLabel,
  type MachiAction,
  type MachiCardTarget,
  type MachiEstablishment,
} from '../engine/machi'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

const COLOR_STYLE: Record<string, string> = {
  blue: '#1565c0',
  green: '#2e7d32',
  red: '#c62828',
  landmark: '#6a1b9a',
}

export function MachiApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<MachiAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(Math.min(4, Math.max(2, defaultSeatCount)))
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, seatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<MachiSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)
  const [acting, setActing] = useState(false)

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
      banterMode: banterModes[p.id] ?? p.banterMode ?? 'auto',
    }))
    setSession(startMachiSession({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
  }

  async function act(action: MachiAction) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playMachiHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setSession(result.session)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '骰子街',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: LANDMARKS.filter((l) => g.seats[i]?.landmarks[l]).length,
            isWinner: g.winnerSeatId === s.id,
          })),
        })
        onSettled?.()
      }
    } finally {
      setActing(false)
    }
  }

  if (session) {
    const view = viewMachi(session)
    const g = session.game
    const humanIdx = session.seats.findIndex((s) => s.id === session.humanSeatId)
    const humanSeatState = g.seats[humanIdx]
    const isMyTurn = g.status === 'playing' && g.seats[g.currentSeatIndex]?.id === session.humanSeatId
    const buyOptions = isMyTurn && g.phase === 'buy' ? listBuyOptions(g, session.humanSeatId) : []
    const hasStation = humanSeatState?.landmarks.station
    const hasTower = humanSeatState?.landmarks.tower

    const statusLine = (() => {
      if (g.status === 'finished') {
        return `市长：${session.seats.find((s) => s.id === g.winnerSeatId)?.displayName}`
      }
      if (!isMyTurn) return `等待 ${session.seats[g.currentSeatIndex]?.displayName}`
      if (g.phase === 'roll') {
        return hasStation ? '轮到你 · 选 1 或 2 颗骰并掷出' : '轮到你 · 掷骰激活产业'
      }
      if (g.phase === 'reroll') return '广播电视塔：要重掷吗？'
      if (g.phase === 'buy') return '购买阶段 · 选一张产业/地标或跳过'
      return '轮到你'
    })()

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              骰子街
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>{statusLine}</div>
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

        {g.lastSum != null && (
          <div style={rollBox}>
            最近掷骰：{g.lastDice.join(' + ')} = {g.lastSum}
            {g.extraTurnPending ? ' · 同点奖励待生效' : ''}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {session.seats.map((s, i) => {
            const pub = view.seats[i]
            const active = i === g.currentSeatIndex
            return (
              <div
                key={s.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: active ? theme.cream : 'rgba(244,239,230,0.14)',
                  color: active ? theme.ink : theme.cream,
                  fontSize: 12,
                  fontWeight: 600,
                  minWidth: 120,
                }}
              >
                <div>
                  {s.displayName}
                  {s.id === session.humanSeatId ? '（你）' : ''}
                </div>
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4 }}>
                  {pub.coins} 币 · 地标 {pub.landmarkCount}/4
                </div>
              </div>
            )
          })}
        </div>

        {isMyTurn && g.phase === 'roll' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!hasStation && (
              <button type="button" style={{ ...primary, flex: 1 }} disabled={acting} onClick={() => act({ type: 'roll' })}>
                掷 1 颗骰
              </button>
            )}
            {hasStation && (
              <>
                <button
                  type="button"
                  style={{ ...chip, flex: 1 }}
                  disabled={acting}
                  onClick={() => act({ type: 'roll', dice: 1 })}
                >
                  掷 1 颗
                </button>
                <button
                  type="button"
                  style={{ ...primary, flex: 1 }}
                  disabled={acting}
                  onClick={() => act({ type: 'roll', dice: 2 })}
                >
                  掷 2 颗
                </button>
              </>
            )}
          </div>
        )}

        {isMyTurn && g.phase === 'reroll' && hasTower && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={{ ...primary, flex: 1 }} disabled={acting} onClick={() => act({ type: 'reroll', use: true })}>
              重掷
            </button>
            <button type="button" style={{ ...chip, flex: 1 }} disabled={acting} onClick={() => act({ type: 'reroll', use: false })}>
              不重掷
            </button>
          </div>
        )}

        {isMyTurn && g.phase === 'buy' && (
          <section style={panelDark}>
            <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>可购买（你 {humanSeatState?.coins ?? 0} 币）</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {buyOptions.map((t) => (
                <button
                  key={t}
                  type="button"
                  style={{
                    ...cardBtn,
                    background: cardBg(t),
                  }}
                  disabled={acting}
                  onClick={() => act({ type: 'buy', target: t })}
                >
                  {machiLabel(t)} · {machiCost(t)}
                </button>
              ))}
            </div>
            <button type="button" style={{ ...chip, marginTop: 10, width: '100%' }} disabled={acting} onClick={() => act({ type: 'pass' })}>
              跳过购买
            </button>
          </section>
        )}

        <section style={panelDark}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>你的产业</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {humanSeatState &&
              (Object.entries(humanSeatState.establishments) as [MachiEstablishment, number][])
                .filter(([, n]) => n > 0)
                .map(([est, n]) => (
                  <span key={est} style={{ ...tag, background: COLOR_STYLE[machiColor(est)] }}>
                    {machiLabel(est)}×{n}
                  </span>
                ))}
            {humanSeatState &&
              LANDMARKS.filter((l) => humanSeatState.landmarks[l]).map((l) => (
                <span key={l} style={{ ...tag, background: COLOR_STYLE.landmark }}>
                  {machiLabel(l)} ✓
                </span>
              ))}
          </div>
        </section>

        {g.status === 'finished' && (
          <button
            type="button"
            style={primary}
            onClick={() => {
              setSession(null)
              setRulesReady(false)
              setSettled(false)
              setError(null)
            }}
          >
            再建一座城
          </button>
        )}

        {error && <div style={{ color: theme.tile.red, fontSize: 12 }}>{error}</div>}
        <PlayLogStrip entries={session.playLog} limit={8} maxHeight={96} />
        <section style={{ maxHeight: 56, overflow: 'auto', fontSize: 12, color: 'rgba(244,239,230,0.85)' }}>
          {session.banter.slice(-4).map((b, i) => (
            <div key={`${b.at}-${i}`}>
              <strong>{b.name}</strong>：{b.text}
            </div>
          ))}
        </section>
      </div>
    )
  }

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>骰子街</h2>
      <p style={hint}>经营咱们自己的小城市。掷骰赚钱、买产业建地标，先凑齐四座地标者胜。</p>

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
                flex: 1,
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
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 8 }}>
          座位 1 · {humanSeat?.displayName ?? '你'}（人类）
        </div>
        {aiPicks.map((pick, i) => {
          const selected = catalog.find((p) => p.id === pick)
          const mode = selected ? (banterModes[selected.id] ?? selected.banterMode ?? 'auto') : 'auto'
          return (
            <div key={i} style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <strong style={{ color: theme.ink, fontSize: 13 }}>座位 {i + 2}</strong>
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
              )}
            </div>
          )
        })}
      </section>

      {!rulesReady ? (
        <CoachRulesGate
          gameLabel="骰子街"
          steps={getRuleSteps('machi')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, marginTop: 16, width: '100%' }} onClick={start}>
          开局建城
        </button>
      )}
    </div>
  )
}

function cardBg(t: MachiCardTarget): string {
  if (t in LANDMARKS || LANDMARKS.includes(t as (typeof LANDMARKS)[number])) return COLOR_STYLE.landmark
  return COLOR_STYLE[machiColor(t as MachiEstablishment)]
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
const panelDark: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 12,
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
const cardBtn: CSSProperties = {
  border: 'none',
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  color: '#fff',
  fontFamily: theme.fontBody,
}
const tag: CSSProperties = {
  borderRadius: 8,
  padding: '4px 8px',
  fontSize: 11,
  fontWeight: 700,
  color: '#fff',
}
const rollBox: CSSProperties = {
  background: 'rgba(21,101,192,0.28)',
  borderRadius: 12,
  padding: '8px 10px',
  fontSize: 12,
  color: theme.cream,
}
