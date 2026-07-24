import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  edgeLabel,
  playCarcassonneHuman,
  startCarcassonneSession,
  viewCarcassonne,
  type CarcassonneSession,
} from '../session/carcassonne-session'
import {
  featuresOnTile,
  listValidPlacements,
  type CarcassonneAction,
  type EdgeType,
} from '../engine/carcassonne'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

const EDGE_COLOR: Record<EdgeType, string> = {
  city: '#5c6bc0',
  road: '#8d6e63',
  field: '#7cb342',
}

export function CarcassonneApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<CarcassonneAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(Math.min(4, Math.max(2, defaultSeatCount)))
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, seatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<CarcassonneSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)
  const [pickSpot, setPickSpot] = useState<{ x: number; y: number; rotation: 0 | 90 | 180 | 270 } | null>(
    null,
  )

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
    setSession(startCarcassonneSession({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
    setPickSpot(null)
  }

  async function act(action: CarcassonneAction) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playCarcassonneHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setPickSpot(null)
      setSession(result.session)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '卡卡颂',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: g.seats[i]?.meeples ?? 0,
            isWinner: g.winnerSeatIds.includes(s.id),
          })),
        })
        onSettled?.()
      }
    } finally {
      setActing(false)
    }
  }

  if (session) {
    const view = viewCarcassonne(session)
    const g = session.game
    const myTurn =
      g.status === 'playing' && session.seats[g.currentSeatIndex]?.id === session.humanSeatId
    const tile = g.currentTile
    const valid =
      tile && g.phase === 'place'
        ? listValidPlacements(g.board, tile).filter((s) => s.rotation === g.currentRotation)
        : []
    const bounds = boardBounds(view.board)
    const statusLine = (() => {
      if (g.status === 'finished') {
        const names = g.winnerSeatIds
          .map((id) => session.seats.find((s) => s.id === id)?.displayName ?? id)
          .join('、')
        return `终局 · 赢家：${names}`
      }
      if (myTurn && g.phase === 'place') return '轮到你 · 旋转并选择落点'
      if (myTurn && g.phase === 'meeple') return '轮到你 · 可放米宝或跳过'
      return `等待 ${session.seats[g.currentSeatIndex]?.displayName}`
    })()

    const last = g.lastPlaced
    const meepleFeats = last ? featuresOnTile(g.board, last.x, last.y) : []

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              卡卡颂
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

        <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.75)' }}>
          牌堆 {view.deckCount} · 阶段 {g.phase === 'place' ? '贴牌' : '米宝'}
        </div>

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
                  minWidth: 100,
                }}
              >
                <div>
                  {s.displayName}
                  {s.id === session.humanSeatId ? '（你）' : ''}
                </div>
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4 }}>
                  {pub.score} 分 · 米宝 {pub.meeples}
                </div>
              </div>
            )
          })}
        </div>

        {view.currentTile && (
          <div style={tilePreview}>
            <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 6 }}>手牌（旋转 {view.currentTile.rotation}°）</div>
            <TileMini edges={view.currentTile.edges} cloister={view.currentTile.cloister} />
            {myTurn && g.phase === 'place' && (
              <button type="button" style={{ ...chip, marginTop: 8 }} disabled={acting} onClick={() => act({ type: 'rotate' })}>
                旋转 90°
              </button>
            )}
          </div>
        )}

        <div style={boardWrap}>
          {Array.from({ length: bounds.maxY - bounds.minY + 1 }, (_, row) => {
            const y = bounds.minY + row
            return (
              <div key={y} style={{ display: 'flex', gap: 4 }}>
                {Array.from({ length: bounds.maxX - bounds.minX + 1 }, (_, col) => {
                  const x = bounds.minX + col
                  const cell = view.board.find((b) => b.x === x && b.y === y)
                  const isValid = valid.some((v) => v.x === x && v.y === y)
                  const selected = pickSpot?.x === x && pickSpot?.y === y
                  return (
                    <button
                      key={`${x},${y}`}
                      type="button"
                      disabled={acting || !myTurn || g.phase !== 'place' || !isValid}
                      onClick={() => {
                        if (!isValid) return
                        setPickSpot({ x, y, rotation: g.currentRotation })
                      }}
                      style={{
                        ...cellBtn,
                        background: cell
                          ? 'rgba(244,239,230,0.95)'
                          : isValid
                            ? 'rgba(124,179,66,0.35)'
                            : 'rgba(0,0,0,0.12)',
                        outline: selected ? `2px solid ${theme.cream}` : undefined,
                        minHeight: 52,
                        minWidth: 52,
                      }}
                    >
                      {cell ? (
                        <TileMini edges={cell.edges} cloister={cell.cloister} small meeple={cell.meeple} seats={session.seats} />
                      ) : isValid ? (
                        <span style={{ fontSize: 10, color: theme.cream }}>+</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>

        {pickSpot && myTurn && g.phase === 'place' && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              style={{ ...primary, flex: 1 }}
              disabled={acting}
              onClick={() =>
                act({ type: 'place', x: pickSpot.x, y: pickSpot.y, rotation: pickSpot.rotation })
              }
            >
              贴在这里
            </button>
            <button type="button" style={{ ...chip, flex: 1 }} disabled={acting} onClick={() => setPickSpot(null)}>
              取消
            </button>
          </div>
        )}

        {myTurn && g.phase === 'meeple' && last && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {meepleFeats.map((f) => (
              <button
                key={f}
                type="button"
                style={chip}
                disabled={acting || (view.seats.find((s) => s.id === session.humanSeatId)?.meeples ?? 0) <= 0}
                onClick={() => act({ type: 'place', x: last.x, y: last.y, withMeeple: f })}
              >
                占{featureLabel(f)}
              </button>
            ))}
            <button type="button" style={{ ...primary, flex: 1 }} disabled={acting} onClick={() => act({ type: 'skipMeeple' })}>
              不放米宝
            </button>
          </div>
        )}

        {error && <div style={{ color: theme.tile.red, fontSize: 12 }}>{error}</div>}

        {g.status === 'finished' && (
          <button
            type="button"
            style={primary}
            onClick={() => {
              setSession(null)
              setRulesReady(false)
              setSettled(false)
              setPickSpot(null)
              setError(null)
            }}
          >
            再铺一局
          </button>
        )}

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
      <h2 style={h2}>卡卡颂</h2>
      <p style={hint}>铺地图、抢地盘。贴牌对接，米宝占城路修道院，闭合立刻得分。</p>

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
        <CoachRulesGate gameLabel="卡卡颂" steps={getRuleSteps('carcassonne')} onConfirm={() => setRulesReady(true)} />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开局铺地图
        </button>
      )}
    </div>
  )
}

function featureLabel(f: 'city' | 'road' | 'cloister'): string {
  return { city: '城', road: '路', cloister: '修道院' }[f]
}

function boardBounds(cells: Array<{ x: number; y: number }>) {
  if (cells.length === 0) return { minX: -1, maxX: 1, minY: -1, maxY: 1 }
  let minX = cells[0].x
  let maxX = cells[0].x
  let minY = cells[0].y
  let maxY = cells[0].y
  for (const c of cells) {
    minX = Math.min(minX, c.x - 1)
    maxX = Math.max(maxX, c.x + 1)
    minY = Math.min(minY, c.y - 1)
    maxY = Math.max(maxY, c.y + 1)
  }
  return { minX, maxX, minY, maxY }
}

function TileMini(props: {
  edges: [EdgeType, EdgeType, EdgeType, EdgeType]
  cloister?: boolean
  small?: boolean
  meeple?: { seatId: string; feature: string } | null
  seats?: Array<{ id: string; displayName: string }>
}) {
  const { edges, cloister, small, meeple, seats } = props
  const labels = ['N', 'E', 'S', 'W'] as const
  const size = small ? 44 : 56
  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      {labels.map((dir, i) => (
        <span
          key={dir}
          style={{
            position: 'absolute',
            fontSize: small ? 8 : 9,
            fontWeight: 700,
            color: EDGE_COLOR[edges[i]],
            ...(dir === 'N' ? { top: 0, left: '50%', transform: 'translateX(-50%)' } : {}),
            ...(dir === 'E' ? { right: 0, top: '50%', transform: 'translateY(-50%)' } : {}),
            ...(dir === 'S' ? { bottom: 0, left: '50%', transform: 'translateX(-50%)' } : {}),
            ...(dir === 'W' ? { left: 0, top: '50%', transform: 'translateY(-50%)' } : {}),
          }}
        >
          {edgeLabel(edges[i])}
        </span>
      ))}
      {cloister && (
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 10 }}>
          ⛪
        </span>
      )}
      {meeple && (
        <span
          style={{
            position: 'absolute',
            bottom: 2,
            right: 2,
            fontSize: 9,
            background: theme.feltDeep,
            color: theme.cream,
            borderRadius: 6,
            padding: '1px 4px',
          }}
          title={seats?.find((s) => s.id === meeple.seatId)?.displayName}
        >
          米
        </span>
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
  background: 'rgba(255,255,255,0.75)',
  color: theme.ink,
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
const tilePreview: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 14,
  padding: 12,
}
const boardWrap: CSSProperties = {
  overflow: 'auto',
  padding: 8,
  background: 'rgba(0,0,0,0.15)',
  borderRadius: 14,
}
const cellBtn: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.12)',
  borderRadius: 8,
  padding: 4,
  cursor: 'pointer',
  display: 'grid',
  placeItems: 'center',
}
