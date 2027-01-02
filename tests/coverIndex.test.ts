import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/simulation'
import { obstruction, radius } from '../src/cover'
import { randomStream } from '../src/math'

test('indexed shots agree with a linear sweep through real trees, rocks and buildings', () => {
  const game = createGame()
  const cover = game.ecs.cover
  assert.ok(cover.length > 64)
  const linear = cover.slice()
  const rand = randomStream(83)
  for (const n of cover) {
    const angle = rand() * Math.PI * 2
    const x = Math.cos(angle) * 260,
      y = Math.sin(angle) * 260
    for (const margin of [0, 2, 14]) {
      const a = { x: n.x - x, y: n.y - y }
      const b = { x: n.x + x, y: n.y + y + radius(n) }
      assert.equal(obstruction(a, b, cover, margin), obstruction(a, b, linear, margin))
    }
  }
})

test('damage, regrowth, query swaps and game restart keep the cover index current', () => {
  const game = createGame()
  const { cover, world } = game.ecs
  const a = { type: '木' as const, x: 100000, y: 0, size: 1, hp: 3 }
  const b = { ...a, x: a.x + 100 }
  const check = (n: typeof a, hit: boolean) => assert.equal(obstruction(n, n, cover), hit ? 0 : Infinity)
  check(a, false)
  world.add(a)
  world.add(b)
  check(a, true)
  a.hp = 0
  check(a, false)
  a.hp = 2
  check(a, true)
  world.remove(a)
  check(b, true)
  check(a, false)
  game.start()
  check(b, false)
  assert.equal(obstruction(cover[0], cover[0], cover), 0)
})
