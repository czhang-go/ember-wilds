import type { Player } from './ecs'
import { price } from './economy'
import { heroes, swordName } from './heroes'
import { power } from './combat'

export const forge = {
  spear: { name: '穿云枪', cost: price(12, 16, 12), tip: '刺穿一列敌人，射程 15 米' },
  axe: { name: '裂地斧', cost: price(10, 26, 20, 1), tip: '大范围横扫，伤害高，挥动慢' },
  triple: { name: '三连弩', cost: price(18, 24, 28, 2), tip: '同时攻击至多三个目标，装填较慢' },
} as const
export type Forged = keyof typeof forge
export type Weapon = 'blade' | 'shot' | Forged
export const forged = Object.keys(forge) as Forged[]
export const ranged = (id: Weapon) => id === 'shot' || id === 'triple'
export function weaponName(p: Player, id: Weapon) {
  return id === 'blade' ? swordName(p.hero) : id === 'shot' ? heroes[p.hero].weapon : forge[id].name
}
export function weaponHit(p: Player, id: Weapon) {
  const hit = power(p, ranged(id) ? 'bow' : 'sword')
  return Math.round(
    (id === 'axe' ? hit + 20 : id === 'triple' ? Math.round(hit * 0.8) : hit) *
      (p.durability === 0 ? 0.6 : 1) *
      (p.boosted ? 1.45 : 1),
  )
}
