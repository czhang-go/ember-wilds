import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, type Game } from '../src/simulation'
import { command, encoder, decoder } from '../src/party'
import { dist, pos } from '../src/math'

function empty(g: Game) {
  for (const o of [...g.read().mobs]) g.ecs.world.remove(o)
}
function run(g: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 50); i++) g.update(0.02)
}
test('solo death removes only gold once and blocks actions for 60 game seconds', () => {
  const g = createGame()
  empty(g)
  const { p, base, bag } = g.read()
  Object.assign(p, { x: 860, y: 800, lv: 6, hp: 0, gun: 3 })
  p.relics.push('boots')
  bag.splice(0, 5, 34, 44, 72, 6, 3)
  g.input.stick = pos(1, 0)
  run(g, 0.02)
  assert.equal(p.goldLost, 72)
  assert.equal(p.reviveAt, 60)
  assert.deepEqual(bag, [34, 44, 0, 6, 3])
  assert.equal(g.input.stick, undefined)
  assert.ok(!g.chooseHero('mage'))
  assert.ok(!g.cast(2))
  g.press('q')
  g.plan('墙')
  assert.equal(g.read().placing, null)
  assert.equal(bag[3], 6)
  bag[2] += 5
  run(g, 59.96)
  assert.equal(p.hp, 0)
  assert.equal(g.read().over, false)
  run(g, 0.02)
  assert.equal(p.hp, p.max)
  assert.equal(p.reviveAt, undefined)
  assert.equal(bag[2], 5)
  assert.equal(p.lv, 6)
  assert.equal(p.gun, 3)
  assert.deepEqual(p.relics, ['boots'])
  assert.ok(dist(p, base) < 135)
})
test('a guest cannot revive early via healing and receives their own inventory and timer', () => {
  const g = createGame()
  g.start('sage')
  empty(g)
  g.join(2, 'mage')
  const { p, party } = g.read()
  const guest = party[1]
  guest.bag.fill(88)
  guest.hp = 0
  assert.ok(g.cast(0, pos(0, 0)))
  run(g, 1)
  command(g, 2, ['key', 'q'])
  command(g, 2, ['buy', '出售物资', [16, 12, 0, 0, 0]])
  const frame = decoder(createGame().ecs.nodes, 2)(encoder(g)())
  assert.deepEqual(frame.bag, [88, 88, 0, 88, 88])
  assert.equal(frame.p.hp, 0)
  assert.equal(frame.p.reviveAt! - frame.time, 59)
  assert.deepEqual(p.bag, [12, 8, 12, 1, 0])
  p.hp = 0
  run(g, 59)
  assert.equal(guest.hp, guest.max)
  assert.equal(p.hp, 0)
  run(g, 1)
  assert.equal(p.hp, p.max)
  assert.equal(p.bag[2], 0)
})
test('an undefended fire can still fall during the countdown', () => {
  const g = createGame()
  empty(g)
  const { p, base } = g.read()
  base.hp = 1
  p.hp = 0
  g.enemy(34, 0, '兽', true)
  run(g, 1)
  assert.ok(g.read().over)
  assert.equal(base.hp, 0)
})
