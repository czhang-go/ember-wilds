import test from 'node:test'
import assert from 'node:assert/strict'
import { attacks } from '../src/combat'
import { loadTrial } from '../src/scenario'
import { createGame, type Game } from '../src/simulation'
import { decoder, encoder } from '../src/party'
import { dist, pos } from '../src/math'

const quake = attacks.王.quake
function run(g: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 120); i++) g.update(1 / 120)
}

test('the king locks a point, warns before hitting, then hits exactly once through the edge', () => {
  const g = createGame()
  loadTrial(g, 'boss')
  const {
    p,
    mobs: [king],
    party,
  } = g.read()
  assert.equal(king.cast?.kind, '裂地震')
  const aim = pos(p.x, p.y)
  g.join(2, 'ranger')
  g.join(3, 'ranger')
  Object.assign(party[1], pos(aim.x + quake.radius, aim.y))
  Object.assign(party[2], pos(aim.x + quake.radius + 1, aim.y))
  run(g, quake.windup - 0.02)
  assert.ok(party.every((o) => o.hp === o.max))
  assert.deepEqual(king.cast?.aim, aim)
  run(g, 0.3)
  assert.equal(king.cast, undefined)
  assert.deepEqual(
    party.map((o) => o.max - o.hp),
    [quake.damage, quake.damage, 0],
  )
  assert.ok(king.recovery! > quake.cooldown - 0.4)
})

test('normal movement dodges a fixed circle and the guest receives the same warning and impact', () => {
  const g = createGame()
  g.join(2, 'ranger')
  const { p, party, nodes } = g.read()
  for (const m of [...g.read().mobs]) g.ecs.world.remove(m)
  const king = g.enemy(p.x + 220, p.y, '王', true)
  const encode = encoder(g),
    decode = decoder(nodes, 2)
  Object.assign(party[1], pos(p.x - 30, p.y))
  run(g, 1.25)
  assert.equal(king.cast?.kind, '裂地震')
  const aim = king.cast!.aim
  const guest = decode(encode()).mobs[0]
  assert.deepEqual(guest.cast?.aim, aim)
  g.input.keys.d = true
  run(g, 1.2)
  assert.ok(dist(p, aim) > quake.radius)
  assert.deepEqual(decode(encode()).mobs[0].cast?.aim, aim)
  run(g, 0.6)
  const frame = decode(encode())
  assert.equal(frame.mobs[0].cast, undefined)
  assert.equal(frame.mobs[0].action?.x, aim.x)
  assert.equal(frame.p.max - frame.p.hp, quake.damage)
  assert.equal(p.hp, p.max)
})

test('defeating the king before impact cancels its slam', () => {
  const g = createGame()
  loadTrial(g, 'boss')
  const { p, mobs } = g.read()
  const king = mobs[0]
  Object.assign(king, { hp: 1, x: p.x + 55, y: p.y })
  g.press(' ')
  run(g, quake.windup + 0.1)
  assert.equal(g.read().won, true)
  assert.equal(p.hp, p.max)
  assert.equal(king.action, undefined)
})
