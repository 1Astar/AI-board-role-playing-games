import { useState, type CSSProperties } from 'react'
import type { AiActionRequest } from '../ai/coach'
import type { UnoSession } from '../session/uno-session'
import { playUnoHuman, viewUno } from '../session/uno-session'
import type { UnoAction, UnoCard, UnoColor } from '../engine/uno'
import { theme } from './theme'
import { OpponentHandBacks } from './OpponentHandBacks'
import { PlayLogStrip } from './PlayLogStrip'

const COLOR_HEX: Record<UnoColor, string> = {
  red: '#e53935',
  yellow: '#fdd835',
  green: '#43a047',
  blue: '#1e88e5',
}

export function UnoTable(props: {
  session: UnoSession
  onChange: (next: UnoSession) => void
  onExit?: () => void
  onChooseAiAction?: AiActionRequest<UnoAction>['onChooseAiAction']
}) {
  const { session, onChange, onExit, onChooseAiAction } = props
  const view = viewUno(session)
  const [error, setError] = useState<string | null>(null)
  const [acting, setActing] = useState(false)
  const human = session.seats.find((s) => s.id === session.humanSeatId)!
  const isMyTurn =
    session.game.status === 'playing' &&
    session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId
  const hand = view.seats.find((s) => s.id === session.humanSeatId)?.hand ?? []

  async function act(action: Parameters<typeof playUnoHuman>[1]) {
    if (acting) return
    setActing(true)
    try {
      const result = await playUnoHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      onChange(result.session)
    } finally {
      setActing(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0, fontFamily: theme.fontBody }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>UNO</div>
          <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
            {session.game.status === 'finished'
              ? `胜者：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
              : view.awaitingColorChoice && isMyTurn
                ? '选一个颜色'
                : isMyTurn
                  ? view.pendingDraw > 0
                    ? `要摸 ${view.pendingDraw} 张，或叠牌`
                    : '轮到你'
                  : `等待 ${session.seats[session.game.currentSeatIndex]?.displayName}`}
          </div>
        </div>
        {onExit && (
          <button type="button" onClick={onExit} style={btnGhost}>
            返回
          </button>
        )}
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {session.seats.map((s, i) => {
          const pub = view.seats[i]
          const active = i === session.game.currentSeatIndex
          const lastLine = [...session.banter].reverse().find((b) => b.seatId === s.id)?.text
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
                maxWidth: '46%',
                minWidth: 120,
              }}
            >
              <div>
                {s.displayName}
                {s.id === human.id ? '（你）' : ''}
              </div>
              {s.id === human.id ? (
                <div style={{ fontSize: 11, marginTop: 4, opacity: 0.7 }}>{pub.handCount} 张在手</div>
              ) : (
                <OpponentHandBacks count={pub.handCount} variant="uno" />
              )}
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 500,
                  marginTop: 4,
                  opacity: 0.75,
                  lineHeight: 1.3,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {lastLine ?? (active ? '轮到TA了…' : '在看牌')}
              </div>
            </div>
          )
        })}
      </div>

      <section
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          background: 'rgba(0,0,0,0.15)',
          borderRadius: 16,
          padding: 16,
          minHeight: 160,
        }}
      >
        <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.65)' }}>
          当前色{' '}
          <span
            style={{
              display: 'inline-block',
              width: 12,
              height: 12,
              borderRadius: 3,
              background: COLOR_HEX[view.currentColor],
              verticalAlign: 'middle',
              marginRight: 6,
            }}
          />
          {view.direction === 1 ? '顺时针' : '逆时针'} · 库存 {view.stockCount}
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ ...cardBack, opacity: 0.85 }}>UNO</div>
          <UnoCardView card={view.top} large />
        </div>
      </section>

      {view.awaitingColorChoice && isMyTurn && (
        <div style={{ display: 'flex', gap: 8 }}>
          {(['red', 'yellow', 'green', 'blue'] as UnoColor[]).map((c) => (
            <button
              key={c}
              type="button"
              style={{ ...colorBtn, background: COLOR_HEX[c] }}
              disabled={acting}
              onClick={() => act({ type: 'chooseColor', color: c })}
            />
          ))}
        </div>
      )}

      <section style={{ background: 'rgba(244,239,230,0.95)', borderRadius: 16, padding: 12 }}>
        <div style={{ fontSize: 12, color: theme.inkMuted, marginBottom: 8 }}>手牌</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {hand.map((c) => (
            <UnoCardView
              key={c.id}
              card={c}
              onClick={() => {
                if (!isMyTurn || view.awaitingColorChoice || acting) return
                act({ type: 'play', cardId: c.id })
              }}
            />
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            style={btn}
            disabled={!isMyTurn || view.awaitingColorChoice || acting}
            onClick={() => act({ type: 'draw' })}
          >
            {view.pendingDraw > 0 ? `摸 ${view.pendingDraw} 张` : '摸一张'}
          </button>
        </div>
        {error && <div style={{ color: theme.tile.red, fontSize: 12, marginTop: 8 }}>{error}</div>}
      </section>

      <PlayLogStrip entries={session.playLog ?? []} limit={8} maxHeight={88} />

      <section style={{ maxHeight: 64, overflow: 'auto', fontSize: 12, color: 'rgba(244,239,230,0.85)' }}>
        {session.banter.slice(-5).map((b, i) => (
          <div key={`${b.at}-${i}`}>
            <strong>{b.name}</strong>：{b.text}
          </div>
        ))}
      </section>
    </div>
  )
}

function UnoCardView(props: { card: UnoCard; large?: boolean; dimmed?: boolean; onClick?: () => void }) {
  const { card, large, dimmed, onClick } = props
  const bg =
    card.kind === 'wild' ? '#222' : COLOR_HEX[card.color!]
  const label =
    card.kind === 'number'
      ? String(card.value)
      : card.value === 'skip'
        ? '禁'
        : card.value === 'reverse'
          ? '转'
          : card.value === 'draw2'
            ? '+2'
            : card.value === 'wild4'
              ? '+4'
              : 'W'
  const fg = card.color === 'yellow' ? '#222' : '#fff'
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: large ? 64 : 44,
        height: large ? 90 : 64,
        borderRadius: 10,
        border: '2px solid rgba(255,255,255,0.35)',
        background: bg,
        color: fg,
        fontWeight: 800,
        fontSize: large ? 22 : 14,
        cursor: onClick ? 'pointer' : 'default',
        opacity: dimmed ? 0.35 : 1,
        fontFamily: theme.fontDisplay,
        boxShadow: '0 2px 0 rgba(0,0,0,0.25)',
      }}
    >
      {label}
    </button>
  )
}

const cardBack: CSSProperties = {
  width: 64,
  height: 90,
  borderRadius: 10,
  background: theme.ink,
  color: theme.cream,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: theme.fontDisplay,
  fontWeight: 800,
  border: '2px solid rgba(255,255,255,0.2)',
}

const btn: CSSProperties = {
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 11,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const btnGhost: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.3)',
  background: 'rgba(0,0,0,0.15)',
  color: theme.cream,
  borderRadius: 11,
  padding: '8px 12px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
}

const colorBtn: CSSProperties = {
  flex: 1,
  height: 36,
  border: 'none',
  borderRadius: 10,
  cursor: 'pointer',
}
