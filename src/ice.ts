import type { DataConnection } from 'peerjs'

export function iceReport(lan = false) {
  return {
    lan,
    local: new Set<string>(),
    remote: new Set<string>(),
    queued: 0,
    answered: false,
    open: false,
  }
}
export type IceReport = ReturnType<typeof iceReport>

// PeerJS dispatches ANSWER and CANDIDATE independently. An early candidate
// otherwise reaches addIceCandidate before setRemoteDescription has finished.
export function prepareIce(conn: DataConnection, report: IceReport, changed = () => {}) {
  const pc = conn.peerConnection
  if (!pc) return
  const deliver = conn.handleMessage.bind(conn)
  const queue: Parameters<DataConnection['handleMessage']>[0][] = []
  function ready() {
    if (!pc.remoteDescription || pc.signalingState === 'closed') return
    report.answered = true
    for (const msg of queue.splice(0)) void deliver(msg)
    changed()
  }
  pc.addEventListener('signalingstatechange', ready)
  pc.addEventListener('icecandidate', ({ candidate }) => {
    if (candidate?.type) {
      report.local.add(candidate.type)
      changed()
    }
  })
  conn.once('open', () => {
    report.open = true
    changed()
  })
  conn.handleMessage = async (msg) => {
    if (msg.type !== 'CANDIDATE') return deliver(msg)
    if (pc.signalingState === 'closed') return
    const line = msg.payload?.candidate?.candidate
    const type = typeof line === 'string' && line.match(/\btyp (host|srflx|prflx|relay)\b/)?.[1]
    if (type) report.remote.add(type)
    if (report.lan && type && type !== 'host') return
    if (!pc.remoteDescription) {
      if (queue.length < 64) {
        queue.push(msg)
        report.queued++
      }
      changed()
      return
    }
    changed()
    return deliver(msg)
  }
  ready()
}
