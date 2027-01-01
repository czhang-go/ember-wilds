import { towers } from './towers'
import { bossAI, wildBoss } from './bosses'
import { attacks } from './combat'
import { scoutSystem } from './scouts'
import { awareness, special, enemySkills } from './enemies'
import type { DamageSource, Entity, Health, Player, Point, Resource, Mob, registry } from './ecs'
import type { Navigator } from './navigation'
import { nearest, pos, alive, dist } from './math'
import { height } from './terrain'
import { obstruction } from './cover'

interface Actions {
  harvest: (resource: Resource, worker: Entity) => void
  hit: (mob: Mob, amount: number, source: DamageSource, owner?: number) => void
  damage: (target: Entity & Health, amount: number, ranged?: boolean) => void
  beam: (a: Point, b: Point, color: string) => void
  fireSpine: (m: Mob, target: Player) => void
}

// Bind the current run's actors once. Queries remain live as entities gain/lose components.
export function unitSystems(
  ecs: ReturnType<typeof registry>,
  nav: Navigator,
  p: Player,
  base: Entity & Health,
  actions: Actions,
  party: Player[] = [p],
) {
  const { nodes, cover, builds, helpers, mobs } = ecs
  const { move, travel } = nav
  const { harvest, hit, damage, beam, fireSpine } = actions
  const owner = (unit: { owner?: number }) => party.find((o) => o.seat === unit.owner) ?? p
  const jobs = new WeakMap<Entity, Resource>()
  function collectionSystem(dt: number) {
    for (const b of ecs.collectors) {
      if (b.reviveAt) continue
      if (b.cargo) {
        const dock = nearest(
          b,
          builds.filter((f) => f.type === '工厂' && alive(f)),
        )
        if (!dock) continue
        if (dist(b, dock) > 39) move(b, dock, dt * 150, true, 0)
        else {
          owner(b).bag[b.cargo === '木' ? 0 : 1] += 4
          b.cargo = undefined
          beam(b, dock, '#8dffc1')
        }
        continue
      }
      let o = jobs.get(b)
      if (!o || !alive(o)) {
        o = nearest(
          b,
          nodes.filter((n) => alive(n) && !n.crystal),
        )
        if (o) jobs.set(b, o)
      }
      if (o && dist(b, o) > 70) move(b, o, dt * 125, true, 0)
      else if (o && b.cd <= 0) {
        harvest(o, b)
        b.cd = b.harvester.interval
      }
    }
  }
  function followSystem(dt: number, time: number) {
    for (const b of helpers) {
      if (b.reviveAt || b.harvester || b.scout) continue
      const target = b.follow === false ? base : owner(b)
      if (dist(b, target) > 66) travel(b, target, dt * 285, time, true)
    }
  }
  function healingSystem(dt: number) {
    for (const b of ecs.healers) {
      if (b.reviveAt) continue
      const p = owner(b)
      b.healing -= dt
      if (alive(p) && b.healing <= 0 && dist(p, b) < 130) {
        p.hp = Math.min(p.max, p.hp + 5)
        b.healing = 4
        beam(b, p, '#6efecf')
      }
    }
  }
  function defenseSystem(time: number) {
    for (const b of ecs.defenders) {
      if (b.reviveAt || b.cd > 0) continue
      const target = b.companion ? (b.follow === false ? base : owner(b)) : b
      const weapon = b.defense
      let range = weapon.range,
        victim: Mob | undefined
      for (const m of mobs) {
        if (m.type === '鹿' || !alive(m)) continue
        const d = (target.x - m.x) ** 2 + (target.y - m.y) ** 2
        if (d >= range * range || (m.den !== undefined && !nearest(m, party, 450))) continue
        if ((b.companion && dist(b, m) >= 350) || obstruction(b, m, cover) !== Infinity) continue
        victim = m
        range = Math.sqrt(d)
      }
      if (!victim) {
        b.cd = 0.12
        continue
      }
      if (b.tower === 0) victim.chillUntil = Math.max(victim.chillUntil ?? 0, time + 2)
      beam(
        b,
        victim,
        b.tower !== undefined ? towers[b.tower].color : b.follow !== undefined ? '#ffa958' : '#8ce8fa',
      )
      if (weapon.splash)
        for (const other of mobs)
          if (
            other !== victim &&
            other.type !== '鹿' &&
            alive(other) &&
            dist(other, victim) < (b.tower === 2 ? 120 : 95)
          )
            hit(other, weapon.splash, 'ally', b.owner)
      hit(victim, weapon.damage, 'ally', b.owner)
      b.cd = weapon.interval
    }
  }
  const patrol = scoutSystem(ecs, nav, owner, hit)
  const bossTurn = bossAI(ecs, nav, party, base, damage, fireSpine)
  const skills = enemySkills(ecs, nav, p, base, damage, beam, party)
  function enemySystem(dt: number, time: number) {
    const living = party.filter(alive)
    for (let m of mobs) {
      m.flash -= dt
      if (!alive(m)) continue
      if ((m.frogUntil ?? 0) > time || (m.stunUntil ?? 0) > time) {
        // An interrupted skill still recharges during crowd control.
        if (m.recovery !== undefined) m.recovery -= dt
        continue
      }
      const step = (m.rootUntil ?? 0) > time ? 0 : (m.chillUntil ?? 0) > time ? dt * 0.5 : dt
      const p = living.length === 1 ? living[0] : (nearest(m, living) ?? party[0])
      if (m.type === '鹿') {
        if (alive(p) && dist(p, m) < 140) move(m, pos(2 * m.x - p.x, 2 * m.y - p.y), dt * 95)
        continue
      }
      if (m.den !== undefined) {
        const distance = dist(m, m.home)
        if (distance > 400 && !m.retreat) {
          m.retreat = true
          m.barrage = undefined
          m.cast = m.path = m.route = undefined
          m.facing = undefined
        }
        if (m.retreat) {
          if (distance > 12) travel(m, m.home, step * 130, time, m.type === '潮钳蟹')
          else {
            m.retreat = false
            m.hp = m.max
            m.alertedUntil = 0
          }
          continue
        }
        if ((!alive(p) || dist(p, m) > 410) && distance < 15 && m.hp < m.max)
          m.hp = Math.min(m.max, m.hp + dt * m.max * 0.1)
      }
      if (wildBoss(m.type)) {
        bossTurn(m, m.type, p, dt, time)
        continue
      }
      if (special(m)) {
        skills.run(m, dt, time, p)
        continue
      }
      const ranged = m.type === '棘兽'
      const boss = m.type === '王'
      if (boss && skills.quake(m, dt, time, p)) continue
      let t =
        alive(p) && dist(m, p) < awareness(m, time, ranged ? 340 : m.raid ? 160 : 260)
          ? p
          : m.raid
            ? base
            : null
      if (ranged && t === p && dist(m, p) <= 310) {
        m.facing = Math.atan2(p.x - m.x, p.y - m.y)
        if (m.cd <= 0) fireSpine(m, p)
        continue
      }
      m.facing = undefined
      const wall = nearest(m, builds, 64)
      if (wall && Math.abs(height(m.x, m.y) - height(wall.x, wall.y)) <= 25) t = wall
      if (!t) {
        travel(m, m.home, step * 68, time)
        continue
      }
      if (
        dist(m, t) > (boss ? 75 : 48) ||
        Math.abs(height(m.x, m.y) - height(t.x, t.y)) > 25 ||
        obstruction(m, t, cover) !== Infinity
      ) {
        // Late-wave wolves split to approach from the flanks before closing in.
        const flank = m.packAttack && !ranged && t === p && dist(m, t) > 96
        const a = Math.atan2(t.y - m.y, t.x - m.x) + ((m.home.y % 2 ? 1 : -1) * Math.PI) / 2
        travel(
          m,
          flank ? pos(t.x + Math.cos(a) * 64, t.y + Math.sin(a) * 64) : t,
          step * (boss ? 40 : flank ? 108 : 68),
          time,
        )
      } else if (m.cd <= 0) {
        const attack = boss ? attacks.王 : ranged ? attacks.棘兽 : attacks.兽
        m.cd = attack.interval
        beam(m, t, '#ff715d')
        damage(t, Math.round(attack.melee * (m.attackScale ?? 1)))
      }
    }
  }
  return function runUnits(dt: number, time: number) {
    for (const h of helpers)
      if (h.reviveAt && h.reviveAt <= time) {
        h.hp = h.max
        h.reviveAt = undefined
        Object.assign(h, pos(owner(h).x, owner(h).y))
      }
    for (const o of ecs.cooldowns) o.cd -= dt
    collectionSystem(dt)
    followSystem(dt, time)
    healingSystem(dt)
    patrol(dt, time)
    defenseSystem(time)
    enemySystem(dt, time)
  }
}
