import { useMemo, useState, type CSSProperties } from 'react'
import type { AiActionRequest } from '../ai/coach'
import type { Action } from '../engine/rummikub'
import type { TableSession } from '../session/table-session'
import { playHuman, resolvePendingBanter, viewForHuman } from '../session/table-session'
import { isValidGroup, type Tile } from '../engine/rummikub'
import { TileView } from './TileView'
import { BanterChoicePanel } from './BanterChoicePanel'
import { coachHighlight, getCoachTarget, TableCoach } from './TableCoach'
import { theme } from './theme'
import { markTutorialDone } from './TutorialWizard'
import { OpponentHandBacks } from './OpponentHandBacks'
import { PlayLogStrip } from './PlayLogStrip'

export function RummikubTable(props: {
  session: TableSession
  onChange: (next: TableSession) => void
  onExit?: () => void
  showBanterPicker?: boolean
  /** Guided teaching on the live table */
  tutorial?: boolean
  onTutorialFinished?: () => void
  onChooseAiAction?: AiActionRequest<Action>['onChooseAiAction']
}) {
  const {
    session,
    onChange,
    onExit,
    showBanterPicker = true,
    tutorial = false,
    onTutorialFinished,
    onChooseAiAction,
  } = props
  const view = viewForHuman(session)
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [acting, setActing] = useState(false)
  const [coachStep, setCoachStep] = useState(0)
  const human = session.seats.find((s) => s.id === session.humanSeatId)!
  const choosing = !!session.pendingBanter
  const locked = tutorial
  const isMyTurn =
    !locked &&
    !choosing &&
    session.game.status === 'playing' &&
    session.seats[session.game.currentSeatIndex]?.id === session.humanSeatId

  const hand = view.seats.find((s) => s.id === session.humanSeatId)?.hand ?? []
  const selectedTiles: Tile[] = useMemo(
    () => hand.filter((t) => selected.includes(t.id)),
    [hand, selected],
  )
  const focus = tutorial ? getCoachTarget(coachStep) : null

  function toggle(id: string) {
    if (locked || choosing) return
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function act(action: Parameters<typeof playHuman>[1]) {
    if (locked || acting) {
      if (locked) setError('先看完牌桌教学再动手哦')
      return
    }
    setActing(true)
    try {
      const result = await playHuman(session, action, { onChooseAiAction })
      if (result.error) {
        setError(result.error)
        return
      }
      setError(null)
      setSelected([])
      onChange(result.session)
    } finally {
      setActing(false)
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        height: '100%',
        minHeight: 0,
        fontFamily: theme.fontBody,
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          position: 'relative',
        }}
      >
      {showBanterPicker && session.pendingBanter && !tutorial && (
        <BanterChoicePanel
          pending={session.pendingBanter}
          onPick={(text) => {
            void resolvePendingBanter(session, text, { onChooseAiAction }).then(onChange)
          }}
        />
      )}

      <header style={{ ...coachHighlight(focus === 'status'), display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: focus === 'status' ? 8 : 0 }}>
        <div>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>拉密</div>
          <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
            {tutorial
              ? '教学中 · 可点下方「跳过」退出'
              : session.game.status === 'finished'
                ? `胜者：${session.seats.find((s) => s.id === session.game.winnerSeatId)?.displayName}`
                : choosing
                  ? `${session.pendingBanter!.displayName} 在选要不要说话`
                  : isMyTurn
                    ? '轮到你'
                    : `等待 ${session.seats[session.game.currentSeatIndex]?.displayName}`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {tutorial && (
            <button
              type="button"
              onClick={() => {
                markTutorialDone()
                onTutorialFinished?.()
              }}
              style={btnGhost}
            >
              跳过教学
            </button>
          )}
          {onExit && (
            <button type="button" onClick={onExit} style={btnGhost}>
              返回
            </button>
          )}
        </div>
      </header>

      <div style={{ ...coachHighlight(focus === 'seats'), display: 'flex', gap: 8, flexWrap: 'wrap', padding: focus === 'seats' ? 8 : 0 }}>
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
                border: active ? 'none' : '1px solid rgba(244,239,230,0.18)',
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
                <OpponentHandBacks count={pub.handCount} variant="rummikub" />
              )}
              {!tutorial && (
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
              )}
            </div>
          )
        })}
      </div>

      <section
        style={{
          ...coachHighlight(focus === 'table'),
          flex: 1,
          overflow: 'auto',
          background: 'rgba(232,240,228,0.92)',
          borderRadius: 16,
          padding: 12,
          minHeight: 110,
        }}
      >
        <div style={{ fontSize: 12, marginBottom: 8, color: theme.inkMuted }}>
          {tutorial ? '桌面 · 库存（教学）' : `桌面 · ${view.stockCount}`}
        </div>
        {view.table.length === 0 && (
          <div style={{ color: theme.inkMuted, fontSize: 13 }}>
            {tutorial ? '还没有组 — 先从手牌下桌' : '桌面空着'}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {view.table.map((g, gi) => (
            <div key={gi} style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
              {g.map((t) => (
                <TileView key={t.id} tile={t} />
              ))}
              {isMyTurn && session.game.seats.find((x) => x.id === human.id)?.hasInitialMeld && (
                <button
                  type="button"
                  style={btnTiny}
                  disabled={selected.length === 0}
                  onClick={() => act({ type: 'append', groupIndex: gi, tileIds: selected })}
                >
                  追加
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section
        style={{
          ...coachHighlight(focus === 'hand' || focus === 'actions'),
          background: 'rgba(244,239,230,0.95)',
          borderRadius: 16,
          padding: 12,
        }}
      >
        <div style={{ fontSize: 12, marginBottom: 8, color: theme.inkMuted }}>
          {tutorial ? '手牌 · 点选组成组' : '手牌'}
        </div>
        <div
          style={{
            ...coachHighlight(focus === 'hand'),
            display: 'flex',
            gap: 4,
            flexWrap: 'wrap',
            padding: focus === 'hand' ? 6 : 0,
          }}
        >
          {hand.map((t) => (
            <TileView
              key={t.id}
              tile={t}
              selected={selected.includes(t.id)}
              onClick={() => toggle(t.id)}
              dimmed={locked}
            />
          ))}
        </div>
        <div
          style={{
            ...coachHighlight(focus === 'actions'),
            display: 'flex',
            gap: 8,
            marginTop: 12,
            flexWrap: 'wrap',
            padding: focus === 'actions' ? 6 : 0,
          }}
        >
          <button
            type="button"
            style={actionBtn(!isMyTurn || acting || selected.length < 3 || !isValidGroup(selectedTiles))}
            disabled={!isMyTurn || selected.length < 3 || !isValidGroup(selectedTiles)}
            onClick={() => act({ type: 'meld', groups: [selected] })}
          >
            下桌
          </button>
          <button
            type="button"
            style={actionBtn(!isMyTurn || acting || view.turnHadMeld)}
            disabled={!isMyTurn || view.turnHadMeld}
            onClick={() => act({ type: 'draw' })}
          >
            摸牌结束
          </button>
          <button
            type="button"
            style={actionBtn(!isMyTurn || acting || !view.turnHadMeld)}
            disabled={!isMyTurn || !view.turnHadMeld}
            onClick={() => act({ type: 'endTurn' })}
          >
            结束回合
          </button>
        </div>
        <div style={{ fontSize: 11, color: theme.inkMuted, marginTop: 8 }}>
          {tutorial
            ? '高亮区域会跟着步骤走，看完再开打。'
            : choosing
              ? '等角色选台词，或点「不说，只出牌」。'
              : null}
        </div>
        {error && <div style={{ color: theme.tile.red, fontSize: 12, marginTop: 8 }}>{error}</div>}
      </section>

      {!tutorial && (
        <>
          <PlayLogStrip entries={session.playLog ?? []} limit={8} maxHeight={88} />
          <section style={{ maxHeight: 72, overflow: 'auto', fontSize: 12, color: 'rgba(244,239,230,0.85)' }}>
            {session.banter.slice(-6).map((b, i) => (
              <div key={`${b.at}-${i}`}>
                <strong>{b.name}</strong>：{b.text}
              </div>
            ))}
          </section>
        </>
      )}
      </div>

      {tutorial && (
        <TableCoach
          step={coachStep}
          onStepChange={setCoachStep}
          onReplay={() => setCoachStep(0)}
          onFinished={() => onTutorialFinished?.()}
        />
      )}
    </div>
  )
}

const btn: CSSProperties = {
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 11,
  padding: '8px 12px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

function actionBtn(disabled: boolean): CSSProperties {
  return {
    ...btn,
    opacity: disabled ? 0.35 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
  }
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
  fontFamily: theme.fontBody,
}

const btnTiny: CSSProperties = {
  ...btn,
  padding: '4px 8px',
  fontSize: 11,
}
