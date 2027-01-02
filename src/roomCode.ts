import { cloudRelay } from './turn'
import { discovery, type JoinMode, iceReport, prepareIce, type IceReport } from './ice'
import { answer, verify, worldId } from './saves'
import { keepListing, retryJoin, type JoinStage } from './roomRecovery'
import type { Peer, DataConnection } from 'peerjs'
import { roster, type Hero } from './heroes'

// 32 symbols, no 0/O or 1/I. A room code is a short address, not a secret.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => alphabet[v % 32]).join('')
}
export function roomLink(site: string, code: string) {
  const url = new URL(site)
  url.search = ''
  url.hash = 'room=' + code
  return url.href
}
export function normalizeCode(raw: string) {
  const value = raw.trim()
  if (!/^[a-zA-Z0-9]{4}$/.test(value)) return ''
  const code = value.toUpperCase()
  return [...code].every((c) => alphabet.includes(c)) ? code : ''
}

// Stable deployment namespace, including the port. Different sites share PeerServer.
// The prefix only prevents accidental collisions. It does not authenticate the host.
export function roomAddress(code: string, origin: string) {
  let site = 2166136261
  for (const c of origin) site = Math.imul(site ^ c.charCodeAt(0), 16777619)
  return 'ember-v4-' + (site >>> 0).toString(36) + '-' + code
}
function servers(defaults: RTCIceServer[], relay: RTCIceServer[]) {
  // Keep existing discovery when the credential service is unavailable.
  const stun = { urls: 'stun:stun.cloudflare.com:3478' }
  return relay.length ? [stun, { urls: 'stun:stun.l.google.com:19302' }, ...relay] : [stun, ...defaults]
}
export async function invitationServers(online: boolean): Promise<RTCIceServer[]> {
  if (!online) return []
  try {
    return servers((await import('peerjs')).util.defaultConfig.iceServers, await cloudRelay())
  } catch {
    return servers([], await cloudRelay())
  }
}
export type Wire = { channel: RTCDataChannel; close: () => void; transport?: RTCPeerConnection }
export type Listing = { code: string; readonly restoring: boolean; stop: () => void }

async function register(id: string, signal: AbortSignal, mode: JoinMode = 'auto') {
  const { Peer, util } = await import('peerjs')
  const iceServers =
    mode === 'lan'
      ? []
      : mode === 'public'
        ? discovery
        : servers(util.defaultConfig.iceServers, await cloudRelay())
  signal.throwIfAborted()
  const peer = new Peer(id, { config: { iceServers } })
  return new Promise<Peer>((resolve, reject) => {
    const timeout = setTimeout(() => fail('service'), 12000)
    function clear() {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      peer.off('error', error)
    }
    function fail(kind: string) {
      clear()
      peer.destroy()
      reject(Error(kind))
    }
    function abort() {
      fail('cancel')
    }
    function error(e: { type: string }) {
      fail(e.type === 'unavailable-id' ? 'taken' : 'service')
    }
    signal.addEventListener('abort', abort)
    peer.on('error', error)
    peer.once('open', () => {
      clear()
      resolve(peer)
    })
  })
}

export async function listRoom(
  signal: AbortSignal,
  admit: (wire: Wire, hero: Hero, key?: string) => number | 'duplicate' | undefined,
  lost: () => void,
  status: (retrying: boolean) => void,
  world?: string,
  incoming?: (report: IceReport) => void,
): Promise<Listing> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode()
    let peer: Peer
    try {
      peer = await register(roomAddress(code, location.origin), signal)
    } catch (e) {
      if (e instanceof Error && e.message === 'taken') continue
      throw e
    }
    // PeerJS reads this config when a new player arrives. Existing channels stay open.
    const renew = setInterval(async () => {
      const relay = await cloudRelay()
      if (accepting && relay.length && peer.options.config)
        peer.options.config.iceServers = servers([], relay)
    }, 5 * 60000)
    let accepting = true
    let restoring = false
    const disconnect = keepListing(
      peer,
      (busy) => {
        restoring = busy
        status(busy)
      },
      () => {
        clearInterval(renew)
        accepting = false
        lost()
      },
    )
    function stop() {
      clearInterval(renew)
      accepting = false
      disconnect()
    }
    peer.on('call', (call) => call.close())
    peer.on('connection', (conn) => {
      if (!accepting || conn.serialization !== 'raw' || conn.label !== 'camp-v4') {
        conn.close()
        return
      }
      const report = iceReport(
        conn.metadata?.mode === 'public' ? 'public' : conn.metadata?.mode === 'lan' ? 'lan' : 'auto',
      )
      incoming?.(report)
      welcome(conn, report)
      // Only dial back the actual signalling sender, never an address supplied in metadata.
      if (conn.metadata?.retry === true && /^ember-guest-\d{1,10}(-\d{1,10}){3}$/.test(conn.peer)) {
        const back = peer.connect(conn.peer, {
          label: 'camp-retry',
          serialization: 'raw',
          reliable: true,
        })
        if (back) welcome(back, report)
      }
    })
    function welcome(conn: DataConnection, report: IceReport) {
      prepareIce(conn, report)
      let timer = setTimeout(() => conn.close(), 32000)
      conn.on('close', () => clearTimeout(timer))
      conn.once('data', (hello) => {
        if (!accepting || typeof hello !== 'string' || !roster.includes(hello as Hero))
          return conn.close()
        function admitPlayer(key?: string) {
          clearTimeout(timer)
          if (!accepting || !conn.open) return conn.close()
          const id = admit(
            { channel: conn.dataChannel, transport: conn.peerConnection, close: () => conn.close() },
            hello as Hero,
            key,
          )
          conn.send(id ? String(id) : 'full')
          if (!id || id === 'duplicate') setTimeout(() => conn.close(), 500)
        }
        if (!world) return admitPlayer()
        clearTimeout(timer)
        timer = setTimeout(() => conn.close(), 22000)
        const nonce = worldId()
        conn.once(
          'data',
          (proof) =>
            void verify(world, nonce, proof as string)
              .then(admitPlayer)
              .catch(() => conn.close()),
        )
        conn.send('identity:' + world + ':' + nonce)
      })
    }
    return {
      code,
      stop,
      get restoring() {
        return restoring
      },
    }
  }
  throw Error('service')
}

export async function findRoom(
  code: string,
  hero: Hero,
  signal: AbortSignal,
  stage: (s: JoinStage) => void = () => {},
  mode: JoinMode = 'auto',
  progress?: (report: IceReport) => void,
) {
  const target = normalizeCode(code)
  if (!target) throw Error('invalid')
  let attempt = 0
  return retryJoin(signal, stage, () => {
    const retry = attempt++ > 0
    const report = iceReport(mode === 'lan' && retry ? 'auto' : mode)
    const changed = () => {
      if (!signal.aborted && attempt === (retry ? 2 : 1)) progress?.(report)
    }
    changed()
    return dial(target, hero, signal, stage, retry, report, changed)
  })
}
async function dial(
  target: string,
  hero: Hero,
  signal: AbortSignal,
  stage: (s: JoinStage) => void,
  retry: boolean,
  report: IceReport,
  changed: () => void,
) {
  stage('service')
  const peer = await register(
    'ember-guest-' + crypto.getRandomValues(new Uint32Array(4)).join('-'),
    signal,
    report.mode,
  )
  return new Promise<{ wire: Wire; id: number }>((resolve, reject) => {
    let requested = false,
      responded = false
    let timer = setTimeout(() => fail('timeout'), 12000)
    let settled = false
    function clear() {
      settled = true
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    }
    function fail(kind: string) {
      if (settled) return
      clear()
      peer.destroy()
      if (!requested && responded && kind === 'timeout') kind = 'path'
      reject(
        Error(
          requested &&
            kind !== 'cancel' &&
            kind !== 'full' &&
            kind !== 'secure' &&
            kind !== 'storage' &&
            kind !== 'duplicate'
            ? 'host'
            : kind,
        ),
      )
    }
    function abort() {
      fail('cancel')
    }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort)
    const address = roomAddress(target, location.origin)
    const attempts = new Set<DataConnection>()
    let conn: DataConnection
    peer.on('error', (e) => {
      if (requested || (retry && e.type === 'webrtc')) return
      fail(e.type === 'peer-unavailable' ? 'missing' : e.type === 'webrtc' ? 'timeout' : 'service')
    })
    peer.on('connection', (incoming) => {
      if (
        !retry ||
        requested ||
        settled ||
        incoming.peer !== address ||
        incoming.label !== 'camp-retry' ||
        incoming.serialization !== 'raw' ||
        attempts.size >= 2
      )
        return incoming.close()
      watch(incoming)
    })
    peer.on('call', (call) => call.close())
    stage('connecting')
    const outgoing = peer.connect(address, {
      label: 'camp-v4',
      serialization: 'raw',
      reliable: true,
      metadata: { retry, mode: report.mode },
    })
    if (!outgoing) return fail('service')
    watch(outgoing)
    function watch(candidate: DataConnection) {
      attempts.add(candidate)
      prepareIce(candidate, report, changed)
      candidate.peerConnection?.addEventListener('signalingstatechange', () => {
        if (!settled && !requested && !responded && candidate.peerConnection?.remoteDescription) {
          responded = true
          clearTimeout(timer)
          timer = setTimeout(() => fail('timeout'), retry ? 16000 : report.mode === 'lan' ? 4000 : 8500)
          stage(retry ? 'reverse' : 'path')
        }
      })
      function lost() {
        if (!retry || candidate === conn) fail('timeout')
      }
      candidate.once('error', lost)
      candidate.once('close', lost)
      candidate.once('open', () => {
        if (settled || requested) return candidate.close()
        requested = true
        conn = candidate
        // Only the first open channel can send a hero or receive a challenge.
        for (const other of attempts) if (other !== candidate) other.close()
        attempts.clear()
        conn.on('data', receive)
        clearTimeout(timer)
        timer = setTimeout(() => fail('host'), 10000)
        stage('admitting')
        try {
          conn.send(hero)
        } catch {
          fail('host')
        }
      })
    }
    let challenged = false
    function receive(value: unknown) {
      if (settled) return
      if (typeof value === 'string' && value.startsWith('identity:') && value.length < 100) {
        if (challenged) return fail('host')
        challenged = true
        if (!window.isSecureContext || !crypto.subtle) return fail('secure')
        stage('identity')
        clearTimeout(timer)
        timer = setTimeout(() => fail('storage'), 12000)
        const [, world, nonce] = value.split(':')
        void answer(world, nonce)
          .then((proof) => {
            if (settled) return
            clearTimeout(timer)
            timer = setTimeout(() => fail('host'), 8000)
            stage('admitting')
            try {
              conn.send(proof)
            } catch {
              fail('host')
            }
          })
          .catch(() => fail('storage'))
        return
      }
      if (value === 'duplicate') return fail('duplicate')
      if (value === 'full') return fail('full')
      if (typeof value !== 'string' || !/^[2-9]$/.test(value)) return fail('timeout')
      conn.off('data', receive)
      clear()
      peer.disconnect()
      resolve({
        wire: { channel: conn.dataChannel, transport: conn.peerConnection, close: () => peer.destroy() },
        id: Number(value),
      })
    }
  })
}
