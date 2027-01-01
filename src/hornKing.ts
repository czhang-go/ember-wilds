import type { Entity, Health, Mob, Player, Point, registry } from './ecs'
import { attacks } from './combat'
import { clear } from './cover'
import { flat, inBounds } from './terrain'
import { alive, dist, nearest, pos, clamp } from './math'

export const kingSkills = {
  裂地震: { ...attacks.王.quake, inner: 0, air: false },
  熔岩裂隙: { windup: 1.55, radius: 72, inner: 0, damage: 44, air: false },
  破城飞扑: { windup: 1.7, radius: 109, inner: 0, damage: 53, air: false },
  日蚀咆哮: { windup: 2, radius: 264, inner: 116, damage: 54, air: true },
  坠星雨: { windup: 1.65, radius: 83, inner: 0, damage: 56, air: true },
  终焉之心: { windup: 1.8, radius: 124, inner: 0, damage: 62, air: true },
  终焉余波: { windup: 1.75, radius: 254, inner: 124, damage: 62, air: true },
}
export type KingMove = keyof typeof kingSkills
export const kingPhase = (m: Health) => (m.hp <= m.max * 0.35 ? 3 : m.hp <= m.max * 0.7 ? 2 : 1)
const cycles: KingMove[][] = [
  ['裂地震', '熔岩裂隙', '坠星雨'],
  ['日蚀咆哮', '破城飞扑', '坠星雨', '熔岩裂隙', '裂地震'],
  ['终焉之心', '破城飞扑', '坠星雨', '日蚀咆哮', '熔岩裂隙'],
]
export const leapProgress = (remaining: number) => clamp(1 - remaining / 0.68, 0, 1)
type Victim = Entity & Health
function begin(m: Mob, kind: KingMove, aim: Point, marks?: Point[]) {
  const duration = kingSkills[kind].windup
  m.cast = { kind, aim: pos(aim.x, aim.y), duration, remaining: duration, marks }
  if (kind === '破城飞扑') {
    m.cast.launch = pos(m.x, m.y)
    m.route = m.path = undefined
  }
}
export function kingTurn(
  ecs: ReturnType<typeof registry>,
  base: Victim,
  party: Player[],
  damage: (o: Victim, n: number, ranged?: boolean) => void,
) {
  return (m: Mob, dt: number, time: number, player: Player) => {
    if (m.action && time - m.action.at > 0.6) m.action = undefined
    const phase = kingPhase(m)
    const cast = m.cast
    if (cast) {
      cast.remaining -= dt
      if (cast.launch) {
        const f = leapProgress(cast.remaining)
        m.x = cast.launch.x * (1 - f) + cast.aim.x * f
        m.y = cast.launch.y * (1 - f) + cast.aim.y * f
      }
      if (cast.remaining > 0) return true
      const kind = cast.kind as KingMove
      const { aim, marks } = cast
      const skill = kingSkills[kind]
      m.action = { ...aim, at: time, move: kind, marks }
      m.cast = undefined
      // One hit per wave even where multiple players' stars or fissures overlap.
      const points = marks ?? [aim]
      for (const victim of [...ecs.builds, base, ...party, ...ecs.helpers]) {
        if (!alive(victim) || ('visit' in victim && victim.visit)) continue
        if (
          points.some((at) => {
            const d = dist(victim, at)
            return d <= skill.radius && d >= skill.inner
          })
        )
          damage(victim, skill.damage, skill.air)
      }
      if (kind === '终焉之心') begin(m, '终焉余波', aim)
      else {
        m.cd = attacks.王.interval
        m.recovery = attacks.王.quake.cooldown * [1, 0.75, 0.52][phase - 1]
      }
      return true
    }
    // A transition never replaces a warning that is already on the ground.
    if (phase > (m.crown ?? 1)) {
      m.crown = phase
      m.sequence = 0
      m.awakened = time
      m.recovery = 0.72
    }
    m.recovery = (m.recovery ?? attacks.王.interval) - dt
    if (m.recovery > 0 || m.cd > 0) return false
    const range = attacks.王.quake.range
    const target =
      !player.visit && alive(player) && dist(m, player) <= range
        ? player
        : (nearest(m, ecs.builds, range) ?? (m.raid ? base : null))
    if (!target || dist(m, target) > range) return false
    const cycle = cycles[phase - 1],
      seq = m.sequence ?? 0
    let kind = cycle[seq % cycle.length]
    m.sequence = seq + 1
    const a = Math.atan2(target.x - m.x, target.y - m.y)
    m.facing = a
    // Land short of the target, never in water or on top of a defense.
    if (kind === '破城飞扑') {
      const landing = pos(target.x - 48 * Math.sin(a), target.y - 48 * Math.cos(a))
      if (
        dist(m, target) > 154 &&
        inBounds(landing.x, landing.y) &&
        flat(landing.x, landing.y) &&
        clear(landing, ecs.cover, 18) &&
        !nearest(landing, ecs.builds, 36) &&
        dist(landing, base) > 36
      ) {
        begin(m, kind, landing)
        return true
      }
      kind = '裂地震'
    }
    if (kind === '日蚀咆哮' && dist(m, target) > 250) kind = '坠星雨'
    if (kind === '熔岩裂隙') {
      const marks = [68, 158, 248, 338, 428].map((r) =>
        pos(m.x + Math.sin(a) * r, m.y + Math.cos(a) * r),
      )
      begin(m, kind, target, marks)
    } else if (kind === '坠星雨') {
      const marks = party
        .filter((o) => alive(o) && !o.visit && dist(m, o) <= range)
        .map((o) => pos(o.x, o.y))
      if (!marks.length) marks.push(pos(target.x, target.y))
      begin(m, kind, target, marks)
    } else begin(m, kind, kind === '日蚀咆哮' ? m : target)
    return true
  }
}
