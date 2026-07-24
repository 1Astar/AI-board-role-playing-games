import { describe, expect, it } from 'vitest'
import { createGame, applyAction, isValidGroup, type Tile } from '../src/engine/rummikub'
import { chooseAiAction } from '../src/ai/rule-ai'

function num(id: string, color: Tile['kind'] extends never ? never : 'red' | 'blue' | 'yellow' | 'black', value: number): Tile {
  return { id, kind: 'number', color, value }
}

describe('rule-ai', () => {
  it('draws when no initial meld is possible', () => {
    const game = createGame({ seatCount: 2, seed: 'ai-draw' })
    // Replace hand with tiles that cannot form 30 pts easily - sparse high cards same color gaps
    game.seats[0].hand = [
      num('a', 'red', 1),
      num('b', 'blue', 3),
      num('c', 'yellow', 5),
      num('d', 'black', 7),
      num('e', 'red', 9),
      num('f', 'blue', 11),
      num('g', 'yellow', 13),
      num('h', 'black', 2),
      num('i', 'red', 4),
      num('j', 'blue', 6),
      num('k', 'yellow', 8),
      num('l', 'black', 10),
      num('m', 'red', 12),
      num('n', 'blue', 1),
    ]
    const action = chooseAiAction(game, game.seats[0].id)
    expect(action.type).toBe('draw')
  })

  it('melds a ready initial set of 30+', () => {
    const game = createGame({ seatCount: 2, seed: 'ai-meld' })
    const set = [
      num('r13', 'red', 13),
      num('b13', 'blue', 13),
      num('y13', 'yellow', 13),
    ]
    expect(isValidGroup(set)).toBe(true)
    game.seats[0].hand = [
      ...set,
      num('a', 'black', 1),
      num('b', 'black', 3),
      num('c', 'black', 5),
      num('d', 'red', 2),
      num('e', 'blue', 4),
      num('f', 'yellow', 6),
      num('g', 'black', 8),
      num('h', 'red', 10),
      num('i', 'blue', 11),
      num('j', 'yellow', 12),
      num('k', 'black', 7),
    ]
    const action = chooseAiAction(game, game.seats[0].id)
    expect(action.type).toBe('meld')
    if (action.type === 'meld') {
      const result = applyAction(game, game.seats[0].id, action)
      expect(result.ok).toBe(true)
    }
  })
})
