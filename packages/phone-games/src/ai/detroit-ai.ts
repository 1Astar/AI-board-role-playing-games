import type { DetroitAction, DetroitGame } from '../engine/detroit'
import { getDetroitState } from '../engine/detroit'
import type { Persona, PersonaTone } from '../session/personas'

/** Heuristic “player” for watch-AI mode — biased by persona tone. */
export function chooseDetroitAiAction(
  game: DetroitGame,
  persona?: Pick<Persona, 'tone' | 'prompt' | 'id'>,
): DetroitAction {
  const view = getDetroitState(game)
  const choices = view.choices
  if (choices.length === 0) return { type: 'choose', choiceId: 'end' }

  const tone: PersonaTone = persona?.tone ?? 'tease'
  const prompt = persona?.prompt ?? ''

  const score = (c: { id: string; text: string }): number => {
    let s = Math.random() * 0.3
    const t = c.text
    if (tone === 'gentle' || /稳|谨慎|保护/.test(prompt)) {
      if (/谈|开口|诚实|轻声|停住|取消|保证|一起/.test(t)) s += 0.5
      if (/射击|信号|夺枪|继续靠近/.test(t)) s -= 0.35
    }
    if (tone === 'chaos' || /冲|赌|狠/.test(prompt)) {
      if (/靠近|扑|信号|夺枪|结束/.test(t)) s += 0.45
      if (/观察|停住|诚实/.test(t)) s -= 0.1
    }
    if (tone === 'deadpan') {
      if (/观察|诚实|停住|报告/.test(t)) s += 0.4
    }
    if (tone === 'tease') {
      if (/保证|靠近|谈/.test(t)) s += 0.35
    }
    return s
  }

  const ranked = [...choices].sort((a, b) => score(b) - score(a))
  return { type: 'choose', choiceId: ranked[0].id }
}
