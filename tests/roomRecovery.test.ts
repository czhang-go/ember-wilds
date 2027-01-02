import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import test from 'node:test'
import type { Peer } from 'peerjs'
import { keepListing, retryJoin } from '../src/roomRecovery'
import { invitationServers } from '../src/roomCode'

class Directory extends EventEmitter {
  destroyed = false
  disconnected = false
  open = true
  attempts = 0
  disconnect() {
    if (this.disconnected) return
    this.open = false
    this.disconnected = true
    this.emit('disconnected')
  }
  reconnect() {
    assert.ok(this.disconnected)
    this.disconnected = false
    this.attempts++
  }
  ready() {
    this.open = true
    this.emit('open')
  }
}
test('recover the same host directory, then stop without re-listing on manual close', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const peer = new Directory()
  const status: boolean[] = []
  const stop = keepListing(
    peer as unknown as Peer,
    (v) => status.push(v),
    () => assert.fail('unexpected removal'),
  )
  peer.disconnect()
  t.mock.timers.tick(750)
  assert.equal(peer.attempts, 1)
  peer.ready()
  t.mock.timers.tick(15000)
  assert.deepEqual(status, [true, false])
  peer.disconnect()
  stop()
  t.mock.timers.tick(10000)
  assert.equal(peer.attempts, 1)
})
test('a stalled registration has a finite retry budget', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const peer = new Directory()
  let lost = 0
  keepListing(
    peer as unknown as Peer,
    () => {},
    () => lost++,
  )
  peer.disconnect()
  for (const ms of [750, 1500, 3000, 6000]) {
    t.mock.timers.tick(ms)
    t.mock.timers.tick(8000)
  }
  assert.equal(lost, 1)
  assert.equal(peer.attempts, 4)
  assert.equal(peer.destroyed, false)
})
test('one retry for a failed handshake, no duplicates after admission or when full', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { signal } = new AbortController()
  let calls = 0
  const result = retryJoin(
    signal,
    () => {},
    async () => {
      if (++calls === 1) throw Error('timeout')
      return 3
    },
  )
  await Promise.resolve()
  t.mock.timers.tick(1500)
  assert.equal(await result, 3)
  for (const reason of ['full', 'host', 'invalid', 'cancel']) {
    let tries = 0
    await assert.rejects(
      retryJoin(
        signal,
        () => {},
        async () => {
          tries++
          throw Error(reason)
        },
      ),
      new RegExp(reason),
    )
    assert.equal(tries, 1)
  }
})
test('cancelling during backoff never dials again, and local invites stay local', async () => {
  const controller = new AbortController()
  let calls = 0
  const result = retryJoin(
    controller.signal,
    () => controller.abort(),
    async () => {
      calls++
      throw Error('missing')
    },
  )
  await assert.rejects(result, /cancel/)
  assert.equal(calls, 1)
  assert.deepEqual(await invitationServers(false), [])
})
