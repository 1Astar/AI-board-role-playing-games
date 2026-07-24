import type { GameEvent, Group, Tile, TileColor } from '../engine/rummikub'
import type { UnoCard, UnoColor, UnoEvent } from '../engine/uno'
import type { ResolvedSeat } from './personas'

/** Public move facts only — never includes hidden hand contents. */
export type PlayLogEntry = {
  id: string
  at: string
  seatId: string | null
  name: string
  text: string
  kind: string
}

const TILE_COLOR: Record<TileColor, string> = {
  red: '红',
  blue: '蓝',
  yellow: '黄',
  black: '黑',
}

const UNO_COLOR: Record<UnoColor, string> = {
  red: '红',
  yellow: '黄',
  green: '绿',
  blue: '蓝',
}

let seq = 0
function nextId(): string {
  seq += 1
  return `plog-${Date.now()}-${seq}`
}

function seatName(seats: ResolvedSeat[], seatId: string | undefined | null): { seatId: string | null; name: string } {
  if (!seatId) return { seatId: null, name: '系统' }
  const seat = seats.find((s) => s.id === seatId)
  return { seatId, name: seat?.displayName ?? seatId }
}

export function formatTile(tile: Tile): string {
  if (tile.kind === 'joker') return '百搭'
  return `${TILE_COLOR[tile.color]}${tile.value}`
}

export function formatGroup(group: Group): string {
  return group.map(formatTile).join(' ')
}

export function formatUnoCard(card: UnoCard): string {
  if (card.kind === 'wild') {
    return card.value === 'wild4' ? '万能+4' : '万能'
  }
  const color = UNO_COLOR[card.color]
  if (card.kind === 'number') return `${color}${card.value}`
  if (card.value === 'skip') return `${color}禁`
  if (card.value === 'reverse') return `${color}转`
  return `${color}+2`
}

function entry(
  seats: ResolvedSeat[],
  seatId: string | null | undefined,
  kind: string,
  text: string,
): PlayLogEntry {
  const who = seatName(seats, seatId)
  return {
    id: nextId(),
    at: new Date().toISOString(),
    seatId: who.seatId,
    name: who.name,
    kind,
    text,
  }
}

/** Convert rummikub engine events into play-log lines (skip noise like turnEnded). */
export function rummikubEventsToPlayLog(seats: ResolvedSeat[], events: GameEvent[]): PlayLogEntry[] {
  const lines: PlayLogEntry[] = []
  for (const ev of events) {
    if (ev.type === 'drew') {
      lines.push(entry(seats, ev.seatId, 'drew', `${seatName(seats, ev.seatId).name} 摸了一张`))
    } else if (ev.type === 'played') {
      const detail = ev.groups.map(formatGroup).join(' · ')
      lines.push(
        entry(seats, ev.seatId, 'played', `${seatName(seats, ev.seatId).name} 下桌：${detail}`),
      )
    } else if (ev.type === 'appended') {
      const detail = ev.tiles.map(formatTile).join(' ')
      lines.push(
        entry(
          seats,
          ev.seatId,
          'appended',
          `${seatName(seats, ev.seatId).name} 续接第${ev.groupIndex + 1}组：${detail}`,
        ),
      )
    } else if (ev.type === 'won') {
      lines.push(entry(seats, ev.seatId, 'won', `${seatName(seats, ev.seatId).name} 获胜`))
    } else if (ev.type === 'failed_meld') {
      // private failure — do not leak into public play log
      continue
    }
  }
  return lines
}

/** Convert UNO engine events into play-log lines. */
export function unoEventsToPlayLog(seats: ResolvedSeat[], events: UnoEvent[]): PlayLogEntry[] {
  const lines: PlayLogEntry[] = []
  for (const ev of events) {
    if (ev.type === 'played') {
      lines.push(
        entry(seats, ev.seatId, 'played', `${seatName(seats, ev.seatId).name} 出了 ${formatUnoCard(ev.card)}`),
      )
    } else if (ev.type === 'drew') {
      lines.push(
        entry(
          seats,
          ev.seatId,
          'drew',
          `${seatName(seats, ev.seatId).name} 摸了 ${ev.count} 张`,
        ),
      )
    } else if (ev.type === 'skipped') {
      lines.push(entry(seats, ev.seatId, 'skipped', `${seatName(seats, ev.seatId).name} 被跳过`))
    } else if (ev.type === 'reversed') {
      lines.push(entry(seats, null, 'reversed', '方向反转'))
    } else if (ev.type === 'colorChosen') {
      lines.push(
        entry(
          seats,
          ev.seatId,
          'colorChosen',
          `${seatName(seats, ev.seatId).name} 选色：${UNO_COLOR[ev.color]}`,
        ),
      )
    } else if (ev.type === 'won') {
      lines.push(entry(seats, ev.seatId, 'won', `${seatName(seats, ev.seatId).name} 获胜`))
    }
  }
  return lines
}
