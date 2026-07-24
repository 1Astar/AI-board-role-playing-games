import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ResolvedSeat } from '../session/personas'
import { theme } from './theme'

type Phase = 'shuffle' | 'deal' | 'ready'

export function DealIntro(props: {
  seats: ResolvedSeat[]
  onDone: () => void
  durationMs?: number
}) {
  const { seats, onDone, durationMs = 2800 } = props
  const [phase, setPhase] = useState<Phase>('shuffle')
  const [dealt, setDealt] = useState(0)
  const [shake, setShake] = useState(0)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    const shuffleEnd = Math.min(1100, durationMs * 0.4)
    const perSeat = Math.max(180, (durationMs - shuffleEnd - 400) / Math.max(1, seats.length))
    const timeoutIds: number[] = []
    const intervalId = window.setInterval(() => setShake((n) => n + 1), 80)

    timeoutIds.push(
      window.setTimeout(() => {
        setPhase('deal')
        window.clearInterval(intervalId)
      }, shuffleEnd),
    )

    seats.forEach((_, i) => {
      timeoutIds.push(window.setTimeout(() => setDealt(i + 1), shuffleEnd + perSeat * (i + 1)))
    })

    timeoutIds.push(
      window.setTimeout(() => {
        setPhase('ready')
        onDoneRef.current()
      }, shuffleEnd + perSeat * seats.length + 350),
    )

    return () => {
      window.clearInterval(intervalId)
      timeoutIds.forEach((id) => window.clearTimeout(id))
    }
  }, [seats, durationMs])

  const tilt = phase === 'shuffle' ? Math.sin(shake / 2) * 12 : 0

  return (
    <div style={wrap}>
      <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 22, marginBottom: 6, color: theme.cream }}>
        {phase === 'shuffle' ? '洗牌中…' : phase === 'deal' ? '发牌中…' : '开局！'}
      </div>
      <div style={{ fontSize: 12, color: 'rgba(244,239,230,0.65)', marginBottom: 22 }}>
        {phase === 'shuffle' ? '牌堆正在翻搅' : '一人十四张，坐稳'}
      </div>

      <div
        style={{
          ...deck,
          transform: `rotate(${tilt}deg) translateY(${phase === 'shuffle' ? (shake % 3) - 1 : 0}px)`,
          transition: phase === 'shuffle' ? 'none' : 'transform 0.3s ease',
        }}
      >
        <span style={{ fontSize: 26, lineHeight: 1 }}>◆</span>
        <span style={{ fontSize: 11, opacity: 0.75 }}>106</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', marginTop: 28 }}>
        {seats.map((s, i) => {
          const done = dealt > i
          return (
            <div
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '11px 12px',
                borderRadius: 12,
                background: done ? theme.cream : 'rgba(244,239,230,0.14)',
                color: done ? theme.ink : theme.cream,
                border: done ? 'none' : '1px solid rgba(244,239,230,0.18)',
                transform: done ? 'translateX(0)' : 'translateX(-6px)',
                opacity: done ? 1 : 0.55,
                transition: 'all 0.25s ease',
                fontFamily: theme.fontBody,
              }}
            >
              <span style={{ fontWeight: 700, fontSize: 13 }}>
                {s.displayName}
                {s.kind === 'human' ? ' · 你' : ''}
              </span>
              <span style={{ fontSize: 12, opacity: 0.8 }}>{done ? '14 张' : '等待发牌'}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const wrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 420,
  padding: 8,
  textAlign: 'center',
}

const deck: CSSProperties = {
  width: 72,
  height: 96,
  borderRadius: 10,
  background: `linear-gradient(145deg, ${theme.cream}, #e8dfd0)`,
  color: theme.ink,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  border: `2px solid ${theme.tile.red}`,
  fontFamily: theme.fontDisplay,
  fontWeight: 700,
}
