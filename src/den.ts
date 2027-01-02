import { plans } from './denPlans'
import type { Player, Mob, Effect, Fallen, Point, Resource, Species, Helper } from './ecs'
import type { Snapshot } from './simulation'
import { pos, tau } from './math'
export const center = pos(3000, -1600),
  denRadius = 248,
  arenaRadius = 460
export const pullTime = 0.95
function perimeter(radius: number, count: number): Resource[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * tau) / count,
      r = radius + 54 + 12 * Math.sin(i * 5)
    return {
      ...pos(center.x + r * Math.cos(a), center.y + r * Math.sin(a)),
      type: Math.sin(a) < 0.08 && i % 3 === 0 ? '木' : '矿',
      crystal: i % 4 === 0 ? true : undefined,
      size: Math.sin(a) > 0.08 ? 0.78 : 1.19,
      hp: 3,
      regrow: 0,
    }
  })
}
export const arenaNodes = perimeter(arenaRadius, 60)
const rim = perimeter(denRadius, 36)
export const denCount = plans.length
const layouts = new Map<number, Resource[]>()
export const denThemes = [
  { name: '青玉庭', en: 'Jade Garden', floor: 0x315450, light: 0x70efc1, tone: '#92ffdd' },
  { name: '琥珀殿', en: 'Amber Hall', floor: 0x68483a, light: 0xffbd57, tone: '#ffda88' },
  { name: '霜星台', en: 'Ice Court', floor: 0x344469, light: 0x82c9ff, tone: '#9bdeff' },
]
// The immutable render templates are shared. Each simulation gets private copies.
export function denLayout(id = 0): Resource[] {
  const cached = layouts.get(id)
  if (cached) return cached
  const nodes = rim.slice()
  for (const value of plans[id] ?? plans[0]) {
    const tile = Math.floor(value / 4),
      kind = value % 4
    nodes.push({
      x: center.x + ((tile % 7) - 3) * 54,
      y: center.y + (Math.floor(tile / 7) - 3) * 54,
      type: kind === 3 ? '木' : '矿',
      crystal: kind === 2 ? true : undefined,
      size: kind === 3 ? 0.58 : kind === 2 ? 0.92 : 0.8,
      hp: 3,
      regrow: 0,
    })
  }
  layouts.set(id, nodes)
  return nodes
}
export type DenFrame = { actor: Player; mobs: Mob[]; fx: Effect[]; fallen: Fallen[]; time: number }
export type Visit = Point & {
  id: number
  age: number
  layout?: number
  den?: DenFrame
  species?: Species
  ready?: number
  fed?: boolean
  misses: number
  ball?: { at: number; won: boolean; perfect: boolean; mark: number }
}
export type GateAction = 'leave' | 'throw' | 'feed'
export function meter(t: number) {
  return 0.5 + 0.49 * Math.sin(t * 2.35)
}
export function captureChance(perfect: boolean, fed: boolean, misses: number) {
  return Math.min(1, 0.29 + (perfect ? 0.52 : 0) + (fed ? 0.24 : 0) + misses * 0.08)
}
export const perfectZone = 0.115
export function scene(s: Snapshot): Snapshot {
  const v = s.visit,
    d = v?.den
  if (!v || !d) return s
  const helpers: Helper[] = []
  const age = v.ball ? v.age - v.ball.at : -1
  if (v.species && (age < 0.4 || (!v.ball?.won && age > 1.54))) {
    const hop = age > 1.54 ? Math.sin(Math.min(1, (age - 1.54) / 0.48) * Math.PI) : 0
    helpers.push({
      ...center,
      type: v.species,
      companion: true,
      hp: 80,
      max: 80,
      cd: 0,
      glide: hop,
      facing: Math.atan2(d.actor.x - center.x, d.actor.y - center.y),
    })
  }
  return {
    ...s,
    p: d.actor,
    party: [d.actor],
    mobs: d.mobs,
    fallen: d.fallen,
    fx: d.fx,
    time: d.time,
    helpers,
    nodes: denLayout(v.layout),
    builds: [],
    tank: null,
    driver: null,
    riding: false,
    gates: [],
    drops: [],
    respawns: [],
    placing: null,
  }
}
