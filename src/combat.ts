import { heroes } from './heroes'
import type { Player } from './ecs'

// Base damage before the target's armor, vehicle or shell mitigation.
export const attacks = {
  兽: { melee: 6, interval: 1.05 },
  棘兽: { melee: 5, interval: 1.2, spine: 10, volley: 2.2 },
  赤鬃犀: { melee: 12, interval: 1.4, charge: 18 },
  霜网蛛: { melee: 4, interval: 1.3, web: 9 },
  岩炉巨像: { slam: 22, siege: 36, interval: 3.24 },
  潮钳蟹: { melee: 7, interval: 0.82 },
  苔灯蛾: { melee: 3, interval: 1.6 },
  王: {
    hp: 7200,
    melee: 32,
    interval: 1.15,
    quake: { damage: 48, radius: 130, range: 400, windup: 1.8, cooldown: 4.6 },
  },
} as const

export const growth = { sword: 3, bow: 2, vehicle: 2, hp: 12, weapon: 5 }
export const xpRequired = (level: number) => 40 + (level - 1) * 65
export function power(
  p: Pick<Player, 'lv' | 'gun'> & Partial<Pick<Player, 'hero' | 'relics'>>,
  weapon: 'sword' | 'bow',
) {
  return (
    heroes[p.hero ?? 'ranger'][weapon] +
    (p.lv - 1) * growth[weapon] +
    (p.gun - 1) * growth.weapon +
    (p.relics?.includes('fang') ? 9 : 0)
  )
}
export const vehiclePower = (level: number, mode: number) =>
  [44, 66, 48, 40, 38][mode] + (level - 1) * growth.vehicle

// All simulation distances use ten world units per metre.
export const drone = {
  radius: 180,
  sight: 230,
  range: 180,
  guardRange: 320,
  scanInterval: 0.18,
  damage: 5,
  interval: 1.2,
} as const
