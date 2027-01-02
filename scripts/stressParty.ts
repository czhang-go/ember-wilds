import { createGame } from '../src/simulation'
import { encoder, decoder } from '../src/party'
import { loadScenario } from '../src/scenario'
import { deflateSync } from 'node:zlib'
import assert from 'node:assert/strict'

// Measure the host and each receiver separately. WebRTC and drawing are not included.
for (const dedicated of [false, true]) {
  const g = createGame()
  if (dedicated) g.dedicate(8)
  loadScenario(g, 500)
  g.join(2, 'mage')
  g.join(3, 'sage')
  g.join(4, 'guard')
  if (dedicated) for (let i = 5; i <= 9; i++) g.join(i, 'ranger')
  const enc = encoder(g)
  const guests = (dedicated ? [2, 3, 4, 5, 6, 7, 8, 9] : [2, 3, 4]).map((id) =>
    decoder(createGame().ecs.nodes, id),
  )
  const encode: number[] = [],
    decode: number[] = []
  let peak = 0
  for (let i = 0; i < 100; i++) {
    if (i % 20 === 0) {
      for (const actor of g.read().party) {
        actor.cooldowns.fill(0)
        actor.mana = 100
        const cast = () => g.cast(0, { x: actor.x, y: actor.y })
        if (actor.seat === 1) cast()
        else g.asGuest(actor.seat, cast)
      }
    }
    for (let j = 0; j < 5; j++) g.update(0.01)
    const start = performance.now()
    const frame = enc()
    if (i >= 10) encode.push(performance.now() - start)
    const size = deflateSync(frame).length
    assert(size <= 65535 && Buffer.byteLength(frame) < 512000)
    peak = Math.max(peak, size)
    for (const [index, guest] of guests.entries()) {
      const before = performance.now()
      const view = guest(frame)
      if (i >= 10) decode.push(performance.now() - before)
      assert.equal(view.p.seat, index + 2)
      assert.equal(view.mobs.length, g.ecs.mobs.length)
    }
  }
  const p95 = (ms: number[]) => ms.sort((a, b) => a - b)[Math.ceil(ms.length * 0.95) - 1].toFixed(2)
  console.log({
    players: g.raw().party.length,
    peakCompressedBytes: peak,
    hostEncodeP95ms: p95(encode),
    guestDecodeP95ms: p95(decode),
  })
}
