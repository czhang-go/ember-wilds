import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/simulation'
import { encoder, decoder } from '../src/party'
import { protectedCamp, type Story } from '../src/story'
import { dist } from '../src/math'

function trial(kind: Story['upcoming'], team = false) {
  const g = createGame()
  for (const m of [...g.ecs.mobs]) g.ecs.world.remove(m)
  if (team) g.join(2, 'mage')
  Object.assign(g.raw().story, { next: 0, upcoming: kind })
  g.update(0.02)
  return g
}
test('day two rescue shelters the camp and sends pursuers, day three raid is preserved', () => {
  const g = createGame()
  g.update(125)
  const { p, story, base, mobs } = g.raw()
  assert.equal(story.active?.kind, 'rescue')
  Object.assign(p, story.active!.points[0])
  const attack = g.enemy(30, 0, '兽', true)
  const d = dist(attack, p)
  g.update(0.1)
  assert.ok(dist(attack, p) < d)
  const count = mobs.filter((m) => m.raid).length
  g.update(12)
  assert.ok(mobs.filter((m) => m.raid).length > count)
  assert.equal(base.hp, base.max)
  g.update(91)
  assert.equal(story.active, undefined)
  assert.ok(protectedCamp(story, g.raw().time))
  g.update(12)
  assert.equal(g.raw().round, 1)
  assert.ok(!protectedCamp(story, g.raw().time))
})
test('guest recruits builder who follows and repairs the most damaged structure first', () => {
  const g = trial('rescue', true)
  const { story, party, base, bag, builds } = g.raw()
  bag.fill(100)
  g.plan('墙')
  g.place({ x: 140, y: 100 })
  const guest = party[1]
  const q = story.active!
  Object.assign(guest, q.points[0])
  g.update(0.02)
  assert.ok(q.npc)
  guest.x += 95
  g.update(0.05)
  assert.ok(dist(q.npc, guest) < 95)
  Object.assign(q.npc, { x: 100, y: 0 })
  g.update(0.02)
  assert.ok(story.engineer)
  const wall = builds[0]
  wall.hp = 10
  base.hp -= 10
  g.update(2.1)
  assert.equal(wall.hp, 15)
  wall.hp = wall.max
  g.update(4)
  assert.equal(base.hp, base.max - 5)
})
test('different players collect unique fragments and receive one shared payout', () => {
  const g = trial('relic', true)
  const { party, story } = g.raw()
  const gold = party.map((p) => p.bag[2])
  const q = story.active!
  assert.equal(q.points.length, 3)
  party.forEach((p, i) => Object.assign(p, q.points[i]))
  g.update(0.02)
  const guest = decoder(createGame().ecs.nodes, 2)(encoder(g)())
  assert.equal(guest.story.active?.points.length, 1)
  Object.assign(party[1], q.points[0])
  g.update(0.02)
  g.update(0.02)
  assert.equal(story.active, undefined)
  assert.deepEqual(
    party.map((p) => p.bag[2]),
    gold.map((v) => v + 5),
  )
})
test('lamp needs twelve seconds in the circle, two teammates do not double count', () => {
  const g = trial('beacon', true)
  const { story, party } = g.raw()
  for (const a of party) Object.assign(a, story.active!.points[0])
  g.update(6)
  assert.equal(story.active!.held, 6)
  g.update(6)
  assert.equal(story.active, undefined)
})
test('spark drops on disconnect and can be carried back by another player', () => {
  const g = trial('ember', true)
  const { story, p, party } = g.raw()
  const q = story.active!
  Object.assign(party[1], q.points[0])
  g.update(0.1)
  assert.equal(q.carrier, 2)
  g.leave(2)
  assert.equal(q.carrier, undefined)
  Object.assign(p, q.points[0])
  g.update(0.1)
  assert.equal(q.carrier, 1)
  Object.assign(p, { x: 80, y: 40 })
  g.update(0.1)
  assert.equal(story.active, undefined)
})
test('hunt can be won by combat, timeout removes the boss without payout', () => {
  for (const win of [false, true]) {
    const g = trial('hunt')
    const { mobs, p, story } = g.raw()
    const m = mobs.find((o) => o.eventBoss)!
    const gold = p.bag[2]
    if (win) {
      m.hp = 1
      m.stunUntil = 5
      Object.assign(p, { x: m.x - 10, y: m.y, angle: 0 })
      g.input.keys[' '] = true
      for (let i = 0; i < 50; i++) g.update(0.02)
    } else g.update(104)
    assert.equal(story.active, undefined)
    assert.ok(!mobs.includes(m))
    assert.equal(p.bag[2] > gold, win)
  }
})
test('dedicated checkpoints preserve quests and accept older saves without story data', () => {
  const g = createGame()
  g.dedicate()
  g.resume('test', 'mage')
  g.update(125)
  const save = g.checkpoint()
  const h = createGame()
  h.restore(save)
  assert.deepEqual(h.raw().story, save.story)
  Reflect.deleteProperty(save, 'story')
  save.nextValley = 12
  h.restore(save)
  h.resume('test', 'mage')
  h.update(0.1)
  assert.ok(h.raw().story.next > 125)
  assert.ok(!h.raw().mobs.some((m) => m.valley))
})

test('a hidden camp skips the night wave without delaying it into the next day', () => {
  const g = trial('beacon')
  const { story, mobs } = g.raw()
  story.next = 400
  g.update(60)
  assert.equal(mobs.filter((m) => m.raid).length, 0)
  g.update(44)
  g.update(16)
  assert.equal(mobs.filter((m) => m.raid).length, 0)
  g.update(60)
  assert.equal(mobs.filter((m) => m.raid).length, 4)
})
test('rushing the final boss ends protection and removes a live quest boss', () => {
  const g = trial('hunt')
  g.challenge()
  const { story, time, mobs } = g.raw()
  assert.equal(protectedCamp(story, time), false)
  assert.equal(
    mobs.some((m) => m.eventBoss),
    false,
  )
  assert.ok(mobs.some((m) => m.type === '王'))
})
