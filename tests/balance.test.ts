import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/simulation'
import { xpRequired } from '../src/combat'
import { loadTrial } from '../src/scenario'

function arena() {
  const g = createGame()
  for (const m of [...g.ecs.mobs, ...g.ecs.nodes]) g.ecs.world.remove(m)
  Object.assign(g.read().p, { x: -1200, y: 0 })
  return g
}
test('passing waves do not provoke a wild boss. Luring starts a real fight without free rewards', () => {
  const g = arena(),
    s = g.read()
  const boss = g.enemy(200, 0, '牛头人'),
    wolf = g.enemy(163, 0, '兽', true)
  boss.recovery = 20
  g.update(0.01)
  assert.equal(boss.hp, boss.max)
  assert.equal(wolf.hp, wolf.max)
  Object.assign(s.p, { x: 25, y: 0 })
  wolf.hp = 1
  g.update(0.02)
  assert.equal(boss.hp < boss.max, true)
  g.update(0.02)
  assert.equal(wolf.hp <= 0, true)
  assert.equal(g.read().kills, 0)
  assert.equal(s.p.xp, 0)
  assert.equal(s.bag[2], 12)
  assert.equal(g.read().fallen.length, 1)
})
test('a monster kill starts the den timer without loot', () => {
  const g = arena(),
    s = g.read()
  const boss = g.enemy(200, 0, '牛头人')
  Object.assign(boss, { den: 7, leader: true, hp: 1, cd: 4, recovery: 10 })
  g.enemy(170, 0, '兽', true)
  Object.assign(s.p, { x: 25, y: 0 })
  g.update(0.02)
  assert.equal(s.respawns[7] > 480, true)
  assert.equal(s.drops.length, 0)
  assert.equal(s.p.xp, 0)
})
test('rage wears off, and a nearby player is still at risk', () => {
  const g = arena()
  const boss = g.enemy(200, 0, '牛头人'),
    wolf = g.enemy(260, 0, '兽', true)
  boss.recovery = 20
  wolf.stunUntil = 100
  boss.rageUntil = 8
  Object.assign(g.read().p, { x: 170, y: 0 })
  g.update(0.02)
  assert.equal(g.read().p.hp < 100, true)
  g.read().p.x = -1200
  boss.cd = 0
  g.update(0.02)
  assert.equal(wolf.hp < wolf.max, true)
  const hp = wolf.hp
  g.update(9)
  assert.equal(wolf.hp, hp)
})
test('king scales at wave spawn and higher levels cost more', () => {
  const g = arena()
  assert.equal(xpRequired(1), 40)
  assert.equal(xpRequired(5), 300)
  g.join(2, 'mage')
  g.challenge()
  assert.equal(g.read().mobs.find((o) => o.type === '王')?.max, 12600)
})
test('a raider follows beyond normal awareness, then returns to the fire', () => {
  const g = arena()
  const m = g.enemy(320, 0, '兽', true)
  g.read().p.x = 500
  g.update(0.01)
  assert.equal(m.x > 320, true)
  g.read().p.x = 760
  const x = m.x
  g.update(0.1)
  assert.equal(m.x > x, true)
  g.read().p.x = -1200
  g.update(0.1)
  assert.equal(m.x < x + 12, true)
})
test('lure trial can start a faction fight without an attack button', () => {
  const g = createGame()
  loadTrial(g, 'lure')
  g.input.keys.d = true
  const bull = g.read().mobs.find((m) => m.type === '牛头人')!
  for (let i = 0; i < 180; i++) g.update(0.02)
  assert.equal(bull.hp < bull.max, true)
})

test('repeated wave income is lower for automated kills than player attacks', () => {
  for (const auto of [false, true]) {
    const g = arena()
    const { bag, p } = g.read()
    Object.assign(p, { x: 100, y: 0 })
    if (auto) {
      bag.fill(100)
      g.plan('塔')
      g.place({ x: 125, y: 10 })
    }
    const gold = bag[2]
    g.enemy(160, 0, '兽', true).hp = 1
    if (!auto) g.press(' ')
    for (let i = 0; i < 22; i++) g.update(0.01)
    assert.equal(bag[2] - gold, auto ? 1 : 2)
    assert.equal(p.xp, auto ? 4 : 10)
  }
})
