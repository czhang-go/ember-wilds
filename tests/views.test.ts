import { bossType } from '../src/bosses'
import { MachineView } from '../src/views/machines'
import { wallSpans } from '../src/views/camp'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createGame } from '../src/simulation'
import { loadScenario, loadTrial } from '../src/scenario'
import { RangerView } from '../src/views/ranger'
import { WildlifeView } from '../src/views/wildlife'

test('ranger switches tools at the work pose, alternates feet and hides in the vehicle', () => {
  const scene = new T.Scene(),
    view = new RangerView(scene)
  const { p, nodes } = createGame().read()
  const mesh = scene.children.find((o) => o instanceof T.SkinnedMesh)
  assert.ok(mesh)
  const bone = (name: string) => {
    const b = mesh.skeleton.getBoneByName(name)
    assert.ok(b)
    return b
  }
  const check = (weapon: string) => {
    const before = structuredClone(p)
    view.render(p, 1, 1 / 60, false)
    assert.deepEqual(p, before)
    scene.updateMatrixWorld()
    for (const b of mesh.skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite))
    const visible = ['sword', 'bow', 'axe', 'pick'].filter((name) => bone(name).scale.x > 0.5)
    assert.deepEqual(visible, [weapon])
  }
  p.walk = 1
  check('sword')
  assert.ok(bone('boot1').position.y > bone('boot-1').position.y)
  p.stride = Math.PI
  check('sword')
  assert.ok(bone('boot1').position.y < bone('boot-1').position.y)
  p.bow = true
  p.walk = 0
  check('bow')
  for (const [kind, tool] of [
    ['木', 'axe'],
    ['矿', 'pick'],
  ]) {
    const target = nodes.find((node) => node.type === kind)!
    p.work = { target, phase: 0.39, hit: false, ready: true }
    check(tool)
    const tip = () =>
      new T.Vector3(0, 0, 42).applyQuaternion(bone(tool).quaternion).add(bone(tool).position)
    const raised = tip()
    p.work.phase = 0.62
    check(tool)
    assert.ok(tip().y < raised.y - 20)
    assert.ok(tip().z > 58)
  }
  p.work = null
  view.render(p, 2, 0.016, true)
  assert.equal(mesh.visible, false)
  check('bow')
  assert.equal(mesh.visible, true)
})

test('wildlife batches expand for raids and remove all stale instances on restart', () => {
  const scene = new T.Scene(),
    view = new WildlifeView(scene),
    game = createGame()
  loadScenario(game, 500)
  const { mobs, p } = game.read()
  const batches = scene.children.filter((o) => o instanceof T.InstancedMesh)
  const snapshot = structuredClone(mobs)
  view.render(mobs, p, 1, 0.016)
  assert.deepEqual(mobs, snapshot)
  const full = batches.filter((b) => b.count === mobs.length * 4)
  assert.ok(full.length >= 3)
  for (const b of full) {
    assert.ok(b.instanceColor && b.instanceColor.count >= b.count)
    assert.ok(b.instanceMatrix.array.every(Number.isFinite))
    for (const i of [0, 31, 32, b.count - 1]) {
      const matrix = new T.Matrix4()
      b.getMatrixAt(i, matrix)
      assert.ok(matrix.determinant() > 0)
    }
  }
  view.render([], p, 2, 0.016)
  assert.ok(batches.every((b) => !b.visible && b.count === 0))
  game.start()
  const next = game.read()
  view.render(next.mobs, next.p, 3, 0.016)
  assert.ok(batches.some((b) => b.visible))
  assert.ok(batches.every((b) => b.count <= 4 * next.mobs.length))
})

test('adjoining palisade halves meet, turn a corner and separate when a section falls', () => {
  const corner = { type: '墙', x: 0, y: 90 }
  const east = { ...corner, x: 56 }
  const south = { ...corner, y: 146 }
  const tower = { ...corner, x: -56, type: '塔' }
  const sites = [corner, east, south, tower]
  const parts = wallSpans(corner, sites)
  assert.deepEqual(parts, [
    { yaw: 0, scale: 1 },
    { yaw: -Math.PI / 2, scale: 1 },
  ])
  const ends = wallSpans(east, sites)
  assert.ok(Math.abs(28 * parts[0].scale - (56 + Math.cos(ends[0].yaw) * 28 * ends[0].scale)) < 1e-6)
  const after = wallSpans(corner, [corner, east, tower])
  assert.equal(after[1].yaw, Math.PI)
  const isolated = wallSpans(south, [east, south, tower])
  assert.deepEqual(isolated, [
    { yaw: 0, scale: 1 },
    { yaw: Math.PI, scale: 1 },
  ])
})

test('machine rigs align turret and tread motion independently and release hidden actors', () => {
  const scene = new T.Scene(),
    view = new MachineView(scene),
    game = createGame()
  const { p, bag } = game.read()
  bag.fill(100)
  for (const name of ['制造坦克', '采集机器人', '战斗机器人'])
    assert.ok(
      game
        .recipes()
        .find((r) => r.name === name)
        ?.buy(),
    )
  const { tank, helpers } = game.read()
  assert.ok(tank)
  const draw = (t: number) => {
    const before = structuredClone([tank, helpers])
    view.render(tank, helpers, t, t, 1 / 60)
    scene.updateMatrixWorld()
    scene.traverseVisible((obj) => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)))
    assert.deepEqual([tank, helpers], before)
  }
  draw(0)
  const belts = scene.getObjectByName('treads') as T.InstancedMesh
  const first = belts.instanceMatrix.array.slice()
  tank.y += 5
  tank.action = { x: tank.x + 200, y: tank.y, at: 0.02 }
  draw(0.05)
  const hull = scene.getObjectByName('chassis')!,
    turret = scene.getObjectByName('turret')!
  assert.ok(hull.rotation.y < 1)
  assert.equal(turret.rotation.y, Math.PI / 2)
  assert.notDeepEqual(first, belts.instanceMatrix.array)
  assert.ok(scene.getObjectByName('cannon')!.position.z < 0)
  p.angle += Math.PI
  draw(0.5)
  assert.equal(turret.rotation.y, Math.PI / 2)
  for (const mode of [1, 2, 3]) {
    tank.mode = mode
    draw(0.1)
    tank.x += 8
    draw(0.13)
    assert.equal(scene.children.filter((c) => c.visible).length, 3)
  }
  view.render(null, [], 2, 2, 0.01)
  assert.ok(scene.children.every((c) => !c.visible))
})

test('five distinct enemy rigs animate in the trial without mutating game state', () => {
  const g = createGame(),
    scene = new T.Scene(),
    view = new WildlifeView(scene)
  assert.ok(loadTrial(g, 'beasts'))
  const { p, mobs } = g.read()
  assert.equal(new Set(mobs.map((m) => m.type)).size, 5)
  const batches = scene.children.filter((o) => o instanceof T.InstancedMesh)
  const used = new Set<T.InstancedMesh>()
  for (const mob of mobs) {
    const before = structuredClone(mob)
    view.render([mob], p, 0, 0.016)
    const active = batches.filter((b) => b.visible)
    assert.ok(active.length >= 2)
    for (const mesh of active) {
      assert.ok(!used.has(mesh))
      used.add(mesh)
    }
    assert.deepEqual(mob, before)
  }
  for (let i = 0; i < 190; i++) {
    g.update(1 / 60)
    view.render(mobs, p, i / 60, 1 / 60)
    for (const mesh of used) {
      assert.ok(mesh.instanceMatrix.array.subarray(0, mesh.count * 16).every(Number.isFinite))
    }
  }
})

test('fallen rigs move, settle and fade without changing the live herd or the simulation', () => {
  const g = createGame(),
    scene = new T.Scene(),
    view = new WildlifeView(scene)
  const { mobs, p } = g.read()
  g.enemy(600, 30, '王')
  const all = [...new Map(mobs.map((m) => [m.type, m])).values()]
  assert.equal(all.length, 14)
  view.render(all, p, 0, 0.016)
  const live = mobs.find((m) => m.type === '兽')!
  const fallen = all.map((m) => ({
    mob: { ...m, hp: 0 },
    age: 0,
    duration: bossType(m.type) ? 3.2 : 1.8,
  }))
  const batches = scene.children.filter((m) => m instanceof T.InstancedMesh)
  view.render([live], p, 0, 0.016)
  const liveCounts = batches.map((b) => b.count)
  function frame(fraction: number) {
    for (const f of fallen) f.age = f.duration * fraction
    const snapshot = structuredClone(fallen)
    view.render([live], p, fraction, 0.016, fallen)
    assert.deepEqual(fallen, snapshot)
    return batches.map((b, i) => {
      const attr = b.geometry.getAttribute('instanceFade')
      for (let j = 0; j < b.count; j++) {
        const fade = attr.getX(j)
        if (j < liveCounts[i] || fraction <= 0.62) assert.equal(fade, 0)
        else assert.ok(fade > 0 && fade < 1)
      }
      const values = b.instanceMatrix.array.slice(liveCounts[i] * 16, b.count * 16)
      assert.ok(values.every(Number.isFinite))
      return values
    })
  }
  const standing = frame(0)
  frame(0.37)
  const down = frame(0.74)
  assert.notDeepEqual(standing, down)
  assert.deepEqual(frame(0.82), down)
  view.render([live], p, 4, 0.016, [])
  assert.deepEqual(
    batches.map((b) => b.count),
    liveCounts,
  )
})
