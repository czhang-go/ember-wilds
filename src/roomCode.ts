import { answer, verify, worldId } from './saves'
import { keepListing, retryJoin, type JoinStage } from './roomRecovery'
import type { Peer } from 'peerjs'
import { roster, type Hero } from './heroes'

// 32 symbols, no 0/O or 1/I. A room code is a short address, not a secret.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => alphabet[v % 32]).join('')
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
// Keep PeerJS's bundled TURN candidates alongside STUN. Local-only links
// never load the directory client or contact external ICE servers.
function servers(defaults: RTCIceServer[]) {
  return [{ urls: 'stun:stun.cloudflare.com:3478' }, ...defaults]
}
export async function invitationServers(online: boolean): Promise<RTCIceServer[]> {
  if (!online) return []
  try {
    return servers((await import('peerjs')).util.defaultConfig.iceServers)
  } catch {
    return servers([])
  }
}
export type Wire = { channel: RTCDataChannel; close: () => void }
export type Listing = { code: string; readonly restoring: boolean; stop: () => void }

async function register(id: string, signal: AbortSignal) {
  const { Peer, util } = await import('peerjs')
  signal.throwIfAborted()
  const peer = new Peer(id, { config: { iceServers: servers(util.defaultConfig.iceServers) } })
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
    let accepting = true
    let restoring = false
    const disconnect = keepListing(
      peer,
      (busy) => {
        restoring = busy
        status(busy)
      },
      () => {
        accepting = false
        lost()
      },
    )
    function stop() {
      accepting = false
      disconnect()
    }
    peer.on('call', (call) => call.close())
    peer.on('connection', (conn) => {
      if (!accepting || conn.serialization !== 'raw' || conn.label !== 'camp-v4') {
        conn.close()
        return
      }
      const timer = setTimeout(() => conn.close(), 18000)
      conn.on('close', () => clearTimeout(timer))
      conn.once('data', (hello) => {
        if (!accepting || typeof hello !== 'string' || !roster.includes(hello as Hero))
          return conn.close()
        function admitPlayer(key?: string) {
          clearTimeout(timer)
          if (!accepting || !conn.open) return conn.close()
          const id = admit({ channel: conn.dataChannel, close: () => conn.close() }, hello as Hero, key)
          conn.send(id ? String(id) : 'full')
          if (!id || id === 'duplicate') setTimeout(() => conn.close(), 500)
        }
        if (!world) return admitPlayer()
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
    })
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
) {
  const target = normalizeCode(code)
  if (!target) throw Error('invalid')
  return retryJoin(signal, stage, () => dial(target, hero, signal, stage))
}
async function dial(target: string, hero: Hero, signal: AbortSignal, stage: (s: JoinStage) => void) {
  stage('service')
  const peer = await register(
    'ember-guest-' + crypto.getRandomValues(new Uint32Array(4)).join('-'),
    signal,
  )
  return new Promise<{ wire: Wire; id: number }>((resolve, reject) => {
    let requested = false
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
      reject(
        Error(
          requested && kind !== 'cancel' && kind !== 'full' && kind !== 'storage' && kind !== 'duplicate'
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
    peer.on('error', (e) =>
      fail(e.type === 'peer-unavailable' ? 'missing' : e.type === 'webrtc' ? 'timeout' : 'service'),
    )
    peer.on('connection', (incoming) => incoming.close())
    peer.on('call', (call) => call.close())
    stage('connecting')
    const conn = peer.connect(roomAddress(target, location.origin), {
      label: 'camp-v4',
      serialization: 'raw',
      reliable: true,
    })
    if (!conn) return fail('service')
    conn.peerConnection?.addEventListener('signalingstatechange', () => {
      if (!settled && !requested && conn.peerConnection?.remoteDescription) stage('path')
    })
    conn.once('error', () => fail('timeout'))
    conn.once('open', () => {
      if (settled) return
      requested = true
      clearTimeout(timer)
      timer = setTimeout(() => fail('host'), 10000)
      stage('admitting')
      try {
        conn.send(hero)
      } catch {
        fail('host')
      }
    })
    conn.once('close', () => fail('timeout'))
    let challenged = false
    function receive(value: unknown) {
      if (settled) return
      if (typeof value === 'string' && value.startsWith('identity:') && value.length < 100) {
        if (challenged) return fail('host')
        challenged = true
        const [, world, nonce] = value.split(':')
        void answer(world, nonce)
          .then((proof) => {
            if (!settled) conn.send(proof)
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
      resolve({ wire: { channel: conn.dataChannel, close: () => peer.destroy() }, id: Number(value) })
    }
    conn.on('data', receive)
  })
}
