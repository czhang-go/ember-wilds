import test from 'node:test'
import assert from 'node:assert/strict'
import type { DataConnection } from 'peerjs'
import { iceReport, prepareIce, publicFamily, type JoinMode } from '../src/ice'

function setup(mode: JoinMode = 'auto') {
  const pc = Object.assign(new EventTarget(), { signalingState: 'stable', remoteDescription: false })
  let sent = 0
  Object.assign(pc, { onicecandidate: () => sent++ })
  pc.addEventListener('icecandidate', (event) =>
    (pc as unknown as RTCPeerConnection).onicecandidate?.call(
      pc as unknown as RTCPeerConnection,
      event as RTCPeerConnectionIceEvent,
    ),
  )
  const delivered: string[] = []
  const conn = {
    peerConnection: pc,
    once() {},
    async handleMessage(msg: { type: string; payload?: { candidate: { candidate: string } } }) {
      delivered.push(msg.payload?.candidate.candidate ?? msg.type)
    },
  }
  const report = iceReport(mode)
  prepareIce(conn as unknown as DataConnection, report)
  const send = (type: string) =>
    conn.handleMessage({
      type: 'CANDIDATE',
      payload: { candidate: { candidate: 'candidate:1 typ ' + type } },
    })
  function ready() {
    pc.remoteDescription = true
    pc.dispatchEvent(new Event('signalingstatechange'))
  }
  return { pc, conn, report, delivered, send, ready, sent: () => sent }
}
test('early addresses wait for remote SDP without blocking the answer and flush once', async () => {
  const { conn, send, delivered, ready, report } = setup()
  await send('host')
  await conn.handleMessage({ type: 'ANSWER' })
  await send('srflx')
  assert.deepEqual(delivered, ['ANSWER'])
  ready()
  ready()
  await send('relay')
  assert.deepEqual(delivered, [
    'ANSWER',
    'candidate:1 typ host',
    'candidate:1 typ srflx',
    'candidate:1 typ relay',
  ])
  assert.equal(report.queued, 2)
  assert.deepEqual([...report.remote], ['host', 'srflx', 'relay'])
})
test('same Wi-Fi attempt uses only host candidates, closed connections discard buffered candidates', async () => {
  const { send, delivered, ready } = setup('lan')
  await send('relay')
  await send('host')
  ready()
  await send('srflx')
  assert.deepEqual(delivered, ['candidate:1 typ host'])
  const closed = setup()
  await closed.send('host')
  closed.pc.signalingState = 'closed'
  closed.ready()
  assert.deepEqual(closed.delivered, [])
})
test('public-only mode excludes private, shared, hidden and non-routable addresses', () => {
  for (const address of [
    '10.0.0.1',
    '192.168.1.1',
    '172.31.2.1',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.1.2',
    'abc.local',
    '::1',
    'fe80::2',
    'fd00::1',
    '2001:db8::1',
    '2600::::',
  ])
    assert.equal(publicFamily(address), undefined)
  assert.equal(publicFamily('1.1.1.1'), 'IPv4')
  assert.equal(publicFamily('2606:4700:4700::1111'), 'IPv6')
})
test('public-only filters both directions, keeps global IPv6 and detects matching public IPv4 without exposing it', async () => {
  const { conn, pc, ready, report, delivered, sent } = setup('public')
  ready()
  const line = (address: string, kind: string) =>
    'candidate:42 1 udp 100 ' + address + ' 5000 typ ' + kind
  const remote = (address: string, kind: string) =>
    conn.handleMessage({ type: 'CANDIDATE', payload: { candidate: { candidate: line(address, kind) } } })

  const local = (address: string, kind: string) =>
    pc.dispatchEvent(
      Object.assign(new Event('icecandidate'), { candidate: { candidate: line(address, kind) } }),
    )
  local('device.local', 'host')
  assert.ok(report.local.has('mdns'))
  local('1.1.1.1', 'srflx')
  assert.equal(sent(), 1)
  await remote('192.168.0.1', 'host')
  await remote('8.8.8.8', 'relay')
  await remote('2606:4700:4700::1111', 'host')
  assert.equal(report.sameIPv4, undefined)
  await remote('8.8.8.8', 'srflx')
  assert.equal(report.sameIPv4, false)
  await remote('1.1.1.1', 'srflx')
  assert.equal(report.sameIPv4, true)
  assert.equal(delivered.length, 3)
  assert.ok(report.remote.has('IPv6'))
  assert.ok(!JSON.stringify(report).includes('1.1.1.1'))
})
