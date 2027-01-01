import { bossType } from './bosses'
import { contact, radius, obstruction, type Cover } from './cover'
import type { Mob, Player, Point, Resource, Tank, registry } from './ecs'
import { along, alive, clamp, dist, pos } from './math'
import { cliff, height, water, inBounds, workshopSite } from './terrain'

export const forms = ['坦克', '重炮机甲', '突袭机甲', '两栖机甲', '飞行机甲']
export const vehicles = ['坦克', '重型坦克', '跑车', '装甲车', '战机']
export const weaponDelay = [0.62, 0.84, 0.31, 0.4, 0.32]
export function altitude(tank: Tank) {
  const t = tank.lift ?? 0
  if (tank.crossing) return tank.crossing.lift
  return 182 * t * t * (3 - 2 * t)
}
export const shiftTime = 1.16
export const clearanceTime = 14
export const garagePad = pos(workshopSite.x + 84, workshopSite.y + 104)
export const atGarage = (o: Point) => dist(o, workshopSite) <= 155
export const shifting = (tank: Tank, time: number) =>
  tank.shiftAt !== undefined && time - tank.shiftAt < shiftTime
export const formName = (tank: Tank) => (tank.vehicle ? vehicles : forms)[tank.mode]
export const changingAltitude = (tank: Tank) => (tank.lift ?? 0) !== Number(!!tank.flying)
export const melee = (tank: Tank) => tank.mode === 2 && !tank.vehicle
export const machineRange = (tank: Tank) => (melee(tank) ? 138 : [390, 480, 290, 385, 430][tank.mode])
export const driveSpeed = (tank: Tank) =>
  (tank.vehicle
    ? [155, 198, 420, 265, tank.flying ? 490 : 185]
    : [155, 138, 290, 190, tank.flying ? 305 : 182])[tank.mode]

// A short, committed crossing between two safe points. Never phase through trees or lakes.
export function approachLedge(o: Tank, p: Player, dx: number, dy: number, cover: Cover[]) {
  if (!o.mode || o.vehicle || o.flying || o.lift || o.crossing) return
  const d = Math.hypot(dx, dy)
  if (d < 0.32) return
  const from = pos(p.x, p.y),
    at = (step: number) => pos(from.x + (dx * step) / d, from.y + (dy * step) / d)
  const edge = at(10)
  if (!cliff(edge.x, edge.y) || water(p.x, p.y)) return
  const start = height(p.x, p.y)
  for (let step = 4; step <= 124; step += 4) {
    const probe = at(step)
    if (!inBounds(probe.x, probe.y) || water(probe.x, probe.y)) return
    if (step <= 10 || cliff(probe.x, probe.y)) continue
    const to = at(step + 16)
    for (let j = step + 4; j <= step + 16; j += 4) {
      const v = at(j)
      if (!inBounds(v.x, v.y) || water(v.x, v.y) || cliff(v.x, v.y)) return
    }
    const change = height(to.x, to.y) - start
    if (Math.abs(change) < 12 || obstruction(p, to, cover, 23) !== Infinity) return
    o.crossing = { from, to, up: change > 0, phase: 0, lift: 0 }
    o.facing = Math.atan2(dx, dy)
    p.angle = Math.atan2(dy, dx)
    o.action = undefined
    return
  }
}

export function crossLedge(o: Tank, p: Player, dt: number, time: number) {
  const path = o.crossing!
  const t = (path.phase = Math.min(1, path.phase + dt / (path.up ? 0.84 : 0.66)))
  const u = clamp((t - 0.12) / 0.88, 0, 1)
  const travel = path.up ? u * u * (3 - 2 * u) : u
  Object.assign(p, along(path.from, path.to, travel))
  const a = height(path.from.x, path.from.y),
    b = height(path.to.x, path.to.y)
  // Pull up ahead of the feet, or leave the lip with upward velocity before falling.
  const z = path.up
    ? a + (b - a) * (1 - (1 - u) ** 2) + 16 * Math.sin(Math.PI * u)
    : a + (b - a) * u * u + 140 * u * (1 - u)
  path.lift = Math.max(0, z - height(p.x, p.y))
  if (t < 1) return false
  o.crossing = undefined
  o.landedAt = time
  return true
}

// Use the same forward ray for an empty shot, a hit and the visible tracer.
// Take a snapshot of the first obstacle before clearing it, so cover protects this frame.
export function shoot(
  tank: Tank,
  pilot: Player,
  time: number,
  { mobs, cover, nodes }: ReturnType<typeof registry>,
  hit: (mob: Mob) => void,
  burst: (o: Resource) => void,
) {
  const dx = Math.cos(pilot.angle),
    dy = Math.sin(pilot.angle)
  const range = machineRange(tank)
  const end = pos(pilot.x + dx * range, pilot.y + dy * range)
  function breakNode(n: Resource) {
    n.hp = 0
    n.regrow = clearanceTime
    burst(n)
  }
  const ahead = (o: Point) => (o.x - pilot.x) * dx + (o.y - pilot.y) * dy
  if (melee(tank)) {
    function inArc(o: Point) {
      const d = dist(o, pilot)
      return d <= range && ahead(o) > d * 0.32
    }
    tank.action = { ...end, at: time }
    for (const m of mobs) if (alive(m) && inArc(m)) hit(m)
    for (const n of nodes) if (alive(n) && inArc(n)) breakNode(n)
    return
  }
  let fraction = 1
  let victim: Mob | undefined, resource: Resource | undefined
  for (const m of mobs) {
    if (!alive(m) || ahead(m) < 0) continue
    const t = contact(pilot, end, m, bossType(m.type) ? 43 : 24)
    if (t < fraction) {
      fraction = t
      victim = m
    }
  }
  for (const n of cover) {
    if (!alive(n) || ahead(n) < 0) continue
    const t = contact(pilot, end, n, radius(n) + 6)
    if (t <= fraction) {
      fraction = t
      victim = undefined
      resource = n.regrow !== undefined ? (n as Resource) : undefined
    }
  }
  const impact = along(pilot, end, clamp(fraction, 0.01, 1))
  tank.action = { ...impact, at: time }
  if (victim) hit(victim)
  if (resource) breakNode(resource)
  if (tank.mode === 1 && (victim || fraction === 1)) {
    for (const m of mobs) if (m !== victim && alive(m) && ahead(m) > 0 && dist(m, impact) < 148) hit(m)
    for (const n of nodes) if (alive(n) && ahead(n) > 0 && dist(n, impact) < 95) breakNode(n)
  }
}
