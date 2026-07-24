import { grantTutorialBonus } from '../persist/points'
import type { RuleStep } from './RulesIntro'
import { RummikubGroupExamples, UnoRuleExamples } from './RuleExamples'

export const UNO_RULES_KEY = 'phone-games:uno:rules-v1'

export function hasFinishedUnoRules(storage: Storage = globalThis.localStorage): boolean {
  try {
    return storage.getItem(UNO_RULES_KEY) === '1'
  } catch {
    return false
  }
}

export function markUnoRulesDone(storage: Storage = globalThis.localStorage) {
  try {
    storage.setItem(UNO_RULES_KEY, '1')
  } catch {
    /* ignore */
  }
  grantTutorialBonus()
}

export const UNO_RULE_STEPS: RuleStep[] = [
  {
    title: '目标',
    body: '最快把手牌打光的人获胜。轮到你时，打出一张与桌面「同色或同数」的牌；打不出就摸一张。',
  },
  {
    title: '怎么出牌',
    body: '看弃牌堆顶牌：颜色相同，或点数相同，都可以出。下面是例子：',
    example: <UnoRuleExamples />,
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

/** Shared rummikub rule copy with visuals (for lobby / docs) */
export const RUMMIKUB_RULE_STEPS: RuleStep[] = [
  {
    title: '目标',
    body: '把手里的牌全部下完就赢。桌面上的牌要组成合法「组」。',
  },
  {
    title: '两种合法组',
    body: '凑成下面任一种组就能下桌。王牌可当任意牌。',
    example: <RummikubGroupExamples />,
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
