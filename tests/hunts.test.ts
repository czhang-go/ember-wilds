import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, type Game } from '../src/simulation'
import { dens, ranks, offsets, treasure, dropLife, denDamage } from '../src/hunts'
import { dist } from '../src/math'
import { power } from '../src/combat'
import { blocked } from '../src/terrain'
import { command, encoder, decoder } from '../src/party'

function step(g: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 100); i++) g.update(0.01)
}
function arena(id: number, roll = 0) {
  const g = createGame(() => roll)
  g.start('guard')
  const s = g.read(),
    d = dens[id]
  for (const m of [...s.mobs]) if (m.den !== id) g.ecs.world.remove(m)
  Object.assign(s.p, { x: d.x, y: d.y + 32 })
  for (const m of s.mobs) {
    m.hp = 1
    m.stunUntil = 20
  }
  return g
}
function clearDen(g: Game) {
  assert.ok(g.cast(0))
  step(g, 0.05)
  assert.equal(g.read().mobs.length, 0)
}
test('fixed packs start in clear ground, away from the fire and are not raiders', () => {
  const g = createGame(),
    { mobs, p } = g.read()
  assert.equal(dens.length, 14)
  dens.forEach((d, id) => {
    const team = mobs.filter((m) => m.den === id)
    assert.equal(team.length, d.pack.length)
    assert.equal(team.filter((m) => m.leader).length, 1)
    team.forEach((m, i) => {
      assert.equal(m.raid, false)
      assert.ok(dist(p, m) > 350)
      assert.equal(blocked(m.x, m.y), false)
      assert.deepEqual([m.x, m.y], [d.x + offsets[i][0], d.y + offsets[i][1]])
      assert.equal(m.type, d.pack[i])
    })
    assert.equal(denDamage(team[0], 12), [12, 15, 18][d.tier])
  })
})
test('the respawn clock starts at the last kill and waits for the player to leave', () => {
  const g = arena(1),
    s = g.read()
  const guard = s.mobs.find((o) => !o.leader)!
  guard.hp = guard.max
  g.cast(0)
  step(g, 0.2)
  assert.equal(s.mobs.length, 1)
  assert.equal(s.respawns[1], 0)
  assert.equal(s.bag[2], 18)
  assert.equal(s.p.xp, 25)
  assert.equal(s.drops.length, 0)
  g.press(' ')
  step(g, 0.4)
  assert.equal(s.mobs.length, 0)
  assert.ok(s.respawns[1] > 90.2)
  assert.equal(s.bag[2], 22)
  assert.equal(s.p.lv, 2)
  assert.equal(s.p.xp, 0)
  g.update(91)
  assert.equal(s.mobs.filter((m) => m.den === 1).length, 0)
  Object.assign(s.p, { x: 85, y: 55 })
  step(g, 0.2)
  assert.equal(s.mobs.filter((m) => m.den === 1).length, 2)
  assert.equal(s.respawns[1], 0)
  assert.ok(s.mobs.every((m) => m.hp === m.max))
  assert.equal(s.bag[2], 22)
})
test('gear and material rolls have tier-specific cutoffs', () => {
  assert.equal(treasure(1, 0).item, 'fang')
  assert.equal(treasure(1, 0.18).item, 'shell')
  assert.equal(treasure(1, 0.3499).item, 'boots')
  assert.deepEqual(treasure(1, 0.35), { item: 'gem', amount: 1 })
  assert.deepEqual(treasure(1, 0.75), { item: 'ore', amount: 8 })
  assert.equal(treasure(2, 0.649).item, 'boots')
  assert.deepEqual(treasure(2, 0.85), { item: 'gem', amount: 3 })
})
test('one drop per leader, auto-equip, duplicates become gems, clean restart', () => {
  const g = arena(3),
    s = g.read()
  clearDen(g)
  assert.equal(s.drops.length, 1)
  assert.equal(s.bag[2], 30)
  assert.deepEqual([s.p.lv, s.p.xp], [2, 20])
  const before = power(s.p, 'sword')
  step(g, 1)
  assert.equal(power(s.p, 'sword'), before + 9)
  assert.equal(s.drops.length, 0)
  s.drops.push({ x: s.p.x, y: s.p.y, item: 'fang', amount: 1, born: g.read().time })
  step(g, 1)
  assert.deepEqual(s.p.relics, ['fang'])
  assert.equal(s.bag[4], 1)
  g.start()
  assert.deepEqual(g.read().p.relics, [])
  assert.ok(g.read().respawns.every((t) => !t))
})
test('boss material and experience are settled once for a group and mirrored for late joiners', () => {
  const g = arena(6, 0.9)
  g.join(2, 'guard')
  g.join(3, 'mage')
  const { party, drops, bag, respawns } = g.read()
  Object.assign(party[1], { x: party[0].x, y: party[0].y })
  command(g, 2, ['skill', 0])
  step(g, 0.1)
  assert.equal(g.read().kills, 3)
  assert.ok(respawns[6] >= ranks[2].seconds)
  assert.equal(drops.length, 1)
  assert.equal(party[1].bag[2], 46)
  assert.equal(bag[2], 12)
  assert.deepEqual(
    party.map((a) => a.xp),
    [65, 65, 0],
  )
  const snapshot = encoder(g),
    decode = decoder(createGame().read().nodes, 3)
  const first = decode(snapshot())
  assert.equal(first.drops[0].amount, 3)
  assert.ok(first.respawns[6] > 480)
  step(g, 1)
  assert.equal(drops.length, 0)
  assert.equal(decode(snapshot()).bag[4], 0)
  assert.equal(bag[4], 3)
})
test('unclaimed loot expires, camp spawns cannot be built over', () => {
  const g = arena(4, 0.9),
    s = g.read()
  assert.equal(g.valid(dens[4]), false)
  clearDen(g)
  assert.equal(s.drops[0].item, 'ore')
  Object.assign(s.p, { x: 85, y: 55 })
  g.update(dropLife + 1)
  assert.equal(s.drops.length, 0)
  assert.equal(s.bag[1], 8)
})
test('rare armor and boots change combat and movement, switching hero keeps the set', () => {
  const g = createGame(),
    s = g.read()
  s.p.relics.push('shell', 'boots')
  assert.ok(g.chooseHero('ranger'))
  g.enemy(s.p.x + 36, s.p.y)
  step(g, 0.01)
  assert.equal(s.p.hp, s.p.max - 3)
  const other = createGame()
  g.input.keys.d = other.input.keys.d = true
  step(g, 0.4)
  step(other, 0.4)
  assert.ok(Math.abs((s.p.x - 85) / (other.read().p.x - 85) - 1.18) < 0.01)
})
test('a wild pack breaks off pursuit away from its camp', () => {
  const g = arena(1)
  const { p, mobs } = g.read()
  const wolf = mobs[0]
  wolf.stunUntil = 0
  wolf.y = wolf.home.y + 405
  assert.ok(!blocked(wolf.x, wolf.y))
  Object.assign(p, { x: wolf.x + 30, y: wolf.y })
  const y = wolf.y
  step(g, 0.06)
  assert.ok(wolf.retreat)
  assert.ok(wolf.y < y)
  assert.equal(p.hp, p.max)
})
