export type BanterEventType =
  | 'drew'
  | 'played'
  | 'failed_meld'
  | 'won'
  | 'lost'
  | 'trash_talk'
  | 'appended'
  | 'turnEnded'

export type BanterEvent = {
  type: BanterEventType
  seatId: string
  reason?: string
}

export type PersonaTone = 'tease' | 'gentle' | 'chaos' | 'deadpan'

export type BanterMode = 'auto' | 'choose' | 'silent'

export type Persona = {
  id: string
  name: string
  avatarUrl?: string
  tone?: PersonaTone
  /**
   * Character prompt from the host app (personality / speaking style).
   * Used for banter flavor now; host can also read it for LLM later.
   */
  prompt?: string
  /**
   * auto: pick a line automatically
   * choose: pause and let the host pick a line (or stay silent)
   * silent: never speak, only play cards
   */
  banterMode?: BanterMode
  /** Optional custom line; return null to skip */
  banter?: (event: BanterEvent) => string | null
  /** Optional source tag, e.g. host app id */
  source?: string
}

export const DEFAULT_PERSONAS: Persona[] = [
  {
    id: 'npc-neighbor',
    name: '隔壁桌',
    tone: 'tease',
    prompt: '爱偷看局势，嘴上损你其实很在意输赢。',
  },
  {
    id: 'npc-cool',
    name: '扑克脸',
    tone: 'deadpan',
    prompt: '表情很少，偶尔丢一句冷的，让人猜不透。',
  },
  {
    id: 'npc-luck',
    name: '手气怪人',
    tone: 'chaos',
    prompt: '情绪起伏大，好运就嗨，背运就嚷。',
  },
  {
    id: 'npc-quiet',
    name: '紧张新人',
    tone: 'gentle',
    prompt: '容易紧张，会小声鼓励自己也鼓励你。',
  },
  {
    id: 'npc-rival',
    name: '死对头',
    tone: 'tease',
    prompt: '就是想赢你，赢了要炫耀，输了会死撑。',
  },
  {
    id: 'npc-sleepy',
    name: '犯困朋友',
    tone: 'gentle',
    prompt: '打着打着会走神，反应慢但偶尔很准。',
  },
]

const TONE_LINES: Record<PersonaTone, Partial<Record<BanterEventType, string[]>>> = {
  tease: {
    drew: ['又摸？手气一般啊。', '库里的牌比你好看。'],
    played: ['嗯，勉强能看。', '这组还行，别飘。'],
    won: ['…行吧，这次算你。', '赢了就请客。'],
    lost: ['我就说你急。', '再来一局？还是认输？'],
    failed_meld: ['这都能摆歪？', '眼睛睁开。'],
  },
  gentle: {
    drew: ['慢慢来，下一张也许好。', '我等等你。'],
    played: ['漂亮。', '这组很稳。'],
    won: ['恭喜～', '你打得很好。'],
    lost: ['差一点，下次。', '没关系。'],
  },
  chaos: {
    drew: ['摸！命运转盘！', '奖池启动——'],
    played: ['爆炸输出！', '桌面归我塑形！'],
    won: ['我是牌神！！', '再来十局！'],
    lost: ['系统作弊！', '我要申诉！'],
  },
  deadpan: {
    drew: ['……', '嗯。'],
    played: ['出了。', '就这样。'],
    won: ['赢了。', '结束。'],
    lost: ['……下次。', '嗯。'],
  },
}

export function candidateLinesForPersona(persona: Persona, event: BanterEvent): string[] {
  if (persona.banter) {
    const one = persona.banter(event)
    return one ? [one] : []
  }
  const tone = persona.tone ?? 'tease'
  const pool = TONE_LINES[tone][event.type] ?? []
  const lines = [...pool]
  if (persona.prompt) {
    const hint = persona.prompt.replace(/\s+/g, ' ').trim().slice(0, 24)
    if (hint) lines.push(`按人设来一句：${hint}${persona.prompt.length > 24 ? '…' : ''}`)
  }
  return lines.slice(0, 4)
}

export function lineForPersona(persona: Persona, event: BanterEvent): string | null {
  if (persona.banterMode === 'silent') return null
  if (persona.banter) return persona.banter(event)
  const tone = persona.tone ?? 'tease'
  const pool = TONE_LINES[tone][event.type]
  if (!pool || pool.length === 0) return null
  const idx = Math.abs(hash(`${persona.id}:${event.type}:${event.seatId}`)) % pool.length
  const base = pool[idx]
  if (!persona.prompt) return base
  const hint = persona.prompt.replace(/\s+/g, ' ').trim().slice(0, 18)
  if (!hint) return base
  if (event.type === 'played' || event.type === 'drew' || event.type === 'won' || event.type === 'lost') {
    return `${base}（${hint}${persona.prompt.length > 18 ? '…' : ''}）`
  }
  return base
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

export type SeatKind = 'human' | 'ai'

export type SeatDraft = {
  kind: SeatKind
  personaId?: string
  displayName?: string
}

export type ResolvedSeat = {
  id: string
  kind: SeatKind
  persona: Persona
  displayName: string
}

export function resolveSeats(
  drafts: SeatDraft[],
  hostPersonas: Persona[],
  seed = 'persona',
): ResolvedSeat[] {
  if (drafts.length < 2 || drafts.length > 4) {
    throw new Error('need 2-4 seats')
  }
  const pool = [...hostPersonas, ...DEFAULT_PERSONAS]
  const byId = new Map(pool.map((p) => [p.id, p]))
  // host personas win on id collision
  for (const p of hostPersonas) byId.set(p.id, p)
  const used = new Set<string>()
  const rand = mulberry(seed)

  return drafts.map((d, i) => {
    let persona: Persona
    if (d.personaId && byId.get(d.personaId)) {
      persona = byId.get(d.personaId)!
      used.add(persona.id)
    } else {
      const available = pool.filter((p) => !used.has(p.id))
      const pickFrom = available.length > 0 ? available : pool
      persona = pickFrom[Math.floor(rand() * pickFrom.length)]
      used.add(persona.id)
    }
    return {
      id: `seat-${i}`,
      kind: d.kind,
      persona,
      displayName: d.displayName ?? (d.kind === 'human' ? '你' : persona.name),
    }
  })
}

function mulberry(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let t = h >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
