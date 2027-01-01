import type { Entity, Mob, MobType, Point, Player } from './ecs'

type Den = {
  name: string
  tier: 0 | 1 | 2
  pack: readonly Exclude<MobType, '鹿' | '王'>[]
} & Point

// The first creature guards the treasure. Its pack shares one respawn clock.
export const dens: readonly Den[] = [
  { x: 540, y: 27, name: '东坡刺巢', tier: 0, pack: ['棘兽'] },
  { x: -3, y: 757, name: '南岸狼窝', tier: 0, pack: ['兽', '兽'] },
  { x: -160, y: -1300, name: '北松猎场', tier: 0, pack: ['兽', '棘兽'] },
  { x: -808, y: 35, name: '西桥犀谷', tier: 1, pack: ['赤鬃犀', '苔灯蛾'] },
  { x: 530, y: -1000, name: '霜丝林', tier: 1, pack: ['霜网蛛', '兽'] },
  { x: 2055, y: 640, name: '潮钳滩', tier: 1, pack: ['潮钳蟹', '棘兽'] },
  { x: -1915, y: -630, name: '熔岩王座', tier: 2, pack: ['黑炎魔', '苔灯蛾', '兽'] },
  { x: -1945, y: 1700, name: '赤角荒原', tier: 2, pack: ['牛头人', '霜网蛛', '兽'] },
  { x: -906, y: -2250, name: '雪牙哨口', tier: 1, pack: ['霜网蛛', '棘兽', '兽'] },
  { x: 2650, y: -2630, name: '冰峰兽穴', tier: 2, pack: ['神木精', '霜网蛛', '苔灯蛾'] },
  { x: -3100, y: 115, name: '沙丘伏兵', tier: 1, pack: ['赤鬃犀', '棘兽', '棘兽'] },
  { x: 3310, y: 95, name: '紫藤巢穴', tier: 1, pack: ['苔灯蛾', '赤鬃犀', '霜网蛛'] },
  { x: -2960, y: 2480, name: '沉沙堡垒', tier: 2, pack: ['机械皇帝', '岩炉巨像', '苔灯蛾'] },
  { x: 1320, y: 2570, name: '深湾龙巢', tier: 2, pack: ['九头魔龙', '潮钳蟹', '棘兽'] },
]
export const ranks = [
  { label: '普通', color: '#86efd4', seconds: 90, hp: 1, damage: 1, gold: 6, xp: 25, chance: 0 },
  {
    label: '精英',
    color: '#ffb452',
    seconds: 150,
    hp: 1.65,
    damage: 1.25,
    gold: 14,
    xp: 45,
    chance: 35,
  },
  {
    label: '野外首领',
    color: '#f6a0ff',
    seconds: 480,
    hp: 2.6,
    damage: 1.5,
    gold: 26,
    xp: 75,
    chance: 85,
  },
]
export const guardReward = { gold: 4, xp: 15 }
export const offsets = [
  [0, 0],
  [-68, -22],
  [65, 25],
]
export const relics = {
  fang: { name: '狼牙坠', buff: '普攻 +9' },
  shell: { name: '岩心甲', buff: '护甲 +3' },
  boots: { name: '逐风靴', buff: '移速 +18%' },
} as const
export type Relic = keyof typeof relics
export type Drop = Point & { born: number; item: Relic | 'gem' | 'ore'; amount: number }
export const dropLife = 90
export function treasure(tier: 1 | 2, roll: number): Pick<Drop, 'item' | 'amount'> {
  const chance = ranks[tier].chance / 100
  if (roll < chance) {
    const items = Object.keys(relics) as Relic[]
    return { item: items[Math.floor((roll / chance) * items.length)], amount: 1 }
  }
  if (tier === 1 && roll >= 0.75) return { item: 'ore', amount: 8 }
  return { item: 'gem', amount: tier === 2 ? 3 : 1 }
}
export function denDamage(m: Mob, n: number) {
  return m.leader && m.den !== undefined ? Math.round(n * ranks[dens[m.den].tier].damage) : n
}
export const denScale = (m: Entity) =>
  m.leader && m.den !== undefined ? 1 + dens[m.den].tier * 0.18 : 1
export const armorBonus = (p: Player) => (p.relics.includes('shell') ? 3 : 0)
export function timeLeft(deadline: number, now: number) {
  const s = Math.max(0, Math.ceil(deadline - now))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
