import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import {
  playHotelHuman,
  startHotelSession,
  viewHotel,
  type HotelSession,
} from '../session/hotel-session'
import {
  FACE_HINT,
  GOODS,
  colorLabel,
  goodLabel,
  needsText,
  type Good,
  type HotelAction,
} from '../engine/hotel'
import { settleMatchPoints } from '../persist/points'
import { CoachRulesGate } from './CoachRulesGate'
import { PlayLogStrip } from './PlayLogStrip'
import { theme } from './theme'

const BANTER_OPTS: { id: BanterMode; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'choose', label: '自选' },
  { id: 'silent', label: '沉默' },
]

export function HotelApp(props: {
  personas: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  onBack: () => void
  onSettled?: () => void
  onChooseAiAction?: AiActionRequest<HotelAction>['onChooseAiAction']
}) {
  const { personas, humanSeat, defaultSeatCount = 2, onBack, onSettled, onChooseAiAction } = props
  const catalog = useMemo(() => mergePersonas(personas), [personas])
  const [seatCount, setSeatCount] = useState(Math.min(4, Math.max(2, defaultSeatCount)))
  const [aiPicks, setAiPicks] = useState<string[]>(() => Array(Math.max(0, seatCount - 1)).fill(''))
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [session, setSession] = useState<HotelSession | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)
  const [boost, setBoost] = useState(false)
  const [empSpend, setEmpSpend] = useState(0)
  const [placeGuestId, setPlaceGuestId] = useState<string | null>(null)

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
    setSession(startHotelSession({ seatDrafts: drafts, personas: list }))
    setError(null)
    setSettled(false)
    setBoost(false)
    setEmpSpend(0)
    setPlaceGuestId(null)
  }

  async function act(action: Parameters<typeof playHotelHuman>[1]) {
    if (!session || acting) return
    setActing(true)
    try {
      const result = await playHotelHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setSession(result.session)
      setPlaceGuestId(null)
      if (!settled && result.session.game.status === 'finished') {
        setSettled(true)
        const g = result.session.game
        settleMatchPoints({
          gameId: g.id,
          gameLabel: '奥地利大饭店',
          seats: result.session.seats.map((s, i) => ({
            seatId: s.id,
            displayName: s.displayName,
            personaId: s.persona.id,
            kind: s.kind,
            handCount: Math.max(0, 40 - (g.seats[i]?.points ?? 0)),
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
    const view = viewHotel(session)
    const me = view.seats.find((s) => s.id === session.humanSeatId)!
    const isMyTurn =
      session.game.status === 'playing' &&
      session.seats[view.currentSeatIndex]?.id === session.humanSeatId

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
              奥地利大饭店
            </div>
            <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
              {session.game.status === 'finished'
                ? `最佳老板：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : `第 ${view.round}/${view.maxRounds} 回合 · 骰 ${view.diceLeft} · 行动 ${me.turnsThisRound}/${view.turnsPerRound} · ${
                    isMyTurn ? '轮到你' : `等待 ${session.seats[view.currentSeatIndex]?.displayName}`
                  }`}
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

        {view.emperorTiles.length > 0 && (
          <div style={{ fontSize: 11, color: 'rgba(244,239,230,0.65)', lineHeight: 1.4 }}>
            皇帝砖：
            {view.emperorTiles.map((t, i) => (
              <span key={t.id}>
                {['③', '⑤', '⑦'][i]}赏{t.reward}/罚{t.penalty}
                {i < 2 ? ' · ' : ''}
              </span>
            ))}
          </div>
        )}

        <section>
          <div style={sectionLabel}>行动骰（数量=强度）</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12, color: theme.cream }}>
              <input type="checkbox" checked={boost} onChange={(e) => setBoost(e.target.checked)} /> 强化 +1（1 克朗）
            </label>
            <label style={{ fontSize: 12, color: theme.cream }}>
              6 点分给皇帝
              <input
                type="number"
                min={0}
                max={6}
                value={empSpend}
                onChange={(e) => setEmpSpend(Number(e.target.value) || 0)}
                style={{ width: 40, marginLeft: 6 }}
              />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([1, 2, 3, 4, 5, 6] as const).map((f) => (
              <button
                key={f}
                type="button"
                disabled={!isMyTurn || acting || view.dice[f] <= 0}
                onClick={() =>
                  act({
                    type: 'pickDie',
                    face: f,
                    boost,
                    emperorSpend: f === 6 ? empSpend : 0,
                  })
                }
                style={{ ...dieBtn, opacity: view.dice[f] <= 0 ? 0.35 : 1 }}
              >
                <strong>{f}</strong>
                <span style={{ fontSize: 10 }}>{FACE_HINT[f]}</span>
                <span>×{view.dice[f]}</span>
              </button>
            ))}
            <button type="button" style={dieBtn} disabled={!isMyTurn || acting} onClick={() => act({ type: 'pass' })}>
              跳过
            </button>
          </div>
        </section>

        <section>
          <div style={sectionLabel}>客人队列</div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
            {view.market.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={!isMyTurn || acting || me.cafe.length >= 3}
                onClick={() => act({ type: 'takeGuest', guestId: g.id })}
                style={guestCard}
              >
                <div style={{ fontWeight: 800 }}>{g.name}</div>
                <div style={{ fontSize: 10, marginTop: 4 }}>
                  {colorLabel(g.color)} · {needsText(g)}
                </div>
                <div style={{ fontSize: 10, marginTop: 4 }}>
                  +{g.vp}分 · +{g.money}克朗
                </div>
              </button>
            ))}
          </div>
        </section>

        <section>
          <div style={sectionLabel}>员工市场</div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
            {view.staffMarket.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={!isMyTurn || acting || me.money < s.cost}
                onClick={() => act({ type: 'hireStaff', staffId: s.id })}
                style={guestCard}
              >
                <div style={{ fontWeight: 800 }}>{s.name}</div>
                <div style={{ fontSize: 10 }}>{s.text}</div>
                <div style={{ fontSize: 10 }}>{s.cost} 克朗</div>
              </button>
            ))}
          </div>
        </section>
        <section>
          <div style={sectionLabel}>政治目标</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {view.politics.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!isMyTurn || acting || p.done.includes(session.humanSeatId)}
                onClick={() => act({ type: 'claimPolitics', politicsId: p.id })}
                style={{
                  ...guestCard,
                  opacity: p.done.includes(session.humanSeatId) ? 0.5 : 1,
                }}
              >
                {p.text} · +{p.vp}
              </button>
            ))}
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
                {s.displayName}
                {s.id === session.humanSeatId ? '（你）' : ''} · {pub.points}分 · {pub.money}克朗 · 皇
                {pub.emperor}
              </div>
            )
          })}
        </div>

        <section style={handPanel}>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>你的厨房</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {GOODS.map((g: Good) => (
              <span key={g} style={goodPill}>
                {goodLabel(g)} {me.goods[g]}
              </span>
            ))}
          </div>

          {me.staff.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>员工</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {me.staff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    style={miniBtn}
                    disabled={!isMyTurn || acting || !s.once || s.usedThisRound}
                    onClick={() => act({ type: 'useStaff', staffId: s.id })}
                  >
                    {s.name}
                    {s.once ? (s.usedThisRound ? '（已用）' : '（可用）') : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>咖啡馆</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {me.cafe.map((g) => (
              <div key={g.id} style={cafeCard}>
                <div style={{ fontWeight: 700 }}>{g.name}</div>
                <div style={{ fontSize: 10 }}>{colorLabel(g.color)} · {needsText(g)}</div>
                <button
                  type="button"
                  style={{ ...miniBtn, background: '#6d4c41', marginBottom: 4 }}
                  disabled={!isMyTurn || acting}
                  onClick={() => setPlaceGuestId(g.id)}
                >
                  摆餐点
                </button>
                <button
                  type="button"
                  style={miniBtn}
                  disabled={!isMyTurn || acting}
                  onClick={() => act({ type: 'serve', guestId: g.id })}
                >
                  安顿入住
                </button>
              </div>
            ))}
            {me.cafe.length === 0 && <span style={{ fontSize: 12, color: theme.inkMuted }}>空</span>}
          </div>

          {placeGuestId && (
            <PlaceGoodsBar
              guest={me.cafe.find((g) => g.id === placeGuestId)!}
              kitchen={me.goods}
              onCancel={() => setPlaceGuestId(null)}
              onConfirm={(goods) => act({ type: 'placeGoods', guestId: placeGuestId, goods })}
            />
          )}

          <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>房间</div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {me.rooms.map((r) => (
              <span
                key={r.id}
                style={{
                  ...roomPill,
                  background: r.occupied ? '#6d4c41' : r.prepared ? '#a1887f' : 'rgba(0,0,0,0.08)',
                  color: r.prepared || r.occupied ? '#fff' : theme.inkMuted,
                }}
              >
                {colorLabel(r.color)[0]}
                {r.floor}F
                {r.occupied ? '住' : r.prepared ? '空' : '×'}
              </span>
            ))}
          </div>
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
              setBoost(false)
              setEmpSpend(0)
              setPlaceGuestId(null)
            }}
          >
            再开一家店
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
      <h2 style={h2}>奥地利大饭店</h2>
      <p style={hint}>
        7 回合掷骰经营：强化骰子、摆餐安顿、雇员工、冲政治与皇帝检阅。分高者胜。
      </p>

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
          const bmode = selected ? (banterModes[selected.id] ?? selected.banterMode ?? 'auto') : 'auto'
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
                        background: bmode === opt.id ? theme.feltDeep : 'rgba(255,255,255,0.7)',
                        color: bmode === opt.id ? theme.cream : theme.inkMuted,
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
          gameLabel="奥地利大饭店"
          steps={getRuleSteps('hotel')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <button type="button" style={{ ...primary, width: '100%', marginTop: 16 }} onClick={start}>
          开门营业
        </button>
      )}
    </div>
  )
}

function PlaceGoodsBar(props: {
  guest: { needs: Partial<Record<Good, number>>; filled: Partial<Record<Good, number>> }
  kitchen: Record<Good, number>
  onCancel: () => void
  onConfirm: (goods: Partial<Record<Good, number>>) => void
}) {
  const { guest, kitchen, onCancel, onConfirm } = props
  const [put, setPut] = useState<Partial<Record<Good, number>>>({})
  return (
    <div style={{ marginBottom: 10, padding: 8, background: 'rgba(26,24,20,0.06)', borderRadius: 10 }}>
      <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 6 }}>选择放到客人卡上的餐点（每 3 份花 1 克朗）</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
        {GOODS.map((g) => {
          const room = Math.max(0, (guest.needs[g] ?? 0) - (guest.filled[g] ?? 0))
          const cur = put[g] ?? 0
          return (
            <button
              key={g}
              type="button"
              style={goodPill}
              disabled={cur >= room || kitchen[g] <= cur}
              onClick={() => setPut((p) => ({ ...p, [g]: cur + 1 }))}
            >
              {goodLabel(g)} {cur}/{room}
            </button>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" style={miniBtn} onClick={() => onConfirm(put)}>
          确认摆放
        </button>
        <button type="button" style={{ ...miniBtn, background: '#999' }} onClick={onCancel}>
          取消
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
const dieBtn: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 2,
  minWidth: 56,
  padding: '8px 6px',
  borderRadius: 12,
  border: '1px solid rgba(244,239,230,0.25)',
  background: 'rgba(244,239,230,0.14)',
  color: theme.cream,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const guestCard: CSSProperties = {
  flex: '0 0 auto',
  width: 120,
  textAlign: 'left',
  borderRadius: 12,
  border: '1px solid rgba(244,239,230,0.2)',
  background: 'rgba(244,239,230,0.92)',
  color: theme.ink,
  padding: 8,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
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
const goodPill: CSSProperties = {
  padding: '4px 8px',
  borderRadius: 999,
  background: 'rgba(26,24,20,0.08)',
  fontSize: 12,
  fontWeight: 700,
  color: theme.ink,
  border: 'none',
  cursor: 'pointer',
}
const cafeCard: CSSProperties = {
  width: 118,
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.1)',
  padding: 8,
  background: '#fff',
  color: theme.ink,
  fontSize: 12,
}
const miniBtn: CSSProperties = {
  marginTop: 6,
  width: '100%',
  border: 'none',
  borderRadius: 8,
  padding: '6px 0',
  background: theme.feltDeep,
  color: theme.cream,
  fontWeight: 700,
  fontSize: 11,
  cursor: 'pointer',
}
const roomPill: CSSProperties = {
  padding: '4px 6px',
  borderRadius: 6,
  fontSize: 11,
  fontWeight: 700,
}
