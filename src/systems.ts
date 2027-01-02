import { kingPhase, kingTurn } from './hornKing'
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
          const bag = owner(b).bag
          const slot = b.cargo === '木' ? 0 : 1
          bag[slot] += 2
          if (bag[slot] >= 60) b.cd = Math.max(b.cd, 12)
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
      const x = b.x,
        y = b.y,
        d = dist(b, target)
      if (d > 500) Object.assign(b, { x: target.x, y: target.y })
      else if (d > 60) travel(b, target, dt * Math.min(320, (d - 60) * 6), time, true)
      const flying = Math.hypot(b.x - x, b.y - y) > dt * 12
      const aim = b.petCast && time - b.petCast.at < 0.52 ? b.petCast : flying ? b : target
      const heading = Math.atan2(aim.x - x, aim.y - y),
        a = b.facing ?? heading
      b.facing = a + Math.atan2(Math.sin(heading - a), Math.cos(heading - a)) * (1 - Math.exp(-dt * 13))
      b.glide = ((b.glide ?? 0) - (flying ? 1 : 0)) * Math.exp(-dt * 8) + (flying ? 1 : 0)
    }
  }
  function healingSystem(dt: number, time: number) {
    for (const b of ecs.healers) {
      if (b.reviveAt) continue
      const p = owner(b)
      b.healing -= dt
      if (alive(p) && b.healing <= 0 && dist(p, b) < 130) {
        p.hp = Math.min(p.max, p.hp + 5)
        b.healing = 4
        b.petCast = { x: p.x, y: p.y, at: time, heal: true }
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
      if (b.type === '紫角兽' && !victim.leader && victim.type !== '王' && !wildBoss(victim.type))
        victim.stunUntil = Math.max(victim.stunUntil ?? 0, time + 0.36)
      if (b.tower === 0) victim.chillUntil = Math.max(victim.chillUntil ?? 0, time + 2)
      if (b.follow !== undefined) {
        if (!b.petCast?.heal || time - b.petCast.at > 0.55)
          b.petCast = { x: victim.x, y: victim.y, at: time, heal: false }
      } else beam(b, victim, b.tower !== undefined ? towers[b.tower].color : '#8ce8fa')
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
  const strike = (victim: Mob, n: number) => hit(victim, n, 'enemy')
  const bossTurn = bossAI(ecs, nav, party, base, damage, fireSpine, strike)
  // A passing wave cannot start a fight. Only raiders drawn off the road by a player can.
  const grudges = new WeakMap<Mob, Mob>()
  function clash(m: Mob, foe: Mob, step: number, time: number) {
    const d = dist(m, foe)
    const reach = m.type === '棘兽' ? 210 : 52
    if (
      d > reach ||
      Math.abs(height(m.x, m.y) - height(foe.x, foe.y)) > 25 ||
      obstruction(m, foe, cover) !== Infinity
    ) {
      travel(m, foe, step * (m.raid ? 130 : 95), time)
    } else {
      m.facing = Math.atan2(foe.x - m.x, foe.y - m.y)
      if (m.cd <= 0) {
        m.cd = m.type === '棘兽' ? 2 : 1.1
        beam(m, foe, m.raid ? '#ff8256' : '#e499ff')
        strike(foe, m.raid ? Math.round((m.type === '棘兽' ? 10 : 7) * (m.attackScale ?? 1)) : 16)
        if (!wildBoss(foe.type)) grudges.set(foe, m)
      }
    }
  }
  const king = kingTurn(ecs, base, party, damage)
  const skills = enemySkills(ecs, nav, p, base, damage, beam, party)
  function enemySystem(dt: number, time: number, ward: boolean) {
    const living = party.filter((o) => alive(o) && !o.visit)
    const leaders = mobs.filter((o) => !o.raid && (wildBoss(o.type) || (o.leader && special(o))))
    for (let m of mobs) {
      m.flash -= dt
      if (!alive(m) || m.dummy) continue
      if ((m.frogUntil ?? 0) > time || (m.stunUntil ?? 0) > time) {
        // An interrupted skill still recharges during crowd control.
        if (m.recovery !== undefined) m.recovery -= dt
        continue
      }
      const step = (m.rootUntil ?? 0) > time ? 0 : (m.chillUntil ?? 0) > time ? dt * 0.5 : dt
      const p = living.length === 1 ? living[0] : (nearest(m, living) ?? party[0])
      if (ward && m.raid && !living.length) continue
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
            m.alertedUntil = m.rageUntil = 0
            grudges.delete(m)
          }
          continue
        }
        if ((!alive(p) || dist(p, m) > 410) && distance < 15 && m.hp < m.max)
          m.hp = Math.min(m.max, m.hp + dt * m.max * 0.1)
      }
      if (wildBoss(m.type)) {
        bossTurn(m, m.type, p, dt, time, ward)
        continue
      }
      const distanceToPlayer = !p.visit && alive(p) ? dist(m, p) : Infinity
      if (m.raid && m.type !== '王' && distanceToPlayer < 230) m.luredUntil = time + 6
      const lured = (m.luredUntil ?? 0) > time
      if (!m.cast && m.type !== '王') {
        let foe = grudges.get(m)
        if (foe && (!alive(foe) || foe.retreat || dist(m, foe) > 330)) {
          grudges.delete(m)
          foe = undefined
        }
        if (!foe && lured) {
          let best = 110
          for (const leader of leaders) {
            if (!alive(leader) || leader.retreat) continue
            const d = dist(m, leader)
            if (
              d < best &&
              Math.abs(height(m.x, m.y) - height(leader.x, leader.y)) <= 25 &&
              obstruction(m, leader, cover) === Infinity
            ) {
              best = d
              foe = leader
            }
          }
        }
        if (foe) {
          clash(m, foe, step, time)
          continue
        }
      }
      if (special(m)) {
        skills.run(m, dt, time, p, ward)
        continue
      }
      const ranged = m.type === '棘兽'
      const boss = m.type === '王'
      if (boss && king(m, dt, time, p)) continue
      let t =
        distanceToPlayer <
        awareness(m, time, lured ? 550 : ranged ? 340 : boss ? 245 : m.raid ? 160 : 260)
          ? p
          : m.raid
            ? base
            : null
      if (ward && m.raid) t = p
      if (ranged && t === p && dist(m, p) <= 310) {
        m.facing = Math.atan2(p.x - m.x, p.y - m.y)
        if (m.cd <= 0) fireSpine(m, p)
        continue
      }
      m.facing = undefined
      const wall = ward ? undefined : nearest(m, builds, 64)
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
          step * (boss ? 47 + kingPhase(m) * 11 : lured && t === p ? 120 : flank ? 108 : 68),
          time,
        )
      } else if (m.cd <= 0) {
        const attack = boss ? attacks.王 : ranged ? attacks.棘兽 : attacks.兽
        m.cd = attack.interval
        if (boss) m.facing = Math.atan2(t.x - m.x, t.y - m.y)
        else beam(m, t, '#ff715d')
        damage(
          t,
          Math.round(attack.melee * (boss ? 1 + 0.22 * (kingPhase(m) - 1) : (m.attackScale ?? 1))),
        )
      }
    }
  }
  return function runUnits(dt: number, time: number, ward = false) {
    for (const h of helpers)
      if (h.reviveAt && h.reviveAt <= time) {
        h.hp = h.max
        h.reviveAt = undefined
        Object.assign(h, pos(owner(h).x, owner(h).y))
      }
    for (const o of ecs.cooldowns) o.cd -= dt
    collectionSystem(dt)
    followSystem(dt, time)
    healingSystem(dt, time)
    patrol(dt, time)
    defenseSystem(time)
    enemySystem(dt, time, ward)
  }
}
