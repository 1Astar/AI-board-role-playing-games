/**
 * Smoke: list games + start uno + play one companion turn (no stdio MCP wire).
 */
import { installLocalStoragePolyfill, DATA_DIR } from './store'

installLocalStoragePolyfill()

import {
  startMcpMatch,
  autoPlayMcpSeat,
  getMcpPublicState,
  listMcpLegal,
} from '../src/mcp/index'
import { listBoardGames } from '../src/mcp/catalog'

console.log('dataDir', DATA_DIR)
console.log(
  'games',
  listBoardGames()
    .filter((g) => g.playable)
    .map((g) => g.id)
    .join(','),
)

const started = startMcpMatch({
  gameId: 'uno',
  personas: [
    {
      id: 'companion',
      name: 'Companion',
      source: 'host',
      tone: 'tease',
      prompt: '爱吐槽的牌友。',
      banterMode: 'auto',
    },
  ],
  seatCount: 2,
})
if (!started.ok) {
  console.error(started)
  process.exit(1)
}

let cur = started.data
// UNO often starts on human; advance until companion or finished
for (let i = 0; i < 12 && cur.status === 'playing'; i++) {
  const eng = cur.engine as { seats?: Array<{ id: string }>; currentSeatIndex?: number }
  const turnSeat = eng?.seats?.[eng.currentSeatIndex ?? 0]?.id
  const played = autoPlayMcpSeat(cur, turnSeat || cur.companionSeatId || undefined)
  if (!played.ok) {
    console.log('stop', played.error, 'legal', listMcpLegal(cur, turnSeat))
    break
  }
  cur = played.data.match
}

const st = getMcpPublicState(cur, cur.companionSeatId || undefined)
console.log('status', cur.status, 'ok', st.ok)
if (st.ok) console.log('viewer', (st.data as { viewerSeatId?: string }).viewerSeatId)
