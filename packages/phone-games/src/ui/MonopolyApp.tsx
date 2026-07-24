import { useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playMonopolyHuman,
  startMonopolySession,
  viewMonopoly,
  type MonopolySession,
} from '../session/monopoly-session'
import {
  BOARD,
  ROUNDS_PER_PLAYER,
  TILE_LABEL,
  tileEmoji,
  type Flavor,
  type MonopolyAction,
  type MonopolyMode,
} from '../engine/monopoly'
import { flavorNote } from '../engine/monopoly-content'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function MonopolyApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  /** Hub 分入口：清版 / 涩涩成人向 */
  forcedMode: MonopolyMode
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<MonopolyAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, forcedMode, onBack, onSettled, onChooseAiAction } = props
  const coachId = forcedMode === 'spicy' ? 'monopolySpicy' : 'monopoly'
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const mode = forcedMode
  const [flavor, setFlavor] = useState<Flavor>('medium')
  const [ageOk, setAgeOk] = useState(false)
  const [aiPick, setAiPick] = useState('')
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<MonopolySession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)

  function start() {
    if (mode === 'spicy' && !ageOk) {
      setError('涩涩版需确认已满 18 岁')
      return
    }
    const drafts: SeatDraft[] = [
      { kind: 'human', displayName: humanSeat?.displayName ?? '你', personaId: humanSeat?.personaId },
      { kind: 'ai', personaId: aiPick || undefined },
    ]
    const list = catalog.map((p) => ({
      ...p,
      banterMode: banterModes[p.id] ?? p.banterMode ?? 'auto',
    }))
    setSession(startMonopolySession({ seatDrafts: drafts, personas: list, mode, flavor }))
    setError(null)
    setSettled(false)
  }

  async function act(action: Parameters<typeof playMonopolyHuman>[1]) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playMonopolyHuman(session, action, { onChooseAiAction })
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
          gameLabel: g.mode === 'spicy' ? '涩涩大富翁（18+）' : '清版大富翁',
          seats: result.session.seats.map((s, i) => {
            const gs = g.seats[i]
            return {
              seatId: s.id,
              displayName: s.displayName,
              personaId: s.persona.id,
              kind: s.kind,
              handCount: Math.max(0, 20 - (gs?.coins ?? 0)),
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
    const view = viewMonopoly(session)
    const me = session.game.seats.find((s) => s.id === session.humanSeatId)!
    const isMyTurn =
      session.game.status === 'playing' &&
      (session.game.pending
        ? session.game.pending.seatId === session.humanSeatId
        : session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId)
    const pending = view.pending

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              {view.mode === 'spicy' ? '涩涩大富翁 · 18+' : '清版大富翁'}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(244,239,230,0.65)', marginTop: 4, lineHeight: 1.4 }}>
              {view.flavorBlurb}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)', marginTop: 4 }}>
              {session.game.status === 'finished'
                ? `赢家：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : isMyTurn
                  ? pending
                    ? '处理当前格子'
                    : `轮到你 · 剩余掷骰 ${me.rollsLeft}/${ROUNDS_PER_PLAYER}`
                  : `等待 ${session.seats[session.game.currentSeatIndex]?.displayName}`}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {view.mode === 'spicy' && session.game.status === 'playing' && (
              <button type="button" style={dangerBtn} disabled={acting} onClick={() => act({ type: 'stop404' })}>
                404 停
              </button>
            )}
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
          </div>
        </header>

        <BoardStrip
          positions={view.seats.map((s) => ({ id: s.id, pos: s.pos, name: session.seats.find((x) => x.id === s.id)?.displayName ?? s.id }))}
          owners={view.owners}
          humanId={session.humanSeatId}
        />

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
                {s.displayName}
                {s.id === session.humanSeatId ? '（你）' : ''} · {pub.coins} 币 · 地{pub.ownedCount} · 骰
                {pub.rollsLeft}
                {pub.jailTurns > 0 ? ' · 🔒' : ''}
              </div>
            )
          })}
        </div>

        {view.lastDice != null && (
          <div style={{ fontSize: 13, color: theme.cream }}>上次骰子：{view.lastDice}</div>
        )}

        <section style={handPanel}>
          {pending ? (
            <PendingPanel pending={pending} mode={view.mode} onAct={act} />
          ) : (
            <>
              <button type="button" style={primary} disabled={!isMyTurn || acting} onClick={() => act({ type: 'roll' })}>
                掷骰前进
              </button>
              {me.hand.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 6 }}>手牌（可在掷骰前打出）</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {me.hand.map((c) => (
                      <button
                        key={c.uid}
                        type="button"
                        style={cardBtn}
                        disabled={!isMyTurn || acting}
                        onClick={() => act({ type: 'playCard', cardUid: c.uid })}
                      >
                        {c.name}
                        <span style={{ display: 'block', fontSize: 10, opacity: 0.7 }}>{c.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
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

        <PlayLogStrip entries={session.playLog} limit={10} maxHeight={100} />
      </div>
    )
  }

  const selected = catalog.find((p) => p.id === aiPick)
  const banter = selected ? (banterModes[selected.id] ?? selected.banterMode ?? 'auto') : 'auto'

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>{mode === 'spicy' ? '涩涩大富翁' : '清版大富翁'}</h2>
      <p style={hint}>
        {mode === 'spicy'
          ? `【成人向 18+】双人环板 · 每人 ${ROUNDS_PER_PLAYER} 次掷骰 · 成人任务写在包内 · 终局比币。可喊 404。`
          : `清版：双人环板 · 每人 ${ROUNDS_PER_PLAYER} 次掷骰 · 整蛊占格收租 · 不含成人任务。`}
      </p>

      <section style={panel}>
        <p style={{ margin: 0, fontSize: 12, color: theme.inkMuted, lineHeight: 1.45 }}>
          {flavorNote(mode, flavor)}
        </p>
      </section>

      {mode === 'spicy' && (
        <section style={{ ...panel, marginTop: 12 }}>
          <div style={label}>强度</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(
              [
                ['light', '轻'],
                ['medium', '中'],
                ['heavy', '重'],
              ] as const
            ).map(([id, title]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFlavor(id)}
                style={{
                  ...chip,
                  flex: 1,
                  background: flavor === id ? theme.feltDeep : 'rgba(255,255,255,0.55)',
                  color: flavor === id ? theme.cream : theme.ink,
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 12, fontSize: 13, color: theme.ink }}>
            <input type="checkbox" checked={ageOk} onChange={(e) => setAgeOk(e.target.checked)} />
            <span>我已满 18 岁，双方自愿；涩涩任务已写入本包；可随时喊「404」停局。</span>
          </label>
        </section>
      )}

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={label}>对手人设</div>
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 8 }}>
          你 · {humanSeat?.displayName ?? '你'}（人类）
        </div>
        <select value={aiPick} onChange={(e) => setAiPick(e.target.value)} style={select}>
          <option value="">随机人设</option>
          {catalog.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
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
                  background: banter === opt.id ? theme.feltDeep : 'rgba(255,255,255,0.7)',
                  color: banter === opt.id ? theme.cream : theme.inkMuted,
                  fontSize: 12,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {error && <div style={{ color: '#ff8a80', fontSize: 12, marginTop: 10 }}>{error}</div>}

      {!rulesReady ? (
        <CoachRulesGate
          gameLabel={mode === 'spicy' ? '涩涩大富翁（18+）' : '清版大富翁'}
          steps={getRuleSteps(coachId)}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开始走棋盘
        </button>
      )}
    </div>
  )
}

function BoardStrip(props: {
  positions: { id: string; pos: number; name: string }[]
  owners: (string | null)[]
  humanId: string
}) {
  const { positions, owners, humanId } = props
  return (
    <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 4 }}>
      {BOARD.map((kind, i) => {
        const here = positions.filter((p) => p.pos === i)
        const owned = owners[i]
        return (
          <div
            key={i}
            style={{
              flex: '0 0 auto',
              width: 52,
              minHeight: 56,
              borderRadius: 10,
              background: owned === humanId ? 'rgba(255,213,79,0.35)' : owned ? 'rgba(244,239,230,0.22)' : 'rgba(0,0,0,0.22)',
              border: '1px solid rgba(244,239,230,0.2)',
              padding: 4,
              color: theme.cream,
              fontSize: 10,
            }}
          >
            <div>
              {tileEmoji(kind)}
              {i}
            </div>
            <div style={{ opacity: 0.7 }}>{TILE_LABEL[kind]}</div>
            {here.map((p) => (
              <div key={p.id} style={{ fontWeight: 700, marginTop: 2 }}>
                {p.id === humanId ? '你' : p.name.slice(0, 2)}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function PendingPanel(props: {
  pending: NonNullable<ReturnType<typeof viewMonopoly>['pending']>
  mode: MonopolyMode
  onAct: (a: Parameters<typeof playMonopolyHuman>[1]) => void
}) {
  const { pending, onAct } = props
  if (pending.kind === 'shop') {
    return (
      <div>
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 10 }}>商店：花 3 币摸功能卡？</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={primary} onClick={() => onAct({ type: 'resolve', choice: 'buy' })}>
            买
          </button>
          <button type="button" style={secondary} onClick={() => onAct({ type: 'resolve', choice: 'pass' })}>
            路过
          </button>
        </div>
      </div>
    )
  }
  if (pending.kind === 'rent') {
    return (
      <div>
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 10, lineHeight: 1.4 }}>
          过路费 {pending.amount} 币，或听差遣。
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={primary} onClick={() => onAct({ type: 'resolve', choice: 'pay' })}>
            交费
          </button>
          <button type="button" style={secondary} onClick={() => onAct({ type: 'resolve', choice: 'serve' })}>
            听差遣
          </button>
        </div>
      </div>
    )
  }
  if (pending.kind === 'duel') {
    return (
      <div>
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 10 }}>同格对决，谁赢？</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={primary} onClick={() => onAct({ type: 'resolve', choice: 'win_duel' })}>
            我赢
          </button>
          <button type="button" style={secondary} onClick={() => onAct({ type: 'resolve', choice: 'lose_duel' })}>
            我输
          </button>
        </div>
      </div>
    )
  }
  return (
    <div>
      <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>
        {pending.kind === 'truth' ? '真心话' : '任务'} · 强度 {pending.intensity}
        {pending.coins > 0 ? ` · 完成 +${pending.coins} 币` : ''}
      </div>
      <div style={{ fontSize: 14, color: theme.ink, lineHeight: 1.45, marginBottom: 12 }}>{pending.text}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={primary} onClick={() => onAct({ type: 'resolve', choice: 'done' })}>
          做完了
        </button>
        <button type="button" style={secondary} onClick={() => onAct({ type: 'resolve', choice: 'skip' })}>
          跳过
        </button>
      </div>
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
  width: '100%',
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
const dangerBtn: CSSProperties = {
  ...backBtn,
  borderColor: 'rgba(229,57,53,0.55)',
  color: '#ff8a80',
}
const seatChip: CSSProperties = {
  padding: '8px 10px',
  borderRadius: 12,
  fontSize: 12,
  fontWeight: 600,
}
const handPanel: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 12,
}
const cardBtn: CSSProperties = {
  border: '1px solid rgba(26,24,20,0.12)',
  background: theme.cream,
  color: theme.ink,
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  textAlign: 'left',
  maxWidth: 140,
}
