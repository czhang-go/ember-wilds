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

test('crossing both thresholds preserves a locked cast and triggers the final combo next', () => {
  const g = createGame()
  loadTrial(g, 'boss')
  const {
    p,
    mobs: [m],
  } = g.read()
  m.hp = m.max * 0.35
  const locked = m.cast
  run(g, 1)
  assert.equal(m.cast, locked)
  run(g, 0.9)
  assert.equal(m.crown, 3)
  assert.equal(p.max - p.hp, quake.damage)
  run(g, 1.2)
  assert.equal(m.cast?.kind, '终焉之心')
})
test('sun roar leaves a safe center and only hits inside its announced ring', () => {
  const g = createGame()
  loadTrial(g, 'boss2')
  const {
    p,
    mobs: [m],
    party,
  } = g.read()
  assert.equal(m.cast?.kind, '日蚀咆哮')
  g.join(2, 'ranger')
  g.join(3, 'ranger')
  Object.assign(party[1], pos(m.x + 115, m.y))
  Object.assign(party[2], pos(m.x + 265, m.y))
  run(g, 2.02)
  assert.equal(p.max - p.hp, 54)
  assert.ok(party.slice(1).every((o) => o.hp === o.max))
})
test('the second blast keeps the original center and allows a full dodge between hits', () => {
  const g = createGame()
  loadTrial(g, 'boss3')
  const {
    p,
    mobs: [m],
    nodes,
    party,
  } = g.read()
  g.join(2, 'ranger')
  const encode = encoder(g),
    decode = decoder(nodes, 2)
  const origin = pos(p.x, p.y)
  Object.assign(party[1], pos(p.x + 160, p.y))
  assert.equal(m.cast?.kind, '终焉之心')
  g.input.keys.d = true
  run(g, 1.15)
  g.input.keys.d = false
  run(g, 0.7)
  assert.ok(dist(p, origin) > 124 && dist(p, origin) < 254)
  assert.equal(p.hp, p.max)
  const guest = decode(encode()).mobs[0]
  assert.equal(guest.action?.move, '终焉之心')
  assert.equal(guest.cast?.kind, '终焉余波')
  assert.deepEqual(guest.cast?.aim, origin)
  g.input.keys.a = true
  run(g, 1.15)
  g.input.keys.a = false
  run(g, 0.6)
  assert.equal(p.hp, p.max)
  assert.equal(party[1].max - party[1].hp, 62)
})
test('overlapping star and lava marks hit once and the guest sees the locked pattern', () => {
  for (const seq of [1, 2]) {
    const g = createGame()
    loadTrial(g, 'boss')
    const {
      p,
      mobs: [m],
      nodes,
      party,
    } = g.read()
    g.join(2, 'ranger')
    m.cast = undefined
    m.sequence = seq
    Object.assign(party[1], pos(p.x + 4, p.y))
    run(g, 0.05)
    const cast = decoder(nodes, 2)(encoder(g)()).mobs[0].cast!
    assert.equal(cast.kind, seq === 1 ? '熔岩裂隙' : '坠星雨')
    assert.equal(cast.marks?.length, seq === 1 ? 5 : 2)
    Object.assign(party[1], pos(p.x, p.y + 190))
    run(g, 1.7)
    assert.equal(p.max - p.hp, seq === 1 ? 44 : 56)
    assert.equal(party[1].hp, party[1].max)
  }
})

test('the king crouches, leaps to a fixed point, lands once and leaves time to escape', () => {
  const g = createGame()
  loadTrial(g, 'boss2')
  const {
    p,
    mobs: [m],
  } = g.read()
  m.cast = undefined
  m.recovery = 0
  run(g, 0.05)
  const leap = g.read().mobs[0].cast
  assert.equal(leap?.kind, '破城飞扑')
  const { aim, launch } = leap!
  assert.ok(launch)
  g.input.keys.d = true
  run(g, 0.95)
  assert.equal(dist(m, launch), 0)
  run(g, 0.35)
  assert.ok(dist(m, launch) > 0 && dist(m, aim) > 0)
  run(g, 0.37)
  assert.equal(dist(m, aim), 0)
  assert.equal(p.max, p.hp)
  assert.equal(m.action?.move, '破城飞扑')
})
