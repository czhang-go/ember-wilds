import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, type Game } from '../src/simulation'
import { heroes, roster, type Hero } from '../src/heroes'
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
test('four original heroes have three distinct skills each and their own basic attack', () => {
  const all = roster.flatMap((id) => heroes[id].skills)
  assert.equal(new Set(all).size, 12)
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
