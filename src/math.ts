import type { Point } from './ecs'
export const tau = Math.PI * 2,
  dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y),
  clamp = (n: number, l: number, h: number) => Math.max(l, Math.min(n, h)),
  alive = (o: { hp: number }) => o.hp > 0
export const pos = (x: number, y: number) => ({ x, y })
export function nearest<T extends Point>(a: Point, list: readonly T[], r = Infinity) {
  let b: T | undefined
  r *= r
  for (const o of list) {
    const d = (a.x - o.x) ** 2 + (a.y - o.y) ** 2
    if (d < r) {
      b = o
      r = d
    }
  }
  return b
}
export function randomStream(seed: number) {
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  next.state = () => seed
  return next
}
export function along(a: Point, b: Point, t: number) {
  return pos(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
}
