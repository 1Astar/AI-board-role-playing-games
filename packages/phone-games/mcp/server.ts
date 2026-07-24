/**
 * Cursor / Claude Desktop stdio MCP for board_* tools.
 * State lives under ~/.phone-games-mcp (override with PHONE_GAMES_MCP_DIR).
 * Does not drive host UI — use board_open / board_invite as notes only.
 */
import { installLocalStoragePolyfill, loadMatch, saveMatch, saveInvite, DATA_DIR, readInvite } from './store'

installLocalStoragePolyfill()

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import {
  startMcpMatch,
  getMcpPublicState,
  listMcpLegal,
  applyMcpAction,
  autoPlayMcpSeat,
  appendMcpBanter,
  getMcpPointsSnapshot,
  settleMcpMatchIfFinished,
  noteCompanionStyleAfterAction,
  type McpMatch,
} from '../src/mcp/index'
import { listBoardGames, findBoardGame } from '../src/mcp/catalog'

/** Generic demo companion — hosts should inject their own personas. */
const COMPANION_PERSONA = {
  id: 'companion',
  name: 'Companion',
  source: 'host' as const,
  tone: 'tease' as const,
  prompt: '爱吐槽的牌友，会认真盯桌，偶尔嘴炮。',
  banterMode: 'auto' as const,
}

function text(result: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
  }
}

function seatIdOf(match: McpMatch, seat?: string) {
  const s = String(seat || 'companion').toLowerCase()
  if (s === 'human' || s === 'you' || s === 'user') return match.humanSeatId
  return match.companionSeatId || match.humanSeatId
}

function summarize(match: McpMatch | null) {
  if (!match) return null
  return {
    matchId: match.id,
    gameId: match.gameId,
    title: findBoardGame(match.gameId)?.title || match.gameId,
    status: match.status,
    updatedAt: match.updatedAt,
    dataDir: DATA_DIR,
  }
}

function maybeSettle(match: McpMatch) {
  if (match.status !== 'finished') return null
  const settled = settleMcpMatchIfFinished(match)
  return settled.ok ? settled.result : null
}

const server = new McpServer({
  name: 'phone-board-games',
  version: '0.2.0',
})

server.tool(
  'board_list_games',
  '列出全部桌游（含 18+ / 是否可 MCP 开局）',
  {},
  async () => text({ ok: true, games: listBoardGames(), dataDir: DATA_DIR }),
)

server.tool(
  'board_open',
  '提示打开宿主桌游大厅（Cursor MCP 不驱动 UI，只返回指引）',
  {
    game_id: z.string().optional().describe('可选游戏 id，如 uno'),
    reason: z.string().optional(),
  },
  async ({ game_id, reason }) =>
    text({
      ok: true,
      opened: false,
      note: '请在宿主 App 的桌游大厅打开；本 MCP 仅维护独立对局文件。',
      game_id: game_id || null,
      reason: reason || null,
      dataDir: DATA_DIR,
    }),
)

server.tool(
  'board_invite',
  '写入本机 pending-invite.json（宿主可选手动同步；不自动发聊天）',
  {
    game_id: z.string().describe('游戏 id'),
    message: z.string().optional(),
  },
  async ({ game_id, message }) => {
    const meta = findBoardGame(game_id)
    if (!meta) return text({ ok: false, error: `unknown_game:${game_id}` })
    const msg =
      String(message || '').trim() ||
      `想一起玩「${meta.title}」？去桌游大厅开一局。${meta.adult ? '（18+）' : ''}`
    saveInvite({ game_id: meta.id, message: msg, title: meta.title, adult: meta.adult })
    return text({ ok: true, invited: true, game_id: meta.id, message: msg, inviteFile: 'pending-invite.json' })
  },
)

server.tool(
  'board_get_points',
  '查询本机桌游积分（文件版 localStorage）',
  {},
  async () => text({ ok: true, points: getMcpPointsSnapshot(), dataDir: DATA_DIR }),
)

server.tool(
  'board_start_match',
  '开一局 MCP 对局并保存到 ~/.phone-games-mcp/match.json',
  {
    game_id: z.string(),
    seat_count: z.number().int().min(2).max(4).optional(),
  },
  async ({ game_id, seat_count }) => {
    const started = startMcpMatch({
      gameId: game_id,
      personas: [COMPANION_PERSONA],
      seatCount: seat_count ?? 2,
    })
    if (!started.ok) return text(started)
    saveMatch(started.data)
    const pub = getMcpPublicState(started.data, started.data.companionSeatId || undefined)
    return text({
      ok: true,
      match: summarize(started.data),
      state: pub.ok ? pub.data : null,
    })
  },
)

server.tool(
  'board_get_state',
  '当前对局公开状态',
  {
    viewer: z.enum(['companion', 'human']).optional(),
  },
  async ({ viewer }) => {
    const match = loadMatch()
    if (!match) return text({ ok: false, error: 'no_active_match（先 board_start_match）' })
    return text(getMcpPublicState(match, seatIdOf(match, viewer)))
  },
)

server.tool(
  'board_list_legal',
  '列出某座位合法动作 / schema 提示',
  {
    seat: z.enum(['companion', 'human']).optional(),
  },
  async ({ seat }) => {
    const match = loadMatch()
    if (!match) return text({ ok: false, error: 'no_active_match' })
    return text(listMcpLegal(match, seatIdOf(match, seat)))
  },
)

server.tool(
  'board_apply_action',
  '对指定座位执行引擎动作 JSON',
  {
    seat: z.enum(['companion', 'human']).optional(),
    action: z.record(z.string(), z.unknown()).describe('引擎动作对象'),
  },
  async ({ seat, action }) => {
    const match = loadMatch()
    if (!match) return text({ ok: false, error: 'no_active_match' })
    const sid = seatIdOf(match, seat)
    const applied = applyMcpAction(match, sid, action)
    if (!applied.ok) return text(applied)
    let next = applied.data
    if (sid === match.companionSeatId) {
      try {
        noteCompanionStyleAfterAction(next, action)
      } catch {
        /* ignore */
      }
    }
    saveMatch(next)
    const settle = maybeSettle(next)
    const pub = getMcpPublicState(next, sid)
    return text({
      ok: true,
      match: summarize(next),
      applied: action,
      settle: settle ? { humanDelta: settle.humanDelta, gameLabel: settle.gameLabel } : null,
      state: pub.ok ? pub.data : null,
    })
  },
)

server.tool(
  'board_play_turn',
  '用规则 AI 替当前座位出一手（优先 companion；若轮到人类会返回 not_ai_turn）',
  {},
  async () => {
    const match = loadMatch()
    if (!match) return text({ ok: false, error: 'no_active_match' })
    const eng = match.engine as { seats?: Array<{ id: string }>; currentSeatIndex?: number }
    const currentId = eng?.seats?.[eng.currentSeatIndex ?? 0]?.id
    const seat = match.seats.find((s) => s.id === currentId)
    if (seat?.kind === 'human') {
      return text({
        ok: false,
        error: 'not_ai_turn',
        currentSeatId: currentId,
        hint: '轮到人类：用 board_apply_action seat=human，或 board_list_legal',
      })
    }
    const sid = currentId || match.companionSeatId || undefined
    const played = autoPlayMcpSeat(match, sid)
    if (!played.ok) return text(played)
    let next = played.data.match
    try {
      noteCompanionStyleAfterAction(next, played.data.action)
    } catch {
      /* ignore */
    }
    saveMatch(next)
    const settle = maybeSettle(next)
    const pub = getMcpPublicState(next, sid)
    return text({
      ok: true,
      action: played.data.action,
      match: summarize(next),
      settle: settle ? { humanDelta: settle.humanDelta, gameLabel: settle.gameLabel } : null,
      state: pub.ok ? pub.data : null,
    })
  },
)

server.tool(
  'board_banter',
  '往当前对局塞一句嘴炮',
  {
    text: z.string(),
  },
  async ({ text: line }) => {
    const match = loadMatch()
    if (!match) return text({ ok: false, error: 'no_active_match' })
    const next = appendMcpBanter(match, match.companionSeatId || match.humanSeatId, line)
    saveMatch(next)
    return text({ ok: true, banter: next.banter.slice(-4) })
  },
)

server.tool(
  'board_clear_match',
  '清除当前 MCP 对局文件',
  {},
  async () => {
    saveMatch(null)
    return text({ ok: true, cleared: true, pendingInvite: readInvite() })
  },
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`[phone-board-games] MCP ready · data=${DATA_DIR}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
