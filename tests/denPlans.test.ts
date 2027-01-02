import assert from 'node:assert/strict'
import test from 'node:test'
import { center, denCount, denLayout, pullTime } from '../src/den'
import { obstruction, overlaps } from '../src/cover'
import { createGame } from '../src/simulation'
import { command, guestController, encoder } from '../src/party'

test('every layout leaves a full-width approach and two free side routes for a player', () => {
  const seen = new Set<string>()
  for (let i = 0; i < denCount; i++) {
    const nodes = denLayout(i)
    seen.add(JSON.stringify(nodes))
    for (const dx of [0, -48, 48]) {
      const a = { x: center.x + dx, y: center.y + 115 }
      const b = { x: a.x, y: center.y - 80 }
      assert.equal(obstruction(a, b, nodes, 14), Infinity)
    }
    for (const n of nodes) assert.ok(!overlaps(center, n, 16))
  }
  assert.equal(seen.size, 24)
})

test('a guest sees the same layout, and a repeat visit changes the cover without editing the main world', () => {
  const g = createGame()
  g.join(2, 'mage')
  const { gates, party, nodes } = g.raw(),
    guest = party[1]
  const count = nodes.length
  Object.assign(guest, { x: gates[0].x, y: gates[0].y })
  const encode = encoder(g),
    remote = guestController(createGame(), 2, () => {})
  const visits = new Set()
  for (let i = 0; i < denCount; i++) {
    command(g, 2, ['enter', 0])
    for (let k = 0; k < 60 * pullTime + 2; k++) g.update(1 / 60)
    remote.receive(encode())
    const frame = remote.controls.read!()
    assert.ok(guest.visit?.den)
    assert.equal(frame.visit?.layout, guest.visit.layout)
    assert.deepEqual(frame.nodes, denLayout(guest.visit.layout))
    visits.add(guest.visit.layout)
    command(g, 2, ['visit', 'leave'])
    assert.equal(guest.visit, undefined)
    assert.equal(nodes.length, count)
  }
  assert.equal(visits.size, denCount)
})
