import type { Mob, Point, Player, registry } from './ecs'
import { drone } from './combat'
import { obstruction } from './cover'
import { alive, clamp, dist, pos, tau } from './math'
import type { Navigator } from './navigation'
import { height } from './terrain'

// Drones fly over water and trees. Sensors and weapons still require a clear line.
export function scoutSystem(
  ecs: ReturnType<typeof registry>,
  nav: Navigator,
  owner: (unit: { owner?: number }) => Player,
  fire: (m: Mob, n: number, source: 'drone', owner?: number) => void,
) {
  const { scouts, mobs, cover } = ecs
  function visible(a: Point, b: Mob) {
    if (obstruction(a, b, cover) !== Infinity) return false
    const start = height(a.x, a.y) + 37,
      end = height(b.x, b.y) + 20
    for (let u = 0.1; u < 1; u += 0.1) {
      if (height(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u) >= start + (end - start) * u) return false
    }
    return true
  }
  function detect(p: Player, b: Point, current?: Mob) {
    let best: Mob | undefined,
      score = Infinity
    for (const m of mobs) {
      if (!alive(m) || m.type === '鹿') continue
      const distance = dist(b, m)
      if (distance > drone.sight) continue
      const threat = dist(p, m)
      if (threat > drone.guardRange) continue
      // Prefer threats close to the ranger and avoid flickering between two similar targets.
      const rank = distance * 0.45 + threat * 0.55 - (m === current ? 25 : 0)
      if (rank < score && visible(b, m)) {
        best = m
        score = rank
      }
    }
    return best
  }
  return (dt: number, time: number) => {
    for (const b of scouts) {
      if (b.reviveAt) continue
      const p = owner(b)
      const s = b.scout,
        d = dist(p, b)
      if (d > drone.radius) s.returning = true
      if (s.returning) {
        s.target = undefined
        if (d > drone.radius * 0.68) {
          nav.move(b, p, dt * 430, true)
          continue
        }
        s.returning = false
        s.scanAt = time
      }
      if (
        s.target &&
        (!alive(s.target) || dist(s.target, p) > drone.guardRange || !ecs.world.has(s.target))
      )
        s.target = undefined
      if (time >= s.scanAt) {
        s.target = detect(p, b, s.target)
        s.scanAt = time + drone.scanInterval
      }
      const target = s.target
      const count = scouts.entities.length
      // Give each aircraft its own changing patrol arc, then fan out on contact.
      let angle = 0.48 * time + (tau * s.slot) / count + 0.23 * Math.sin(time * 0.84)
      let radius = 130 + 25 * Math.sin(time * 0.91 + s.slot * 2)
      if (target) {
        const range = dist(p, target)
        const side = s.slot - (count - 1) / 2
        angle =
          Math.atan2(target.y - p.y, target.x - p.x) +
          side * clamp((340 - range) / 195, 0.22, 1.18) +
          0.14 * Math.sin(time * 1.6)
        radius = clamp(range - 90, 105, 166)
        if (range < 170) angle += 0.78 * (1 - range / 170)
      }
      const goal = pos(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius)
      nav.move(b, goal, dt * (165 + p.walk * 220), true)
      if (!target || b.cd > 0 || dist(b, target) > drone.range || !visible(b, target)) continue
      b.action = { x: target.x, y: target.y, at: time }
      fire(target, drone.damage, 'drone', b.owner)
      b.cd = drone.interval
      if (!alive(target)) s.target = undefined
    }
  }
}
