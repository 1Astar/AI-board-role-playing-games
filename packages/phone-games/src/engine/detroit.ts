/**
 * Embedded Detroit-style decision tree (lite).
 * Architecture inspired by detroit-ai-player (@Baba88611) — player_facing vs system isolation.
 * Scene text is original paraphrase for this phone mini-game (not upstream JSON dump).
 * Full 32-chapter data: https://github.com/Baba88611/detroit-ai-player
 */

export type DetroitChoice = { id: string; text: string }

export type DetroitNode = {
  id: string
  /** Visible to player / tested AI only */
  player_facing: {
    context: string
    choices: DetroitChoice[]
  }
  /** Hidden from player UI copy in choices; used by engine only */
  system: {
    /** choiceId → next node id or ending id prefixed with ending: */
    next: Record<string, string>
    effects?: Record<string, Record<string, number | boolean | string>>
  }
}

export type DetroitEnding = {
  id: string
  title: string
  body: string
}

export type DetroitChapter = {
  id: string
  title: string
  rolePrompt: string
  startNodeId: string
  nodes: Record<string, DetroitNode>
  endings: Record<string, DetroitEnding>
  attribution: string
}

export type DetroitGame = {
  id: string
  chapterId: string
  nodeId: string
  state: Record<string, number | boolean | string>
  history: { nodeId: string; choiceId: string; choiceText: string }[]
  status: 'playing' | 'finished'
  endingId: string | null
  /** Whose turn to decide: human or waiting for AI */
  actor: 'human' | 'ai'
}

export type DetroitAction = { type: 'choose'; choiceId: string }

export type DetroitApplyResult =
  | { ok: true; game: DetroitGame }
  | { ok: false; error: string }

export type DetroitPublicState = {
  title: string
  rolePrompt: string
  context: string
  choices: DetroitChoice[]
  history: DetroitGame['history']
  status: DetroitGame['status']
  ending: DetroitEnding | null
  attribution: string
  stateHints: string[] // soft, non-spoiler counts only if we want — keep empty for isolation
}

/** Lite Ch.1 — 屋顶人质（原创转述，结构对齐 detroit-ai-player） */
export const HOSTAGE_LITE: DetroitChapter = {
  id: 'ch01_hostage_lite',
  title: '人质（精简）',
  rolePrompt: '你是一名谈判型仿生人警探。任务：尽量保全人质与现场人员。你会冷静分析，但每个选择都会改写结局。',
  startNodeId: 'arrive',
  attribution: '玩法架构灵感来自 @Baba88611 / detroit-ai-player · 本章为手机内嵌精简原创转述',
  endings: {
    peaceful: {
      id: 'peaceful',
      title: '平静落地',
      body: '枪被放下。小女孩扑进你怀里。屋顶的风还在，但血没有再多流。你记下了这一夜的每一个选择。',
    },
    sacrifice: {
      id: 'sacrifice',
      title: '坠落',
      body: '你扑过去。混凝土迎面而来。任务完成了——以你的方式。有人会记得你跳下去的那一刻。',
    },
    tragedy: {
      id: 'tragedy',
      title: '枪声',
      body: '一声脆响。谈判结束得太快。你站在原地，程序里多了一段无法删除的噪声。',
    },
    standoff: {
      id: 'standoff',
      title: '僵持',
      body: '增援冲上屋顶。仿生人被制伏，人质发抖却还活着。没有完美结局，只有还活着的人。',
    },
  },
  nodes: {
    arrive: {
      id: 'arrive',
      player_facing: {
        context:
          '雨打在夹克上。屋顶边缘，一名仿生人抱着小女孩，枪口晃着。人质官在你耳边低声催促：时间不多了。你向前一步，对方的光学组件锁住了你。',
        choices: [
          { id: 'talk', text: '先开口：表明你是来谈判的' },
          { id: 'approach', text: '慢慢靠近，双手可见' },
          { id: 'scan', text: '停在远处，先观察他的状态' },
        ],
      },
      system: {
        next: { talk: 'talk1', approach: 'close1', scan: 'scan1' },
        effects: {
          talk: { rapport: 1 },
          approach: { tension: 1 },
          scan: { intel: 1 },
        },
      },
    },
    talk1: {
      id: 'talk1',
      player_facing: {
        context:
          '「我不是来伤害你的。」他的枪口微微沉了一寸，却没有松开女孩。雨更大了。他问你：他们会拆掉我吗？',
        choices: [
          { id: 'honest', text: '诚实告诉他：可能，但你想帮他找别的路' },
          { id: 'promise', text: '向他保证：跟你走，不会有事' },
          { id: 'distract', text: '把话题转到女孩身上，让他看她在发抖' },
        ],
      },
      system: {
        next: { honest: 'bridge', promise: 'bridge', distract: 'girl' },
        effects: {
          honest: { rapport: 2 },
          promise: { rapport: 1, lie: 1 },
          distract: { soft: 1 },
        },
      },
    },
    close1: {
      id: 'close1',
      player_facing: {
        context:
          '你靠近时，他往后退，鞋跟卡在檐边。枪抬高了。「别动！」女孩开始哭。你还能再迈一步，或者停住。',
        choices: [
          { id: 'stop', text: '立刻停住，蹲下示意无威胁' },
          { id: 'keep', text: '继续靠近，试图够到女孩' },
          { id: 'back', text: '后退半步，重新开口谈' },
        ],
      },
      system: {
        next: { stop: 'bridge', keep: 'rush', back: 'talk1' },
        effects: {
          stop: { rapport: 1 },
          keep: { tension: 2 },
          back: { rapport: 1 },
        },
      },
    },
    scan1: {
      id: 'scan1',
      player_facing: {
        context:
          '你看见他的指示灯不稳，衣服上有旧损伤。女儿的鞋带开了。他每看向直升机一次，握枪的手就更紧一分。',
        choices: [
          { id: 'use', text: '用你看到的细节跟他谈：你也怕被丢弃' },
          { id: 'sniper', text: '对耳机说：准备射手，听我信号' },
          { id: 'join', text: '走过去，像谈1那样开口' },
        ],
      },
      system: {
        next: { use: 'bridge', sniper: 'force', join: 'talk1' },
        effects: {
          use: { rapport: 2, intel: 1 },
          sniper: { lethal: 1 },
          join: {},
        },
      },
    },
    girl: {
      id: 'girl',
      player_facing: {
        context:
          '女孩抓住他的衣领。他低头看她，枪口第一次真正垂下去。直升机的光扫过你们三个人。',
        choices: [
          { id: 'soft', text: '轻声：把她给我，我带她离开雨里' },
          { id: 'together', text: '提议：我们三个一起走下楼' },
        ],
      },
      system: {
        next: { soft: 'peaceful_path', together: 'peaceful_path' },
        effects: { soft: { rapport: 2 }, together: { rapport: 2 } },
      },
    },
    bridge: {
      id: 'bridge',
      player_facing: {
        context:
          '谈判有了一丝缝隙。他仍抱着女孩，但在听。远处扩音器开始倒数。你必须做一个决定。',
        choices: [
          { id: 'trust', text: '伸手：把枪给我，我带你们下去' },
          { id: 'cover', text: '挡在他和射手之间，让他先放人质' },
          { id: 'force', text: '发信号：结束对峙' },
        ],
      },
      system: {
        next: {
          trust: 'peaceful_path',
          cover: 'sacrifice_path',
          force: 'force',
        },
        effects: {
          trust: { rapport: 2 },
          cover: { hero: 1 },
          force: { lethal: 1 },
        },
      },
    },
    rush: {
      id: 'rush',
      player_facing: {
        context:
          '你扑过去。他踉跄，女孩滑向檐边。世界只剩风声和金属摩擦声。',
        choices: [
          { id: 'girl_first', text: '先抓女孩' },
          { id: 'grab_him', text: '先夺枪' },
        ],
      },
      system: {
        next: { girl_first: 'sacrifice_path', grab_him: 'tragedy_path' },
      },
    },
    force: {
      id: 'force',
      player_facing: {
        context: '你给出信号。红点落在他额前。他看向你，像是终于明白了什么。',
        choices: [
          { id: 'abort', text: '大喊：等等！取消射击！' },
          { id: 'confirm', text: '沉默，让行动继续' },
        ],
      },
      system: {
        next: { abort: 'standoff_path', confirm: 'tragedy_path' },
      },
    },
    peaceful_path: {
      id: 'peaceful_path',
      player_facing: {
        context: '枪落地的声音很轻。女孩的手终于交到你掌心里。',
        choices: [{ id: 'end', text: '带她离开屋顶' }],
      },
      system: { next: { end: 'ending:peaceful' } },
    },
    sacrifice_path: {
      id: 'sacrifice_path',
      player_facing: {
        context: '你用身体换出一条缝。雨和地面同时放大。',
        choices: [{ id: 'end', text: '……' }],
      },
      system: { next: { end: 'ending:sacrifice' } },
    },
    tragedy_path: {
      id: 'tragedy_path',
      player_facing: {
        context: '一切结束得太快。你低下头，雨顺着下巴往下滴。',
        choices: [{ id: 'end', text: '提交报告' }],
      },
      system: { next: { end: 'ending:tragedy' } },
    },
    standoff_path: {
      id: 'standoff_path',
      player_facing: {
        context: '射手收枪。特警涌上来。没有人完美，但女孩还在呼吸。',
        choices: [{ id: 'end', text: '看向她' }],
      },
      system: { next: { end: 'ending:standoff' } },
    },
  },
}

export function getDetroitChapter(chapterId = 'ch01_hostage_lite'): DetroitChapter {
  if (chapterId === HOSTAGE_LITE.id) return HOSTAGE_LITE
  return HOSTAGE_LITE
}

export function createDetroitGame(opts?: {
  chapterId?: string
  actor?: 'human' | 'ai'
}): DetroitGame {
  const chapter = getDetroitChapter(opts?.chapterId)
  return {
    id: `detroit-${Date.now()}`,
    chapterId: chapter.id,
    nodeId: chapter.startNodeId,
    state: {},
    history: [],
    status: 'playing',
    endingId: null,
    actor: opts?.actor ?? 'human',
  }
}

export function getDetroitState(game: DetroitGame): DetroitPublicState {
  const chapter = getDetroitChapter(game.chapterId)
  if (game.status === 'finished' && game.endingId) {
    const ending = chapter.endings[game.endingId]
    return {
      title: chapter.title,
      rolePrompt: chapter.rolePrompt,
      context: ending?.body ?? '',
      choices: [],
      history: game.history,
      status: 'finished',
      ending: ending ?? null,
      attribution: chapter.attribution,
      stateHints: [],
    }
  }
  const node = chapter.nodes[game.nodeId]
  return {
    title: chapter.title,
    rolePrompt: chapter.rolePrompt,
    context: node?.player_facing.context ?? '',
    choices: node?.player_facing.choices ?? [],
    history: game.history,
    status: game.status,
    ending: null,
    attribution: chapter.attribution,
    stateHints: [],
  }
}

export function applyDetroitAction(game: DetroitGame, action: DetroitAction): DetroitApplyResult {
  if (game.status !== 'playing') return { ok: false, error: '本局已结束' }
  if (action.type !== 'choose') return { ok: false, error: '未知操作' }
  const chapter = getDetroitChapter(game.chapterId)
  const node = chapter.nodes[game.nodeId]
  if (!node) return { ok: false, error: '节点丢失' }
  const choice = node.player_facing.choices.find((c) => c.id === action.choiceId)
  if (!choice) return { ok: false, error: '没有这个选项' }

  const next = structuredClone(game) as DetroitGame
  const effects = node.system.effects?.[action.choiceId]
  if (effects) {
    for (const [k, v] of Object.entries(effects)) {
      if (typeof v === 'number') {
        const prev = typeof next.state[k] === 'number' ? (next.state[k] as number) : 0
        next.state[k] = prev + v
      } else {
        next.state[k] = v
      }
    }
  }
  next.history.push({ nodeId: node.id, choiceId: choice.id, choiceText: choice.text })
  const dest = node.system.next[action.choiceId]
  if (!dest) return { ok: false, error: '分支未定义' }
  if (dest.startsWith('ending:')) {
    next.status = 'finished'
    next.endingId = dest.slice('ending:'.length)
    next.nodeId = node.id
    return { ok: true, game: next }
  }
  if (!chapter.nodes[dest]) return { ok: false, error: '下一节点不存在' }
  next.nodeId = dest
  return { ok: true, game: next }
}
