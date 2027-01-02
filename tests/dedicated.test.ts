import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/simulation'
import { encoder, decoder, command } from '../src/party'
import { LinkMetrics } from '../src/roomMetrics'

test('dedicated host has no hero, pauses when empty and supports four remote players', () => {
  const game = createGame()
  game.dedicate()
  const initial = game.raw().time
  game.update(0.01)
  assert.equal(game.raw().time, initial)
  assert.deepEqual(game.raw().party, [])
  for (const id of [2, 3, 4, 5]) assert.ok(game.join(id, 'mage'))
  assert.equal(game.join(6, 'mage'), false)
  const fourth = game.raw().party[3]
  const x = fourth.x
  command(game, 5, ['input', 'd', null, false, { x: 0, y: 0 }])
  game.update(0.01)
  assert.ok(fourth.x > x)
  const frame = decoder(game.ecs.nodes, 5)(encoder(game)())
  assert.equal(frame.p.seat, 5)
  assert.deepEqual(
    frame.party.map((p) => p.seat),
    [2, 3, 4, 5],
  )
  for (const id of [2, 3, 4, 5]) game.leave(id)
  const time = game.raw().time
  game.update(0.01)
  assert.equal(game.raw().time, time)
  game.start()
  assert.equal(game.raw().party[0].seat, 1)
  assert.equal(game.join(5, 'mage'), false)
})
test('RTT samples reject stale echoes, smooth jitter and expire', () => {
  const m = new LinkMetrics()
  assert.ok(m.probe(0))
  m.reply(1, 60, 10)
  assert.equal(m.read(10), undefined)
  m.reply(0, 60, 20)
  assert.deepEqual(m.read(30), { fps: 60, ping: 20, jitter: undefined })
  assert.equal(m.probe(500), undefined)
  m.probe(1000)
  m.reply(1000, 52, 1030)
  assert.deepEqual(m.read(1050), { fps: 52, ping: 30, jitter: 10 })
  assert.equal(m.read(5000), undefined)
})

import { readSave, worldId } from '../src/saves'
test('eight seats, no duplicate profiles, offline units keep their owner and survive JSON backup', () => {
  const game = createGame()
  assert.throws(() => game.checkpoint())
  game.dedicate(8)
  for (let i = 2; i <= 9; i++) assert.equal(game.resume('player' + i, 'mage'), i)
  assert.equal(game.resume('ninth', 'mage'), undefined)
  assert.equal(decoder(game.ecs.nodes, 9)(encoder(game)()).party.length, 8)
  const s = game.raw()
  s.party[0].bag[0] = 555
  s.party[0].lv = 9
  s.base.hp = 230
  s.nodes[1].hp = 0
  s.nodes[1].regrow = 70
  game.ecs.world.add({ type: '战', owner: 2, x: 0, y: 0, hp: 30, max: 30, companion: true, cd: 1 })
  game.ecs.world.add({ type: '墙', owner: 2, x: 150, y: 150, hp: 40, max: 40, building: true })
  game.leave(2)
  assert.equal(game.resume('player3', 'mage'), undefined)
  assert.equal(game.resume('ninth', 'guard'), 2)
  assert.notEqual(s.party.at(-1)!.bag[0], 555)
  assert.equal(s.helpers.length, 0)
  assert.notEqual(s.builds[0].owner, 2)
  game.update(0.01)
  const file = { version: 1, world: worldId(), date: Date.now(), data: game.checkpoint() }
  const loaded = createGame()
  loaded.restore(readSave(JSON.stringify(file)).data)
  const r = loaded.raw()
  assert.equal(r.party.length, 0)
  assert.equal(r.time, game.raw().time)
  assert.equal(r.base.hp, 230)
  assert.equal(r.nodes[1].regrow, s.nodes[1].regrow)
  assert.deepEqual(r.gates, s.gates)
  assert.equal(loaded.resume('ninth', 'mage'), 2)
  assert.equal(loaded.resume('player2', 'guard'), 3)
  assert.equal(r.party[1].hero, 'mage')
  assert.equal(r.party[1].lv, 9)
  assert.equal(r.party[1].bag[0], 555)
  assert.equal(r.helpers[0].owner, 3)
  assert.equal(r.builds[0].owner, 3)
  loaded.update(0.01)
  assert.throws(() => readSave(JSON.stringify({ ...file, version: 42 })))
})
