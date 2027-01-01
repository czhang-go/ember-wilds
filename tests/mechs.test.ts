import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createGame, type Game } from '../src/simulation'
import { loadTrial } from '../src/scenario'
import { clearanceTime, garagePad, shiftTime, atGarage, forms, formName, vehicles } from '../src/mechs'
import { command, encoder, decoder } from '../src/party'
import { mechRig } from '../src/views/mechs'
import { pos, dist } from '../src/math'
import { height, cliff, water, limitX } from '../src/terrain'

function run(g: Game, seconds: number) {
  for (let i = 0; i < Math.round(120 * seconds); i++) g.update(1 / 120)
}
function flight() {
  const g = createGame()
  assert.ok(loadTrial(g, 'flight'))
  const { p, mobs, bag } = g.read()
  for (const m of [...mobs]) g.ecs.world.remove(m)
  return { g, p, bag, tank: g.read().tank! }
}
function swap(g: Game, name: string) {
  return g
    .recipes()
    .find((item) => item.name === name)
    ?.buy()
}
test('the garage recalls a parked machine, keeps damage and does not charge twice', () => {
  const { g, p, tank, bag } = flight()
  assert.equal(swap(g, forms[2]), false)
  g.press('f')
  assert.ok(atGarage(p))
  tank.hp = 115
  const stale = g.recipes().find((item) => item.name === forms[2])!
  const parked = pos(780, -300)
  Object.assign(tank, parked)
  const home = pos(p.x, p.y)
  Object.assign(p, parked)
  assert.equal(stale.buy(), false)
  assert.equal(swap(g, '召回机甲'), undefined)
  Object.assign(p, home)
  const before = bag.slice()
  assert.ok(swap(g, forms[2]))
  assert.equal(tank.mode, 2)
  assert.equal(dist(tank, garagePad), 0)
  assert.equal(tank.hp, 115)
  Object.assign(tank, parked)
  assert.ok(swap(g, '召回机甲'))
  assert.equal(dist(tank, garagePad), 0)
  assert.deepEqual(bag, before)
  g.press('f')
  for (let i = 0; i < 2; i++) {
    g.press('r')
    g.press('r')
    g.press('f')
    assert.ok(g.read().riding)
    run(g, shiftTime + 0.01)
    assert.equal(formName(tank), i === 0 ? vehicles[2] : forms[2])
  }
})
test('both sky forms fly, clear solid cover and water, reject unsafe landings and respect map limits', () => {
  const { g, p, tank } = flight()
  g.press('r')
  run(g, shiftTime + 0.02)
  assert.equal(tank.lift, 1)
  assert.ok(tank.vehicle)
  const start = pos(p.x, p.y)
  g.input.keys.d = true
  run(g, 0.56)
  assert.ok(p.x > start.x + 220)
  Object.assign(p, { x: 320, y: 645, vx: 0, vy: 0 })
  g.input.keys.d = false
  run(g, 0.05)
  assert.ok(water(p.x, p.y))
  g.press('g')
  g.press('f')
  assert.ok(g.read().riding && tank.flying)
  g.press('r')
  run(g, shiftTime + 0.02)
  assert.equal(tank.vehicle, false)
  assert.ok(tank.flying)
  p.x = limitX - 5
  g.input.keys.d = true
  run(g, 0.2)
  assert.equal(p.x, limitX)
  g.input.keys.d = false
  Object.assign(p, start, { vx: 0 })
  run(g, 0.1)
  g.press('g')
  run(g, 0.8)
  assert.equal(tank.lift, 0)
  g.press('f')
  assert.ok(!g.read().riding)
})
test('a forward attack breaks the first tree or rock, never targets behind, and regrows without loot', () => {
  for (const type of ['木', '矿'] as const) {
    const { g, p, tank, bag } = flight()
    for (const o of [...g.ecs.nodes]) g.ecs.world.remove(o)
    p.angle = 0
    const node = g.ecs.world.add({ x: p.x + 87, y: p.y, type, size: 1, regrow: 0, hp: 3 })
    const before = bag.slice()
    const back = g.enemy(p.x - 50, p.y),
      front = g.enemy(p.x + 155, p.y)
    back.stunUntil = front.stunUntil = 30
    g.press(' ')
    run(g, 0.04)
    assert.equal(node.hp, 0)
    assert.equal(front.hp, front.max)
    assert.deepEqual(bag, before)
    run(g, 0.34)
    g.press(' ')
    run(g, 0.06)
    assert.ok(front.hp < front.max)
    assert.equal(back.hp, back.max)
    assert.equal(tank.action?.y, p.y)
    assert.ok(tank.action!.x > p.x)
    run(g, clearanceTime)
    assert.equal(node.hp, 3)
    p.angle = Math.PI / 2
    g.press(' ')
    run(g, 0.04)
    assert.ok(tank.action!.y > p.y + 400)
  }
})
test('guest can fly the shared mech, host cannot recall it until the pilot leaves', () => {
  const { g, p, tank } = flight()
  g.press('f')
  g.join(2, 'ranger')
  Object.assign(g.read().party[1], pos(p.x, p.y))
  command(g, 2, ['key', 'f'])
  command(g, 2, ['key', 'r'])
  run(g, 1.3)
  const frame = decoder(g.ecs.nodes, 2)(encoder(g)())
  assert.ok(frame.riding && frame.tank?.vehicle && frame.tank?.flying)
  assert.equal(swap(g, '召回机甲'), false)
  command(g, 2, ['key', 'g'])
  run(g, 0.85)
  assert.equal(tank.lift, 0)
  command(g, 2, ['key', 'g'])
  run(g, 1)
  g.leave(2)
  assert.equal(g.read().driver, null)
  assert.equal(tank.lift, 0)
  assert.equal(dist(tank, garagePad), 0)
})
test('the four articulated rigs fold and unfold with continuous joint positions', () => {
  const { tank } = flight()
  for (let i = 1; i <= 4; i++) {
    const rig = mechRig(new T.Scene(), i)
    Object.assign(tank, { mode: i, shiftAt: 0, vehicle: true })
    const head = rig.root.getObjectByName('helmet')!
    const start = new T.Vector3()
    let previous = 0
    for (let frame = 0; frame <= 120; frame++) {
      if (frame === 61) Object.assign(tank, { vehicle: false, shiftAt: shiftTime })
      const t = (frame / 60) * shiftTime
      rig.pose(tank, t, t, 1 / 60)
      rig.root.updateMatrixWorld()
      rig.root.traverseVisible((part) => assert.ok(part.matrixWorld.elements.every(Number.isFinite)))
      if (!frame) start.copy(head.position)
      else assert.ok(Math.abs(previous - head.position.y) < 5)
      if (frame === 60) assert.ok(start.y - head.position.y > 70)
      previous = head.position.y
    }
    assert.ok(start.distanceTo(head.position) < 0.001)
  }
})

test('hovering avoids ground bites but spines can hit a pilot in the air', () => {
  const { g, p, tank } = flight()
  g.press('g')
  run(g, 0.8)
  g.enemy(p.x + 38, p.y, '兽')
  run(g, 0.14)
  assert.equal(tank.hp, tank.max)
  g.enemy(p.x, p.y + 170, '棘兽')
  run(g, 0.8)
  assert.ok(tank.hp < tank.max)
})

test('blades only sweep ahead, and a car uses a ranged shot instead', () => {
  const { g, p, tank } = flight()
  g.press('f')
  assert.ok(swap(g, forms[2]))
  g.press('f')
  p.angle = Math.PI / 2
  const a = g.enemy(p.x - 50, p.y + 80),
    b = g.enemy(p.x + 40, p.y + 80),
    back = g.enemy(p.x, p.y - 58)
  a.stunUntil = b.stunUntil = back.stunUntil = 20
  g.press(' ')
  run(g, 0.1)
  assert.ok(a.hp < a.max && b.hp < b.max)
  assert.equal(back.hp, back.max)
  g.press('r')
  run(g, 1.25)
  assert.ok(tank.vehicle)
  const far = g.enemy(p.x, p.y + 210)
  far.stunUntil = 20
  g.press(' ')
  run(g, 0.05)
  assert.ok(far.hp < far.max)
})

test('walking mechs climb and drop with continuous poses, lock controls and land on clear ground', () => {
  for (const mode of [1, 2, 3, 4]) {
    const g = createGame()
    loadTrial(g, 'climb')
    const { p, tank } = g.read()
    tank!.mode = mode
    const rig = mechRig(new T.Scene(), mode)
    for (const up of [true, false]) {
      const key = up ? 'w' : 's'
      g.input.keys[key] = true
      for (let i = 0; i < 160 && !tank!.crossing; i++) run(g, 1 / 120)
      assert.equal(tank!.crossing?.up, up)
      g.input.keys[key] = false
      g.press('r')
      g.press('g')
      g.press('f')
      assert.ok(g.read().riding && !tank!.vehicle && !tank!.flying)
      const y: number[] = []
      while (tank!.crossing && y.length < 130) {
        run(g, 1 / 120)
        const t = g.read().time
        rig.pose(tank!, t, t, 1 / 120)
        y.push(rig.root.position.y)
        assert.equal(dist(tank!, p), 0)
      }
      assert.ok(!tank!.crossing && !cliff(p.x, p.y))
      assert.equal(height(p.x, p.y), up ? 105 : 0)
      assert.ok(y.every((v, i) => !i || Math.abs(v - y[i - 1]) < 8))
      if (!up) assert.ok(Math.max(...y) > 116)
      assert.ok(g.read().fx.some((f) => 'machine' in f && f.kind === 'land'))
    }
  }
})

test('vehicles use ramps and a tree on a ledge blocks climbing until the cannon clears it', () => {
  const g = createGame()
  loadTrial(g, 'climb')
  const { p, tank } = g.read()
  g.press('r')
  run(g, 1.3)
  g.input.keys.w = true
  run(g, 1.5)
  assert.equal(height(p.x, p.y), 0)
  g.press('r')
  const tree = g.ecs.world.add({ type: '木', x: p.x, y: -185, size: 1, hp: 3, regrow: 0 })
  run(g, 2)
  assert.ok(!tank?.crossing && !tank?.vehicle)
  assert.equal(height(p.x, p.y), 0)
  g.press(' ')
  run(g, 0.04)
  assert.equal(tree.hp, 0)
  assert.ok(g.read().fx.some((f) => 'machine' in f && f.kind === 'wood'))
  run(g, 1.12)
  assert.equal(height(p.x, p.y), 105)
})

test('held attack tracks a side target while the stick keeps driving east', () => {
  const { g, p } = flight()
  const m = g.enemy(p.x, p.y + 110)
  m.stunUntil = 4
  const start = p.x
  g.input.stick = pos(1, 0)
  g.input.keys[' '] = true
  run(g, 0.15)
  assert.equal(m.hp < m.max, true)
  assert.equal(p.x > start + 5, true)
})
