import type { CSSProperties, ReactNode } from 'react'
import { theme } from './theme'

const TILE: Record<string, string> = {
  red: '#c62828',
  blue: '#1565c0',
  yellow: '#e6a817',
  green: '#2e7d32',
  black: '#212121',
  wild: '#6a1b9a',
}

function MiniTile(props: { color: string; label: string | number }) {
  return (
    <span
      style={{
        width: 28,
        height: 36,
        borderRadius: 5,
        background: '#fffef8',
        border: '1px solid #ddd',
        color: props.color,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 800,
        fontSize: 13,
        fontFamily: theme.fontDisplay,
      }}
    >
      {props.label}
    </span>
  )
}

function MiniUno(props: { bg: string; label: string; fg?: string }) {
  return (
    <span
      style={{
        width: 30,
        height: 42,
        borderRadius: 6,
        background: props.bg,
        color: props.fg ?? '#fff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 800,
        fontSize: 12,
        fontFamily: theme.fontDisplay,
        border: '1px solid rgba(255,255,255,0.35)',
      }}
    >
      {props.label}
    </span>
  )
}

function ExampleBlock(props: { caption: string; children: ReactNode }) {
  return (
    <div style={block}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>{props.children}</div>
      <div style={caption}>{props.caption}</div>
    </div>
  )
}

/** Visual examples for rummikub legal groups */
export function RummikubGroupExamples() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
      <ExampleBlock caption="同色连续 ≥3：红 5-6-7">
        <MiniTile color={TILE.red} label={5} />
        <MiniTile color={TILE.red} label={6} />
        <MiniTile color={TILE.red} label={7} />
      </ExampleBlock>
      <ExampleBlock caption="同数不同色 ≥3：7 红蓝黑">
        <MiniTile color={TILE.red} label={7} />
        <MiniTile color={TILE.blue} label={7} />
        <MiniTile color={TILE.black} label={7} />
      </ExampleBlock>
      <ExampleBlock caption="王牌 ★ 可填空：蓝 4-★-6">
        <MiniTile color={TILE.blue} label={4} />
        <MiniTile color={TILE.wild} label="★" />
        <MiniTile color={TILE.blue} label={6} />
      </ExampleBlock>
    </div>
  )
}

export function UnoRuleExamples() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
      <ExampleBlock caption="桌上是黄 5 → 可出黄任意，或任意色 5">
        <MiniUno bg={TILE.yellow} label="5" fg="#222" />
        <span style={arrow}>→</span>
        <MiniUno bg={TILE.yellow} label="9" fg="#222" />
        <MiniUno bg={TILE.red} label="5" />
      </ExampleBlock>
      <ExampleBlock caption="功能牌：禁=跳过下家，转=换方向，+2=下家摸两张">
        <MiniUno bg={TILE.blue} label="禁" />
        <MiniUno bg={TILE.green} label="转" />
        <MiniUno bg={TILE.red} label="+2" />
      </ExampleBlock>
      <ExampleBlock caption="万能 W 可变色；+4 变色且下家摸四">
        <MiniUno bg="#222" label="W" />
        <MiniUno bg="#222" label="+4" />
      </ExampleBlock>
    </div>
  )
}

const block: CSSProperties = {
  background: 'rgba(255,255,255,0.7)',
  borderRadius: 10,
  padding: '8px 10px',
  border: '1px solid rgba(26,24,20,0.06)',
}

const caption: CSSProperties = {
  fontSize: 11,
  color: theme.inkMuted,
  marginTop: 6,
  lineHeight: 1.35,
}

const arrow: CSSProperties = {
  fontSize: 12,
  color: theme.inkMuted,
  padding: '0 2px',
}
