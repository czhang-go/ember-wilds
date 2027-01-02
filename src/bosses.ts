import type { Entity, Health, Mob, Player, Point, registry } from './ecs'
import type { Navigator } from './navigation'
import { alive, dist, nearest, pos, tau } from './math'
import { height } from './terrain'
import { obstruction } from './cover'

export const bosses = {
  牛头人: {
    trial: 'bull',
    skill: '裂谷战斧',
    color: '#ffac49',
    hp: 812,
    speed: 82,
    hit: 18,
    interval: 1.35,
    reach: 86,
    windup: 1.55,
    damage: 36,
    cooldown: 5.2,
    tip: '斧头落下时整排岩刺一起破土。横向跑开。',
  },
  九头魔龙: {
    trial: 'hydra',
    skill: '九首寒潮',
    color: '#68e8ff',
    hp: 1008,
    speed: 48,
    hit: 11,
    interval: 1.95,
    reach: 228,
    windup: 1.55,
    damage: 21,
    cooldown: 6.8,
    tip: '先躲开中心的冰爆，再从外圈的空隙穿过。冰爆会减速。',
  },
  黑炎魔: {
    trial: 'ember',
    skill: '黑日焚环',
    color: '#ff607a',
    hp: 686,
    speed: 76,
    hit: 14,
    interval: 1.65,
    reach: 184,
    windup: 1.9,
    damage: 40,
    cooldown: 6,
    tip: '火环中间是安全区。贴近它，或跑出外圈。',
  },
  神木精: {
    trial: 'elder',
    skill: '万根牢笼',
    color: '#abe963',
    hp: 952,
    speed: 42,
    hit: 19,
    interval: 1.55,
    reach: 90,
    windup: 1.7,
    damage: 23,
    cooldown: 6.1,
    tip: '从十字根阵的斜角逃出。被缠住会减速，树精也会回血。',
  },
  机械皇帝: {
    trial: 'emperor',
    skill: '天轨轰炸',
    color: '#ffd350',
    hp: 1120,
    speed: 56,
    hit: 12,
    interval: 1.65,
    reach: 250,
    windup: 1.55,
    damage: 24,
    cooldown: 6.6,
    tip: '导弹沿瞄准线依次落下，向侧面移动。飞行机甲也会被击中。',
  },
} as const
export type Boss = keyof typeof bosses
export const bossTypes = Object.keys(bosses) as Boss[]
export const wildBoss = (type: string): type is Boss => Object.hasOwn(bosses, type)
export const bossType = (type: string) => type === '王' || wildBoss(type)
export type Zone = Point & { radius: number; inner: number; delay: number }
export type Barrage = { at: number; zones: Zone[]; next: number }
type Target = Entity & Health
// Each ring is locked at wind-up. Rendering, host hits and late joins use the same ordered list.
export function zonesFor(type: Boss, origin: Point, aim: Point): Zone[] {
  const zones: Zone[] = []
  const add = (o: Point, radius: number, delay = 0, inner = 0) =>
    zones.push({ ...pos(o.x, o.y), radius, inner, delay })
  const d = dist(origin, aim),
    yaw = Math.atan2(aim.y - origin.y, aim.x - origin.x)
  const offset = (o: Point, a: number, r: number) => pos(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r)
  switch (type) {
    case '牛头人':
      for (let i = 0; i < 5; i++) add(offset(origin, yaw, 42 + i * 76), 76)
      break
    case '九头魔龙':
      add(aim, 80)
      for (let i = 0; i < 8; i++) add(offset(aim, yaw + (i * tau) / 8, 156), 53, i % 2 ? 0.8 : 0.42)
      break
    case '黑炎魔':
      add(origin, 326, 0, 93)
      break
    case '神木精':
      add(aim, 94)
      for (let i = 0; i < 4; i++) add(offset(aim, (i * tau) / 4, 135), 74)
      break
    case '机械皇帝':
      for (let i = -2; i <= 2; i++) add(offset(origin, yaw, d + i * 88), 73, (i + 2) * 0.24)
      break
  }
  return zones.sort((a, b) => a.delay - b.delay)
}
export function inside(zone: Zone, target: Point) {
  const d = dist(zone, target)
  return d >= zone.inner && d <= zone.radius
}

type Damage = (target: Target, amount: number, ranged?: boolean) => void
export function bossAI(
  ecs: ReturnType<typeof registry>,
  nav: Navigator,
  party: Player[],
  base: Target,
  damage: Damage,
  shoot: (m: Mob, p: Player) => void,
  strike: (target: Mob, damage: number) => void,
) {
  const { builds, helpers, cover } = ecs
  function resolve(m: Mob, type: Boss, b: Barrage, time: number) {
    const spec = bosses[type],
      age = time - b.at - spec.windup
    while (b.next < b.zones.length && age >= b.zones[b.next].delay) {
      const first = b.next,
        delay = b.zones[first].delay
      while (b.zones[b.next]?.delay === delay) b.next++
      const group = b.zones.slice(first, b.next)
      // Overlapping tiles in a single shockwave count as one hit.
      let drain = false
      for (const victim of [...party, ...helpers, ...builds, base]) {
        if (
          ('visit' in victim && victim.visit) ||
          !alive(victim) ||
          !group.some((z) => inside(z, victim))
        )
          continue
        damage(victim, spec.damage, type === '机械皇帝' || type === '九头魔龙')
        const player = party.find((p) => p === victim)
        if (player && (type === '神木精' || type === '九头魔龙')) {
          player.slowedUntil = Math.max(player.slowedUntil ?? 0, time + (type === '神木精' ? 2.8 : 1.7))
          if (type === '神木精') drain = true
        }
      }
      if ((m.rageUntil ?? 0) > time)
        for (const rival of ecs.mobs)
          if (rival.raid && rival.type !== '王' && alive(rival) && group.some((z) => inside(z, rival)))
            strike(rival, spec.damage)
      if (drain) m.hp = Math.min(m.max, m.hp + 34)
    }
    if (age < b.zones.at(-1)!.delay + 0.7) return
    m.barrage = undefined
    m.recovery = spec.cooldown * (m.hp < m.max * 0.5 ? 0.58 : 0.88)
  }
  return function run(m: Mob, type: Boss, p: Player, dt: number, time: number, ward = false) {
    if (m.barrage) {
      resolve(m, type, m.barrage, time)
      return
    }
    const spec = bosses[type],
      d = !p.visit && alive(p) ? dist(m, p) : Infinity
    m.recovery = (m.recovery ?? 0.65) - dt
    const step = spec.speed * dt * ((m.chillUntil ?? 0) > time ? 0.5 : 1)
    const rival =
      (m.rageUntil ?? 0) > time
        ? nearest(
            m,
            ecs.mobs.filter((o) => o.raid && o.type !== '王' && alive(o)),
            Math.min(d, 330),
          )
        : undefined
    const target =
      rival ??
      (m.training || d <= ((m.alertedUntil ?? 0) > time ? 480 : 365)
        ? p
        : ward
          ? null
          : (nearest(m, builds, 165) ?? (m.raid ? base : null)))
    if (!target) {
      m.facing = undefined
      if (dist(m, m.home) > 5) nav.travel(m, m.home, step, time)
      return
    }
    const distance = dist(m, target)
    m.facing = Math.atan2(target.x - m.x, target.y - m.y)
    if (m.launcher !== 0 && m.recovery <= 0 && distance <= (type === '黑炎魔' ? 310 : 360)) {
      m.barrage = { at: time, zones: zonesFor(type, m, target), next: 0 }
      m.action = undefined
      return
    }
    if (
      distance > spec.reach ||
      obstruction(m, target, cover) !== Infinity ||
      Math.abs(height(m.x, m.y) - height(target.x, target.y)) > 32
    ) {
      m.facing = undefined
      nav.travel(m, target, step, time)
    } else if (m.cd <= 0) {
      m.action = { ...pos(target.x, target.y), at: time }
      if (spec.reach > 100 && target === p) shoot(m, p)
      else if (rival) strike(rival, spec.hit)
      else damage(target, spec.hit)
      m.cd = spec.interval
    }
  }
}
