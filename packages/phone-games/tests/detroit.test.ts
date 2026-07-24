import { describe, expect, it } from 'vitest'
import {
  applyDetroitAction,
  createDetroitGame,
  getDetroitState,
} from '../src/engine/detroit'
import { playDetroitHuman, startDetroitSession } from '../src/session/detroit-session'
import { DEFAULT_PERSONAS } from '../src/session/personas'

describe('detroit lite chapter', () => {
  it('starts on arrive with choices', () => {
    const g = createDetroitGame()
    const v = getDetroitState(g)
    expect(v.title).toContain('人质')
    expect(v.choices.length).toBeGreaterThanOrEqual(2)
    expect(v.attribution).toContain('@Baba88611')
  })

  it('reaches an ending along talk path', () => {
    let g = createDetroitGame()
    const path = ['talk', 'honest', 'trust', 'end']
    for (const choiceId of path) {
      const r = applyDetroitAction(g, { type: 'choose', choiceId })
      expect(r.ok).toBe(true)
      if (!r.ok) return
      g = r.game
    }
    expect(g.status).toBe('finished')
    expect(g.endingId).toBe('peaceful')
  })

  it('rejects unknown choice', () => {
    const g = createDetroitGame()
    const r = applyDetroitAction(g, { type: 'choose', choiceId: 'nope' })
    expect(r.ok).toBe(false)
  })
})

describe('detroit session', () => {
  it('starts with rules opener', () => {
    const s = startDetroitSession({
      personas: DEFAULT_PERSONAS,
      control: 'human',
      seed: 'det-sess',
    })
    expect(s.playLog.some((e) => e.text.includes('已交代规则'))).toBe(true)
  })

  it('human can choose', async () => {
    const s = startDetroitSession({ personas: DEFAULT_PERSONAS, control: 'human', seed: 'det-h' })
    const first = getDetroitState(s.game).choices[0]
    const r = await playDetroitHuman(s, { type: 'choose', choiceId: first.id })
    expect(r.error).toBeUndefined()
    expect(r.session.game.history.length).toBe(1)
  })
})
