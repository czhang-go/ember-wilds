import { denDamage } from './hunts'
import { attacks } from './combat'
import type { Cast, Entity, Health, Mob, Player, Point, Specialist, registry } from './ecs'
import type { Navigator } from './navigation'
import { contact, obstruction } from './cover'
import { alive, along, dist, nearest, pos } from './math'
import { inBounds, blocked, height, water } from './terrain'

export const book = {
  赤鬃犀: {
    hp: 98,
    speed: 62,
    color: '#ff8052',
    role: '冲锋',
    tip: '低头后沿橙色直线猛冲。横移让它撞上树石，趁眩晕反击。',
  },
  霜网蛛: {
    hp: 57,
    speed: 84,
    color: '#85eaff',
    role: '控场',
    tip: '绕着猎物横移，在蓝圈内结网。走出圈外可躲开伤害和减速。',
  },
  岩炉巨像: {
    hp: 172,
    speed: 40,
    color: '#ffb347',
    role: '攻城',
    tip: '缓步逼近工事，举起双拳后砸伤周围所有目标。分散建塔，保持距离用连弩射击。',
  },
  潮钳蟹: {
    hp: 83,
    speed: 76,
    color: '#47e1cc',
    role: '渡水',
    tip: '横行渡水，能绕开桥头防线。受击后缩壳减伤，等它重新伸出双钳再出手。',
  },
  苔灯蛾: {
    hp: 48,
    speed: 92,
    color: '#b8f482',
    role: '治疗',
    tip: '在同伴后方振翅，绿线亮起时为伤兵恢复生命。攻击灯蛾即可打断。',
  },
} satisfies Record<Specialist, { hp: number; speed: number; color: string; role: string; tip: string }>
export const species = Object.keys(book) as Specialist[]
export function isSpecialist(type: string): type is Specialist {
  return Object.hasOwn(book, type)
}
export function special(m: Entity): m is Entity & { type: Specialist } {
  return isSpecialist(m.type)
}
// Wild enemies react to a ranged hit but stop pursuing a retreating ranger.
export const awareness = (m: Mob, time: number, normal: number) =>
  (m.alertedUntil ?? 0) > time ? Math.max(390, normal) : normal
export const webRadius = 68,
  slamRadius = 94,
  rushRadius = 34
export const waves: (Specialist | '兽' | '棘兽')[][] = [
  ['兽', '兽', '棘兽'],
  ['赤鬃犀', '兽', '霜网蛛', '苔灯蛾', '兽', '兽', '棘兽'],
  ['岩炉巨像', '潮钳蟹', '棘兽', '苔灯蛾', '赤鬃犀', '霜网蛛', '兽', '兽', '棘兽'],
  ['苔灯蛾', '潮钳蟹', '霜网蛛', '岩炉巨像', '赤鬃犀'],
]
function startCast(m: Mob, kind: Cast['kind'], aim: Point, duration: number, ally?: Mob) {
  m.cast = { kind, aim: pos(aim.x, aim.y), remaining: duration, duration, ally }
  if (aim !== m) m.facing = Math.atan2(aim.x - m.x, aim.y - m.y)
}
export function incomingDamage(m: Mob, n: number) {
  if (m.cast?.kind === '回春') {
    m.cast = undefined
    m.recovery = 2.2
  }
  if (m.cast?.kind === '甲壳') return Math.max(1, Math.round(n * 0.25))
  if (m.type === '潮钳蟹' && (m.recovery ?? 0) <= 0 && m.hp > n) {
    startCast(m, '甲壳', m, 1.35)
    m.recovery = 5
  }
  return n
}

type Target = Entity & Health
export function enemySkills(
  ecs: ReturnType<typeof registry>,
  nav: Navigator,
  p: Player,
  base: Target,
  damage: (t: Target, n: number) => void,
  beam: (a: Point, b: Point, color: string) => void,
  party: Player[] = [p],
) {
  const { builds, cover, mobs } = ecs
  const clear = (m: Point, o: Point) =>
    Math.abs(height(m.x, m.y) - height(o.x, o.y)) <= 25 && obstruction(m, o, cover) === Infinity
  const mobility = (m: Mob, time: number) =>
    (m.rootUntil ?? 0) > time ? 0 : (m.chillUntil ?? 0) > time ? 0.5 : 1
  function rush(m: Mob, aim: Point, dt: number) {
    const d = dist(m, aim)
    const next = along(m, aim, Math.min(1, (dt * 390) / Math.max(0.001, d)))
    let stop = obstruction(m, next, cover, 14)
    let victim: Target | undefined
    for (const o of [...builds, base, ...party, ...ecs.helpers]) {
      if ('visit' in o && o.visit) continue
      const u = contact(m, next, o, rushRadius)
      if (alive(o) && u < stop && clear(m, o)) {
        stop = u
        victim = o
      }
    }
    const end = along(m, next, Math.min(1, stop))
    if (blocked(end.x, end.y) || !inBounds(end.x, end.y)) stop = 0
    else Object.assign(m, end)
    if (stop !== Infinity || d < 1 || m.cast!.remaining <= 0) {
      if (victim) {
        damage(victim, denDamage(m, attacks.赤鬃犀.charge))
        beam(m, victim, '#ff773d')
      }
      startCast(m, '眩晕', aim, victim ? 0.45 : 1.45)
      m.cd = 1.4
    }
  }
  function advance(m: Mob, cast: Cast, dt: number, time: number) {
    cast.remaining -= dt
    const { aim, kind, ally } = cast
    if (kind === '突进') {
      rush(m, aim, dt * mobility(m, time))
      return
    }
    if (cast.remaining > 0) return
    m.cast = undefined
    if (kind === '冲锋') {
      startCast(m, '突进', aim, 1.1)
      m.recovery = 5.6
      m.route = m.path = undefined
      return
    }
    if (kind === '回春' && ally && alive(ally) && dist(m, ally) <= 238 && clear(m, ally)) {
      ally.hp = Math.min(ally.max, ally.hp + 22)
      beam(m, ally, '#a8ff7c')
    }
    if (kind === '霜网') {
      m.action = { ...aim, at: time }
      for (const p of party)
        if (!p.visit && alive(p) && clear(m, p) && dist(p, aim) <= webRadius) {
          damage(p, denDamage(m, attacks.霜网蛛.web))
          p.slowedUntil = time + 2.6
        }
    }
    if (kind === '裂地震') {
      const skill = attacks.王.quake
      m.action = { ...aim, at: time }
      m.cd = attacks.王.interval
      m.recovery = skill.cooldown * (m.hp < m.max / 2 ? 0.7 : 1)
      for (const o of [...builds, base, ...party, ...ecs.helpers])
        if (alive(o) && dist(o, aim) <= skill.radius) damage(o, skill.damage)
    }
    if (kind === '重砸') {
      m.action = { ...aim, at: time }
      for (const o of [...builds, base, ...party, ...ecs.helpers])
        if (alive(o) && dist(o, aim) <= slamRadius && clear(m, o))
          damage(
            o,
            denDamage(
              m,
              o.type === '游侠' || o.companion ? attacks.岩炉巨像.slam : attacks.岩炉巨像.siege,
            ),
          )
    }
  }
  function quake(m: Mob, dt: number, time: number, player: Player) {
    if (m.cast) {
      advance(m, m.cast, dt, time)
      return true
    }
    m.recovery = (m.recovery ?? attacks.王.interval) - dt
    if (m.recovery > 0 || m.cd > 0) return false
    const skill = attacks.王.quake
    const target =
      !player.visit && alive(player) && dist(m, player) <= skill.range
        ? player
        : (nearest(m, builds, 75) ?? (m.raid ? base : null))
    if (!target || dist(m, target) > skill.range) return false
    startCast(m, '裂地震', target, skill.windup)
    return true
  }
  function run(m: Mob & { type: Specialist }, dt: number, time: number, p = party[0]) {
    m.recovery = (m.recovery ?? 0) - dt
    if (m.cast) {
      advance(m, m.cast, dt, time)
      return
    }
    m.facing = undefined
    const type = m.type,
      swims = type === '潮钳蟹',
      giant = type === '岩炉巨像',
      moth = type === '苔灯蛾'
    let speed = book[type].speed
    if (swims && water(m.x, m.y)) speed = 124
    speed *= mobility(m, time)
    const moveTo = (goal: Point) => nav.travel(m, goal, dt * speed, time, swims)
    const visible = (o: Point) => clear(m, o)
    const playerRange = awareness(m, time, (m.luredUntil ?? 0) > time ? 550 : m.raid ? 190 : 310)
    let target: Target | null =
      !p.visit && alive(p) && dist(m, p) < playerRange ? p : m.raid ? base : null
    if (giant) target = nearest(m, builds, 260) ?? target
    else target = nearest(m, builds, 63) ?? target
    if (moth) {
      const allies = mobs.filter(
        (a) =>
          a.raid === m.raid &&
          a.den === m.den &&
          a.type !== '鹿' &&
          a.type !== '苔灯蛾' &&
          alive(a) &&
          dist(m, a) < 280,
      )
      const wound = nearest(
        m,
        allies.filter((a) => a.hp < a.max && visible(a)),
        210,
      )
      if (wound && m.recovery <= 0) {
        startCast(m, '回春', wound, 0.95, wound)
        m.recovery = 4.3
        return
      }
      const leader = wound ?? nearest(m, allies)
      if (leader && dist(m, leader) > 105) {
        moveTo(leader)
        return
      }
      if (leader && (!target || dist(m, target) > 75)) {
        m.facing = Math.atan2(leader.x - m.x, leader.y - m.y)
        return
      }
    }
    if (!target) {
      if (dist(m, m.home) > 3) moveTo(m.home)
      return
    }
    const d = dist(m, target),
      yaw = Math.atan2(target.x - m.x, target.y - m.y)
    if (d > 325 || !visible(target)) {
      moveTo(target)
      return
    }
    m.facing = yaw
    if (type === '赤鬃犀' && m.recovery <= 0 && d > 86 && d < 272) {
      startCast(m, '冲锋', along(m, target, 1 + 75 / d), 0.88)
      return
    }
    if (type === '霜网蛛' && target === p && d < 265) {
      if (m.recovery <= 0) {
        startCast(m, '霜网', p, 1.1)
        m.recovery = 4.25
        return
      }
      // Sidestep at medium range, back away if the ranger closes in.
      const turn = yaw + (d < 130 ? Math.PI : 1.55) * (Math.sin(time * 1.9 + m.home.x) > 0 ? 1 : -1)
      nav.move(m, pos(m.x + 80 * Math.sin(turn), m.y + 80 * Math.cos(turn)), dt * speed)
      return
    }
    if (giant && d <= 74) {
      if (m.recovery <= 0) {
        startCast(m, '重砸', m, 1.16)
        m.recovery = attacks.岩炉巨像.interval
      }
      return
    }
    if (d > (swims ? 56 : 48)) {
      if (swims) m.facing = yaw + Math.PI / 2
      moveTo(target)
    } else if (!giant && m.cd <= 0) {
      const attack = attacks[type]
      m.cd = attack.interval
      damage(target, denDamage(m, attack.melee))
      beam(m, target, book[type].color)
    }
  }
  return { run, quake }
}
