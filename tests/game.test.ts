import { dist } from '../src/math'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, type Game, BOSS_TIME, DAY_SECONDS } from '../src/simulation'
import { loadScenario, loadTrial } from '../src/scenario'
import { height, water } from '../src/terrain'

function run(g: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 120); i++) g.update(1 / 120)
}
function emptyArena() {
  const g = createGame()
  for (const row of [...g.read().mobs, ...g.read().nodes]) g.ecs.world.remove(row)
  return g
}
function buy(g: Game, name: string) {
  const entry = g.recipes().find((r) => r.name === name)
  assert.ok(entry?.buy(), name)
}

test('ECS component changes update query membership immediately', () => {
  const g = emptyArena()
  const e = g.ecs.world.add({ x: 105, y: 0, type: '墙', cd: 0 })
  assert.equal(g.ecs.defenders.entities.length, 0)
  g.ecs.world.addComponent(e, 'defense', { range: 260, damage: 10, interval: 1 })
  assert.equal(g.ecs.defenders.entities.length, 1)
  g.enemy(180, 0)
  run(g, 0.1)
  assert.equal(g.read().mobs[0].hp, 42)
  g.ecs.world.removeComponent(e, 'defense')
  run(g, 1.2)
  assert.equal(g.read().mobs[0].hp, 42)
  g.ecs.world.remove(e)
  assert.equal(g.ecs.cooldowns.entities.includes(e), false)
})

test('a restart discards previous entities and controls and preserves the map', () => {
  const g = createGame()
  const s = g.read(),
    map = s.nodes.map((n) => [n.x, n.y, n.type])
  loadScenario(g, 50)
  g.input.keys.d = true
  g.start()
  assert.equal(g.read().entities, s.entities)
  assert.deepEqual(
    g.read().nodes.map((n) => [n.x, n.y, n.type]),
    map,
  )
  assert.equal(g.ecs.world.has(s.p), false)
  assert.deepEqual(g.input.keys, {})
  assert.equal(g.read().builds.length, 0)
})

for (const type of ['木', '矿'] as const)
  test(type + ' harvest on contact only and regrow', () => {
    const g = emptyArena(),
      { p, bag, nodes } = g.read()
    g.ecs.world.add({ x: p.x + (type === '木' ? 68 : 77), y: p.y, type, hp: 3, size: 1, regrow: 0 })
    g.input.keys.e = true
    run(g, 0.28)
    g.input.keys.e = false
    run(g, 0.5)
    assert.equal(nodes[0].hp, 3)
    g.input.keys.e = true
    run(g, 2.2)
    assert.equal(nodes[0].hp, 0)
    assert.deepEqual(bag.slice(0, 2), type === '木' ? [15, 8] : [12, 11])
    g.input.keys.e = false
    // Keep the incoming wolves away from the resource while it regrows.
    Object.assign(p, { x: -1500, y: -1200 })
    g.read().base.hp = g.read().base.max = 100000
    run(g, 106)
    assert.equal(nodes[0].hp, 3)
  })

test('melee has a windup and a directional hit, dead enemies leave ECS', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  g.enemy(p.x + 65, p.y)
  g.enemy(p.x - 70, p.y)
  g.click({ x: p.x + 65, y: p.y })
  run(g, 0.1)
  assert.deepEqual(
    mobs.map((m) => m.hp),
    [52, 52],
  )
  run(g, 0.09)
  assert.deepEqual(
    mobs.map((m) => m.hp),
    [21, 52],
  )
  run(g, 0.5)
  assert.equal(mobs.length, 1)
  assert.equal(g.read().kills, 1)
})
test('tree blocks incoming spines and outgoing bolts', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  const tree = g.ecs.world.add({ x: p.x + 100, y: p.y, hp: 3, size: 1, regrow: 0, type: '木' })
  g.enemy(p.x + 200, p.y, '棘兽')
  g.press('r')
  g.input.keys[' '] = true
  run(g, 1)
  assert.equal(p.hp, 100)
  assert.equal(mobs[0].hp, 52)
  g.ecs.world.remove(tree)
  run(g, 0.45)
  assert.ok(mobs[0].hp < 52)
  g.input.keys[' '] = false
  run(g, 1.6)
  assert.equal(p.hp, 90)
})
test('high ground tower, robot production and resource costs', () => {
  const g = emptyArena(),
    { p, bag, builds } = g.read()
  Object.assign(p, { x: 500, y: -350 })
  assert.equal(height(p.x, p.y), 105)
  bag[0] = 36
  bag[1] = 24
  buy(g, '采集机器人')
  assert.equal(g.ecs.collectors.entities.length, 1)
  g.plan('塔')
  g.place({ x: 550, y: -400 })
  assert.equal(builds[0].defense?.range, 360)
  assert.deepEqual(bag.slice(0, 3), [0, 0, 0])
  g.enemy(860, -400)
  run(g, 0.1)
  assert.equal(g.read().mobs[0].hp, 39)
  builds[0].hp = 0
  run(g, 0.01)
  assert.equal(g.ecs.defenders.entities.length, 0)
})
test('lake blocks walking but allows amphibious vehicles', () => {
  const g = emptyArena(),
    { p, bag } = g.read()
  Object.assign(p, { x: 100, y: 645 })
  g.input.keys.d = true
  run(g, 1)
  assert.equal(water(p.x, p.y), false)
  bag.fill(120)
  const shore = { x: p.x, y: p.y }
  Object.assign(p, { x: 123, y: -114 })
  buy(g, '制造坦克')
  buy(g, '两栖机甲')
  g.press('f')
  Object.assign(p, shore)
  Object.assign(g.read().tank!, shore)
  run(g, 1)
  assert.equal(water(p.x, p.y), true)
  g.press('f')
  assert.equal(g.read().riding, true)
})
test('raid timing, boss drop, hatching and companion commands', () => {
  const g = emptyArena()
  assert.equal(g.read().nextRaid, 2 * DAY_SECONDS)
  g.read().base.hp = g.read().base.max = 100000
  g.read().p.hp = g.read().p.max = 100000
  run(g, 240.02)
  assert.equal(g.read().round, 1)
  g.challenge()
  assert.equal(g.read().time, BOSS_TIME)
  const { mobs, p } = g.read()
  const boss = mobs.find((m) => m.type === '王')!
  Object.assign(boss, { x: p.x + 65, y: p.y, hp: 1 })
  g.press(' ')
  run(g, 0.21)
  assert.equal(g.read().egg, true)
  g.hatch()
  g.hatch()
  assert.equal(g.read().helpers.length, 1)
  assert.equal(g.read().pet?.follow, true)
  g.togglePet()
  assert.equal(g.read().pet?.follow, false)
})
test('stress scene is isolated and deterministic', () => {
  const g = createGame(),
    other = createGame()
  loadScenario(g, 50)
  run(g, 1)
  assert.equal(other.read().time, 0)
  loadScenario(other, 50)
  run(other, 1)
  assert.deepEqual(other.read().mobs, g.read().mobs)
  assert.equal(other.read().builds.length, 8)
})

test('loss freezes time, restart clears the vehicle, followers and projectiles', () => {
  const g = emptyArena()
  g.read().bag.fill(100)
  buy(g, '制造坦克')
  buy(g, '战斗机器人')
  g.read().base.hp = 0
  run(g, 0.2)
  const t = g.read().time
  assert.ok(g.read().over)
  run(g, 0.5)
  assert.equal(g.read().time, t)
  g.start()
  assert.equal(g.read().time, 0)
  assert.equal(g.read().tank, null)
  assert.equal(g.read().helpers.length, 0)
  assert.equal(g.ecs.defenders.entities.length, 0)
})
test('disabled purchases and invalid building placements cost nothing', () => {
  const g = createGame()
  const before = [...g.read().bag]
  assert.equal(
    g
      .recipes()
      .find((o) => o.name === '制造坦克')
      ?.buy(),
    false,
  )
  g.plan('墙')
  g.place({ x: 0, y: 0 })
  assert.deepEqual(g.read().bag, before)
  assert.equal(g.read().builds.length, 0)
})

test('workshop is permanent cover, outside the gathering and building queries', () => {
  const g = emptyArena()
  const { p, workshop, mobs } = g.read()
  assert.ok(g.ecs.cover.some((o) => o.type === '工坊'))
  assert.equal(g.read().nodes.length, 0)
  assert.equal(g.read().builds.length, 0)
  Object.assign(p, { x: workshop.x, y: workshop.y + 100 })
  g.plan('塔')
  assert.equal(g.preview(workshop)?.valid, false)
  g.place(workshop)
  assert.equal(g.read().bag[0], 12)
  g.cancel()
  g.input.keys.w = true
  run(g, 0.6)
  g.input.keys.w = false
  assert.ok(p.y >= workshop.y + 67)
  g.enemy(workshop.x, workshop.y - 100, '棘兽')
  g.press('r')
  g.input.keys[' '] = true
  run(g, 1.2)
  assert.equal(p.hp, 100)
  assert.equal(mobs[0].hp, mobs[0].max)
  g.start()
  assert.equal(g.ecs.cover.filter((o) => o.type === '工坊').length, 1)
})
test('wall preview agrees with snapped position, placement cost and cancellation', () => {
  const g = emptyArena()
  const { builds, bag } = g.read()
  g.plan('墙')
  g.place({ x: 105, y: 90 })
  const target = { x: 152, y: 92 }
  g.plan('墙')
  const before = bag[0]
  const preview = g.preview(target)
  assert.ok(preview?.valid)
  assert.deepEqual([preview.x, preview.y], [161, 90])
  assert.equal(bag[0], before)
  g.place(target)
  assert.deepEqual([builds[1].x, builds[1].y], [preview.x, preview.y])
  assert.equal(bag[0], before - 3)
  assert.equal(g.preview(target), null)
  g.plan('墙')
  g.cancel()
  assert.equal(g.preview(target), null)
  bag[0] = 0
  g.plan('塔')
  const empty = { x: 76, y: -20 }
  assert.equal(g.preview(empty)?.affordable, false)
  assert.equal(g.preview(empty)?.valid, false)
  g.place(empty)
  assert.equal(builds.length, 2)
})

test('vehicle trials use real equipment and leave a normal start unchanged', () => {
  const g = createGame()
  assert.equal(loadTrial(g, null), false)
  const initial = [...g.read().bag]
  for (const [mode, key] of ['tank', 'artillery', 'assault', 'amphibious'].entries()) {
    g.start()
    assert.equal(loadTrial(g, key), true)
    const { p, bag, tank, riding, helpers } = g.read()
    assert.ok(tank && riding)
    assert.equal(tank.mode, mode)
    assert.deepEqual(bag, initial)
    assert.deepEqual(helpers.map((h) => h.type).sort(), ['战', '采'])
    g.press(' ')
    run(g, 0.05)
    assert.ok(tank.action)
    assert.ok(p.cd > 0)
    if (mode === 3) {
      g.input.keys.d = true
      run(g, 1.1)
      assert.ok(water(p.x, p.y))
      g.press('f')
      assert.equal(g.read().riding, true)
    }
  }
  g.start()
  assert.equal(g.read().riding, false)
  assert.equal(g.read().tank, null)
  assert.equal(g.read().helpers.length, 0)
})
test('the driver exits beside the hull and boarding keeps the parked position', () => {
  const g = emptyArena(),
    { p, bag } = g.read()
  bag.fill(100)
  buy(g, '制造坦克')
  const tank = g.read().tank!
  const parked = { x: tank.x, y: tank.y }
  g.press('f')
  assert.equal(p.x, parked.x)
  assert.equal(p.y, parked.y)
  g.press('f')
  assert.ok(Math.hypot(p.x - tank.x, p.y - tank.y) > 55)
  g.press('f')
  run(g, 0.05)
  assert.equal(g.read().riding, true)
  assert.deepEqual({ x: tank.x, y: tank.y }, parked)
  g.enemy(tank.x + 34, tank.y)
  run(g, 0.1)
  assert.ok(tank.hp < tank.max)
  assert.equal(p.hp, p.max)
  tank.hp = 1
  run(g, 1)
  assert.equal(g.read().tank, null)
  assert.equal(g.read().riding, false)
})
test('robot tools and firing effects follow actual jobs, not player aim', () => {
  const g = emptyArena()
  g.read().bag.fill(100)
  buy(g, '采集机器人')
  buy(g, '战斗机器人')
  const worker = g.read().helpers.find((o) => o.type === '采')!
  g.plan('工厂')
  g.place({ x: worker.x, y: worker.y })
  const guard = g.read().helpers.find((o) => o.type === '战')!
  const tree = g.ecs.world.add({ x: worker.x + 60, y: worker.y, hp: 1, type: '木', size: 1, regrow: 0 })
  g.enemy(guard.x + 160, guard.y)
  const victim = g.read().mobs[0]
  run(g, 0.02)
  assert.equal(tree.hp, 0)
  assert.equal(worker.action?.wood, true)
  assert.equal(worker.action?.x, tree.x)
  assert.equal(victim.hp, 47)
  assert.ok(guard.action && guard.action.x > guard.x)
  const mine = g.ecs.world.add({ x: worker.x - 60, y: worker.y, hp: 3, type: '矿', size: 1, regrow: 0 })
  run(g, 12.1)
  assert.equal(worker.action?.wood, false)
  assert.equal(mine.hp, 2)
})

test('analogue movement has a proportional speed, a diagonal cap and a clean restart', () => {
  const g = emptyArena(),
    s = g.read()
  const x = s.p.x
  g.input.stick = { x: 0.5, y: 0 }
  run(g, 0.5)
  const step = s.p.x - x
  assert.ok(step > 35 && step < 46)
  const start = { x: s.p.x, y: s.p.y }
  g.input.stick = { x: 1, y: 1 }
  run(g, 0.5)
  const d = Math.hypot(s.p.x - start.x, s.p.y - start.y)
  assert.ok(d > 78 && d <= 90)
  g.start()
  assert.equal(g.input.stick, undefined)
})
test('tapping a resource approaches and gathers only that node, movement cancels the job', () => {
  const g = emptyArena(),
    { p, nodes, bag } = g.read()
  g.ecs.world.add({ x: p.x + 190, y: p.y, type: '矿', hp: 3, size: 1, regrow: 0 })
  g.ecs.world.add({ x: p.x + 116, y: p.y + 70, type: '木', hp: 3, size: 1, regrow: 0 })
  const ore = nodes.find((o) => o.type === '矿')!
  const tree = nodes.find((o) => o.type === '木')!
  g.collect(ore)
  run(g, 4)
  assert.equal(ore.hp, 0)
  assert.equal(tree.hp, 3)
  assert.equal(g.input.harvest, undefined)
  assert.deepEqual(bag.slice(0, 2), [12, 11])
  g.collect()
  run(g, 0.15)
  assert.equal(g.input.harvest, tree)
  g.input.stick = { x: -1, y: 0 }
  run(g, 0.4)
  assert.equal(g.input.harvest, undefined)
  assert.equal(p.work, null)
  assert.equal(tree.hp, 3)
})

test('a charge locks its aim, stuns on cover and only hits once', () => {
  for (const choice of ['stay', 'dodge', 'cover']) {
    const g = emptyArena(),
      { p, mobs } = g.read()
    Object.assign(p, { x: 500, y: 0 })
    g.enemy(700, 0, '赤鬃犀')
    run(g, 0.1)
    const bull = mobs[0]
    assert.equal(bull.cast?.kind, '冲锋')
    if (choice === 'dodge') g.input.keys.w = true
    if (choice === 'cover') g.ecs.world.add({ type: '木', size: 1, hp: 3, regrow: 0, x: 600, y: 0 })
    run(g, 1.55)
    assert.equal(bull.cast?.kind, '眩晕')
    assert.equal(p.hp, p.max - (choice === 'stay' ? 18 : 0))
    if (choice === 'dodge') assert.ok(bull.x < p.x)
    if (choice === 'cover') assert.ok(bull.x >= 626)
  }
})
test('frost web targets the original position, requires sight and slows temporarily', () => {
  for (const choice of ['stay', 'dodge', 'cover']) {
    const g = emptyArena(),
      { p, mobs } = g.read()
    Object.assign(p, { x: 500, y: 0 })
    g.enemy(700, 0, '霜网蛛')
    run(g, 0.1)
    assert.equal(mobs[0].cast?.kind, '霜网')
    if (choice === 'dodge') g.input.keys.a = true
    if (choice === 'cover') g.ecs.world.add({ type: '矿', size: 1, hp: 3, regrow: 0, x: 600, y: 0 })
    run(g, 1.1)
    assert.equal(p.hp, p.max - (choice === 'stay' ? 9 : 0))
    if (choice === 'stay') {
      g.input.keys.a = true
      run(g, 0.5)
      assert.ok(p.x > 445 && p.x < 460)
      run(g, 2.2)
      assert.ok(g.read().time > p.slowedUntil!)
      const x = p.x
      run(g, 0.5)
      assert.ok(x - p.x > 85)
    } else assert.equal(p.slowedUntil, undefined)
  }
})
test('giant prefers defenses and slams nearby structures together after a warning', () => {
  const g = emptyArena(),
    { p, mobs, builds } = g.read()
  Object.assign(p, { x: 490, y: 0 })
  for (const y of [-36, 36]) {
    g.plan('墙')
    g.place({ x: 655, y })
  }
  assert.equal(builds.length, 2)
  g.enemy(530, 0, '岩炉巨像')
  run(g, 2)
  assert.ok(mobs[0].x > 580)
  assert.equal(mobs[0].cast?.kind, '重砸')
  assert.ok(builds.every((b) => b.hp === b.max))
  run(g, 1)
  assert.ok(builds.every((b) => b.hp === b.max - 36))
  assert.equal(p.hp, p.max)
})
test('crab crosses open water and guards only subsequent hits', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  Object.assign(p, { x: -215, y: 180 })
  g.enemy(-520, 180, '潮钳蟹')
  run(g, 1.2)
  const crab = mobs[0]
  assert.ok(water(crab.x, crab.y))
  run(g, 1.6)
  assert.ok(crab.x > -330 && !water(crab.x, crab.y))
  g.input.keys[' '] = true
  run(g, 0.63)
  assert.equal(crab.cast?.kind, '甲壳')
  assert.equal(crab.hp, crab.max - 31 - 8)
  g.input.keys[' '] = false
  run(g, 1)
  assert.equal(crab.cast, undefined)
})
test('moth restores an injured ally unless struck during channeling', () => {
  for (const interrupt of [true, false]) {
    const g = emptyArena(),
      { p, mobs } = g.read()
    Object.assign(p, { x: 500, y: 0 })
    g.enemy(550, 0, '苔灯蛾')
    g.enemy(715, 0, '兽')
    const moth = mobs.find((m) => m.type === '苔灯蛾')!,
      wolf = mobs.find((m) => m.type === '兽')!
    wolf.hp = 25
    run(g, 0.1)
    assert.equal(moth.cast?.ally, wolf)
    if (interrupt) g.press(' ')
    run(g, 1)
    assert.equal(wolf.hp, interrupt ? 25 : 47)
  }
})

test('wild specialists are present on day one and join raids in stages', () => {
  const g = createGame(),
    { mobs } = g.read()
  const all = ['赤鬃犀', '霜网蛛', '苔灯蛾', '岩炉巨像', '潮钳蟹']
  assert.ok(all.every((type) => mobs.some((m) => m.type === type && !m.raid)))
  for (const [index, day] of [3, 11, 21, 30].entries()) {
    assert.equal(g.read().nextRaid, (day - 1) * DAY_SECONDS)
    // Skip the quiet interval, then spawn the wave with an ordinary time step.
    g.update(g.read().nextRaid - g.read().time - 0.005)
    g.update(1 / 120)
    const wave = mobs.filter((m) => m.raid)
    assert.deepEqual(
      all.filter((type) => wave.some((m) => m.type === type)),
      all.slice(0, [0, 3, 5, 5][index]),
    )
    assert.equal(
      wave.some((m) => m.type === '王'),
      day === 30,
    )
    for (const m of wave) g.ecs.world.remove(m)
  }
})

test('enemy strikes use species damage and armor is applied before feedback', () => {
  for (const [type, amount] of [
    ['兽', 6],
    ['赤鬃犀', 12],
    ['潮钳蟹', 7],
    ['苔灯蛾', 3],
    ['王', 32],
    ['岩炉巨像', 22],
  ] as const) {
    const g = emptyArena(),
      { p } = g.read()
    g.enemy(p.x + 38, p.y, type)
    run(g, type === '岩炉巨像' ? 1.2 : 0.05)
    assert.equal(p.max - p.hp, amount, type)
  }
  const g = emptyArena(),
    { p } = g.read()
  g.read().bag[2] = 18
  buy(g, '购买护甲')
  g.enemy(p.x + 40, p.y, '兽')
  run(g, 0.05)
  assert.equal(p.hp, 96)
  assert.ok(g.read().fx.some((f) => 'amount' in f && f.source === 'enemy' && f.amount === 4))
})
test('real kills improve both weapons, independently of the workshop upgrade', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  for (const y of [-12, 12]) g.enemy(p.x + 54, p.y + y)
  g.input.keys[' '] = true
  run(g, 0.67)
  g.input.keys[' '] = false
  assert.equal(mobs.length, 0)
  assert.deepEqual([p.lv, p.xp, p.max, p.gun], [2, 10, 112, 1])
  run(g, 0.3)
  g.enemy(p.x + 60, p.y, '岩炉巨像')
  const giant = mobs[0]
  const strike = (expected: number) => {
    const before = giant.hp
    g.press(' ')
    run(g, 0.48)
    assert.equal(before - giant.hp, expected)
  }
  strike(34)
  g.press('r')
  strike(19)
  g.read().bag[1] = 12
  buy(g, '强化剑与弩')
  strike(24)
  g.press('r')
  strike(39)
})
test('upgrading mid-swing does not change an attack already in progress', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  g.enemy(p.x + 55, p.y)
  g.press(' ')
  run(g, 0.1)
  g.read().bag[2] = 18
  buy(g, '购买武器')
  run(g, 0.1)
  assert.equal(mobs[0].hp, 52 - 31)
})
test('three scouts fan out, patrol without hunting deer, and return after separation', () => {
  const g = emptyArena(),
    { p, bag, helpers, mobs } = g.read()
  bag.fill(80)
  for (let i = 0; i < 3; i++) buy(g, '战斗机器人')
  g.enemy(p.x + 155, p.y, '鹿')
  const quadrants = new Set<number>()
  for (let i = 0; i < 16; i++) {
    run(g, 1)
    for (const b of helpers) {
      const d = dist(b, p)
      assert.ok(d > 95 && d <= 180, 'patrol radius ' + d)
      assert.ok(!b.action && !b.scout?.target)
      if (i >= 2) for (const other of helpers) if (b !== other) assert.ok(dist(b, other) > 140)
    }
    const first = helpers[0]
    quadrants.add(Number(first.x > p.x) + 2 * Number(first.y > p.y))
  }
  assert.equal(quadrants.size, 4)
  assert.equal(mobs[0].hp, mobs[0].max)
  p.x += 700
  run(g, 0.1)
  assert.ok(helpers.every((b) => b.scout?.returning))
  run(g, 3)
  assert.ok(helpers.every((b) => !b.scout?.returning && dist(b, p) <= 180))
  g.start()
  assert.equal(g.ecs.scouts.entities.length, 0)
})
test('a scout first detects, closes into range, fires slowly and disengages on retreat', () => {
  const g = emptyArena(),
    { p, helpers, mobs } = g.read()
  g.read().bag[1] = 16
  buy(g, '战斗机器人')
  const b = helpers[0]
  Object.assign(b, { x: p.x + 95, y: p.y })
  g.enemy(p.x + 310, p.y)
  const wolf = mobs[0]
  run(g, 0.04)
  assert.equal(b.scout?.target, wolf)
  assert.equal(wolf.hp, 52)
  run(g, 0.32)
  assert.equal(wolf.hp, 47)
  assert.ok(wolf.x < wolf.home.x)
  assert.ok(g.read().fx.some((f) => 'amount' in f && f.source === 'drone' && f.amount === 5))
  run(g, 0.9)
  assert.equal(wolf.hp, 47)
  run(g, 0.3)
  assert.equal(wolf.hp, 42)
  p.x -= 450
  run(g, 0.1)
  assert.equal(b.scout?.target, undefined)
  run(g, 2)
  assert.equal(wolf.hp, 42)
  assert.ok(dist(p, b) <= 180)
})
test('scout detection and firing both respect cover and distance from the ranger', () => {
  const g = emptyArena(),
    { p, mobs, helpers } = g.read()
  g.read().bag[1] = 16
  buy(g, '战斗机器人')
  const b = helpers[0]
  Object.assign(b, { x: p.x + 120, y: p.y })
  g.enemy(p.x + 280, p.y)
  g.enemy(p.x + 330, p.y + 50)
  const tree = g.ecs.world.add({ x: p.x + 180, y: p.y, type: '木', hp: 3, size: 1, regrow: 0 })
  run(g, 0.02)
  assert.equal(b.scout?.target, undefined)
  assert.ok(mobs.every((m) => m.hp === 52))
  g.ecs.world.remove(tree)
  b.cd = 0.4
  run(g, 0.19)
  assert.equal(b.scout?.target, mobs[0])
  g.ecs.world.add({ ...tree, type: '矿', x: p.x + 205 })
  b.cd = 0
  run(g, 0.05)
  assert.equal(mobs[0].hp, 52)
  run(g, 0.15)
  assert.equal(b.scout?.target, undefined)
  assert.equal(mobs[1].hp, 52)
})
test('patrol trial uses normal robots and starts the ranger with the regular inventory', () => {
  const g = createGame(),
    bag = [...g.read().bag]
  assert.ok(loadTrial(g, 'patrol'))
  assert.deepEqual(g.read().bag, bag)
  const { helpers } = g.read()
  assert.equal(helpers.length, 2)
  run(g, 1)
  assert.equal(new Set(helpers.map((b) => b.scout?.target)).size, 2)
  assert.ok(helpers.every((b) => b.scout?.target?.type === '兽' && b.action))
})

test('a coordinated volley deals five per scout and shows one grouped damage number', () => {
  const g = emptyArena(),
    { p, bag, helpers, mobs } = g.read()
  bag.fill(100)
  for (let i = 0; i < 3; i++) buy(g, '战斗机器人')
  for (const b of helpers) Object.assign(b, { x: p.x + 95, y: p.y })
  g.enemy(p.x + 240, p.y)
  run(g, 0.02)
  assert.equal(mobs[0].hp, 52 - 15)
  assert.ok(
    g.read().fx.some((f) => 'amount' in f && f.source === 'drone' && f.amount === 5 && f.hits === 3),
  )
})

test('a lethal swing cancels the web immediately and pays only once while the spider falls', () => {
  const g = emptyArena(),
    { p, mobs, bag } = g.read()
  g.enemy(p.x + 58, p.y, '霜网蛛')
  const spider = mobs[0]
  spider.hp = 1
  const coins = bag[2]
  run(g, 0.05)
  assert.equal(spider.cast?.kind, '霜网')
  g.input.keys[' '] = true
  run(g, 0.22)
  assert.equal(mobs.length, 0)
  assert.equal(g.ecs.world.has(spider), false)
  assert.equal(g.read().fallen[0].mob, spider)
  assert.equal(g.read().kills, 1)
  assert.equal(bag[2], coins + 6)
  run(g, 1.25)
  assert.equal(g.read().fallen.length, 1)
  assert.equal(p.hp, p.max)
  assert.equal(p.slowedUntil, undefined)
  run(g, 0.7)
  assert.equal(g.read().fallen.length, 0)
  assert.deepEqual([g.read().kills, p.xp, bag[2]], [1, 25, coins + 6])
})
test('simultaneous kills expire separately and restarting clears unfinished boss animation', () => {
  const g = emptyArena(),
    { p, mobs } = g.read()
  for (const kind of ['兽', '赤鬃犀', '王'] as const) g.enemy(p.x + 56, p.y, kind)
  for (const m of mobs) m.hp = 1
  g.press(' ')
  run(g, 0.22)
  assert.equal(g.read().fallen.length, 3)
  assert.equal(g.read().mobs.length, 0)
  assert.ok(g.read().won && g.read().egg)
  run(g, 1.85)
  assert.equal(g.read().fallen.length, 2)
  run(g, 0.5)
  assert.equal(g.read().fallen[0].mob.type, '王')
  assert.equal(g.read().fallen.length, 1)
  g.start()
  assert.equal(g.read().fallen.length, 0)
  assert.equal(g.read().kills, 0)
})
