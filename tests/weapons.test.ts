import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/simulation'
import { command, encoder, guestController } from '../src/party'
import { loadTrial } from '../src/scenario'
import { forge, forged, weaponHit } from '../src/weapons'

test('forge bills personal materials once and keeps gear personal even after a hero swap', () => {
  const host = createGame(),
    local = createGame()
  host.join(2, 'ranger')
  const { p, party } = host.read()
  const bag = party[1].bag
  bag.fill(150)
  const guest = guestController(local, 2, (c) => command(host, 2, c))
  const snapshot = encoder(host)
  guest.receive(snapshot())
  const client = { ...local, ...guest.controls }
  client.equip('axe')
  assert.equal(party[1].meleeWeapon, 'blade')
  for (const id of forged) {
    const old = [...bag]
    const offer = client.recipes().find((r) => r.name === forge[id].name)!
    offer.buy()
    offer.buy()
    assert.deepEqual(
      bag,
      old.map((n, i) => n - forge[id].cost[i]),
    )
    guest.receive(snapshot())
    assert.ok(client.read().p.arsenal.includes(id))
  }
  assert.deepEqual(p.arsenal, [])
  assert.deepEqual(p.bag, [12, 8, 12, 1, 0])
  client.equip('axe')
  client.equip('triple')
  client.press('r')
  guest.receive(snapshot())
  const player = client.read().p
  assert.equal(player.bow, false)
  assert.equal(player.meleeWeapon, 'axe')
  assert.equal(player.rangedWeapon, 'triple')
  assert.ok(host.chooseHero('mage'))
  assert.ok(!host.equip('axe'))
  host.asGuest(2, () => {
    assert.ok(host.chooseHero('guard'))
    assert.deepEqual(host.read().p.arsenal, forged)
  })
})

function trial() {
  const g = createGame()
  assert.ok(loadTrial(g, 'gear'))
  const { mobs, p } = g.read()
  const targets = mobs.slice(-3)
  for (const t of targets) t.stunUntil = 1
  return { g, p, targets }
}
test('spear pierces a line while axe hits across the flank with a slower swing', () => {
  for (const id of ['spear', 'axe'] as const) {
    const { g, p, targets } = trial()
    const [front, side, far] = targets
    Object.assign(side, { x: p.x, y: p.y + 72 })
    assert.ok(g.equip(id))
    g.press(' ')
    g.update(0.01)
    const cd = p.cd
    for (let i = 0; i < 17; i++) g.update(0.01)
    assert.equal(front.hp, front.max - weaponHit(p, id))
    assert.equal(side.hp < side.max, id === 'axe')
    assert.equal(far.hp < far.max, id === 'spear')
    assert.equal(cd > 0.6, id === 'axe')
  }
})
test('triple bow shoots up to three distinct targets without resetting cooldown on a switch', () => {
  const { g, p } = trial()
  assert.ok(g.equip('triple'))
  g.press(' ')
  g.update(0.01)
  assert.equal(p.bolts.length, 3)
  assert.equal(new Set(p.bolts.map((b) => b.target)).size, 3)
  assert.ok(p.bolts.every((b) => b.triple && b.damage === weaponHit(p, 'triple')))
  const wait = p.cd
  assert.ok(g.equip('blade'))
  assert.equal(p.cd, wait)
  g.press('r')
  assert.ok(p.bow)
  assert.equal(p.rangedWeapon, 'triple')
})
