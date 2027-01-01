import test from 'node:test'
import assert from 'node:assert/strict'
import { trial, verifyTrial } from '../src/portals'
import { createGame } from '../src/simulation'
import { command, encoder, decoder } from '../src/party'
function solve(id: number, seed: number) {
  const g = trial(id, seed)
  for (let i = 0; i < 1200; i++) {
    const { t, lane, y, col, life, won } = g.read()
    if (!life || won) break
    const dest = Math.floor(t / 20) % 6
    const avoid = lane === g.danger() ? (lane ? 1 : 2) : 0
    g.step(
      id === 0 && t >= 200
        ? Math.abs(Math.sin((t - 200) * 0.105)) < 0.25
          ? 3
          : 0
        : id === 2
          ? col === dest
            ? 0
            : col < dest
              ? 2
              : 1
          : id === 1
            ? y > 128
              ? 3
              : 0
            : avoid,
    )
  }
  assert.ok(g.read().won, 'challenge ' + id + ' at ' + g.read().t)
  return g.read().log
}
test('four challenges can be won, fail on bad moves, and reject forged or incomplete runs', () => {
  for (let id = 0; id < 4; id++) {
    const log = solve(id, 582)
    assert.ok(verifyTrial(id, 582, log))
    assert.ok(!verifyTrial(id, 582, log.slice(1)))
    assert.ok(!verifyTrial(id, 582, '0'.repeat(1200)))
    assert.ok(!verifyTrial(id, 582, 'X' + log))
    if (id === 2) assert.equal(log.length, 1200)
  }
})
test('pet reward and summon are personal and survive a network snapshot', () => {
  const g = createGame()
  g.join(2, 'link')
  const { p, gates, party, helpers, nodes } = g.read()
  const guest = party[1],
    log = solve(0, gates[0].seed)
  command(g, 2, ['gate', 0, log])
  assert.equal(guest.pets.length, 0)
  Object.assign(guest, { x: gates[0].x, y: gates[0].y })
  for (let i = 0; i < 2; i++) command(g, 2, ['gate', 0, log])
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
  const log = solve(2, gates[2].seed)
  assert.equal(g.finishGate(2, log), true)
  assert.equal(g.finishGate(2, log), false)
  assert.equal(p.bag[4], 1)
})

test('guest drag uses personal wood and ignores unaffordable segments', () => {
  const g = createGame()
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
