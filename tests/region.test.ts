import test from 'node:test'
import assert from 'node:assert/strict'
import { clear } from '../src/cover'
import { dist } from '../src/math'
import { navigation } from '../src/navigation'
import { chest, paths, resources, sites, supplies, trail } from '../src/region'
import { createGame } from '../src/simulation'
import { blocked, inBounds, limitX } from '../src/terrain'

test('groves leave the camp and the projected view of the roads open', () => {
  const trees = resources().filter((n) => n.type === '木')
  assert.ok(trees.length > 150)
  const isolated = trees.filter((t) => !trees.some((n) => n !== t && dist(t, n) < 170))
  assert.ok(isolated.length < trees.length * 0.1)
  const starters = trees.filter((t) => Math.hypot(t.x, t.y) < 310)
  assert.ok(starters.length > 0 && starters.length <= 3)
  for (const t of trees) {
    assert.ok(Math.hypot(t.x, t.y) > 170)
    if (starters.includes(t)) continue
    for (const dy of [0, 55, 110]) assert.ok(trail(t.x, t.y - dy) >= 14)
  }
})

test('roads have continuous clearance for vehicles across bridges and ramps', () => {
  const g = createGame()
  for (const path of paths) {
    for (let j = 1; j < path.length; j++) {
      const [ax, ay] = path[j - 1],
        [bx, by] = path[j]
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 5)
      for (let i = 0; i <= steps; i++) {
        const x = ax + ((bx - ax) * i) / steps,
          y = ay + ((by - ay) * i) / steps
        assert.ok(inBounds(x, y) && !blocked(x, y) && clear({ x, y }, g.ecs.cover, 23), [x, y].join(','))
      }
    }
  }
})

test('all outpost supplies are accessible, granted once and reset on restart', () => {
  const g = createGame()
  const { p, bag, looted } = g.read()
  const expected = bag.slice()
  for (const site of sites) {
    const pos = chest(site)
    assert.ok(!blocked(pos.x, pos.y) && clear(pos, g.ecs.cover, 23), site.name)
    Object.assign(p, pos)
    assert.equal(g.valid(pos), false)
    const { item, amount } = supplies[site.kind]
    expected[item] += amount
    g.update(1 / 120)
    g.update(1 / 120)
    assert.deepEqual(bag, expected)
    assert.ok(looted.has(site.name))
  }
  assert.equal(looted.size, sites.length)
  g.start()
  assert.equal(g.read().looted.size, 0)
})

test('outer meadows allow construction and navigation respects cover changes and world bounds', () => {
  const g = createGame()
  const nav = navigation(g.ecs)
  const field = { x: 2490, y: 56 }
  Object.assign(g.read().p, field)
  assert.ok(g.valid(field))
  const open = () => dist(nav.spawnPoint(field.x, field.y, 14), field) === 0
  assert.ok(open())
  const tree = g.ecs.world.add({ ...field, type: '木', size: 1, hp: 3, regrow: 0 })
  assert.ok(!open())
  tree.hp = 0
  assert.ok(open())
  tree.hp = 3
  assert.ok(!open())
  g.ecs.world.remove(tree)
  assert.ok(open())
  nav.move(field, { x: limitX + 100, y: 56 }, 500, false, 14)
  assert.equal(field.x, limitX)
  assert.ok(!g.valid({ x: limitX + 1, y: 56 }))
})
