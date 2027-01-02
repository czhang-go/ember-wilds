import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/simulation'
import { loadTrial } from '../src/scenario'
import { command, decoder, encoder } from '../src/party'
import { towers } from '../src/towers'
import { pos } from '../src/math'
function arena() {
  const g = createGame()
  for (const m of [...g.read().mobs, ...g.ecs.nodes]) g.ecs.world.remove(m)
  g.read().bag.fill(150)
  return g
}
test('factory credits the worker owner only after unloading, even after a delay', () => {
  const g = arena()
  g.join(2, 'mage')
  const { party, bag } = g.read()
  const guest = party[1]
  guest.bag.fill(100)
  g.asGuest(2, () =>
    g
      .recipes()
      .find((r) => r.name === '采集机器人')!
      .buy(),
  )
  const bot = g.read().helpers[0]
  g.ecs.world.add({ x: bot.x + 55, y: bot.y, type: '木', size: 1, regrow: 0, hp: 1 })
  const before = guest.bag[0]
  g.update(0.02)
  assert.equal(bot.cargo, '木')
  assert.equal(guest.bag[0], before)
  g.plan('工厂')
  g.place(pos(185, 105))
  const host = bag[0]
  g.update(0.1)
  assert.equal(guest.bag[0], before)
  for (let i = 0; i < 150; i++) g.update(0.02)
  assert.equal(bot.cargo, undefined)
  assert.equal(guest.bag[0], before + 2)
  assert.equal(bag[0], host)
})
test('contest for a shared upgrade charges one player once and mirrors tower stats', () => {
  const g = createGame()
  loadTrial(g, 'valley')
  const b = g.read().builds[0]
  assert.equal(b.defense?.range, 360)
  g.join(2, 'mage')
  const other = g.read().party[1]
  command(g, 2, ['upgrade', b.siteId, 4])
  assert.equal(b.tower, undefined)
  other.bag.fill(100)
  command(g, 2, ['upgrade', b.siteId, 4])
  assert.equal(g.upgrade(b.siteId!, 2), false)
  const state = decoder(createGame().ecs.nodes, 2)(encoder(g)())
  assert.equal(state.builds[0].defense?.range, 525)
  assert.equal(state.bag[0], 100 - towers[4].cost[0])
})
for (const [index, t] of towers.entries())
  test(t.name + ' applies its attack and cooldown', () => {
    const g = arena()
    g.plan('塔')
    g.place(pos(140, 100))
    const b = g.read().builds[0]
    assert.equal(g.upgrade(b.siteId!, index), true)
    const target = g.enemy(220, 100),
      next = g.enemy(260, 100)
    target.hp = target.max = 200
    g.update(0.02)
    assert.equal(target.hp, 200 - t.damage)
    assert.equal(target.chillUntil !== undefined, index === 0)
    assert.equal(next.hp < next.max, index === 2)
    assert.equal(b.cd, t.interval)
  })
test('east lane keeps spawning and night packs grow stronger', () => {
  const g = arena()
  g.update(1199)
  assert.equal(
    g.read().mobs.some((m) => m.valley),
    false,
  )
  g.update(1)
  assert.equal(g.read().mobs.filter((m) => m.valley).length, 1)
  g.update(14)
  assert.equal(g.read().mobs.filter((m) => m.valley).length, 2)
})
test('night packs grow stronger outside quests', () => {
  const g = arena()
  g.update(60)
  const first = g.read().mobs.filter((m) => m.raid && !m.valley)
  assert.equal(first.length, 4)
  g.update(120)
  const second = g.read().mobs.filter((m) => m.raid && !m.valley && !first.includes(m))
  assert.equal(second[0].max > first[0].max, true)
})
