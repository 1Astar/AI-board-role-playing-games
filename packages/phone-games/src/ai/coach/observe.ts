import type { StylePatch } from './types'

export function observeRadishHuman(
  action: { type: string; use?: boolean; index?: number },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'draw') return { risk: 0.7, note: '选择摸牌' }
  if (action.type === 'play') return { aggression: 0.55 }
  if (action.type === 'veto') return { vetoRate: action.use ? 1 : 0 }
  if (action.type === 'insert' && action.index != null)
    return { risk: action.index <= 1 ? 0.8 : 0.3, note: `塞粑粑@${action.index}` }
  return null
}

export function observeKittenHuman(
  action: { type: string; index?: number },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'draw') return { risk: 0.65, note: '选择摸牌' }
  if (action.type === 'play') return { aggression: 0.5 }
  if (action.type === 'insert' && action.index != null)
    return { risk: action.index <= 1 ? 0.85 : 0.35, note: `塞猫@${action.index}` }
  return null
}

export function observeUnoHuman(
  action: { type: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'draw') return { handGreed: 0.6, note: '摸牌' }
  if (action.type === 'play') return { aggression: 0.5 }
  if (action.type === 'chooseColor') return { risk: 0.45 }
  return null
}

export function observeFlip7Human(
  action: { type: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'hit') return { risk: 0.75, note: '继续翻牌' }
  if (action.type === 'stay') return { risk: 0.25 }
  if (action.type === 'pickTarget') return { aggression: 0.6 }
  return null
}

export function observeSplendorHuman(
  action: { type: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'take3' || action.type === 'take2') return { risk: 0.55 }
  if (action.type === 'buy') return { aggression: 0.5 }
  if (action.type === 'reserve' || action.type === 'reserveTop') return { handGreed: 0.65 }
  if (action.type === 'discard') return { handGreed: 0.4 }
  return null
}

export function observeMonopolyHuman(
  action: { type: string; choice?: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'roll') return { risk: 0.5 }
  if (action.type === 'playCard') return { aggression: 0.6 }
  if (action.type === 'resolve' && action.choice === 'pay') return { risk: 0.35 }
  if (action.type === 'resolve' && action.choice === 'serve') return { aggression: 0.55 }
  if (action.type === 'stop404') return { risk: 0.1, note: '喊停' }
  return null
}

export function observeHotelHuman(
  action: { type: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'takeGuest') return { aggression: 0.45 }
  if (action.type === 'pickDie') return { risk: 0.55 }
  if (action.type === 'serve') return { aggression: 0.5 }
  if (action.type === 'hireStaff') return { handGreed: 0.5 }
  if (action.type === 'claimPolitics') return { risk: 0.6 }
  if (action.type === 'pass') return { risk: 0.3 }
  return null
}

export function observeRummikubHuman(
  action: { type: string },
  _ctx?: { handCount?: number },
): StylePatch | null {
  if (action.type === 'draw') return { handGreed: 0.55, note: '摸牌结束' }
  if (action.type === 'meld') return { aggression: 0.5 }
  if (action.type === 'append') return { aggression: 0.45 }
  if (action.type === 'endTurn') return { risk: 0.4 }
  return null
}

export function observeCarcassonneHuman(
  action: { type: string },
): StylePatch | null {
  if (action.type === 'place') return { aggression: 0.55, note: '铺砖' }
  if (action.type === 'skipMeeple') return { risk: 0.35 }
  return null
}

export function observeMachiHuman(action: { type: string }): StylePatch | null {
  if (action.type === 'roll') return { risk: 0.5 }
  if (action.type === 'buy') return { aggression: 0.55 }
  if (action.type === 'pass') return { risk: 0.3 }
  return null
}

export function observeWondersDuelHuman(action: { type: string }): StylePatch | null {
  if (action.type === 'take') return { aggression: 0.5 }
  if (action.type === 'discard') return { risk: 0.45 }
  if (action.type === 'wonder') return { aggression: 0.6 }
  return null
}

export function observeBurgundyHuman(action: { type: string }): StylePatch | null {
  if (action.type === 'takeTile') return { aggression: 0.5 }
  if (action.type === 'placeTile') return { aggression: 0.55 }
  if (action.type === 'roll') return { risk: 0.4 }
  return null
}

export function observeDetroitHuman(action: { type: string; choiceId?: string }): StylePatch | null {
  if (action.type === 'choose') {
    const id = action.choiceId ?? ''
    if (/force|rush|grab|confirm|sniper|keep/.test(id)) return { aggression: 0.7, risk: 0.75, note: '强硬路线' }
    if (/talk|honest|soft|trust|abort|stop|scan/.test(id)) return { aggression: 0.3, risk: 0.35, note: '谈判路线' }
    return { aggression: 0.5 }
  }
  return null
}
