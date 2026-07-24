import type { CoachGameId } from './types'

export type CoachRuleStep = { title: string; body: string }

/** Plain-text UNO steps — copy from `gameRules.tsx`, without JSX examples. */
const UNO_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '最快把手牌打光的人获胜。轮到你时，打出一张与桌面「同色或同数」的牌；打不出就摸一张。',
  },
  {
    title: '怎么出牌',
    body: '看弃牌堆顶牌：颜色相同，或点数相同，都可以出。桌上是黄 5 时可出黄任意，或任意色 5。',
  },
  {
    title: '功能牌',
    body: '禁（Skip）跳过下家；转（Reverse）换出牌方向；+2 下家摸两张（可叠）。万能牌变色；+4 变色并让下家摸四。',
  },
  {
    title: '回合与喊 UNO',
    body: '出完只剩 1 张时记得喊 UNO（本版自动提示）。对手回合时只能等。玩完可回大厅再开一局。',
  },
]

/** Plain-text rummikub steps — copy from `gameRules.tsx`, examples as text. */
const RUMMIKUB_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '把手里的牌全部下完就赢。桌面上的牌要组成合法「组」。',
  },
  {
    title: '两种合法组',
    body: '凑成下面任一种组就能下桌。王牌可当任意牌。同色连续至少 3 张（如红 5-6-7），或同数不同色至少 3 张（如 7 红蓝黑）。',
  },
  {
    title: '初次下场',
    body: '你第一次往桌上下牌，这些组加起来至少要 30 分（数字即点数，王牌 30）。之后就可以更自由地追加或继续下组。',
  },
  {
    title: '回合怎么走',
    body: '轮到你：点选手牌凑成组 →「下桌」；或把牌「追加」到已有组。本回合如果下过牌，点「结束回合」；如果什么都没下，只能「摸牌结束」。',
  },
]

const KITTEN_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '摸到爆炸猫又没有拆弹，就出局；最后活口获胜。',
  },
  {
    title: '回合',
    body: '轮到你：打出一张功能牌，或摸一张牌。摸牌后若摸到爆炸猫，必须立刻用拆弹牌化解，否则出局。',
  },
  {
    title: '功能牌',
    body: '跳过、攻击（下家多摸）、洗牌、预知未来（偷看牌顶）等。摸到爆炸猫后需把猫塞回牌堆任意位置再继续。',
  },
]

const RADISH_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '别踩粑粑。最后活口赢。',
  },
  {
    title: '扫除与粑粑',
    body: '摸到粑粑就出局；打出扫除可以把粑粑塞回牌堆坑别人。',
  },
  {
    title: '互动与否决',
    body: '指使、索要、交换可被对方否决。还有跳过、转向、洗牌、看穿、占卜等辅助牌。',
  },
  {
    title: '回合',
    body: '轮到你：打一张牌或摸一张。被指使时要替对方出牌；被索要时要交牌；交换时双方各选一张互换。',
  },
]

const SPLENDOR_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '一起攒宝石、抢贵族。先到 15 声望的人胜出。',
  },
  {
    title: '拿宝石',
    body: '可拿 3 种不同色各 1 颗，或同色 2 颗（需银行剩余 ≥4）。拿完后若超过 10 颗须弃至 10。',
  },
  {
    title: '买牌与保留',
    body: '用宝石（含已购牌的永久折扣）买发展卡得分；可保留一张牌并拿 1 金。买牌后若满足贵族条件自动来访加分。',
  },
  {
    title: '回合',
    body: '每回合四选一：拿 3 色、拿 2 同色、买牌、或保留。金币可替代任意一种宝石。',
  },
]

const MONOPOLY_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '清版：双人环板对局，终局比金币多者胜。',
  },
  {
    title: '掷骰与移动',
    body: '每人 12 次掷骰，沿环板前进。落点触发整蛊任务、真心话或收租等事件。',
  },
  {
    title: '占格与收租',
    body: '可占格向对手收租；完成任务或真心话可得金币。不含成人向内容，适合全年龄整蛊。',
  },
]

const MONOPOLY_SPICY_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '【成人向 18+】双人环板 · 每人 12 次掷骰 · 终局比币。可喊 404 全停。',
  },
  {
    title: '掷骰与移动',
    body: '沿环板前进，落点触发成人任务、真心话或收租。任务写在包内，双方自愿执行。',
  },
  {
    title: '强度与停止',
    body: '可选轻/中/重强度。任意时刻喊 404 可立即停止本局所有任务。',
  },
]

const FLIP7_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '敢翻就翻，重复数字就爆。凑齐 7 张不同数字拿奖励，先到 200 分获胜。',
  },
  {
    title: '翻牌与爆牌',
    body: '每轮可选继续翻（hit）或收手（stay）。翻出与已有数字重复则爆牌，本轮 0 分。',
  },
  {
    title: 'Flip 7 奖励',
    body: '同一轮凑齐 7 张不同数字可拿额外 15 分奖励，并强制收手。',
  },
  {
    title: '行动牌',
    body: '再翻三、冻结、第二次机会等行动牌可指定目标玩家。收手后按数字与修正牌计本轮得分。',
  },
]

const HOTEL_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '7 回合掷骰经营大饭店。强化骰子、摆餐安顿、雇员工、冲政治与皇帝检阅。分高者胜。',
  },
  {
    title: '回合结构',
    body: '每回合掷骰分配行动：强化骰面、备餐、招待客人、扩建房间、雇员工等。资源含蛋糕、咖啡、葡萄酒、卷饼。',
  },
  {
    title: '客人与房间',
    body: '按客人需求备餐并安排对应颜色房间。绿色客人可入住任意颜色房间。',
  },
  {
    title: '政治与皇帝',
    body: '完成政治目标或皇帝检阅任务可额外得分；未完成可能扣分或弃客人。员工卡每回合限用一次。',
  },
]

const JOKER_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '小丑牌跑关：选 1～5 张凑牌型，用「筹码 × 倍率」冲过每关盲注目标。连过三盲即通关。',
  },
  {
    title: '出牌与弃牌',
    body: '每盲有有限出牌次数与弃牌次数。点选手牌预览得分，确认出牌把分数累进本盲；弃牌可换手牌。',
  },
  {
    title: '过盲与商店',
    body: '本盲累计分达到目标即过关，进入商店：买/卖/刷新小丑（最多 5 枚）。钱不够就刷新或直接离开进下一盲。',
  },
  {
    title: '失败与通关',
    body: '出牌次数用尽仍未达目标则失败。三盲都过后通关。小丑会改写筹码/倍率/特殊效果，优先搭配你的牌型。',
  },
]

const CARCASSONNE_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '铺地图、抢地盘：用地块拼城与路，派人占点，分高者胜。',
  },
  {
    title: '铺砖',
    body: '每回合拿一张砖，旋转后贴到已有地图边上，城对城、路对路要接得上。',
  },
  {
    title: '随从',
    body: '铺完可选择放一枚随从到城、路或修道院上（有库存才行）。结构完成就立刻计分。',
  },
  {
    title: '终局',
    body: '砖用完后结算未完成结构（半分）。多人人设都能一起玩。',
  },
]

const MACHI_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '经营咱们自己的小城市：先建成四座地标的人获胜。',
  },
  {
    title: '掷骰赚钱',
    body: '回合开始掷骰。蓝色建筑大家一起收，绿色只给掷骰者，红色向掷骰者收钱。',
  },
  {
    title: '建设',
    body: '有钱可买市场里的产业或地标。火车站让你可掷两颗骰。',
  },
  {
    title: '地标',
    body: '火车站、购物商场、广播电视塔、游乐园四座齐了就赢。',
  },
]

const WONDERS_DUEL_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '咱俩各建一个小文明。军事碾压、科技冲刺或时代结束比分，三种方式都能赢。',
  },
  {
    title: '拿牌',
    body: '共享牌阵里拿一张：付资源/钱建造，或弃牌换钱，或用来修奇迹。',
  },
  {
    title: '军事与科技',
    body: '军事推进到头直接赢；凑齐科技条件也可直接胜。',
  },
  {
    title: '比分',
    body: '三个时代打完仍未分胜负，就比总分。',
  },
]

const BURGUNDY_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '用骰子从中央拿地块，填满自己的勃艮第领地，分高者胜。',
  },
  {
    title: '骰子',
    body: '每回合两颗骰。用点数去中央拿对应点数的地块，或把库存地块放到自己版图同色格。',
  },
  {
    title: '版图',
    body: '地块必须与已放置区域相邻（从起始城堡长出去）。不同颜色地块给不同分数与奖励。',
  },
  {
    title: '回合',
    body: '共 6 个阶段；阶段结束补充中央地块。全部结束后比分。',
  },
]

const DETROIT_STEPS: CoachRuleStep[] = [
  {
    title: '目标',
    body: '在叙事分支里做选择。内嵌精简「人质」章；可自己点，也可让人设代打。',
  },
  {
    title: '信息隔离',
    body: '你只看到场景与选项，看不到隐藏数值——和 detroit-ai-player 一样的双层设计。',
  },
  {
    title: '结局',
    body: '不同选择通向不同结局。完整 32 章请到 GitHub @Baba88611 仓库跑。',
  },
  {
    title: '来源',
    body: '架构灵感 @Baba88611 / 吟游可乐；本章为手机内嵌原创转述。',
  },
]

const RULES: Record<CoachGameId, CoachRuleStep[]> = {
  uno: UNO_STEPS,
  rummikub: RUMMIKUB_STEPS,
  joker: JOKER_STEPS,
  kitten: KITTEN_STEPS,
  radish: RADISH_STEPS,
  splendor: SPLENDOR_STEPS,
  monopoly: MONOPOLY_STEPS,
  monopolySpicy: MONOPOLY_SPICY_STEPS,
  flip7: FLIP7_STEPS,
  hotel: HOTEL_STEPS,
  carcassonne: CARCASSONNE_STEPS,
  machi: MACHI_STEPS,
  wondersDuel: WONDERS_DUEL_STEPS,
  burgundy: BURGUNDY_STEPS,
  detroit: DETROIT_STEPS,
}

function firstSentence(text: string): string {
  const end = text.search(/[。；!?]/)
  if (end === -1) return text.trim()
  return text.slice(0, end + 1).trim()
}

const FALLBACK_STEPS: CoachRuleStep[] = [
  { title: '目标', body: '按大厅说明开打；有疑问可先看牌桌提示。' },
  { title: '回合', body: '轮到你时按界面按钮行动；非法操作会被引擎拒绝。' },
  { title: '结束', body: '终局后看积分结算，可回大厅再开一局。' },
]

export function getRuleSteps(gameId: CoachGameId | string): CoachRuleStep[] {
  const steps = RULES[gameId as CoachGameId]
  return steps?.length ? steps : FALLBACK_STEPS
}

export function getRulesBrief(gameId: CoachGameId | string): string {
  return getRuleSteps(gameId)
    .map((step) => firstSentence(step.body))
    .join(' ')
}
