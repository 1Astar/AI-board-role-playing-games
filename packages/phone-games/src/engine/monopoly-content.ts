/** Task / truth pools — 清版（全年龄向整蛊）+ 涩涩成人向（18+，写进包内）。 */

export type MonopolyMode = 'normal' | 'spicy'
export type Flavor = 'light' | 'medium' | 'heavy'

export type TaskDef = {
  id: string
  intensity: 1 | 2 | 3 | 4 | 5 | 6
  text: string
  coins: number
}

export type TruthDef = {
  id: string
  intensity: 1 | 2 | 3 | 4 | 5 | 6
  text: string
  coins: number
}

/** 清版：不含成人描写。 */
export const NORMAL_TASKS: TaskDef[] = [
  { id: 'n1', intensity: 1, text: '用一句土味情话夸对面三秒。', coins: 1 },
  { id: 'n2', intensity: 1, text: '学一种动物叫，对面要猜对才算完成。', coins: 1 },
  { id: 'n3', intensity: 1, text: '用手指比一个对方必须学的表情。', coins: 1 },
  { id: 'n4', intensity: 2, text: '讲一个今天最离谱的小事。', coins: 2 },
  { id: 'n5', intensity: 2, text: '用对方的口吻复述一句刚才的话。', coins: 2 },
  { id: 'n6', intensity: 2, text: '即兴编一句「本局宣传口号」。', coins: 2 },
  { id: 'n7', intensity: 2, text: '单脚站立数到十，晃了重来。', coins: 2 },
  { id: 'n8', intensity: 3, text: '猜对方左手还是右手先动。', coins: 2 },
  { id: 'n9', intensity: 3, text: '报出对面人设最像的三个关键词。', coins: 3 },
  { id: 'n10', intensity: 3, text: '闭眼数到 8，中途不能笑。', coins: 2 },
  { id: 'n11', intensity: 3, text: '用三种颜色形容本局气氛。', coins: 2 },
  { id: 'n12', intensity: 4, text: '承认本局目前最想抢的一张功能卡。', coins: 3 },
  { id: 'n13', intensity: 4, text: '给对面起一个本局专属外号并解释。', coins: 3 },
  { id: 'n14', intensity: 4, text: '用十个字以内总结对方这局人设。', coins: 3 },
  { id: 'n15', intensity: 5, text: '下一回合只能用「……吧」结尾说话。', coins: 3 },
  { id: 'n16', intensity: 5, text: '公开一个「本局策略秘密」——真的假的都行。', coins: 3 },
  { id: 'n17', intensity: 5, text: '表演一段三秒无声电影（对方猜标题）。', coins: 3 },
]

export const NORMAL_TRUTHS: TruthDef[] = [
  { id: 'nt1', intensity: 1, text: '最近一次熬夜是因为什么？', coins: 1 },
  { id: 'nt2', intensity: 1, text: '今天最想吃什么？', coins: 1 },
  { id: 'nt3', intensity: 2, text: '如果能立刻传送，你想去哪？', coins: 2 },
  { id: 'nt4', intensity: 2, text: '对面身上你最想偷学的一个习惯是什么？', coins: 2 },
  { id: 'nt5', intensity: 3, text: '本局到现在你最慌的一次是哪步？', coins: 2 },
  { id: 'nt6', intensity: 3, text: '说一个从没跟对面提过的小癖好（非成人向）。', coins: 2 },
  { id: 'nt7', intensity: 3, text: '最想删掉手机里的哪一类通知？', coins: 2 },
  { id: 'nt8', intensity: 4, text: '如果输了，你最怕对面提什么惩罚？', coins: 3 },
  { id: 'nt9', intensity: 4, text: '用一句话评价自己这局的运气。', coins: 2 },
]

/**
 * 涩涩成人向任务库（明确 18+）。
 * 荷官只发任务与记账；怎么做由双方自愿执行。可喊 404 全停。
 */
export const SPICY_TASKS: TaskDef[] = [
  // 1 轻挑逗
  { id: 's01', intensity: 1, text: '盯着对方眼睛，用气声说一句你现在想做的事（停在口头）。', coins: 1 },
  { id: 's02', intensity: 1, text: '隔着衣服在对方腰侧停留五秒，再把手拿开。', coins: 1 },
  { id: 's03', intensity: 1, text: '在对方耳边说一个称呼（主人/宝宝/名字任选），重复两遍。', coins: 1 },
  { id: 's04', intensity: 1, text: '让对方张开嘴，你用指尖点一下下唇。', coins: 1 },
  { id: 's05', intensity: 1, text: '隔空比划对方身体你最想摸的三处，并说出来。', coins: 1 },
  // 2 爱抚
  { id: 's06', intensity: 2, text: '亲对方脖子或锁骨一下，停住等对方呼吸。', coins: 2 },
  { id: 's07', intensity: 2, text: '让对方坐你腿上（或反向）十秒，不许逃。', coins: 2 },
  { id: 's08', intensity: 2, text: '用手指沿着对方唇边慢慢划一圈。', coins: 2 },
  { id: 's09', intensity: 2, text: '从背后环住对方，下巴搁在肩上，说一句骚话。', coins: 2 },
  { id: 's10', intensity: 2, text: '吻对方三十秒，节奏由行动方控制。', coins: 2 },
  { id: 's11', intensity: 2, text: '隔着衣服揉对方臀侧或大腿内侧，数到八。', coins: 2 },
  { id: 's12', intensity: 2, text: '让对方脱掉一件外衣（外套/鞋袜也可），叠好放旁边。', coins: 2 },
  // 3 明确碰触
  { id: 's13', intensity: 3, text: '隔着衣物揉对方胸口或乳尖周围，数到十。', coins: 3 },
  { id: 's14', intensity: 3, text: '让对方贴着你耳边说一句脏话或骚话，要具体。', coins: 2 },
  { id: 's15', intensity: 3, text: '解开对方一件衣物的扣子/拉链，再停手。', coins: 3 },
  { id: 's16', intensity: 3, text: '用手掌覆住对方性器外侧（隔衣），缓慢按压八下。', coins: 3 },
  { id: 's17', intensity: 3, text: '让对方趴着或跪姿，你从背后咬一口肩或后颈。', coins: 3 },
  { id: 's18', intensity: 3, text: '用舌头舔对方锁骨到胸口的中线，停在衣物边缘。', coins: 3 },
  { id: 's19', intensity: 3, text: '命令对方自己隔着内裤碰自己二十秒，你看着。', coins: 3 },
  // 4 口手 / 边缘
  { id: 's20', intensity: 4, text: '隔着内裤用手掌覆住对方敏感处，按压十下后停。', coins: 3 },
  { id: 's21', intensity: 4, text: '口或手挑逗对方性器到明显反应，不进入，然后停。', coins: 3 },
  { id: 's22', intensity: 4, text: '脱掉对方下装一件，用嘴唇贴上内侧大腿。', coins: 3 },
  { id: 's23', intensity: 4, text: '让对方跪着，用手指或舌头服务你三十秒（可互选方向）。', coins: 4 },
  { id: 's24', intensity: 4, text: '用润滑或唾液弄湿手指，在入口外侧打圈，不插入。', coins: 3 },
  { id: 's25', intensity: 4, text: '把对方按在墙上或床边，用性器隔着布料顶蹭二十下。', coins: 4 },
  { id: 's26', intensity: 4, text: '蒙上对方眼睛（手或布），爱抚其胸口与下身各十五秒。', coins: 3 },
  { id: 's27', intensity: 4, text: '让对方说「求你继续」三遍，你才继续下一步爱抚。', coins: 3 },
  // 5 插入向
  { id: 's28', intensity: 5, text: '手指/玩具/身体进入对方（或被进入），缓慢抽送十下后停下。', coins: 4 },
  { id: 's29', intensity: 5, text: '骑乘或被骑乘半分钟，节奏由行动方决定。', coins: 4 },
  { id: 's30', intensity: 5, text: '后入姿势进入，抽送十五下；中途让对方报数。', coins: 4 },
  { id: 's31', intensity: 5, text: '口交或舔阴到对方腿软为止，然后换你被服务同等时间。', coins: 4 },
  { id: 's32', intensity: 5, text: '插入后保持不动二十秒，只允许亲吻与说话。', coins: 4 },
  { id: 's33', intensity: 5, text: '用安全套/玩具完成一轮完整抽插，直到一方说「换」。', coins: 4 },
  // 6 失控层
  { id: 's34', intensity: 6, text: '把对方带到边缘（快高潮）再故意停，逼对方求一次。', coins: 5 },
  { id: 's35', intensity: 6, text: '连续刺激直到对方出声求饶或高潮一次（守红线）。', coins: 5 },
  { id: 's36', intensity: 6, text: '在对方高潮后继续轻刺激十五秒（可停；不适即 404）。', coins: 5 },
  { id: 's37', intensity: 6, text: '强制节奏：行动方数拍，对方必须跟着扭/迎合二十拍。', coins: 5 },
  { id: 's38', intensity: 6, text: '同时刺激两处（如口+手，或胸+下身）直到对方求停或高潮。', coins: 5 },
]

export const SPICY_TRUTHS: TruthDef[] = [
  { id: 'st01', intensity: 1, text: '用一个词形容你现在有多想对方。', coins: 1 },
  { id: 'st02', intensity: 2, text: '现在身体哪一处最想被碰？说具体。', coins: 2 },
  { id: 'st03', intensity: 2, text: '最想被对方用哪种语气命令你？', coins: 2 },
  { id: 'st04', intensity: 2, text: '今晚你更想当主动还是被摆布？为什么？', coins: 2 },
  { id: 'st05', intensity: 3, text: '说一个从没告诉对方的性幻想开头。', coins: 2 },
  { id: 'st06', intensity: 3, text: '上次偷偷想着对方时，你脑子里停在哪一步？', coins: 3 },
  { id: 'st07', intensity: 3, text: '你最受不了对方对你说哪句骚话？', coins: 2 },
  { id: 'st08', intensity: 4, text: '最不敢让对方知道的一个 kink 是什么？', coins: 3 },
  { id: 'st09', intensity: 4, text: '描述对方身体你最痴迷的部位，以及为什么。', coins: 3 },
  { id: 'st10', intensity: 4, text: '如果可以拍一段私密短视频，你想拍什么姿势？', coins: 3 },
  { id: 'st11', intensity: 5, text: '高潮时你脑子里通常在想什么？', coins: 3 },
  { id: 'st12', intensity: 5, text: '如果今晚只能再做一个动作，你点哪一个？', coins: 3 },
  { id: 'st13', intensity: 5, text: '坦白：有没有在公共场合因想对方而湿/硬过？', coins: 3 },
  { id: 'st14', intensity: 6, text: '说一句你愿意被写进「终极指令」的话（仍可 404）。', coins: 4 },
]

const FLAVOR_RANGE: Record<Flavor, [number, number]> = {
  light: [1, 3],
  medium: [2, 5],
  heavy: [3, 6],
}

export function flavorNote(mode: MonopolyMode, flavor: Flavor): string {
  if (mode === 'normal') {
    return '清版大富翁：轻松整蛊与真心话，不含成人任务。'
  }
  const [lo, hi] = FLAVOR_RANGE[flavor]
  const map: Record<Flavor, string> = {
    light: '轻档：调情/爱抚级，不含口交与插入。',
    medium: '中档：可到口手与插入，后半场更烈。',
    heavy: '重档：高段任务为主，可能到失控层。',
  }
  return `【成人向 18+】涩涩大富翁 · ${map[flavor]}强度约 ${lo}–${hi}。任务写在包内；怎么做由双方自愿。喊「404」立刻停。`
}

export function packStats(mode: MonopolyMode): { tasks: number; truths: number } {
  if (mode === 'spicy') return { tasks: SPICY_TASKS.length, truths: SPICY_TRUTHS.length }
  return { tasks: NORMAL_TASKS.length, truths: NORMAL_TRUTHS.length }
}

export function pickTask(
  mode: MonopolyMode,
  flavor: Flavor,
  rand: () => number,
  usedIds: Set<string>,
): TaskDef {
  const pool = mode === 'spicy' ? SPICY_TASKS : NORMAL_TASKS
  const [lo, hi] = mode === 'spicy' ? FLAVOR_RANGE[flavor] : ([1, 5] as const)
  const filtered = pool.filter((t) => t.intensity >= lo && t.intensity <= hi)
  const fresh = filtered.filter((t) => !usedIds.has(t.id))
  const bag = fresh.length > 0 ? fresh : filtered
  return bag[Math.floor(rand() * bag.length)] ?? pool[0]
}

export function pickTruth(
  mode: MonopolyMode,
  flavor: Flavor,
  rand: () => number,
  usedIds: Set<string>,
): TruthDef {
  const pool = mode === 'spicy' ? SPICY_TRUTHS : NORMAL_TRUTHS
  const [lo, hi] = mode === 'spicy' ? FLAVOR_RANGE[flavor] : ([1, 4] as const)
  const filtered = pool.filter((t) => t.intensity >= lo && t.intensity <= hi)
  const fresh = filtered.filter((t) => !usedIds.has(t.id))
  const bag = fresh.length > 0 ? fresh : filtered
  return bag[Math.floor(rand() * bag.length)] ?? pool[0]
}

export const CARD_DEFS = [
  { id: 'push', name: '回退', desc: '对手后退 3 格', effect: 'push_back' as const },
  { id: 'jail', name: '入狱', desc: '送对手进监狱', effect: 'send_jail' as const },
  { id: 'free', name: '出狱', desc: '出狱或攒着免疫下次入狱', effect: 'jail_free' as const },
  { id: 'double', name: '加速', desc: '下一轮再掷一次', effect: 'double_roll' as const },
  { id: 'steal', name: '抢劫', desc: '偷对手 3 币', effect: 'steal' as const },
  { id: 'gamble', name: '赌一把', desc: '50% 赢/输 3 币', effect: 'gamble' as const },
  { id: 'rent', name: '收租', desc: '按你的地盘数收租', effect: 'collect_rent' as const },
  { id: 'extort', name: '敲诈', desc: '逼对手交 2 币', effect: 'extort' as const },
]

export type CardEffect = (typeof CARD_DEFS)[number]['effect']
