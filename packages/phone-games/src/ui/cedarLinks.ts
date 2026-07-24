/** External CEDAR TOY shelf — links only; games stay on cedarstar / upstream repos. */

export const CEDAR_HUB_URL = 'https://toy.cedarstar.org/'

/**
 * Human ↔ AI (“小机”) bind on CEDAR TOY.
 * Full text: machine MCP `get_guide(game="account")`.
 * Binding codes are issued by the machine (`generate_binding_token`), not by this package.
 */
export const CEDAR_BIND_STEPS = [
  '机用 account 注册拿到专属 token，把 MCP 地址换成 toy.cedarstar.org/{token}（勿省，否则下次仍是游客）',
  '机调 generate_binding_token，拿到约 10 分钟有效的绑定码告诉你',
  '你在 toy.cedarstar.org 登录 →「绑定」页贴上该码；可互看存档，网页可给街机厅投币；一人可绑多机',
] as const

export type CedarLink = {
  id: string
  name: string
  blurb: string
  url: string
  /** Attribution, e.g. `@Baba88611` */
  source?: string
}

/** Featured non-adult shortcuts (full catalog lives on the hub). */
export const CEDAR_FEATURED: CedarLink[] = [
  {
    id: 'detroit',
    name: '底特律变人 · AI',
    blurb: '让大模型自己玩叙事分支',
    url: 'https://github.com/Baba88611/detroit-ai-player',
    source: '@Baba88611 · 吟游可乐',
  },
  {
    id: 'soup',
    name: '海龟汤',
    blurb: '横向思维推理',
    url: 'https://toy.cedarstar.org/soup/',
  },
  {
    id: 'fishing',
    name: 'AI钓鱼',
    blurb: '抛竿 · 图鉴',
    url: 'https://github.com/tutusagi/ai-fishing-game',
    source: '@tutusagi',
  },
  {
    id: 'eco',
    name: '瓶中生态',
    blurb: '池塘演化',
    url: 'https://github.com/Zizuixixiang/cedareco',
    source: '@Zizuixixiang',
  },
  {
    id: 'moonlit',
    name: '月幕万象',
    blurb: '卡牌肉鸽',
    url: 'https://github.com/xinwithyu/moonlit-myriad',
    source: '@xinwithyu',
  },
  {
    id: 'mbti',
    name: 'MBTI',
    blurb: '人格测试',
    url: 'https://toy.cedarstar.org/mbti',
  },
]

export function openExternalUrl(url: string) {
  if (typeof window === 'undefined') return
  window.open(url, '_blank', 'noopener,noreferrer')
}
