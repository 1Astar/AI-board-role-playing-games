import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playBurgundyHuman,
  startBurgundySession,
  viewBurgundy,
  type BurgundySession,
} from '../session/burgundy-session'
import {
  PHASE_COUNT,
  STORAGE_LIMIT,
  colorCss,
  colorLabel,
  type BurgundyAction,
  type DepotTile,
  type TileColor,
} from '../engine/burgundy'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function BurgundyApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<BurgundyAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(Math.min(4, Math.max(2, defaultSeatCount)))
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, seatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<BurgundySession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)
  const [pickDie, setPickDie] = useState<number | null>(null)
  const [pickTile, setPickTile] = useState<string | null>(null)
  const [pickStorage, setPickStorage] = useState<number | null>(null)
  const [pickCell, setPickCell] = useState<{ q: number; r: number } | null>(null)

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
    setSession(startBurgundySession({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
    setPickDie(null)
    setPickTile(null)
    setPickStorage(null)
    setPickCell(null)
  }

  async function act(action: BurgundyAction) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playBurgundyHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setPickDie(null)
      setPickTile(null)
      setPickStorage(null)
      setPickCell(null)
      setSession(result.session)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '勃艮第城堡',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: g.seats[i]?.storage.length ?? 0,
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
    const view = viewBurgundy(session)
    const me = view.seats.find((s) => s.id === session.humanSeatId)!
    const isMyTurn =
      session.game.status === 'playing' &&
      session.seats[view.currentSeatIndex]?.id === session.humanSeatId

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              勃艮第城堡
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `赢家：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : `第 ${view.phase}/${PHASE_COUNT} 阶段 · 中央 ${view.depot.length} 块`}
            </div>
          </div>
          <button type="button" style={backBtn} onClick={() => setSession(null)}>
            退出
          </button>
        </header>

        <section style={panel}>
          <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 8 }}>中央板块</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {view.depot.map((tile) => (
              <TileChip
                key={tile.id}
                tile={tile}
                selected={pickTile === tile.id}
                disabled={!isMyTurn || acting || me.awaitingRoll}
                onClick={() => {
                  setPickTile(tile.id)
                  setPickStorage(null)
                  setPickCell(null)
                }}
              />
            ))}
            {view.depot.length === 0 && (
              <span style={{ fontSize: 12, color: theme.inkMuted }}>本阶段已拿光，等待下一阶段</span>
            )}
          </div>
        </section>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {session.seats.map((s, i) => {
            const pub = view.seats[i]
            const active = i === view.currentSeatIndex
            return (
              <div
                key={s.id}
                style={{
                  ...seatChip,
                  background: active ? theme.cream : 'rgba(244,239,230,0.14)',
                  color: active ? theme.ink : theme.cream,
                }}
              >
                <div>
                  {s.displayName}
                  {s.id === session.humanSeatId ? '（你）' : ''} · {pub.totalScore} 分
                </div>
                <div style={{ fontSize: 10, marginTop: 4, opacity: 0.8 }}>
                  声望 {pub.points} · 银币 {pub.coins}
                  {pub.dice.length > 0 ? ` · 骰 ${pub.dice.join('/')}` : pub.awaitingRoll ? ' · 待掷' : ''}
                </div>
              </div>
            )
          })}
        </div>

        <section style={handPanel}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>
            储存 {me.storage.length}/{STORAGE_LIMIT}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {me.storage.map((tile, idx) => (
              <TileChip
                key={`${tile.id}-${idx}`}
                tile={tile}
                selected={pickStorage === idx}
                disabled={!isMyTurn || acting || me.awaitingRoll}
                onClick={() => {
                  setPickStorage(idx)
                  setPickTile(null)
                  setPickCell(null)
                }}
              />
            ))}
          </div>

          <BoardView
            board={me.board}
            pickCell={pickCell}
            disabled={!isMyTurn || acting || me.awaitingRoll || pickStorage == null}
            onPick={(q, r) => setPickCell({ q, r })}
          />

          {isMyTurn && me.awaitingRoll ? (
            <button type="button" style={primary} disabled={acting} onClick={() => act({ type: 'roll' })}>
              掷两骰
            </button>
          ) : (
            <>
              <div style={{ fontSize: 11, color: theme.inkMuted, margin: '10px 0 6px' }}>
                选骰点，再选中央板块（拿）或储存+版图格（放）
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {me.dice.map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={!isMyTurn || acting}
                    onClick={() => setPickDie(d)}
                    style={{
                      ...dieBtn,
                      outline: pickDie === d ? '2px solid #111' : 'none',
                      background: pickDie === d ? theme.feltDeep : theme.cream,
                      color: pickDie === d ? theme.cream : theme.ink,
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  style={primary}
                  disabled={
                    !isMyTurn ||
                    acting ||
                    pickDie == null ||
                    !pickTile ||
                    !view.depot.some((t) => t.id === pickTile && t.value === pickDie)
                  }
                  onClick={() => act({ type: 'take', die: pickDie!, tileId: pickTile! })}
                >
                  拿板块
                </button>
                <button
                  type="button"
                  style={secondary}
                  disabled={
                    !isMyTurn ||
                    acting ||
                    pickDie == null ||
                    pickStorage == null ||
                    !pickCell ||
                    me.storage[pickStorage]?.value !== pickDie
                  }
                  onClick={() =>
                    act({
                      type: 'place',
                      die: pickDie!,
                      storageIndex: pickStorage!,
                      q: pickCell!.q,
                      r: pickCell!.r,
                    })
                  }
                >
                  放置板块
                </button>
              </div>
            </>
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
            再开一局
          </button>
        )}

        <PlayLogStrip entries={session.playLog} limit={8} maxHeight={88} />
      </div>
    )
  }

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>勃艮第城堡</h2>
      <p style={hint}>掷骰拿板块、填同色相邻格，六阶段比总分。2–4 人对战。</p>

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
          gameLabel="勃艮第城堡"
          steps={getRuleSteps('burgundy')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开始填格
        </button>
      )}
    </div>
  )
}

function TileChip(props: {
  tile: DepotTile
  selected?: boolean
  disabled?: boolean
  onClick?: () => void
}) {
  const { tile, selected, disabled, onClick } = props
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        border: selected ? '2px solid #111' : '1px solid rgba(0,0,0,0.12)',
        borderRadius: 10,
        padding: '8px 10px',
        background: colorCss(tile.color),
        color: tile.color === 'building' ? theme.ink : '#fff',
        fontSize: 11,
        fontWeight: 700,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        fontFamily: theme.fontBody,
      }}
    >
      {colorLabel(tile.color)} {tile.value}
    </button>
  )
}

function BoardView(props: {
  board: { q: number; r: number; color: TileColor; tile: DepotTile | null }[]
  pickCell: { q: number; r: number } | null
  disabled?: boolean
  onPick: (q: number, r: number) => void
}) {
  const { board, pickCell, disabled, onPick } = props
  const size = 34
  const w = size * 1.75
  const positions = board.map((cell) => ({
    cell,
    left: (cell.q + (cell.r - (cell.r & 1)) / 2) * w * 0.95 + 80,
    top: cell.r * size * 0.86 + 20,
  }))

  return (
    <div style={{ position: 'relative', height: 180, marginBottom: 10, background: 'rgba(0,0,0,0.04)', borderRadius: 12 }}>
      {positions.map(({ cell, left, top }) => {
        const filled = cell.tile != null
        const selected = pickCell?.q === cell.q && pickCell?.r === cell.r
        return (
          <button
            key={`${cell.q},${cell.r}`}
            type="button"
            disabled={disabled || filled}
            onClick={() => onPick(cell.q, cell.r)}
            title={colorLabel(cell.color)}
            style={{
              position: 'absolute',
              left,
              top,
              width: size,
              height: size,
              borderRadius: 8,
              border: selected ? '2px solid #111' : '1px solid rgba(0,0,0,0.15)',
              background: filled ? colorCss(cell.tile!.color) : `${colorCss(cell.color)}55`,
              color: filled && cell.tile!.color !== 'building' ? '#fff' : theme.ink,
              fontSize: 10,
              fontWeight: 700,
              cursor: disabled || filled ? 'default' : 'pointer',
              padding: 0,
            }}
          >
            {filled ? cell.tile!.value : ''}
          </button>
        )
      })}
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
const handPanel: CSSProperties = { ...panel }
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
  ...primary,
  background: theme.cream,
  color: theme.ink,
  border: '1px solid rgba(26,24,20,0.12)',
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
const seatChip: CSSProperties = {
  borderRadius: 12,
  padding: '8px 10px',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: theme.fontBody,
  flex: '1 1 120px',
}
const dieBtn: CSSProperties = {
  border: 'none',
  borderRadius: 10,
  width: 40,
  height: 40,
  fontWeight: 800,
  fontSize: 16,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
