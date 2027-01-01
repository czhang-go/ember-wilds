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
  return 'ember-v3-' + (site >>> 0).toString(36) + '-' + code
}
const settings = { config: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] } }
export type Wire = { channel: RTCDataChannel; close: () => void }
export type Listing = { code: string; stop: () => void }

async function register(id: string, signal: AbortSignal) {
  const { Peer } = await import('peerjs')
  signal.throwIfAborted()
  const peer = new Peer(id, settings)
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
  admit: (wire: Wire, hero: Hero) => number | undefined,
  lost: () => void,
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
    // Leaving the directory must not close channels used by current players.
    function stop() {
      accepting = false
      peer.disconnect()
    }
    peer.on('disconnected', () => {
      if (!accepting) return
      accepting = false
      lost()
    })
    peer.on('call', (call) => call.close())
    peer.on('connection', (conn) => {
      if (!accepting || conn.serialization !== 'raw' || conn.label !== 'camp-v3') {
        conn.close()
        return
      }
      const timer = setTimeout(() => conn.close(), 18000)
      conn.on('close', () => clearTimeout(timer))
      conn.once('data', (hello) => {
        clearTimeout(timer)
        if (!accepting || typeof hello !== 'string' || !roster.includes(hello as Hero))
          return conn.close()
        const id = admit({ channel: conn.dataChannel, close: () => conn.close() }, hello as Hero)
        conn.send(id ? String(id) : 'full')
        if (!id) setTimeout(() => conn.close(), 500)
      })
    })
    return { code, stop }
  }
  throw Error('service')
}

export async function findRoom(code: string, hero: Hero, signal: AbortSignal) {
  const target = normalizeCode(code)
  if (!target) throw Error('invalid')
  const peer = await register(
    'ember-guest-' + crypto.getRandomValues(new Uint32Array(4)).join('-'),
    signal,
  )
  return new Promise<{ wire: Wire; id: number }>((resolve, reject) => {
    const timer = setTimeout(() => fail('timeout'), 20000)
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
      reject(Error(kind))
    }
    function abort() {
      fail('cancel')
    }
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort)
    peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'missing' : 'service'))
    peer.on('connection', (incoming) => incoming.close())
    peer.on('call', (call) => call.close())
    const conn = peer.connect(roomAddress(target, location.origin), {
      label: 'camp-v3',
      serialization: 'raw',
      reliable: true,
    })
    if (!conn) return fail('service')
    conn.once('open', () => conn.send(hero))
    conn.once('close', () => fail('timeout'))
    conn.once('data', (value) => {
      if (settled) return
      if (value === 'full') return fail('full')
      if (typeof value !== 'string' || !/^[234]$/.test(value)) return fail('timeout')
      clear()
      peer.disconnect()
      resolve({ wire: { channel: conn.dataChannel, close: () => peer.destroy() }, id: Number(value) })
    })
  })
}
