import { limitX, limitY, inBounds, nearestBridge, river, blocked, cliff, terrainRoute } from './terrain'
import { indexCover, clear, obstruction, detour, slide, type Cover } from './cover'
import type { Point, Entity, registry } from './ecs'
import { tau, clamp, dist, pos, along } from './math'

// Cover query stays connected for the lifetime of this simulation.
export function navigation(ecs: ReturnType<typeof registry>) {
  // Static cover is shared by all actors. Keep references so chopping and regrowth work immediately.
  const nodes = ecs.cover,
    cells = new Map<number, Cover[]>()
  const coverQuery = ecs.world.with('size', 'hp')
  const invalidate = indexCover(nodes)
  function changed() {
    cells.clear()
    invalidate()
  }
  coverQuery.onEntityAdded.subscribe(changed)
  coverQuery.onEntityRemoved.subscribe(changed)
  function nearby(o: Point) {
    const size = 240,
      i = Math.floor(o.x / size),
      j = Math.floor(o.y / size),
      key = i * 1000 + j
    let cell = cells.get(key)
    if (!cell) {
      // Includes the 28-unit travel probe, actor radius and the largest structure.
      const pad = size / 2 + 120
      cell = nodes.filter(
        (n) => Math.abs(n.x - (i + 0.5) * size) <= pad && Math.abs(n.y - (j + 0.5) * size) <= pad,
      )
      cells.set(key, cell)
    }
    return cell
  }

  function spawnPoint(x: number, y: number, r: number) {
    for (let ring = 0; ring < 36; ring++)
      for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16,
          v = pos(x + ring * 14 * Math.cos(a), y + ring * 14 * Math.sin(a))
        if (!blocked(v.x, v.y) && clear(v, nearby(v), r) && inBounds(v.x, v.y)) return v
      }
    return pos(0, 0)
  }
  function move(o: Point, t: Point, v: number, swim = false, body = 'home' in o ? 14 : 0) {
    let d = dist(o, t)
    if (d < 1) return
    let f = Math.min(1, v / d),
      x = clamp(o.x + (t.x - o.x) * f, -limitX, limitX),
      y = clamp(o.y + (t.y - o.y) * f, -limitY, limitY)

    const next = pos(x, y)
    const barrier = swim ? (body ? cliff : null) : blocked
    if (barrier && barrier(x, y)) {
      if (!barrier(o.x, y)) next.x = o.x
      else if (!barrier(x, o.y)) next.y = o.y
      else return
    }
    if (body) {
      slide(next, nearby(next), body)
      if (
        !clear(next, nearby(next), body) ||
        (barrier && barrier(next.x, next.y)) ||
        !inBounds(next.x, next.y)
      )
        return
    }
    Object.assign(o, next)
  }
  function travel(o: Entity, t: Point, v: number, time: number, swim = false) {
    const b =
        Math.abs(o.x - river(o.y)) < 112
          ? nearestBridge(o.y)
          : (o.side ?? nearestBridge((o.y + t.y) / 2)),
      left = o.x < river(o.y),
      edge = left ? -1 : 1
    if (!swim && left !== t.x < river(t.y)) {
      if (Math.abs(o.y - b) > 48) t = pos(river(b) + edge * 180, b)
      else t = pos(river(b) - edge * 120, b)
    } else if (!swim && Math.abs(o.x - river(o.y)) < 110 && Math.abs(o.y - b) < 65)
      t = pos(river(b) + edge * 140, b)
    if (o.home) {
      const barrier = swim ? cliff : blocked
      if (o.path?.length && (dist(o.path[0], t) > 85 || time > (o.followUntil ?? 0))) o.path = []
      if (o.path?.length && dist(o, o.path.at(-1)!) < 20) o.path.pop()
      if (!o.path?.length && time >= (o.searchAt || 0) && dist(o, t) > 20) {
        o.searchAt = time + 0.75
        const check = along(o, t, Math.min(1, 72 / dist(o, t)))
        if (
          [0.25, 0.5, 0.75, 1].some((f) => {
            const v = along(o, check, f)
            return barrier(v.x, v.y)
          })
        ) {
          o.path = terrainRoute(o, t)
          o.followUntil = time + 18
        }
      }
      if (o.path?.length) t = o.path.at(-1)!
      if (o.route?.length && dist(o, o.route.at(-1)!) < 1) o.route.pop()
      if (!o.route?.length && time >= (o.retry || 0) && dist(o, t) > 1) {
        const d = dist(o, t),
          f = Math.min(1, 28 / d)
        const probe = pos(o.x + (t.x - o.x) * f, o.y + (t.y - o.y) * f)
        if (barrier(probe.x, probe.y) || obstruction(o, probe, nearby(o), 14) !== Infinity) {
          o.route = detour(o, t, nodes, 14, barrier)
          o.retry = time + 0.25
        }
      }
      if (o.route?.length) t = o.route.at(-1)!
    }
    move(o, t, v, swim)
  }
  return { move, travel, spawnPoint }
}
export type Navigator = ReturnType<typeof navigation>
