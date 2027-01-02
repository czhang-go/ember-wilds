import Flatbush from 'flatbush'
import { inBounds } from './terrain'
type Point = { x: number; y: number }
export type Cover = Point & { hp: number; type: string; size: number }
export const radius = (o: Cover) => (o.type === '木' ? 12 : o.type === '工坊' ? 53 : 28) * o.size

// Only the ECS world list has stationary positions and radii. Short navigation
// lists and temporary subsets stay on the allocation-free linear path.
const lookups = new WeakMap<Cover[], () => Flatbush>()
export function indexCover(nodes: Cover[]) {
  let tree: Flatbush | undefined
  lookups.set(nodes, () => {
    if (!tree) {
      const next = new Flatbush(nodes.length)
      for (const n of nodes) {
        const r = radius(n)
        next.add(n.x - r, n.y - r, n.x + r, n.y + r)
      }
      next.finish()
      tree = next
    }
    return tree
  })
  // Removal can reorder the entire query. Defer rebuilding until after bulk edits.
  return () => {
    tree = undefined
  }
}

// Return the first point of contact, including when a fast shot crosses a whole trunk.
export function contact(a: Point, b: Point, o: Point, r: number) {
  const x = a.x - o.x,
    y = a.y - o.y,
    dx = b.x - a.x,
    dy = b.y - a.y
  const c = x * x + y * y - r * r
  if (c <= 0) return 0
  const v = dx * dx + dy * dy,
    dot = x * dx + y * dy,
    disc = dot * dot - v * c
  if (!v || dot >= 0 || disc < 0) return Infinity
  const t = (-dot - Math.sqrt(disc)) / v
  return t <= 1 ? t : Infinity
}
export function obstruction(a: Point, b: Point, nodes: Cover[], margin = 2) {
  let first = Infinity
  const lookup = nodes.length >= 64 && lookups.get(nodes)
  if (lookup) {
    const ids = lookup().search(
      Math.min(a.x, b.x) - margin,
      Math.min(a.y, b.y) - margin,
      Math.max(a.x, b.x) + margin,
      Math.max(a.y, b.y) + margin,
    )
    for (const i of ids) {
      const n = nodes[i]
      // Chopping and regrowth change health but never the indexed footprint.
      if (n.hp > 0) first = Math.min(first, contact(a, b, n, radius(n) + margin))
    }
    return first
  }
  for (const n of nodes) {
    if (n.hp <= 0) continue
    const r = radius(n) + margin
    if (
      n.x < Math.min(a.x, b.x) - r ||
      n.x > Math.max(a.x, b.x) + r ||
      n.y < Math.min(a.y, b.y) - r ||
      n.y > Math.max(a.y, b.y) + r
    )
      continue
    first = Math.min(first, contact(a, b, n, r))
  }
  return first
}
export function overlaps(p: Point, o: Cover, body: number) {
  const r = radius(o) + body
  return (p.x - o.x) ** 2 + (p.y - o.y) ** 2 < r * r
}
export function clear(p: Point, nodes: Cover[], body: number) {
  return !nodes.some((n) => n.hp > 0 && overlaps(p, n, body))
}
// Project movement onto obstacle boundaries so diagonal input slides along the edge.
export function slide(p: Point, nodes: Cover[], body: number) {
  for (const n of nodes) {
    if (n.hp <= 0 || !overlaps(p, n, body)) continue
    const dx = p.x - n.x,
      dy = p.y - n.y,
      d = Math.hypot(dx, dy)
    const r = radius(n) + body + 0.001
    p.x = n.x + (d ? dx / d : 1) * r
    p.y = n.y + (d ? dy / d : 0) * r
  }
}

// A short grid search is only needed when an enemy's direct route is blocked.
export function detour(
  a: Point,
  b: Point,
  nodes: Cover[],
  body: number,
  water: (x: number, y: number) => boolean,
) {
  const step = 16,
    span = 13
  const local = nodes.filter((n) => n.hp > 0 && Math.abs(n.x - a.x) < 280 && Math.abs(n.y - a.y) < 280)
  type Cell = Point & { i: number; j: number; parent?: Cell }
  const queue: Cell[] = [{ x: a.x, y: a.y, i: 0, j: 0 }],
    seen = new Set([0])
  let best = queue[0],
    distance = Math.hypot(b.x - a.x, b.y - a.y)
  for (let index = 0; index < queue.length; index++) {
    const curr = queue[index]
    const d = Math.hypot(curr.x - b.x, curr.y - b.y)
    if (d < distance) {
      best = curr
      distance = d
    }
    if (index && d < step * 2) break
    if (
      index &&
      d < Math.hypot(a.x - b.x, a.y - b.y) &&
      obstruction(curr, b, local, body) === Infinity
    ) {
      best = curr
      break
    }
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        const i = curr.i + x,
          j = curr.j + y,
          key = i * 100 + j
        if (Math.abs(i) > span || Math.abs(j) > span || seen.has(key)) continue
        const next = { i, j, x: a.x + i * step, y: a.y + j * step, parent: curr }
        if (
          !inBounds(next.x, next.y) ||
          water(next.x, next.y) ||
          obstruction(curr, next, local, body) !== Infinity
        )
          continue
        seen.add(key)
        queue.push(next)
      }
  }
  const route: Point[] = []
  while (best.parent) {
    route.push({ x: best.x, y: best.y })
    best = best.parent
  }
  return route
}
