import test from 'node:test'
import assert from 'node:assert/strict'
import type { DataConnection } from 'peerjs'
import { iceReport, prepareIce } from '../src/ice'

function setup(lan = false) {
  const pc = Object.assign(new EventTarget(), { signalingState: 'stable', remoteDescription: false })
  const delivered: string[] = []
  const conn = {
    peerConnection: pc,
    once() {},
    async handleMessage(msg: { type: string; payload?: { candidate: { candidate: string } } }) {
      delivered.push(msg.payload?.candidate.candidate ?? msg.type)
    },
  }
  const report = iceReport(lan)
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
  return { pc, conn, report, delivered, send, ready }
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
  const { send, delivered, ready } = setup(true)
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
