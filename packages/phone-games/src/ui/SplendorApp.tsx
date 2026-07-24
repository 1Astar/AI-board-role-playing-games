import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playSplendorHuman,
  startSplendorSession,
  viewSplendor,
  type SplendorSession,
} from '../session/splendor-session'
import {
  GEMS,
  TOKEN_LIMIT,
  WIN_POINTS,
  canAfford,
  gemLabel,
  tokenCount,
  type DevCard,
  type Gem,
  type SplendorAction,
  type SplendorSeat,
} from '../engine/splendor'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const GEM_HEX: Record<Gem | 'gold', string> = {
  W: '#f5f5f5',
  U: '#1e88e5',
  G: '#43a047',
  R: '#e53935',
  B: '#37474f',
  gold: '#f9a825',
}

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function SplendorApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<SplendorAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(defaultSeatCount)
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, defaultSeatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<SplendorSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [pickGems, setPickGems] = useState<Gem[]>([])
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
    setSession(startSplendorSession({ seatDrafts: drafts, personas: list }))
    setPickGems([])
    setError(null)
    setSettled(false)
  }

  async function act(action: Parameters<typeof playSplendorHuman>[1]) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playSplendorHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setPickGems([])
      setSession(result.session)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '璀璨宝石',
          seats: result.session.seats.map((s, i) => {
            const gs = g.seats[i]
            return {
              seatId: s.id,
              displayName: s.displayName,
              personaId: s.persona.id,
              kind: s.kind,
              handCount: Math.max(0, WIN_POINTS - (gs?.points ?? 0)),
              isWinner: g.winnerSeatId === s.id,
            }
          }),
        })
        onSettled?.()
      }
    } finally {
      setActing(false)
    }
  }

  if (session) {
    const view = viewSplendor(session)
    const me = session.game.seats.find((s) => s.id === session.humanSeatId)!
    const isMyTurn =
      session.game.status === 'playing' &&
      session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId
    const discarding = Boolean(view.awaitingDiscard)

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              璀璨宝石
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `赢家：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : discarding
                  ? `宝石超 ${TOKEN_LIMIT}，丢掉多余的`
                  : isMyTurn
                    ? `轮到你 · 先到 ${WIN_POINTS} 声望`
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

        <section style={bankRow}>
          <span style={{ fontSize: 11, opacity: 0.7 }}>银行</span>
          {[...GEMS, 'gold' as const].map((g) => (
            <span key={g} style={tokenPill(g)}>
              {gemLabel(g)} {view.bank[g]}
            </span>
          ))}
        </section>

        <section>
          <div style={sectionLabel}>贵族</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {view.nobles.map((n) => (
              <div key={n.id} style={nobleCard}>
                <strong>+{n.points}</strong>
                <div style={{ fontSize: 10, marginTop: 4 }}>
                  {GEMS.filter((g) => n.req[g] > 0)
                    .map((g) => `${gemLabel(g)}${n.req[g]}`)
                    .join(' ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {[2, 1, 0].map((tier) => (
          <section key={tier}>
            <div style={sectionLabel}>
              {tier + 1} 级矿卡 · 牌堆 {view.deckCounts[tier]}
            </div>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
              {view.market[tier].map((card) => (
                <DevCardView
                  key={card.id}
                  card={card}
                  seat={me}
                  disabled={!isMyTurn || acting || discarding}
                  onBuy={() => act({ type: 'buy', cardId: card.id, from: 'market' })}
                  onReserve={() => act({ type: 'reserve', cardId: card.id })}
                />
              ))}
              <button
                type="button"
                style={deckBtn}
                disabled={!isMyTurn || acting || discarding || me.reserved.length >= 3 || view.deckCounts[tier] === 0}
                onClick={() => act({ type: 'reserveTop', tier: (tier + 1) as 1 | 2 | 3 })}
              >
                保留牌顶
              </button>
            </div>
          </section>
        ))}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {session.seats.map((s, i) => {
            const pub = view.seats[i]
            const active = i === session.game.currentSeatIndex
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
                  {s.id === session.humanSeatId ? '（你）' : ''} · {pub.points} 分
                </div>
                <div style={{ fontSize: 10, marginTop: 4, opacity: 0.8 }}>
                  永久{' '}
                  {GEMS.map((g) => (pub.bonuses[g] ? `${gemLabel(g)}${pub.bonuses[g]}` : null))
                    .filter(Boolean)
                    .join(' ') || '无'}
                </div>
              </div>
            )
          })}
        </div>

        <section style={handPanel}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>
            你的宝石 {tokenCount(me)}/{TOKEN_LIMIT}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {[...GEMS, 'gold' as const].map((g) => (
              <span key={g} style={tokenPill(g, true)}>
                {gemLabel(g)} {me.tokens[g]}
              </span>
            ))}
          </div>

          {me.reserved.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 6 }}>保留区</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {me.reserved.map((card) => (
                  <DevCardView
                    key={card.id}
                    card={card}
                    seat={me}
                    disabled={!isMyTurn || acting || discarding}
                    onBuy={() => act({ type: 'buy', cardId: card.id, from: 'reserved' })}
                  />
                ))}
              </div>
            </div>
          )}

          {discarding ? (
            <DiscardBar seat={me} onConfirm={(gems) => act({ type: 'discard', gems })} />
          ) : (
            <>
              <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 6 }}>
                点选不同色宝石（最多 3），或点「同色×2」
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                {GEMS.map((g) => {
                  const on = pickGems.includes(g)
                  return (
                    <button
                      key={g}
                      type="button"
                      disabled={!isMyTurn || acting || view.bank[g] <= 0}
                      onClick={() => {
                        setPickGems((prev) => {
                          if (prev.includes(g)) return prev.filter((x) => x !== g)
                          if (prev.length >= 3) return prev
                          return [...prev, g]
                        })
                      }}
                      style={{
                        ...tokenPill(g, true),
                        outline: on ? '2px solid #111' : 'none',
                        cursor: 'pointer',
                        border: 'none',
                      }}
                    >
                      {gemLabel(g)}
                    </button>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  style={primary}
                  disabled={!isMyTurn || acting || pickGems.length === 0}
                  onClick={() => act({ type: 'take3', gems: pickGems })}
                >
                  拿选中宝石
                </button>
                <button
                  type="button"
                  style={secondary}
                  disabled={!isMyTurn || acting || pickGems.length !== 1 || view.bank[pickGems[0]] < 4}
                  onClick={() => act({ type: 'take2', gem: pickGems[0] })}
                >
                  同色×2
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
              setPickGems([])
            }}
          >
            再攒一局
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
      <h2 style={h2}>璀璨宝石</h2>
      <p style={hint}>一起攒宝石、抢贵族，玩起来很舒服。先到 {WIN_POINTS} 声望的人胜出。</p>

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
          gameLabel="璀璨宝石"
          steps={getRuleSteps('splendor')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开始攒宝石
        </button>
      )}
    </div>
  )
}

function DevCardView(props: {
  card: DevCard
  seat: SplendorSeat
  disabled?: boolean
  onBuy: () => void
  onReserve?: () => void
}) {
  const { card, seat, disabled, onBuy, onReserve } = props
  const ok = canAfford(seat, card)
  return (
    <div style={devCard}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontWeight: 800, color: card.bonus === 'W' ? '#333' : GEM_HEX[card.bonus] }}>
          {gemLabel(card.bonus)}
        </span>
        <span style={{ fontWeight: 800 }}>+{card.points}</span>
      </div>
      <div style={{ fontSize: 10, color: theme.inkMuted, lineHeight: 1.35, minHeight: 28 }}>
        {GEMS.filter((g) => card.cost[g] > 0)
          .map((g) => `${gemLabel(g)}${card.cost[g]}`)
          .join(' ')}
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
        <button type="button" style={miniBtn} disabled={disabled || !ok} onClick={onBuy}>
          买
        </button>
        {onReserve && (
          <button type="button" style={miniBtnGhost} disabled={disabled} onClick={onReserve}>
            留
          </button>
        )}
      </div>
    </div>
  )
}

function DiscardBar(props: {
  seat: SplendorSeat
  onConfirm: (gems: Partial<Record<Gem | 'gold', number>>) => void
}) {
  const { seat, onConfirm } = props
  const [drop, setDrop] = useState<Partial<Record<Gem | 'gold', number>>>({})
  const remaining = tokenCount(seat) - Object.values(drop).reduce((a, b) => a + (b ?? 0), 0)
  return (
    <div>
      <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>
        还需丢到 ≤{TOKEN_LIMIT}（丢完后剩余 {remaining}）
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {[...GEMS, 'gold' as const].map((g) => (
          <button
            key={g}
            type="button"
            style={tokenPill(g, true)}
            disabled={(g === 'gold' ? seat.tokens.gold : seat.tokens[g]) <= (drop[g] ?? 0)}
            onClick={() => setDrop((d) => ({ ...d, [g]: (d[g] ?? 0) + 1 }))}
          >
            丢{gemLabel(g)} {drop[g] ?? 0}
          </button>
        ))}
      </div>
      <button type="button" style={primary} disabled={remaining > TOKEN_LIMIT} onClick={() => onConfirm(drop)}>
        确认丢掉
      </button>
    </div>
  )
}

function mergePersonas(host: Persona[]): Persona[] {
  const hostIds = new Set(host.map((p) => p.id))
  return [...host, ...DEFAULT_PERSONAS.filter((p) => !hostIds.has(p.id))]
}

function tokenPill(g: Gem | 'gold', _light = false): CSSProperties {
  const dark = g === 'B' || g === 'U' || g === 'G' || g === 'R'
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '6px 10px',
    borderRadius: 999,
    background: GEM_HEX[g],
    color: g === 'W' || g === 'gold' ? '#222' : dark ? '#fff' : '#222',
    fontSize: 12,
    fontWeight: 700,
    fontFamily: theme.fontBody,
  }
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
const bankRow: CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }
const sectionLabel: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.06em',
  color: 'rgba(244,239,230,0.55)',
  marginBottom: 6,
}
const nobleCard: CSSProperties = {
  background: 'rgba(244,239,230,0.16)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 12,
  minWidth: 72,
}
const seatChip: CSSProperties = {
  padding: '8px 10px',
  borderRadius: 12,
  fontSize: 12,
  fontWeight: 600,
  minWidth: 120,
}
const handPanel: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 12,
}
const devCard: CSSProperties = {
  flex: '0 0 auto',
  width: 108,
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: 8,
  border: '1px solid rgba(26,24,20,0.08)',
}
const deckBtn: CSSProperties = {
  flex: '0 0 auto',
  width: 72,
  borderRadius: 12,
  border: '1px dashed rgba(244,239,230,0.35)',
  background: 'rgba(0,0,0,0.2)',
  color: theme.cream,
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
}
const miniBtn: CSSProperties = {
  flex: 1,
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 8,
  padding: '6px 0',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
}
const miniBtnGhost: CSSProperties = {
  ...miniBtn,
  background: 'rgba(26,24,20,0.08)',
  color: theme.ink,
}
