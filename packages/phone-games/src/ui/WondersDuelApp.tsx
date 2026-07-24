import { useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playWondersDuelHuman,
  startWondersDuelSession,
  viewWondersDuel,
  type WondersDuelSession,
} from '../session/wonders-duel-session'
import {
  MILITARY_MAX,
  RESOURCES,
  canAffordCard,
  colorLabel,
  resourceLabel,
  scienceLabel,
  type StructureCard,
  type WondersDuelAction,
} from '../engine/wondersDuel'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const COLOR_HEX: Record<string, string> = {
  brown: '#8d6e63',
  grey: '#78909c',
  blue: '#1565c0',
  green: '#2e7d32',
  red: '#c62828',
  yellow: '#f9a825',
  purple: '#6a1b9a',
}

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function WondersDuelApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<WondersDuelAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [aiPick, setAiPick] = useState('')
  const [banterMode, setBanterMode] = useState<BanterMode>('auto')
  const [session, setSession] = useState<WondersDuelSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)
  const [wonderSlot, setWonderSlot] = useState<number | null>(null)

  function start() {
    const drafts: SeatDraft[] = [
      { kind: 'human', displayName: humanSeat?.displayName ?? '你', personaId: humanSeat?.personaId },
      { kind: 'ai', personaId: aiPick || undefined },
    ]
    const list = catalog.map((p) => ({
      ...p,
      banterMode: p.id === aiPick ? banterMode : p.banterMode ?? 'auto',
    }))
    setSession(startWondersDuelSession({ seatDrafts: drafts, personas: list }))
    setWonderSlot(null)
    setError(null)
    setSettled(false)
  }

  async function act(action: WondersDuelAction) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playWondersDuelHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setWonderSlot(null)
      setSession(result.session)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        const view = viewWondersDuel(result.session)
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '七大奇迹：对决',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: Math.max(0, 50 - (view.seats[i]?.vp ?? 0)),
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
    const view = viewWondersDuel(session)
    const meIdx = session.seats.findIndex((s) => s.id === session.humanSeatId) as 0 | 1
    const me = session.game.seats[meIdx]
    const isMyTurn =
      session.game.status === 'playing' &&
      session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              七大奇迹：对决
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `赢家：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : isMyTurn
                  ? `时代 ${view.age} · 轮到你`
                  : `时代 ${view.age} · 等待 ${session.seats[session.game.currentSeatIndex]?.displayName}`}
            </div>
          </div>
          <button type="button" style={backBtn} onClick={() => { setSession(null); setRulesReady(false); onBack() }}>
            返回
          </button>
        </header>

        <section style={milTrack}>
          <span style={{ fontSize: 11, opacity: 0.7 }}>军事</span>
          <div style={milBar}>
            <div
              style={{
                position: 'absolute',
                left: `${(view.militaryTrack / MILITARY_MAX) * 100}%`,
                transform: 'translateX(-50%)',
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: theme.cream,
                border: `2px solid ${theme.feltDeep}`,
              }}
            />
          </div>
          <span style={{ fontSize: 10, opacity: 0.6 }}>
            {session.seats[0].displayName} ← {view.militaryTrack} → {session.seats[1].displayName}
          </span>
        </section>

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
                  {s.id === session.humanSeatId ? '（你）' : ''} · {pub.vp} 分 · {pub.coins} 币
                </div>
                <div style={{ fontSize: 10, marginTop: 4, opacity: 0.8 }}>
                  产出{' '}
                  {RESOURCES.filter((r) => pub.production[r] > 0)
                    .map((r) => `${resourceLabel(r)}${pub.production[r]}`)
                    .join(' ') || '无'}
                  {' · '}
                  科技 {pub.science.map(scienceLabel).join('') || '无'}
                </div>
              </div>
            )
          })}
        </div>

        <section>
          <div style={sectionLabel}>时代 {view.age} 建筑 · 牌堆 {view.deckCounts[view.age - 1]}</div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
            {view.structure.map((card) => (
              <CardView
                key={card.id}
                card={card}
                seatIndex={meIdx}
                game={session.game}
                disabled={!isMyTurn || acting}
                wonderMode={wonderSlot != null}
                onTake={() => {
                  if (wonderSlot != null) act({ type: 'buildWonder', cardId: card.id, slot: wonderSlot })
                  else act({ type: 'take', cardId: card.id })
                }}
                onDiscard={() => act({ type: 'discard', cardId: card.id })}
              />
            ))}
          </div>
        </section>

        <section style={handPanel}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>
            你的资源 · 金币 {me.coins}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {RESOURCES.map((r) => (
              <span key={r} style={resPill}>
                {resourceLabel(r)} {me.production[r]}
              </span>
            ))}
          </div>

          <div style={{ fontSize: 11, color: theme.inkMuted, marginBottom: 6 }}>奇迹（选槽后用牌建造）</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {me.wonders.map((w, i) => (
              <button
                key={i}
                type="button"
                disabled={!isMyTurn || acting || !w}
                onClick={() => setWonderSlot(wonderSlot === i ? null : i)}
                style={{
                  ...wonderBtn,
                  outline: wonderSlot === i ? `2px solid ${theme.feltDeep}` : 'none',
                  opacity: w ? 1 : 0.4,
                }}
              >
                {w ? w.name : '已建成'}
              </button>
            ))}
          </div>
          {wonderSlot != null && (
            <div style={{ fontSize: 11, color: theme.tile.red, marginBottom: 6 }}>
              已选奇迹槽 {wonderSlot + 1}：点选场上牌完成建造
            </div>
          )}
          {error && <div style={{ color: theme.tile.red, fontSize: 12 }}>{error}</div>}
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
              setWonderSlot(null)
            }}
          >
            再来一局
          </button>
        )}

        <PlayLogStrip entries={session.playLog} limit={8} maxHeight={88} />
      </div>
    )
  }

  const selected = catalog.find((p) => p.id === aiPick)

  return (
    <div>
      <button type="button" style={backBtn} onClick={onBack}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>七大奇迹：对决</h2>
      <p style={hint}>咱俩各建一个小文明。双人专属，抢建筑、推军事、凑科技，或拼胜利点。</p>

      <section style={panel}>
        <div style={label}>对手（固定 2 人）</div>
        <div style={{ fontSize: 13, color: theme.ink, marginBottom: 8 }}>
          座位 1 · {humanSeat?.displayName ?? '你'}（人类）
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <strong style={{ color: theme.ink, fontSize: 13 }}>座位 2 · AI</strong>
          <select value={aiPick} onChange={(e) => setAiPick(e.target.value)} style={select}>
            <option value="">随机人设</option>
            {catalog.map((p) => (
              <option key={p.id} value={p.id}>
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

      {!rulesReady ? (
        <CoachRulesGate
          gameLabel="七大奇迹：对决"
          steps={getRuleSteps('wondersDuel')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开始对决
        </button>
      )}
    </div>
  )
}

function CardView(props: {
  card: StructureCard
  seatIndex: 0 | 1
  game: import('../engine/wondersDuel').WondersDuelGame
  disabled?: boolean
  wonderMode?: boolean
  onTake: () => void
  onDiscard: () => void
}) {
  const { card, seatIndex, game, disabled, wonderMode, onTake, onDiscard } = props
  const afford = wonderMode
    ? true
    : canAffordCard(game, seatIndex, card)
  const costText = [
    ...(card.coinCost ? [`${card.coinCost}币`] : []),
    ...RESOURCES.filter((r) => (card.cost[r] ?? 0) > 0).map((r) => `${resourceLabel(r)}${card.cost[r]}`),
  ].join(' ')
  return (
    <div style={{ ...cardStyle, borderTop: `4px solid ${COLOR_HEX[card.color] ?? '#888'}` }}>
      <div style={{ fontWeight: 800, fontSize: 12 }}>{card.name}</div>
      <div style={{ fontSize: 10, color: theme.inkMuted }}>{colorLabel(card.color)}</div>
      <div style={{ fontSize: 10, minHeight: 24, marginTop: 4 }}>
        {costText || '免费'}
        {card.vp ? ` · +${card.vp}分` : ''}
        {card.shields ? ` · ${card.shields}盾` : ''}
        {card.science?.length ? ` · ${card.science.map(scienceLabel).join('')}` : ''}
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
        <button type="button" style={miniBtn} disabled={disabled || (!wonderMode && !afford)} onClick={onTake}>
          {wonderMode ? '建奇迹' : '建造'}
        </button>
        {!wonderMode && (
          <button type="button" style={miniBtnGhost} disabled={disabled} onClick={onDiscard}>
            弃牌
          </button>
        )}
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
const backBtn: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 12px',
  fontSize: 12,
  cursor: 'pointer',
}
const sectionLabel: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.06em',
  color: 'rgba(244,239,230,0.55)',
  marginBottom: 6,
}
const seatChip: CSSProperties = {
  padding: '8px 10px',
  borderRadius: 12,
  fontSize: 12,
  fontWeight: 600,
  minWidth: 140,
  flex: 1,
}
const handPanel: CSSProperties = {
  background: 'rgba(244,239,230,0.95)',
  borderRadius: 16,
  padding: 12,
}
const cardStyle: CSSProperties = {
  flex: '0 0 auto',
  width: 110,
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: 8,
  border: '1px solid rgba(26,24,20,0.08)',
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
const resPill: CSSProperties = {
  display: 'inline-flex',
  padding: '4px 8px',
  borderRadius: 999,
  background: 'rgba(26,24,20,0.08)',
  fontSize: 11,
  fontWeight: 600,
}
const wonderBtn: CSSProperties = {
  border: '1px solid rgba(26,24,20,0.12)',
  background: theme.cream,
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
}
const milTrack: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4 }
const milBar: CSSProperties = {
  position: 'relative',
  height: 8,
  borderRadius: 4,
  background: 'linear-gradient(90deg, #c62828, #eee, #1565c0)',
}
