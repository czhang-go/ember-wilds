import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, type Game } from '../src/simulation'
import { heroes, roster, skills, skillStats, type Hero } from '../src/heroes'
import { power } from '../src/combat'
import { loadTrial } from '../src/scenario'
function arena(id: Hero) {
  const g = createGame()
  g.start(id)
  const { nodes, mobs, p } = g.read()
  for (const e of [...nodes, ...mobs]) g.ecs.world.remove(e)
  Object.assign(p, { x: 0, y: 0, angle: 0 })
  return g
}
function run(g: Game, t: number) {
  for (let i = 0; i < Math.round(t * 120); i++) g.update(1 / 120)
}
test('five original heroes have three distinct skills each and their own basic attack', () => {
  const all = roster.flatMap((id) => heroes[id].skills)
  assert.equal(new Set(all).size, 15)
  for (const id of roster) {
    const g = arena(id)
    const { p, mobs } = g.read()
    const hero = heroes[id]
    assert.equal(p.hp, hero.hp)
    g.enemy(58, 0)
    g.press(' ')
    run(g, 0.19)
    assert.equal(mobs[0].hp, 52 - (p.bow ? hero.bow : hero.sword))
    p.gun++
    assert.equal(power(p, 'bow'), hero.bow + 5)
  }
})
test('target preview cancels without using cooldown and does not leak a normal attack', () => {
  const g = arena('mage')
  const { p } = g.read()
  g.press('z')
  assert.equal(p.targeting, 0)
  g.click({ x: 450, y: 0 })
  assert.equal(p.fields.length, 0)
  assert.equal(p.cooldowns[0], 0)
  g.cancel()
  assert.equal(p.targeting, null)
  g.press('z')
  g.click({ x: 240, y: 0 })
  assert.equal(p.fields[0].x, 240)
  assert.equal(g.input.held, false)
  assert.ok(!g.cast(0, p))
  assert.equal(p.cooldowns[0], 13)
  g.start('guard')
  assert.deepEqual(g.read().p.cooldowns, [0, 0, 0])
  assert.equal(g.read().p.fields.length, 0)
})
test('blizzard slows and damages inside the target circle, sparing distant wildlife', () => {
  const g = arena('mage')
  g.enemy(208, 0)
  g.enemy(180, 45, '鹿')
  g.enemy(-210, 0)
  const { mobs } = g.read()
  const wolf = mobs.find((m) => m.x === 208)!,
    deer = mobs.find((m) => m.type === '鹿')!,
    far = mobs.find((m) => m.x < 0)!
  g.cast(0, wolf)
  run(g, 0.75)
  assert.equal(wolf.hp, 36)
  assert.equal(far.hp, 52)
  assert.ok(wolf.x > 180 && far.x > -170)
  assert.equal(deer.hp, deer.max)
})
test('eight radial fireballs hit in distinct directions and stop at cover', () => {
  const g = arena('mage')
  g.enemy(150, 0)
  g.enemy(0, 150)
  g.ecs.world.add({ type: '木', x: 85, y: 0, hp: 3, size: 1, regrow: 0 })
  const { p, mobs } = g.read()
  g.press('x')
  assert.equal(p.fireballs.length, 8)
  run(g, 0.45)
  assert.equal(mobs.find((m) => m.home.y === 0)?.hp, 52)
  assert.equal(mobs.find((m) => m.home.x === 0)?.hp, 17)
})
test('frog interrupts a giant, blocks all its attacks for four seconds, excludes bosses', () => {
  const g = arena('mage')
  g.enemy(62, 0, '岩炉巨像')
  const { p, mobs } = g.read()
  run(g, 0.1)
  assert.ok(mobs[0].cast)
  assert.ok(g.cast(2, mobs[0]))
  assert.equal(mobs[0].cast, undefined)
  run(g, 3.9)
  assert.equal(p.hp, p.max)
  run(g, 2)
  assert.ok(p.hp < p.max)
  const boss = arena('mage')
  boss.enemy(90, 0, '王')
  assert.ok(!boss.cast(2, { x: 90, y: 0 }))
  assert.equal(boss.read().p.cooldowns[2], 0)
})
test('wheel has travel time and repeated hits, rain hits three times, haste increases speed', () => {
  for (const [i, damage] of [90, 60].entries()) {
    const g = arena('ranger')
    g.enemy(120, 0, '岩炉巨像')
    const { mobs } = g.read()
    mobs[0].stunUntil = 5
    g.cast(i, mobs[0])
    run(g, 0.19)
    assert.equal(mobs[0].hp, 172)
    run(g, 3.5)
    assert.equal(mobs[0].hp, 172 - damage)
  }
  const g = arena('ranger')
  g.press('c')
  g.input.keys.d = true
  run(g, 0.6)
  assert.ok(g.read().p.x > 130)
})
test('heavy armor, ward, quake and moving spin each affect combat', () => {
  const g = arena('guard')
  const { p, mobs } = g.read()
  g.enemy(40, 0)
  run(g, 0.04)
  assert.equal(p.max - p.hp, 3)
  g.press('x')
  run(g, 1.1)
  assert.equal(p.max - p.hp, 5)
  g.press('z')
  run(g, 0.1)
  assert.ok(mobs[0].stunUntil! > 1)
  assert.equal(mobs[0].hp, 14)
  g.press('c')
  run(g, 0.02)
  assert.equal(mobs.length, 0)
})
test('healing restores health to wounded and downed team members, never enemies', () => {
  const g = arena('sage')
  const { p, bag, helpers } = g.read()
  bag.fill(100)
  assert.ok(
    g
      .recipes()
      .find((r) => r.name === '战斗机器人')!
      .buy(),
  )
  const bot = helpers[0]
  Object.assign(bot, { x: 65, y: 0, hp: 5 })
  p.hp = 35
  p.spines.push({ x: 97, y: 0, angle: Math.PI, z: 24, slope: 0, life: 1 })
  run(g, 0.08)
  assert.equal(bot.hp, 0)
  assert.ok(bot.reviveAt)
  assert.ok(g.cast(0, { x: 0, y: 0 }))
  run(g, 0.05)
  assert.equal(bot.hp, 6)
  assert.equal(bot.reviveAt, undefined)
  run(g, 4)
  assert.equal(p.hp, 83)
})
test('roots hold enemies in place and volley acquires multiple visible targets', () => {
  const g = arena('sage')
  g.enemy(180, 0)
  g.enemy(195, 20)
  const { p, mobs } = g.read()
  g.cast(1, { x: 200, y: 0 })
  run(g, 0.62)
  assert.deepEqual(
    mobs.map((m) => m.hp),
    [40, 40],
  )
  assert.ok(mobs.every((m) => m.x >= 180))
  g.cast(2)
  assert.equal(p.bolts.length, 2)
  run(g, 0.4)
  assert.equal(mobs.length, 0)
})
test('switching at camp preserves progression, vehicle trials and active cooldowns cannot be bypassed', () => {
  const g = arena('ranger')
  const { p } = g.read()
  p.gun = 4
  p.hp = 50
  assert.ok(g.chooseHero('mage'))
  assert.equal(p.gun, 4)
  assert.equal(p.hp, 41)
  p.x = 330
  assert.ok(!g.chooseHero('guard'))
  p.x = 0
  g.press('x')
  assert.ok(!g.chooseHero('guard'))
  run(g, 8.1)
  assert.ok(g.chooseHero('guard'))
  loadTrial(g, 'tank')
  assert.ok(g.read().riding)
  assert.ok(!g.cast(0))
  assert.ok(!g.chooseHero('ranger'))
})

test('all skills grow from their original values and range, control and cooldown have limits', () => {
  for (const hero of roster)
    for (const kind of heroes[hero].skills) {
      const at = (lv: number) => skillStats(kind, { lv, gun: 1 })
      const base = at(1),
        second = at(2),
        high = at(100)
      assert.equal(base.range, skills[kind].range)
      assert.equal(base.radius, skills[kind].radius)
      assert.equal(base.cd, skills[kind].cd)
      assert.ok(second.cd < base.cd)
      assert.equal(high.cd, (base.cd * 6) / 10)
      if (base.range) assert.ok(second.range > base.range)
      else assert.equal(high.range, 0)
      if (kind !== 'haste' && kind !== 'ward') assert.ok(second.radius > base.radius)
      assert.equal(high.radius, Math.round(base.radius * 1.5))
      assert.equal(high.range, Math.round(base.range * 1.5))
      assert.ok(
        second.damage > base.damage || second.healing > base.healing || second.seconds > base.seconds,
        kind,
      )
      assert.equal(high.seconds, at(11).seconds)
      assert.ok(high.cd > high.seconds)
    }
})

test('kills level up the next cast while an active spell and its cooldown retain their original stats', () => {
  const g = arena('mage'),
    { p } = g.read()
  for (const x of [140, 180]) g.enemy(x, 0).hp = 1
  assert.ok(g.cast(0, { x: 150, y: 0 }))
  run(g, 0.05)
  assert.equal(p.lv, 2)
  assert.equal(p.fields[0].radius, 142)
  assert.equal(p.fields[0].damage, 8)
  assert.ok(p.cooldowns[0] > 12.9)
  run(g, 13)
  assert.ok(g.cast(0, { x: 395, y: 0 }))
  assert.equal(p.cooldowns[0], 12.6)
  assert.equal(p.fields[0].radius, 148)
  assert.equal(p.fields[0].damage, 9)
})

test('level six blizzard uses the expanded cast and hit boundaries, then recharges sooner', () => {
  const g = arena('mage'),
    { p } = g.read()
  p.lv = 6
  assert.ok(!g.cast(0, { x: 457, y: 0 }))
  assert.equal(p.cooldowns[0], 0)
  const near = g.enemy(456, 169),
    far = g.enemy(456, 171)
  assert.ok(g.cast(0, { x: 456, y: 0 }))
  assert.equal(p.cooldowns[0], 11.1)
  run(g, 0.05)
  assert.equal(near.hp, 39)
  assert.equal(far.hp, 52)
  run(g, 11.1)
  assert.ok(g.cast(0, p))
})

test('the skill trial lets one blizzard cover all three wolves and preserves the normal start', () => {
  const g = createGame()
  assert.ok(loadTrial(g, 'skills'))
  const { p, mobs } = g.read()
  const wolves = mobs.filter((m) => m.type === '兽' && m.y === p.y - 305)
  assert.equal(wolves.length, 3)
  assert.equal(p.lv, 6)
  assert.equal(p.max, 142)
  assert.ok(g.cast(0, { x: p.x, y: p.y - 305 }))
  run(g, 0.05)
  assert.deepEqual(
    wolves.map((m) => m.hp),
    [39, 39, 39],
  )
  g.start()
  assert.equal(g.read().p.lv, 1)
})

test('stronger fireballs travel farther and reach enemies outside the old blast', () => {
  const g = arena('mage'),
    { p } = g.read()
  p.lv = 6
  const direct = g.enemy(370, 0),
    splash = g.enemy(347, 60),
    far = g.enemy(347, 67)
  for (const m of [direct, splash, far]) m.stunUntil = 3
  assert.ok(g.cast(1))
  p.lv = 1
  run(g, 1)
  assert.deepEqual([direct.hp, splash.hp, far.hp], [2, 2, 52])
  assert.equal(p.fireballs.length, 0)
})

test('level six healing, star arrows, control and personal buffs use the caster level', () => {
  const g = arena('sage'),
    { p } = g.read()
  p.lv = 6
  p.hp = 1
  assert.ok(g.cast(0, { x: 178, y: 0 }))
  run(g, 4.1)
  assert.equal(p.hp, 89)
  const target = g.enemy(390, 0)
  assert.ok(g.cast(2))
  assert.equal(p.bolts[0].target, target)
  assert.equal(p.bolts[0].damage, 51)
  run(g, 0.05)
  assert.equal(target.hp, target.max)
  run(g, 1)
  assert.equal(target.hp, target.max - 51)
  const mage = arena('mage')
  mage.read().p.lv = 6
  const frog = mage.enemy(360, 0)
  assert.ok(mage.cast(2, frog))
  assert.equal(frog.frogUntil, 5)
  const guard = arena('guard')
  guard.read().p.lv = 6
  const wolf = guard.enemy(161, 0, '岩炉巨像')
  assert.ok(guard.cast(0))
  run(guard, 0.02)
  assert.ok(wolf.stunUntil! > 2)
  assert.equal(wolf.hp, 172 - 53)
  assert.ok(guard.cast(1))
  assert.equal(guard.read().p.fields.at(-1)?.duration, 6)
  const ranger = arena('ranger')
  ranger.read().p.lv = 6
  assert.ok(ranger.cast(2))
  assert.equal(ranger.read().p.fields[0].duration, 6)
})

test('mana is spent on success only and refills faster by the fire', () => {
  const g = arena('mage'),
    { p } = g.read()
  g.cast(0)
  assert.equal(p.mana, 100)
  assert.equal(g.cast(0, { x: 9000, y: 0 }), false)
  assert.equal(p.mana, 100)
  assert.equal(g.cast(0, { x: 0, y: 0 }), true)
  assert.equal(p.mana, 82)
  p.mana = 0
  assert.equal(g.cast(1), false)
  g.update(0.5)
  assert.equal(p.mana, 5)
  p.x = 500
  g.update(0.5)
  assert.equal(p.mana, 6)
})

test('star guide pulls a foe, powers up a friend and breaks the link by blinking out', () => {
  const g = arena('link'),
    { p } = g.read()
  g.join(2, 'guard')
  const mate = g.read().party[1]
  Object.assign(mate, { x: -170, y: 0 })
  g.enemy(150, 0)
  const m = g.read().mobs[0]
  g.cast(0, m)
  assert.equal(m.x, 150)
  run(g, 0.25)
  assert.ok(m.x > 50 && m.x < 150)
  run(g, 0.12)
  assert.ok(m.x < 50 && m.stunUntil)
  g.cast(2, mate)
  g.update(0.01)
  assert.ok(mate.boosted)
  g.cast(1, { x: 175, y: 0 })
  g.update(0.01)
  assert.equal(p.x, 175)
  assert.ok(!mate.boosted && !p.link)
})
test('drag wall stops at budget, fire upgrades and repairs charge the owner', () => {
  const g = arena('ranger'),
    { p, base, builds } = g.read()
  p.bag[0] = 7
  g.plan('墙')
  g.wallLine({ x: 105, y: 90 }, { x: 260, y: 90 })
  assert.equal(builds.length, 2)
  assert.equal(p.bag[0], 1)
  p.bag.fill(100)
  p.durability = 0
  for (const name of ['升级营火', '修复武器'])
    g.recipes()
      .find((r) => r.name === name)!
      .buy()
  assert.equal(base.max, 550)
  assert.equal(p.durability, 100)
})
