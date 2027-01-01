import test from 'node:test'
import assert from 'node:assert/strict'
import { trial, verifyTrial } from '../src/portals'
import { createGame } from '../src/simulation'
import { command, encoder, decoder, guestController } from '../src/party'
function solve(id: number, seed: number) {
  const g = trial(id, seed)
  for (let i = 0; i < 2400; i++) {
    const { life, won, y } = g.read()
    if (!life || won) break
    if (g.well) {
      const w = g.well
      const dx = w.ledges[w.level + 1].x - w.x
      g.step(Math.abs(dx) < 4 ? 0 : dx > 0 ? 2 : 1)
    } else if (g.shop) {
      const s = g.shop
      const dest = [0, 6, 3][s.locks % 3]
      g.step(s.x === dest ? 0 : s.x < dest ? 2 : 1)
    } else g.step(y > 128 ? 3 : 0)
  }
  assert.ok(g.read().won, 'challenge ' + id + ' at ' + g.read().t)
  return g.read().log
}
test('three challenges can be won, fail on bad moves, and reject forged or incomplete runs', () => {
  for (let id = 1; id < 4; id++) {
    const log = solve(id, 25)
    assert.ok(verifyTrial(id, 25, log))
    assert.ok(!verifyTrial(id, 25, log.slice(1)))
    assert.ok(!verifyTrial(id, 25, '0'.repeat(1200)))
    assert.ok(!verifyTrial(id, 25, 'X' + log))
    if (id === 2) assert.equal(log.length, 1200)
  }
})
test('pet reward and summon are personal and survive a network snapshot', () => {
  const g = createGame(() => 0)
  g.join(2, 'link')
  const { p, gates, party, helpers, nodes } = g.read()
  const guest = party[1]
  Object.assign(guest, { x: gates[0].x, y: gates[0].y })
  command(g, 2, ['gate', 0, '0'.repeat(200)])
  assert.equal(guest.pets.length, 0)
  command(g, 2, ['enter', 0])
  run(g, 1)
  assert.equal(guest.visit?.den?.mobs[0].type, '牛头人')
  const remote = guestController(createGame(), 2, (cmd) => command(g, 2, cmd))
  remote.receive(encoder(g)())
  assert.equal(remote.controls.read!().mobs.length, 1)
  command(g, 2, ['input', ' ', null, false, { x: 0, y: 0 }])
  run(g, 8)
  assert.ok(guest.visit?.species)
  command(g, 2, ['visit', 'throw', guest.visit.age])
  command(g, 2, ['visit', 'throw', guest.visit.age])
  run(g, 2.3)
  assert.equal(guest.visit, undefined)
  assert.equal(guest.pets.length, 1)
  assert.equal(p.pets.length, 0)
  command(g, 2, ['pet', 0])
  assert.equal(helpers[0].owner, 2)
  const frame = decoder(nodes, 2)(encoder(g)())
  assert.equal(frame.p.pets[0].type, helpers[0].type)
  guest.bag.fill(12)
  g.asGuest(2, () =>
    g
      .recipes()
      .find((r) => r.name === '喂养伙伴')!
      .buy(),
  )
  assert.equal(guest.pets[0].level, 2)
  helpers[0].hp = 14
  command(g, 2, ['pet', 0])
  assert.equal(helpers.length, 0)
  command(g, 2, ['pet', 0])
  assert.equal(helpers[0].hp, 14)
  g.leave(2)
  assert.equal(helpers.length, 0)
})
test('a gate pays once a day even if the same log is sent again', () => {
  const g = createGame(),
    { gates, p } = g.read()
  Object.assign(p, { x: gates[2].x, y: gates[2].y })
  gates[2].seed = 25
  const log = solve(2, gates[2].seed)
  assert.ok(g.enterGate(2))
  run(g, 1)
  assert.equal(g.finishGate(2, log), true)
  assert.equal(g.finishGate(2, log), false)
  assert.equal(p.bag[4], 1)
})

test('guest drag uses personal wood and ignores unaffordable segments', () => {
  const g = createGame(() => 0)
  g.join(2, 'ranger')
  const { party, p, builds } = g.read(),
    mate = party[1]
  Object.assign(mate, { x: 85, y: 55 })
  mate.bag[0] = 6
  command(g, 2, ['row', { x: 105, y: 90 }, { x: 260, y: 90 }])
  assert.deepEqual(
    builds.map((o) => o.owner),
    [2, 2],
  )
  assert.equal(mate.bag[0], 0)
  assert.equal(p.bag[0], 12)
})

function run(g: ReturnType<typeof createGame>, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) g.update(1 / 60)
}
test('the world keeps fighting, only the visitor is immune, leaving restores vulnerability', () => {
  const g = createGame()
  g.join(2, 'mage')
  const { party, p, mobs, nodes, gates } = g.read()
  for (const o of [...mobs, ...nodes]) g.ecs.world.remove(o)
  Object.assign(gates[1], { x: 90, y: 55 })
  const friend = party[1]
  Object.assign(friend, { x: 105, y: 55 })
  g.enemy(100, 55, '兽', true)
  assert.ok(g.enterGate(1))
  run(g, 2)
  assert.equal(p.hp, p.max)
  assert.ok(friend.hp < friend.max)
  assert.ok(p.visit)
  g.gateAction('leave')
  Object.assign(friend, { x: 450, y: 100 })
  run(g, 2)
  assert.ok(p.hp < p.max)
})
test('an escaped pet accepts one meat and a perfect throw wins after two shakes', () => {
  const g = createGame(() => 0.93)
  const { p, gates } = g.read()
  Object.assign(gates[0], { x: p.x + 55, y: p.y })
  assert.ok(g.enterGate(0))
  run(g, 1)
  g.input.keys[' '] = true
  run(g, 8)
  const v = p.visit!
  assert.ok(v.species)
  for (let i = 0; i < 90 && Math.abs(Math.sin((v.age - v.ready!) * 2.35)) < 0.8; i++) run(g, 1 / 60)
  g.gateAction('throw', v.age)
  assert.ok(v.ball && !v.ball.won && !v.ball.perfect)
  run(g, 2.3)
  assert.equal(v.misses, 1)
  assert.equal(p.pets.length, 0)
  g.gateAction('feed')
  g.gateAction('feed')
  assert.ok(v.fed)
  assert.equal(p.bag[3], 0)
  for (let i = 0; i < 90 && Math.abs(Math.sin((v.age - v.ready!) * 2.35)) > 0.1; i++) run(g, 1 / 60)
  g.gateAction('throw', v.age)
  assert.ok(v.ball?.perfect)
  run(g, 2.3)
  assert.equal(p.pets.length, 1)
  assert.equal(p.visit, undefined)
  assert.ok(!g.enterGate(0))
})

test('a projectile passes through the absent visitor and hits their teammate', () => {
  const g = createGame()
  g.join(2, 'guard')
  const { p, party, nodes, mobs, gates } = g.read()
  for (const e of [...nodes, ...mobs]) g.ecs.world.remove(e)
  Object.assign(p, { x: 105, y: 90 })
  Object.assign(gates[3], { x: 105, y: 90 })
  const mate = party[1]
  Object.assign(mate, { x: 175, y: 90 })
  g.enterGate(3)
  p.spines.push({ x: 63, y: 90, z: 24, slope: 0, life: 1.45, angle: 0, damage: 26 })
  run(g, 0.6)
  assert.equal(p.hp, p.max)
  assert.ok(mate.hp < mate.max)
})
test('simultaneous visits have separate guardians, skills, controls and return positions', () => {
  const g = createGame()
  g.join(2, 'mage')
  const { p, party, gates } = g.raw()
  Object.assign(gates[0], { x: 95, y: 50 })
  Object.assign(party[1], { x: 95, y: 30 })
  assert.ok(g.enterGate(0))
  command(g, 2, ['enter', 0])
  run(g, 1.2)
  const one = p.visit!.den!,
    two = party[1].visit!.den!
  assert.notEqual(one.mobs[0], two.mobs[0])
  command(g, 2, ['skill', 0, { x: two.mobs[0].x, y: two.mobs[0].y }])
  run(g, 0.3)
  assert.ok(two.mobs[0].hp < one.mobs[0].hp)
  assert.ok(two.actor.mana < one.actor.mana)
  g.gateAction('leave')
  assert.equal(g.read().p.x, 85)
  assert.ok(party[1].visit?.den)
  command(g, 2, ['visit', 'leave'])
  assert.equal(party[1].x, 95)
})

test('one color never clears by itself, but full rows collapse together after a turn and drop', () => {
  const g = trial(2, 0),
    s = g.shop!
  assert.equal(s.piece.w, 3)
  const next = s.preview
  g.step(3)
  assert.equal(s.piece.h, 3)
  g.step(4)
  assert.equal(s.piece, next)
  assert.equal(s.lines, 0)
  assert.equal(s.board.filter(Boolean).length, 3)
  const other = trial(2, 0),
    b = other.shop!
  other.step(3)
  for (let i = 0; i < 3; i++) other.step(1)
  assert.equal(b.x, 0)
  for (let row = 10; row < 13; row++) b.board.fill(row - 8, row * 9 + 1, (row + 1) * 9)
  b.board[9 * 9 + 1] = 6
  other.step(4)
  assert.equal(b.lines, 3)
  assert.deepEqual(b.cleared, [10, 11, 12])
  assert.equal(b.board.filter(Boolean).length, 1)
  assert.equal(b.board[12 * 9 + 1], 6)
})
test('rotation near a wall stays in bounds, and a pile can end the run before 60 seconds', () => {
  const g = trial(2, 0),
    s = g.shop!
  g.step(3)
  for (let i = 0; i < 8; i++) g.step(2)
  assert.equal(s.x, 8)
  g.step(3)
  assert.equal(s.x, 6)
  for (let i = 0; i < 20; i++) g.step(4)
  assert.equal(g.read().life, 0)
  assert.equal(g.read().won, false)
})
test('the well moves under a stationary player but only a real landing counts', () => {
  const g = trial(3, 25),
    w = g.well!
  for (let i = 0; i < 12; i++) g.step()
  assert.equal(w.level, 0)
  assert.equal(w.scroll, -84)
  for (let i = 0; i < 13; i++) g.step()
  assert.equal(w.life, 2)
  for (let i = 0; i < 6; i++) g.step(w.ledges[1].x > w.x ? 2 : 1)
  assert.equal(w.grounded, false)
  assert.equal(w.level, 0)
  for (let i = 0; i < 8; i++) g.step()
  assert.equal(w.level, 1)
  assert.equal(w.y, w.ledges[1].y)
  const drift = trial(3, 25)
  for (let i = 0; i < 2400; i++) drift.step(1)
  assert.equal(drift.read().life, 0)
})
test('deep runs fit a single guest message, replay exactly and pay only the visiting player', () => {
  const game = createGame()
  game.join(2, 'sage')
  const { gates, party, p } = game.raw()
  const guest = party[1]
  Object.assign(guest, { x: gates[3].x, y: gates[3].y })
  command(game, 2, ['enter', 3])
  run(game, 1)
  const log = solve(3, gates[3].seed)
  assert.ok(JSON.stringify(['gate', 3, log]).length <= 1536)
  assert.ok(!verifyTrial(3, gates[3].seed, log + '0'))
  assert.ok(!verifyTrial(3, gates[3].seed, log.slice(0, -1)))
  command(game, 2, ['gate', 3, log])
  assert.equal(guest.bag[4], 1)
  assert.equal(p.bag[4], 0)
  assert.equal(guest.visit, undefined)
})
