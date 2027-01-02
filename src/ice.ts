import type { DataConnection } from 'peerjs'

export type JoinMode = 'auto' | 'lan' | 'public'
export const discovery: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
]
export function publicFamily(ip: string) {
  if (/^[23][0-9a-f]{3}:/i.test(ip) && !/^2001:0?db8:/i.test(ip) && /^[a-f0-9:]+$/i.test(ip)) {
    try {
      new URL('https://[' + ip + ']/')
      return 'IPv6'
    } catch {
      return
    }
  }
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return
  const parts = ip.split('.').map(Number)
  const [a, b, c] = parts
  if (
    parts.some((x) => x > 255) ||
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && [0, 2].includes(c)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  )
    return
  return 'IPv4'
}
export function iceReport(mode: JoinMode = 'auto') {
  return {
    mode,
    sameIPv4: undefined as boolean | undefined,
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
  // Keep addresses private to this handshake. Only report address families and overlap.
  const own = new Set<string>(),
    other = new Set<string>()
  function record(line: string, local: boolean) {
    const kind = line.match(/\btyp (host|srflx|prflx|relay)\b/)?.[1]
    const ip = line.split(/\s+/)[4] ?? ''
    const family = publicFamily(ip)
    const seen = local ? report.local : report.remote
    if (kind) seen.add(kind)
    if (kind === 'host' && ip.endsWith('.local')) seen.add('mdns')
    if (kind !== 'relay' && family) {
      seen.add(family)
      if (family === 'IPv4') {
        const addresses = local ? own : other
        addresses.add(ip)
        if (own.size && other.size)
          report.sameIPv4 = report.sameIPv4 || [...own].some((x) => other.has(x))
      }
    }
    changed()
    return report.mode !== 'public' || (!!family && !!kind && kind !== 'relay')
  }
  if (report.mode === 'public' && pc.setConfiguration) {
    try {
      pc.setConfiguration({ ...pc.getConfiguration(), iceServers: discovery })
    } catch {
      /* Both ends also filter trickled candidates. */
    }
  }
  const deliver = conn.handleMessage.bind(conn)
  const queue: Parameters<DataConnection['handleMessage']>[0][] = []
  function ready() {
    if (!pc.remoteDescription || pc.signalingState === 'closed') return
    report.answered = true
    for (const msg of queue.splice(0)) void deliver(msg)
    changed()
  }
  pc.addEventListener('signalingstatechange', ready)
  // PeerJS installs its property handler before our listeners. Filter there,
  // since a capture listener on the same EventTarget may run too late.
  const send = pc.onicecandidate
  if (report.mode === 'public' && send) {
    pc.onicecandidate = (event) => {
      const line = event.candidate?.candidate
      if (!line || record(line, true)) send.call(pc, event)
    }
  } else {
    pc.addEventListener('icecandidate', (event) => {
      const line = event.candidate?.candidate
      if (line) record(line, true)
    })
  }
  conn.once('open', () => {
    report.open = true
    changed()
  })
  conn.handleMessage = async (msg) => {
    if (msg.type !== 'CANDIDATE') return deliver(msg)
    if (pc.signalingState === 'closed') return
    const line = msg.payload?.candidate?.candidate
    const type = typeof line === 'string' && line.match(/\btyp (host|srflx|prflx|relay)\b/)?.[1]
    if (!record(typeof line === 'string' ? line : '', false)) return
    if (report.mode === 'lan' && type && type !== 'host') return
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
