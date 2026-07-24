import type { CSSProperties } from 'react'
import type { Tile, TileColor } from '../../engine/rummikub'

const COLOR_MAP: Record<TileColor, string> = {
  red: '#c62828',
  blue: '#1565c0',
  yellow: '#f9a825',
  black: '#212121',
}

const tileStyle: CSSProperties = {
  width: 36,
  height: 48,
  borderRadius: 6,
  border: '1px solid #d0d0d0',
  background: '#fffef8',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: 700,
  fontSize: 14,
  fontFamily: 'ui-rounded, "Segoe UI", sans-serif',
  boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
  cursor: 'pointer',
  userSelect: 'none',
}

export function TileView(props: {
  tile: Tile
  selected?: boolean
  onClick?: () => void
  dimmed?: boolean
}) {
  const { tile, selected, onClick, dimmed } = props
  const color = tile.kind === 'joker' ? '#6a1b9a' : COLOR_MAP[tile.color]
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...tileStyle,
        color,
        outline: selected ? '2px solid #111' : 'none',
        outlineOffset: 1,
        opacity: dimmed ? 0.45 : 1,
        transform: selected ? 'translateY(-4px)' : undefined,
      }}
      aria-label={tile.kind === 'joker' ? 'joker' : `${tile.color} ${tile.value}`}
    >
      {tile.kind === 'joker' ? '★' : tile.value}
    </button>
  )
}
