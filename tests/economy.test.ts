import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, DAY_SECONDS, type Game } from '../src/simulation'
import { crystalSlot } from '../src/economy'
import { blocked, height } from '../src/terrain'
import { clear, obstruction } from '../src/cover'

function offer(game: Game, name: string) {
  const item = game.recipes().find((r) => r.name === name)
  assert.ok(item, name)
  return item
}
function advance(game: Game, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) game.update(1 / 120)
}
test('opening stock allows walls but neither a tower shortcut nor immediate equipment purchases', () => {
  const g = createGame()
  const { bag, builds } = g.read()
  const initial = bag.slice()
  for (const item of g.recipes()) {
    assert.ok(item.disabled, item.name)
    assert.ok(!item.buy())
  }
  const spot = { x: 118, y: 0 }
  g.press('1')
  assert.equal(g.preview(spot)?.affordable, false)
  g.place(spot)
  assert.deepEqual(bag, initial)
  assert.equal(builds.length, 0)
  assert.ok(g.read().notice.includes('8木 4矿'))
  bag[0] += 8
  bag[1] += 4
  assert.equal(g.preview(spot)?.valid, true)
  g.place(spot)
  assert.deepEqual(bag, [0, 0, 6, 1, 0])
  assert.equal(builds.length, 1)
  g.start()
  g.press('2')
  assert.equal(g.preview(spot)?.valid, true)
})
test('forge and shop prices rise together, old offers cannot bypass crystal costs or the level cap', () => {
  const g = createGame()
  const { bag, p } = g.read()
  bag.fill(500)
  bag[crystalSlot] = 0
  for (let level = 1; level <= 5; level++) {
    const forge = offer(g, '强化剑与弩'),
      shop = offer(g, '购买武器')
    const gems = Math.max(0, level - 2)
    assert.deepEqual(forge.cost, [4 + 4 * level, 4 + 8 * level, 0, 0, gems])
    assert.deepEqual(shop.cost, [0, 0, 6 + 12 * level, 0, gems])
    if (gems) {
      const before = bag.slice()
      assert.ok(!forge.buy() && !shop.buy())
      assert.deepEqual(bag, before)
      bag[crystalSlot] = gems
    }
    const [chosen, old] = level % 2 ? [forge, shop] : [shop, forge]
    const before = bag.slice()
    assert.ok(chosen.buy())
    assert.ok(!old.buy() && !chosen.buy())
    assert.equal(p.gun, level + 1)
    assert.deepEqual(
      bag,
      before.map((n, i) => n - chosen.cost[i]),
    )
  }
  bag.fill(500)
  assert.ok(!offer(g, '强化剑与弩').buy() && !offer(g, '购买武器').buy())
})
test('garage upgrades require rare materials and reject stale orders', () => {
  for (const [i, name] of ['重炮机甲', '突袭机甲', '两栖机甲'].entries()) {
    const g = createGame()
    const { bag } = g.read()
    bag.fill(200)
    bag[crystalSlot] = 2
    const before = bag.slice()
    assert.ok(!offer(g, '制造坦克').buy())
    assert.deepEqual(bag, before)
    bag[crystalSlot]++
    assert.ok(offer(g, '制造坦克').buy())
    assert.deepEqual(bag, [164, 152, 164, 200, 0])
    Object.assign(g.read().p, { x: 123, y: -114 })
    const mech = offer(g, name)
    assert.ok(!mech.buy())
    bag[crystalSlot] = i === 0 ? 5 : 4
    const other = offer(g, i === 0 ? '突袭机甲' : '重炮机甲')
    assert.ok(mech.buy())
    bag[crystalSlot] = 10
    assert.ok(!other.buy())
    assert.equal(g.read().tank?.mode, i + 1)
  }
})
test('twelve remote crystal veins have accessible mining positions and a three day regrowth time', () => {
  const g = createGame()
  const { p, bag, nodes, mobs } = g.read()
  for (const m of [...mobs]) g.ecs.world.remove(m)
  const veins = nodes.filter((n) => n.crystal)
  assert.equal(veins.length, 12)
  for (const ore of veins) {
    assert.ok(Math.hypot(ore.x, ore.y) > 1400)
    const angles = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)
    const spot = angles
      .map((a) => ({ x: ore.x + 77 * Math.cos(a), y: ore.y + 77 * Math.sin(a) }))
      .find(
        (v) =>
          !blocked(v.x, v.y) &&
          Math.abs(height(v.x, v.y) - height(ore.x, ore.y)) < 32 &&
          clear(v, g.ecs.cover, 14) &&
          obstruction(
            v,
            ore,
            g.ecs.cover.filter((n) => n !== ore),
          ) === Infinity,
      )
    assert.ok(spot)
    Object.assign(p, spot)
    g.collect(ore)
    advance(g, 2.4)
    assert.equal(ore.hp, 0)
    assert.ok(ore.regrow > 3 * DAY_SECONDS - 1 && ore.regrow <= 3 * DAY_SECONDS)
  }
  assert.deepEqual(bag, [12, 56, 12, 1, 12])
  veins[0].regrow = 0.02
  advance(g, 0.05)
  assert.equal(veins[0].hp, 3)
})
test('collectors leave crystal deposits untouched and escalating robot costs apply per type', () => {
  const g = createGame()
  const { mobs, nodes, bag, p } = g.read()
  for (const n of [...mobs, ...nodes]) g.ecs.world.remove(n)
  g.ecs.world.add({ x: p.x + 60, y: p.y, type: '矿', hp: 3, regrow: 0, crystal: true, size: 1 })
  bag.fill(250)
  bag[crystalSlot] = 0
  for (const name of ['采集机器人', '战斗机器人']) {
    const first = offer(g, name)
    assert.ok(first.buy())
    const next = offer(g, name)
    assert.ok(next.cost[1] > first.cost[1] && next.buy())
    assert.ok(!offer(g, name).buy())
    bag[crystalSlot] = 1
    assert.ok(offer(g, name).buy())
    assert.ok(!offer(g, name).buy())
  }
  advance(g, 8)
  assert.equal(nodes[0].hp, 3)
  assert.equal(bag[crystalSlot], 0)
})
test('rhinos and giants drop crystals once, ordinary enemies do not', () => {
  for (const [type, reward] of [
    ['赤鬃犀', 1],
    ['岩炉巨像', 2],
    ['兽', 0],
  ] as const) {
    const g = createGame()
    const { mobs, p, bag } = g.read()
    for (const m of [...mobs]) g.ecs.world.remove(m)
    g.enemy(p.x + 55, p.y, type)
    mobs[0].hp = 1
    g.press(' ')
    advance(g, 0.3)
    assert.equal(bag[crystalSlot], reward)
    advance(g, 3)
    assert.equal(bag[crystalSlot], reward)
  }
})

test('selling surplus supplies and repairing a vehicle charge exactly once per valid transaction', () => {
  const g = createGame()
  const { bag } = g.read()
  bag.splice(0, bag.length, 52, 68, 30, 1, 3)
  assert.ok(!offer(g, '制造坦克').buy())
  assert.ok(offer(g, '出售物资').buy())
  assert.deepEqual(bag, [36, 56, 36, 1, 3])
  assert.ok(offer(g, '制造坦克').buy())
  assert.ok(!offer(g, '维修坦克').buy())
  assert.deepEqual(bag, [0, 8, 0, 1, 0])
  const tank = g.read().tank!
  tank.hp = 160
  assert.ok(offer(g, '维修坦克').buy())
  assert.equal(tank.hp, tank.max)
  assert.deepEqual(bag, [0, 0, 0, 1, 0])
})
