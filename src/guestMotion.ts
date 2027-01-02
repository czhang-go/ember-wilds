import { center, denRadius } from './den'
import { registry } from './ecs'
import { navigation, type Navigator } from './navigation'
import type { Game, Snapshot } from './simulation'
import type { Mob, Player, Point } from './ecs'
import { changingAltitude, shifting } from './mechs'
import { along, clamp, dist, pos, tau } from './math'

// Only the camera and rendered actors use these poses. Game.read() remains authoritative.
export function guestMotion(game: Game) {
  const history: (Point & { from: number; to: number })[] = []
  const poses = new WeakMap<Mob, Mob>()
  let mobs: Mob[] = []
  let actors = new Map<number, Player>()
  let moves: { body: Point; from: Point; to: Point }[] = []
  let last = 0,
    arrived = 0,
    span = 50
  let pilot: Player | undefined
  let error = pos(0, 0)
  let riding = false
  let room: Navigator | undefined
  let layout: number | undefined
  function advance(p: Player, s: Snapshot, x: number, y: number, ms: number) {
    const machine = s.riding ? s.tank : null
    const n = Math.ceil(ms / 10)
    for (let i = 0; i < n; i++) {
      game.movePlayer(p, machine, x, y, ms / n / 1000, s.time, room?.move)
      if (room && dist(p, center) > denRadius)
        Object.assign(p, along(center, p, denRadius / dist(p, center)))
    }
  }
  function receive(s: Snapshot, now: number, ack?: number) {
    const id = s.visit?.den ? (s.visit.layout ?? 0) : undefined
    const changed = layout !== id
    if (changed) {
      layout = id
      room = undefined
      if (id !== undefined) {
        const ecs = registry()
        for (const node of s.nodes) ecs.world.add({ ...node })
        room = navigation(ecs)
      }
    }
    const reset = changed || !arrived || now - arrived > 300 || riding !== s.riding || s.over
    span = reset ? 50 : clamp(span * 0.8 + (now - arrived) * 0.2, 35, 100)
    arrived = now
    riding = s.riding
    moves = []
    // Preserve identities for wildlife animations. Blend from the last displayed
    // position, even after a burst of packets or a skipped snapshot.
    function pose<T extends Point>(body: T | undefined, to: T) {
      if (!body) return { ...to }
      const from = pos(body.x, body.y)
      for (const key of Object.keys(body)) if (!Object.hasOwn(to, key)) Reflect.deleteProperty(body, key)
      Object.assign(body, to)
      const gap = dist(from, to)
      if (!reset && gap > 0 && gap < 90) moves.push({ body, from, to: pos(to.x, to.y) })
      return body
    }
    mobs = s.mobs.map((mob) => {
      const body = pose(poses.get(mob), mob)
      poses.set(mob, body)
      return body
    })
    const next = new Map<number, Player>()
    for (const p of s.party) if (p !== s.p) next.set(p.seat, pose(actors.get(p.seat), p))
    actors = next
    const tank = s.riding && s.tank
    const locked =
      (!!s.visit && !s.visit.den) ||
      !!s.visit?.species ||
      s.p.hp <= 0 ||
      (tank && (tank.crossing || changingAltitude(tank) || shifting(tank, s.time)))
    if (reset || locked || !pilot || pilot.hero !== s.p.hero || dist(pilot, s.p) > 95) {
      history.length = 0
      last = now
      error = pos(0, 0)
      pilot = locked ? undefined : { ...s.p }
      return
    }
    const previous = pilot
    pilot = { ...s.p }
    // Replay only inputs not yet reflected in the host position. Bound the
    // replay window so a lost connection cannot send a player across the map.
    const after = clamp(ack ?? now, now - 160, now)
    for (const h of history)
      if (h.to > after) advance(pilot, s, h.x, h.y, h.to - Math.max(after, h.from))
    error = pos(previous.x + error.x - pilot.x, previous.y + error.y - pilot.y)
    if (Math.hypot(error.x, error.y) > 60) error = pos(0, 0)
  }
  function present(s: Snapshot, now: number): Snapshot {
    const age = now - arrived
    const alpha = clamp(age / span, 0, 1)
    for (const { body, from, to } of moves) {
      body.x = from.x + (to.x - from.x) * alpha
      body.y = from.y + (to.y - from.y) * alpha
    }
    const { stick, keys } = game.input
    const x = stick?.x ?? Number(!!keys.d) - Number(!!keys.a)
    const y = stick?.y ?? Number(!!keys.s) - Number(!!keys.w)
    const ms = clamp(now - last, 0, 60)
    last = now
    let p = s.p
    if (pilot && !s.paused && !s.over && age < 300) {
      const delta = clamp(150 - age + ms, 0, ms)
      if (delta > 0) {
        history.push({ x, y, from: now - ms, to: now - ms + delta })
        while (history[0]?.to < now - 160) history.shift()
        advance(pilot, s, x, y, delta)
      }
      const decay = Math.exp(-ms / 48)
      error.x *= decay
      error.y *= decay
      const weight = clamp((300 - age) / 150, 0, 1)
      p = {
        ...p,
        x: p.x + (pilot.x + error.x - p.x) * weight,
        y: p.y + (pilot.y + error.y - p.y) * weight,
      }
      if ((x || y) && !p.swing && p.aim <= 0 && !p.work) p.angle = Math.atan2(y, x)
      if (x || y) {
        p.walk = Math.min(1, Math.hypot(pilot.vx, pilot.vy))
        p.stride += (dist(s.p, p) * tau) / 56
      }
    }
    const party = s.party.map((o) => (o === s.p ? p : (actors.get(o.seat) ?? o)))
    const driver = party.find((o) => o.seat === s.driver?.seat) ?? null
    const tank = s.tank && driver ? { ...s.tank, x: driver.x, y: driver.y } : s.tank
    return {
      ...s,
      p,
      party,
      driver,
      tank,
      mobs,
      fallen: s.fallen.map((f) => ({ ...f, mob: poses.get(f.mob) ?? f.mob })),
    }
  }
  return { receive, present }
}
