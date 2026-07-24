import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playFlip7Human,
  startFlip7Session,
  viewFlip7,
  type Flip7Session,
} from '../session/flip7-session'
import { WIN_SCORE, cardLabel, type Flip7Action, type Flip7Card } from '../engine/flip7'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function Flip7App(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<Flip7Action>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(Math.min(4, Math.max(2, defaultSeatCount)))
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, seatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<Flip7Session | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)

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
    for (let i = 0; i < seatCount - 1; i++) drafts.push({ kind: 'ai', personaId: aiPicks[i] || undefined })
    const list = catalog.map((p) => ({
      ...p,
      banterMode: banterModes[p.id] ?? p.banterMode ?? 'auto',
    }))
    setSession(startFlip7Session({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
  }

  async function act(action: Parameters<typeof playFlip7Human>[1]) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playFlip7Human(session, action, { onChooseAiAction })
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
          gameLabel: 'Flip 7',
          seats: result.session.seats.map((s, i) => ({
          seatId: s.id,
          displayName: s.displayName,
          personaId: s.persona.id,
          kind: s.kind,
          handCount: Math.max(0, WIN_SCORE - (g.seats[i]?.totalScore ?? 0)),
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
    const view = viewFlip7(session)
    const me = view.seats.find((s) => s.id === session.humanSeatId)!
    const awaitingMine = view.awaiting?.seatId === session.humanSeatId
    const isMyTurn =
      session.game.status === 'playing' &&
      (awaitingMine ||
        (!view.awaiting &&
          session.seats[view.currentSeatIndex]?.id === session.humanSeatId &&
          me.status === 'active'))

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              Flip 7
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `赢家：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : `第 ${view.round} 轮 · 先到 ${WIN_SCORE} · 牌堆 ${view.deckCount}`}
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

        {view.lastFlip && (
          <div style={{ color: theme.cream, fontSize: 13 }}>
            刚翻：<strong>{cardLabel(view.lastFlip as Flip7Card)}</strong>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {session.seats.map((s, i) => {
            const pub = view.seats[i]
            const active = i === view.currentSeatIndex && pub.status === 'active'
            return (
              <div
                key={s.id}
                style={{
                  ...seatCard,
                  outline: active ? `2px solid ${theme.tile.yellow}` : 'none',
                  opacity: pub.status === 'busted' ? 0.55 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <strong>
                    {s.displayName}
                    {s.id === session.humanSeatId ? '（你）' : ''}
                  </strong>
                  <span>
                    总分 {pub.totalScore}
                    {pub.status === 'busted' ? ' · 爆' : pub.status === 'stayed' ? ' · 停' : ''}
                    {pub.secondChance ? ' · ②' : ''}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {pub.numbers.map((n) => (
                    <span key={`${s.id}-n-${n}`} style={numPill}>
                      {n}
                    </span>
                  ))}
                  {pub.mods.map((m, mi) => (
                    <span key={`${s.id}-m-${mi}`} style={modPill}>
                      {m === 'x2' ? '×2' : `+${m}`}
                    </span>
                  ))}
                  {pub.numbers.length === 0 && pub.mods.length === 0 && (
                    <span style={{ fontSize: 11, opacity: 0.6 }}>空行</span>
                  )}
                </div>
                <div style={{ fontSize: 11, marginTop: 6, opacity: 0.75 }}>
                  本行约 {pub.lineScore} 分 · {pub.numbers.length}/7
                </div>
              </div>
            )
          })}
        </div>

        <section style={handPanel}>
          {awaitingMine && view.awaiting ? (
            <div>
              <div style={{ fontSize: 13, color: theme.ink, marginBottom: 8 }}>
                选择目标（
                {view.awaiting.action === 'freeze'
                  ? '冻结'
                  : view.awaiting.action === 'flip3'
                    ? '再翻三'
                    : '给第二次机会'}
                ）
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {session.seats
                  .filter((s) => s.id !== session.humanSeatId)
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      style={primary}
                      disabled={acting}
                      onClick={() => act({ type: 'pickTarget', targetSeatId: s.id })}
                    >
                      {s.displayName}
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={primary} disabled={!isMyTurn || acting} onClick={() => act({ type: 'hit' })}>
                继续翻
              </button>
              <button type="button" style={secondary} disabled={!isMyTurn || acting} onClick={() => act({ type: 'stay' })}>
                停牌收分
              </button>
            </div>
          )}
          {error && <div style={{ color: theme.tile.red, fontSize: 12, marginTop: 8 }}>{error}</div>}
        </section>

        {session.game.status === 'finished' && (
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
            再来一局
          </button>
        )}

        <PlayLogStrip entries={session.playLog} limit={10} maxHeight={100} />
      </div>
    )
  }

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>Flip 7</h2>
      <p style={hint}>敢翻就翻，重复数字就爆。凑齐 7 张不同数字拿奖励，先到 {WIN_SCORE} 分获胜。</p>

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
          gameLabel="Flip 7"
          steps={getRuleSteps('flip7')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开始翻牌
        </button>
      )}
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
const panel: CSSProperties = { background: 'rgba(244,239,230,0.92)', borderRadius: 16, padding: 14 }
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
  flex: 1,
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
const secondary: CSSProperties = {
  flex: 1,
  border: '1px solid rgba(26,24,20,0.15)',
  background: 'rgba(255,255,255,0.7)',
  color: theme.ink,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
}
const backBtn: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 12px',
  fontSize: 12,
  cursor: 'pointer',
}
const seatCard: CSSProperties = {
  background: 'rgba(244,239,230,0.16)',
  color: theme.cream,
  borderRadius: 14,
  padding: 12,
  fontSize: 13,
}
const numPill: CSSProperties = {
  display: 'inline-flex',
  minWidth: 28,
  justifyContent: 'center',
  padding: '4px 8px',
  borderRadius: 8,
  background: theme.cream,
  color: theme.ink,
  fontWeight: 800,
  fontSize: 13,
}
const modPill: CSSProperties = {
  ...numPill,
  background: theme.tile.yellow,
}
const handPanel: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 12,
}
