import { contact, radius } from './cover'
import type { Mob, Player, Point, Resource, Tank, registry } from './ecs'
import { along, alive, clamp, dist, pos } from './math'
import { workshopSite } from './terrain'

export const forms = ['坦克', '重炮机甲', '突袭机甲', '两栖机甲', '飞行机甲']
export const vehicles = ['坦克', '重型坦克', '跑车', '装甲车', '战机']
export const weaponDelay = [0.62, 0.84, 0.31, 0.4, 0.32]
export function altitude(tank: Tank) {
  const t = tank.lift ?? 0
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
export const driveSpeed = (tank: Tank) =>
  (tank.vehicle
    ? [155, 198, 420, 265, tank.flying ? 490 : 185]
    : [155, 138, 290, 190, tank.flying ? 305 : 182])[tank.mode]

// Use the same forward ray for an empty shot, a hit and the visible tracer.
// Take a snapshot of the first obstacle before clearing it, so cover protects this frame.
export function shoot(
  tank: Tank,
  pilot: Player,
  time: number,
  { mobs, cover, nodes }: ReturnType<typeof registry>,
  hit: (mob: Mob) => void,
  burst: (o: Point) => void,
) {
  const dx = Math.cos(pilot.angle),
    dy = Math.sin(pilot.angle)
  const range = melee(tank) ? 138 : [390, 480, 290, 385, 430][tank.mode]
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
    const t = contact(pilot, end, m, m.type === '王' ? 43 : 24)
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
