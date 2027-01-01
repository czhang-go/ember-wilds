import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, createArena, type Game, type ArenaSetup } from '../src/simulation'
import { bossTypes } from '../src/bosses'
import { roster } from '../src/heroes'
import { center, denRadius } from '../src/den'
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
  run(g, 3)
  g.input.keys = {}
  assert.ok(dist(center, g.read().p) <= denRadius + 0.001)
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
