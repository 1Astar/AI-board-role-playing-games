import { useMemo, useState, type CSSProperties } from 'react'
import {
  applyJokerAction,
  createJokerRun,
  getJoker,
  MAX_JOKERS,
  previewScore,
  rankLabel,
  suitGlyph,
  type JokerRun,
  type PlayingCard,
} from '../engine/joker'
import { settleMatchPoints } from '../persist/points'
import { getRuleSteps } from '../ai/coach'
import { CoachRulesGate } from './CoachRulesGate'
import { theme } from './theme'

export function JokerApp(props: {
  onBack: () => void
  onSettled?: () => void
}) {
  const { onBack, onSettled } = props
  const [run, setRun] = useState<JokerRun | null>(null)
  const [rulesReady, setRulesReady] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState(false)

  function start() {
    setRun(createJokerRun())
    setSelected([])
    setError(null)
    setSettled(false)
  }

  function act(action: Parameters<typeof applyJokerAction>[1]) {
    if (!run) return
    const result = applyJokerAction(run, action)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setError(null)
    setSelected([])
    setRun(result.run)
    if (!settled && (result.run.status === 'won_run' || result.run.status === 'lost')) {
      setSettled(true)
      settleMatchPoints({
        gameId: result.run.id,
        gameLabel: '小丑牌',
        seats: [
          {
            seatId: 'human',
            displayName: '你',
            personaId: 'human',
            kind: 'human',
            handCount: result.run.status === 'won_run' ? 0 : 8,
            isWinner: result.run.status === 'won_run',
          },
          {
            seatId: 'blind',
            displayName: '盲注',
            personaId: 'npc-blind',
            kind: 'ai',
            handCount: result.run.status === 'won_run' ? 8 : 0,
            isWinner: result.run.status === 'lost',
          },
        ],
      })
      onSettled?.()
    }
  }

  const preview = useMemo(() => (run ? previewScore(run, selected) : null), [run, selected])

  if (!run) {
    return (
      <div>
        <button type="button" style={backBtn} onClick={onBack}>
          ← 游戏大厅
        </button>
        <h2 style={h2}>小丑牌</h2>
        {!rulesReady ? (
          <CoachRulesGate
            gameLabel="小丑牌"
            steps={getRuleSteps('joker')}
            onConfirm={() => setRulesReady(true)}
          />
        ) : (
          <>
            <p style={hint}>
              选 1～5 张凑牌型：筹码 × 倍率。过盲进商店买/卖/刷新小丑，最多 {MAX_JOKERS} 枚。三盲通关。
            </p>
            <button type="button" style={primary} onClick={start}>
              开始一局
            </button>
            <button
              type="button"
              style={{ ...backBtn, marginTop: 10, display: 'block' }}
              onClick={() => setRulesReady(false)}
            >
              再看规则
            </button>
          </>
        )}
      </div>
    )
  }

  const { blind } = run
  const redSuit = (s: PlayingCard['suit']) => s === 'H' || s === 'D'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 18, color: theme.cream }}>
            小丑牌
          </div>
          <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
            {run.status === 'won_run'
              ? '通关！'
              : run.status === 'lost'
                ? '失败'
                : run.status === 'shop'
                  ? `商店 · Ante ${blind.ante} 已过`
                  : `Ante ${blind.ante} · ${blind.roundScore}/${blind.target}`}
          </div>
        </div>
        <button
          type="button"
          style={backBtn}
          onClick={() => {
            setRun(null)
            onBack()
          }}
        >
          返回
        </button>
      </header>

      <div style={statRow}>
        <span>${run.money}</span>
        {run.status === 'playing' && (
          <>
            <span>出牌 {blind.handsLeft}</span>
            <span>弃牌 {blind.discardsLeft}</span>
            <span>目标 {blind.target}</span>
          </>
        )}
        <span>
          小丑 {run.jokers.length}/{MAX_JOKERS}
        </span>
      </div>

      <section style={jokerStrip}>
        {run.jokers.map((j) => (
          <div key={j.id} style={jokerChip}>
            <strong>{j.name}</strong>
            <div style={{ fontSize: 11, opacity: 0.75 }}>{j.desc}</div>
            {run.status === 'shop' && (
              <button
                type="button"
                style={sellBtn}
                onClick={() => act({ type: 'sellJoker', jokerId: j.id })}
              >
                卖 ${Math.max(1, Math.floor(j.price / 2))}
              </button>
            )}
          </div>
        ))}
      </section>

      {run.lastScore && run.status !== 'shop' && (
        <div style={scoreBanner}>
          上次：{run.lastScore.label} · {run.lastScore.chips}×{run.lastScore.mult}=
          <strong>{run.lastScore.total}</strong>
        </div>
      )}

      {run.status === 'shop' && run.shop && (
        <section style={shopPanel}>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, marginBottom: 8, color: theme.ink }}>
            商店
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {run.shop.offers.length === 0 ? (
              <div style={{ fontSize: 12, color: theme.inkMuted }}>货架空了，可刷新或离开。</div>
            ) : (
              run.shop.offers.map((o) => {
                const def = getJoker(o.jokerId)
                if (!def) return null
                const canBuy = run.money >= o.price && run.jokers.length < MAX_JOKERS
                return (
                  <button
                    key={o.jokerId}
                    type="button"
                    disabled={!canBuy}
                    style={{
                      ...offerBtn,
                      opacity: canBuy ? 1 : 0.45,
                    }}
                    onClick={() => act({ type: 'buyJoker', jokerId: o.jokerId })}
                  >
                    <span style={{ textAlign: 'left' }}>
                      <strong>{def.name}</strong>
                      <div style={{ fontSize: 11, color: theme.inkMuted }}>{def.desc}</div>
                    </span>
                    <span style={{ fontWeight: 800 }}>${o.price}</span>
                  </button>
                )
              })
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              type="button"
              style={secondaryDark}
              disabled={run.money < run.shop.rerollCost}
              onClick={() => act({ type: 'rerollShop' })}
            >
              刷新 ${run.shop.rerollCost}
            </button>
            <button type="button" style={primary} onClick={() => act({ type: 'leaveShop' })}>
              离开商店
            </button>
          </div>
        </section>
      )}

      {(run.status === 'won_run' || run.status === 'lost') && (
        <button type="button" style={primary} onClick={start}>
          再来一局
        </button>
      )}

      {run.status === 'playing' && (
        <>
          <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.7)' }}>
            {preview
              ? `预览：${preview.label} · ${preview.chips}×${preview.mult}=${preview.total}`
              : '点选手牌（最多 5 张）'}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {run.hand.map((c) => {
              const on = selected.includes(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelected((prev) => {
                      if (prev.includes(c.id)) return prev.filter((x) => x !== c.id)
                      if (prev.length >= 5) return prev
                      return [...prev, c.id]
                    })
                  }}
                  style={{
                    ...cardBtn,
                    color: redSuit(c.suit) ? theme.tile.red : theme.ink,
                    outline: on ? `2px solid ${theme.tile.yellow}` : 'none',
                    transform: on ? 'translateY(-6px)' : undefined,
                  }}
                >
                  {rankLabel(c.rank)}
                  {suitGlyph(c.suit)}
                </button>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              style={primary}
              disabled={selected.length === 0}
              onClick={() => act({ type: 'play', cardIds: selected })}
            >
              出牌计分
            </button>
            <button
              type="button"
              style={secondary}
              disabled={selected.length === 0 || blind.discardsLeft <= 0}
              onClick={() => act({ type: 'discard', cardIds: selected })}
            >
              弃牌
            </button>
          </div>
        </>
      )}

      {error && <div style={{ color: '#ff8a80', fontSize: 12 }}>{error}</div>}

      <section style={{ maxHeight: 72, overflow: 'auto', fontSize: 12, color: 'rgba(244,239,230,0.8)' }}>
        {run.log.slice(0, 6).map((line, i) => (
          <div key={`${line}-${i}`}>{line}</div>
        ))}
      </section>
    </div>
  )
}

const h2: CSSProperties = {
  margin: '10px 0 6px',
  fontFamily: theme.fontDisplay,
  fontSize: 28,
  color: theme.cream,
}
const hint: CSSProperties = { margin: '0 0 14px', fontSize: 13, color: 'rgba(244,239,230,0.7)', lineHeight: 1.45 }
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
const primary: CSSProperties = {
  flex: 1,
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
const secondary: CSSProperties = {
  flex: 1,
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const secondaryDark: CSSProperties = {
  ...secondary,
  color: theme.ink,
  background: 'rgba(26,24,20,0.08)',
  border: '1px solid rgba(26,24,20,0.12)',
}
const statRow: CSSProperties = {
  display: 'flex',
  gap: 12,
  fontSize: 12,
  color: 'rgba(244,239,230,0.85)',
  fontWeight: 600,
  flexWrap: 'wrap',
}
const jokerStrip: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap' }
const jokerChip: CSSProperties = {
  background: 'rgba(244,239,230,0.14)',
  borderRadius: 12,
  padding: '8px 10px',
  color: theme.cream,
  fontSize: 12,
  minWidth: 100,
}
const sellBtn: CSSProperties = {
  marginTop: 6,
  border: 'none',
  background: 'rgba(0,0,0,0.25)',
  color: theme.cream,
  borderRadius: 8,
  padding: '4px 8px',
  fontSize: 11,
  cursor: 'pointer',
  width: '100%',
}
const scoreBanner: CSSProperties = {
  background: 'rgba(244,239,230,0.12)',
  borderRadius: 10,
  padding: '8px 10px',
  fontSize: 13,
  color: theme.cream,
}
const shopPanel: CSSProperties = {
  background: theme.cream,
  borderRadius: 16,
  padding: 14,
  color: theme.ink,
}
const offerBtn: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  border: '1px solid rgba(26,24,20,0.1)',
  background: 'rgba(255,255,255,0.7)',
  borderRadius: 12,
  padding: '10px 12px',
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  color: theme.ink,
}
const cardBtn: CSSProperties = {
  width: 48,
  height: 66,
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  background: theme.cream,
  fontWeight: 800,
  fontSize: 14,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
