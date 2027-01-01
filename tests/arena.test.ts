import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, createArena, type Game, type ArenaSetup } from '../src/simulation'
import { bossTypes } from '../src/bosses'
import { roster } from '../src/heroes'
import { center, arenaRadius, denRadius } from '../src/den'
import { dist } from '../src/math'
const setup: ArenaSetup = { hero: 'ranger', mode: 0, enemy: 'target', level: 5 }
function run(g: Game, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) g.update(1 / 60)
}
test('practice has no raid or survival rewards and cannot alter the paused world', () => {
  const main = createGame()
  run(main, 0.6)
  const { p, base, bag, time, mobs } = main.read()
  const stock = bag.slice(),
    num = mobs.length
  const g = createArena(setup, main.input)
  assert.equal(g.input, main.input)
  assert.notEqual(g.read().p, p)
  g.input.keys.d = true
  run(g, 5)
  assert.ok(dist(center, g.read().p) > denRadius + 150)
  g.input.keys = {}
  assert.ok(dist(center, g.read().p) <= arenaRadius + 0.001)
  run(g, 260)
  assert.equal(g.read().round, 0)
  assert.equal(g.read().mobs.length, 1)
  assert.equal(g.read().p.hp, g.read().p.max)
  assert.equal(main.read().time, time)
  assert.deepEqual(main.read().bag, stock)
  assert.equal(main.read().base, base)
  assert.equal(mobs.length, num)
})
test('all heroes can train and support spells have a friendly target', () => {
  for (const hero of roster) {
    const g = createArena({ ...setup, hero })
    const { p, party } = g.read()
    assert.equal(p.lv, 5)
    assert.equal(p.hero, hero)
    if (hero === 'link') {
      assert.ok(g.cast(2, party[1]))
      run(g, 0.1)
      assert.ok(party[1].boosted)
    }
    if (!p.bow) g.press('r')
    g.input.keys[' '] = true
    run(g, 1)
    assert.ok(g.read().arena!.damage > 0)
  }
})
test('free mech selection, shape change, flight, landing, exit and boarding', () => {
  for (const mode of [1, 2, 3, 4] as const) {
    const g = createArena({ ...setup, mode })
    const { tank } = g.read()
    assert.equal(tank?.mode, mode)
    assert.equal(g.read().riding, true)
    g.press('r')
    run(g, 1.5)
    assert.equal(tank!.vehicle, true)
    if (mode === 4) {
      assert.equal(tank!.lift, 1)
      g.press('g')
      run(g, 1)
      assert.equal(tank!.lift, 0)
    }
    g.press('f')
    assert.ok(!g.read().riding)
    g.press('f')
    assert.ok(g.read().riding)
  }
})
test('combat freezes on a win or loss. Reset restores the chosen setup', () => {
  const g = createArena({ ...setup, mode: 1 })
  g.input.keys[' '] = true
  run(g, 40)
  assert.equal(g.read().arena?.result, 'won')
  assert.equal(g.read().arena?.damage, 1000)
  assert.equal(g.read().p.xp, 0)
  const time = g.read().time
  run(g, 5)
  assert.equal(g.read().time, time)
  g.start()
  assert.equal(g.read().arena?.result, null)
  assert.equal(g.read().arena?.damage, 0)
  assert.equal(g.read().tank?.mode, 1)
  for (const enemy of [...bossTypes, '王', 'pack'] as const) {
    const h = createArena({ ...setup, level: 1, enemy })
    assert.equal(h.read().mobs.length, enemy === 'pack' ? 3 : 1)
    run(h, 70)
    assert.equal(h.read().arena?.result, 'lost', enemy)
    assert.ok(!h.read().p.reviveAt)
  }
})

test('expanded ring permits long blinks and mech strafing while keeping riders inside', () => {
  const g = createArena({ ...setup, hero: 'link' })
  const p = g.read().p
  Object.assign(p, { x: center.x + 320, y: center.y })
  assert.equal(g.cast(1, { x: center.x + 465, y: center.y }), false)
  assert.ok(g.cast(1, { x: center.x + 440, y: center.y }))
  assert.equal(p.x, center.x + 440)
  for (const key of ['a', 'd', 'w', 's']) {
    const h = createArena({ ...setup, mode: 4 })
    h.input.keys[key] = true
    run(h, 6)
    const { p, tank, nodes } = h.read()
    assert.ok(Math.abs(dist(p, center) - arenaRadius) < 0.01)
    assert.equal(dist(p, tank!), 0)
    assert.ok(nodes.every((n) => dist(n, center) > arenaRadius))
    h.press('f')
    assert.equal(h.read().riding, false)
    assert.ok(dist(p, center) <= arenaRadius)
  }
})
test('opponents pursue across the expanded ring instead of resetting to spawn', () => {
  for (const enemy of ['pack', '牛头人', '王'] as const) {
    const g = createArena({ ...setup, enemy })
    const { p, mobs } = g.read()
    const m = mobs[0]
    p.y = center.y + 440
    const before = dist(p, m)
    run(g, 0.6)
    assert.ok(dist(p, m) < before - 10, enemy)
  }
})
