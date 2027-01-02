import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker'
import { route, cloudRelay } from '../src/turn'
import { invitationServers } from '../src/roomCode'
const endpoint = 'https://game.example/api/turn'
const post = (origin = 'https://game.example') =>
  new Request(endpoint, { method: 'POST', headers: { Origin: origin, 'X-Ember-Game': '1' } })
const env = {
  TURN_KEY_ID: 'test-key',
  TURN_KEY_API_TOKEN: 'test-token',
  TURN_LIMIT: { limit: async () => ({ success: true }) },
}
const turn = {
  urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
  username: 'short',
  credential: 'temporary',
}
test('worker rejects missing config, wrong origin, ordinary navigation and rate limit before issuance', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('unexpected')
  })
  assert.equal((await worker.fetch(new Request(endpoint), env)).status, 405)
  assert.equal((await worker.fetch(post('https://other.example'), env)).status, 403)
  assert.equal((await worker.fetch(post(), { ...env, TURN_KEY_API_TOKEN: undefined })).status, 503)
  assert.equal(
    (await worker.fetch(post(), { ...env, TURN_LIMIT: { limit: async () => ({ success: false }) } }))
      .status,
    429,
  )
  assert.equal(fetch.mock.callCount(), 0)
})
test('worker issues short-lived relay settings without forwarding secrets or other servers', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(
      url,
      'https://rtc.live.cloudflare.com/v1/turn/keys/test-key/credentials/generate-ice-servers',
    )
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer test-token')
    assert.equal(JSON.parse(String(init.body)).ttl, 7200)
    return Response.json({
      iceServers: [
        { ...turn, extra: 'private', urls: [...turn.urls, 'turn:elsewhere.example:3478'] },
        { urls: 'stun:example.org' },
      ],
    })
  })
  const response = await worker.fetch(post(), env)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await response.json(), { iceServers: [turn] })
})
test('timeout is contained, online links fall back, local-only invitations never request TURN', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('timeout')
  })
  assert.deepEqual(await invitationServers(false), [])
  assert.equal(mock.mock.callCount(), 0)
  assert.equal((await worker.fetch(post(), env)).status, 502)
  assert.ok((await invitationServers(true)).some((s) => String(s.urls).includes('stun.cloudflare.com')))
  assert.equal(mock.mock.callCount(), 2)
})
test('client reuses credentials during retries and renews them before expiry', async (t) => {
  let now = Date.now() + 60000
  t.mock.method(Date, 'now', () => now)
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ iceServers: [turn] }))
  assert.deepEqual(await Promise.all([cloudRelay(), cloudRelay()]), [[turn], [turn]])
  assert.equal(mock.mock.callCount(), 1)
  now += 60 * 60000
  assert.deepEqual(await cloudRelay(), [turn])
  assert.equal(mock.mock.callCount(), 2)
})
test('selected WebRTC path reports either side using a relay', async () => {
  const stats = new Map<string, object>([
    ['transport', { type: 'transport', selectedCandidatePairId: 'pair' }],
    ['pair', { localCandidateId: 'l', remoteCandidateId: 'r' }],
    ['l', { candidateType: 'host' }],
    ['r', { candidateType: 'srflx' }],
  ])
  const pc = { getStats: async () => stats } as unknown as RTCPeerConnection
  assert.equal(await route(pc), 'mapped')
  stats.set('r', { candidateType: 'host', address: '2001:db8::1' })
  assert.equal(await route(pc), 'v6')
  stats.set('r', { candidateType: 'prflx' })
  assert.equal(await route(pc), 'direct')
  stats.set('r', { candidateType: 'relay' })
  assert.equal(await route(pc), 'relay')
})
