import type { Game } from './simulation'
import { roster } from './heroes'

type Data = ReturnType<Game['checkpoint']>
export type Save = { version: 1; world: string; date: number; data: Data }
export const worldId = () => crypto.randomUUID()
const uuid = /^[a-f0-9-]{36}$/
export function readSave(text: string): Save {
  if (text.length > 8_000_000) throw Error('size')
  const save: Save = JSON.parse(text, (k, v) => {
    if (
      ['__proto__', 'prototype', 'constructor'].includes(k) ||
      (typeof v === 'string' && /[<>]/.test(v)) ||
      (typeof v === 'number' && !Number.isFinite(v))
    )
      throw Error('invalid')
    return v
  })
  const s = save.data
  if (
    save.version !== 1 ||
    !uuid.test(save.world) ||
    !Number.isFinite(save.date) ||
    ![4, 6, 8].includes(s.capacity) ||
    !Number.isFinite(s.time) ||
    s.time < 0 ||
    !Number.isInteger(s.round) ||
    s.round < 0 ||
    s.round > 4 ||
    s.base.type !== '营火' ||
    !(s.base.hp > 0) ||
    !Number.isInteger(s.seed) ||
    ![s.mobs, s.builds, s.profiles, s.drops, s.respawns, s.resources, s.gates, s.looted].every(
      Array.isArray,
    ) ||
    s.gates.length !== 4 ||
    s.resources.some((a) => a.length !== 2 || !a.every(Number.isFinite)) ||
    s.mobs.some((m) => !m.home || typeof m.raid !== 'boolean' || !Number.isFinite(m.hp)) ||
    s.builds.some((b) => !b.building) ||
    s.profiles.some(
      ([key, p]) =>
        !key || !roster.includes(p.actor.hero) || !Array.isArray(p.units) || !Array.isArray(p.actor.bag),
    )
  )
    throw Error('invalid')
  return save
}

let opening: Promise<IDBDatabase> | undefined
async function store<T>(
  name: 'keys' | 'worlds',
  query: (s: IDBObjectStore) => IDBRequest<T>,
  write = false,
) {
  const db = await (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('ember-host-v1', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('keys')
      req.result.createObjectStore('worlds')
    }
    req.onerror = () => {
      opening = undefined
      reject(req.error)
    }
    req.onsuccess = () => {
      const connection = req.result
      connection.onclose = () => {
        opening = undefined
      }
      connection.onversionchange = () => {
        opening = undefined
        connection.close()
      }
      resolve(connection)
    }
  }))
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(name, write ? 'readwrite' : 'readonly')
    const req = query(tx.objectStore(name))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
  })
}
export async function worlds(): Promise<Save[]> {
  const all: Save[] = await store('worlds', (s) => s.getAll())
  return all.sort((a, b) => b.date - a.date)
}
export function saveWorld(save: Save) {
  return store('worlds', (s) => s.put(save, save.world), true)
}

// Only the public key travels with the save. A fresh challenge proves ownership
// after a room code changes, without sending a reusable password to the host.
const algorithm = { name: 'ECDSA', namedCurve: 'P-256' }
const signing = { name: 'ECDSA', hash: 'SHA-256' }
function message(world: string, nonce: string) {
  if (!uuid.test(world) || !uuid.test(nonce)) throw Error('challenge')
  return new TextEncoder().encode('ember-host-v1/' + world + '/' + nonce)
}
const encode = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export async function answer(world: string, nonce: string) {
  const bytes = message(world, nonce)
  // A mobile browser can close IndexedDB while the tab is suspended.
  // Reopen once and re-read the existing key before considering a new one.
  const lookup = () => store<CryptoKeyPair | undefined>('keys', (s) => s.get(world))
  let key = await lookup().catch(async () => {
    opening = undefined
    return lookup()
  })
  if (!key) {
    key = await crypto.subtle.generateKey(algorithm, false, ['sign', 'verify'])
    try {
      await store('keys', (s) => s.add(key, world), true)
    } catch {
      key = await lookup()
      if (!key) throw Error('storage')
    }
  }
  return (
    encode(await crypto.subtle.exportKey('raw', key.publicKey)) +
    '.' +
    encode(await crypto.subtle.sign(signing, key.privateKey, bytes))
  )
}
export async function verify(world: string, nonce: string, proof: string) {
  if (typeof proof !== 'string' || proof.length !== 177) throw Error('proof')
  const [id, sig] = proof.split('.')
  const raw = decode(id)
  if (encode(raw.buffer) !== id || raw.length !== 65) throw Error('key')
  const key = await crypto.subtle.importKey('raw', raw, algorithm, false, ['verify'])
  if (!(await crypto.subtle.verify(signing, key, decode(sig), message(world, nonce))))
    throw Error('identity')
  return id
}
