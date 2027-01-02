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
