import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playKittenHuman,
  startKittenSession,
  viewKitten,
  type KittenSession,
} from '../session/kitten-session'
import { kittenLabel, type KittenAction, type KittenKind } from '../engine/kitten'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

const KIND_COLOR: Record<KittenKind, string> = {
  exploding: '#c62828',
  defuse: '#2e7d32',
  skip: '#1565c0',
  attack: '#e65100',
  shuffle: '#6a1b9a',
  future: '#00838f',
}

export function KittenApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<KittenAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(defaultSeatCount)
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, defaultSeatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<KittenSession | null>(null)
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
    for (let i = 0; i < seatCount - 1; i++) {
      drafts.push({ kind: 'ai', personaId: aiPicks[i] || undefined })
    }
    const list = catalog.map((p) => ({
      ...p,
      banterMode: banterModes[p.id] ?? p.banterMode ?? 'auto',
    }))
    setSession(startKittenSession({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
  }

  async function act(action: Parameters<typeof playKittenHuman>[1]) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playKittenHuman(session, action, { onChooseAiAction })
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
          gameLabel: '爆炸猫咪',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: g.seats[i]?.hand.length ?? 0,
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
    const view = viewKitten(session)
    const isMyTurn =
      session.game.status === 'playing' &&
      !session.game.awaitingInsert &&
      session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId
    const inserting = session.game.awaitingInsert?.seatId === session.humanSeatId
    const hand = view.seats.find((s) => s.id === session.humanSeatId)?.hand ?? []

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              爆炸猫咪
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `活口：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : inserting
                  ? '拆弹成功——把猫塞回牌堆哪里？'
                  : isMyTurn
                    ? session.game.pendingTurns > 1
                      ? `轮到你（还要承受 ${session.game.pendingTurns} 次行动）`
                      : '轮到你 · 可出牌或硬摸'
                    : `等待 ${session.seats[session.game.currentSeatIndex]?.displayName}`}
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

        <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.75)' }}>
          牌堆 {view.deckCount} · 弃牌顶{' '}
          {view.discardTop ? kittenLabel(view.discardTop.kind) : '无'}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {session.seats.map((s, i) => {
            const pub = view.seats[i]
            const active = i === session.game.currentSeatIndex
            return (
              <div
                key={s.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: !pub.alive
                    ? 'rgba(198,40,40,0.35)'
                    : active
                      ? theme.cream
                      : 'rgba(244,239,230,0.14)',
                  color: !pub.alive || active ? theme.ink : theme.cream,
                  fontSize: 12,
                  fontWeight: 600,
                  minWidth: 110,
                }}
              >
                <div>
                  {s.displayName}
                  {s.id === session.humanSeatId ? '（你）' : ''}
                  {!pub.alive ? ' 💥' : ''}
                </div>
                <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>{pub.handCount} 张</div>
              </div>
            )
          })}
        </div>

        {view.futurePeek && view.futurePeek.length > 0 && (
          <div style={peekBox}>
            预知未来（顶牌）：
            {view.futurePeek.map((c) => kittenLabel(c.kind)).join(' · ')}
          </div>
        )}

        {inserting && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Array.from({ length: session.game.deck.length + 1 }, (_, index) => (
              <button key={index} type="button" style={chip} disabled={acting} onClick={() => act({ type: 'insert', index })}>
                {index === 0 ? '最顶' : index === session.game.deck.length ? '最底' : `第 ${index + 1}`}
              </button>
            ))}
          </div>
        )}

        <section style={{ background: 'rgba(244,239,230,0.95)', borderRadius: 16, padding: 12 }}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>手牌</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {hand.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={!isMyTurn || acting || c.kind === 'defuse'}
                onClick={() => {
                  if (c.kind === 'defuse') return
                  act({ type: 'play', cardId: c.id })
                }}
                style={{
                  ...cardBtn,
                  background: KIND_COLOR[c.kind],
                  color: '#fff',
                  opacity: c.kind === 'defuse' ? 0.85 : 1,
                }}
                title={c.kind === 'defuse' ? '拆弹只能在摸到猫时自动用' : kittenLabel(c.kind)}
              >
                {kittenLabel(c.kind)}
              </button>
            ))}
          </div>
          <button
            type="button"
            style={{ ...primary, marginTop: 12, width: '100%' }}
            disabled={!isMyTurn || acting}
            onClick={() => act({ type: 'draw' })}
          >
            摸一张（可能被猫炸飞）
          </button>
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
            再挨一次炸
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
      <h2 style={h2}>爆炸猫咪</h2>
      <p style={hint}>我想看你被一只猫炸飞。摸到爆炸猫又没有拆弹，就出局；最后活口获胜。</p>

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
          gameLabel="爆炸猫咪"
          steps={getRuleSteps('kitten')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, marginTop: 16, width: '100%' }} onClick={start}>
          开始挨炸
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
  padding: '10px 12px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const peekBox: CSSProperties = {
  background: 'rgba(0,131,143,0.25)',
  borderRadius: 12,
  padding: '8px 10px',
  fontSize: 12,
  color: theme.cream,
}
