import { DAY_SECONDS } from './simulation'
import { saveWorld, worldId, type Save } from './saves'
import type { IceReport, JoinMode } from './ice'
import { route } from './turn'
import { LinkMetrics } from './roomMetrics'
import { voiceBus, prefix } from './voiceBus'
import type { JoinStage } from './roomRecovery'
import { invitationServers, listRoom, findRoom, type Listing, type Wire } from './roomCode'
import { roster, type Hero } from './heroes'
import type { Game, Snapshot } from './simulation'
import { command, encoder, guestController, movement } from './party'

const protocol = 'EW4.'
type Signal = {
  id: number
  token: string
  online: boolean
  hero: Hero
  type: 'offer' | 'answer'
  sdp: string
}

async function pack(text: string) {
  const data = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Response(data).arrayBuffer()
}
async function unpack(bytes: ArrayBuffer, limit: number) {
  if (bytes.byteLength > 65535) throw Error('Too large')
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
  const decoder = new TextDecoder()
  let text = ''
  while (true) {
    const { done, value } = await stream.read()
    if (done) return text + decoder.decode()
    limit -= value.byteLength
    if (limit < 0) {
      void stream.cancel()
      throw Error('Too large')
    }
    text += decoder.decode(value, { stream: true })
  }
}
async function encode(signal: Signal) {
  const data = new Uint8Array(await pack(JSON.stringify(signal)))
  return (
    protocol +
    btoa(String.fromCharCode(...data))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  )
}
async function decode(raw: string, type: Signal['type']): Promise<Signal> {
  const code = raw.trim().split('#join=').pop()!.replace(/\s/g, '')
  if (!code.startsWith(protocol) || code.length > 24000) throw Error('Bad code')
  const data = atob(code.slice(protocol.length).replaceAll('-', '+').replaceAll('_', '/'))
  const s = JSON.parse(await unpack(Uint8Array.from(data, (c) => c.charCodeAt(0)).buffer, 32768))
  if (
    s.type !== type ||
    ![2, 3, 4].includes(s.id) ||
    !roster.includes(s.hero) ||
    typeof s.online !== 'boolean' ||
    typeof s.token !== 'string' ||
    typeof s.sdp !== 'string' ||
    !s.sdp.includes('m=application ') ||
    /m=(audio|video) /.test(s.sdp)
  )
    throw Error('Bad invite')
  return s
}

// Non-trickle ICE keeps the whole handshake to one link and one reply.
export async function description(pc: RTCPeerConnection) {
  await pc.setLocalDescription()
  if (pc.iceGatheringState !== 'complete')
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer)
        pc.onicegatheringstatechange = null
        resolve()
      }
      const timer = setTimeout(finish, 5000)
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') finish()
      }
    })
  const sdp = pc.localDescription?.sdp
  if (!sdp?.includes('a=candidate:')) throw Error('No address')
  return sdp
}

type Link = Wire & {
  online?: boolean
  code?: string
  identity?: string
  path?: string
  metrics?: LinkMetrics
  roster?: () => Snapshot['party']
  interval?: number
  present?: (state: Snapshot, now: number) => Snapshot
  id: number
  host: boolean
  last: number
  timer: number
}
type Events = {
  connected: (byCode: boolean) => void
  unlisted: () => void
  listingStatus: (retrying: boolean) => void
  lost: (code?: string) => void
  failed: (sync: boolean) => void
  changed: () => void
}
export function createRoom(local: Game, game: Game, events: Events, desktopHost = false) {
  const links = new Set<Link>()
  let latest: IceReport | undefined
  let pending: Link | undefined, upstream: Link | undefined
  let manual: (Link & { pc: RTCPeerConnection; signal: Signal }) | undefined
  let listing: Listing | undefined, lookup: AbortController | undefined
  let lastFrame = 0,
    lastInput = '',
    busy = false,
    generation = 0
  let world = '',
    paused = false,
    savedAt = 0,
    saveFailed = false,
    saveDay = 0,
    bytes = 0,
    upload = 0,
    measured = 0
  function backup(): Save {
    return { version: 1, world, date: Date.now(), data: local.checkpoint() }
  }
  async function save() {
    if (!dedicated || local.raw().over) return false
    try {
      const file = backup()
      await saveWorld(file)
      savedAt = file.date
      saveFailed = false
      return true
    } catch {
      saveFailed = true
      return false
    }
  }
  let dedicated = false,
    fps = 0,
    frames = 0,
    sampleStart = 0
  const snapshot = encoder(local)
  const voice = voiceBus((seat, data) => {
    const link = seat === 1 ? upstream : [...links].find((o) => o.host && o.id === seat && o !== pending)
    if (link?.channel.readyState === 'open') {
      try {
        link.channel.send(data)
      } catch {
        /* The game channel may be closing. */
      }
    }
  })
  function drop(peer: Link, notify = true) {
    if (!links.delete(peer)) return
    clearTimeout(peer.timer)
    const codeGuest = !peer.host && manual !== peer
    if (manual === peer) manual = undefined
    peer.close()
    if (pending === peer) {
      pending = undefined
      if (notify) events.failed(codeGuest)
    } else if (upstream === peer) {
      voice.reset()
      upstream = undefined
      const reconnect = game.read().hostOnly && !game.read().over ? peer.code : undefined
      Object.assign(game, local)
      local.start()
      if (notify) events.lost(reconnect)
    } else {
      voice.leave(peer.id)
      local.leave(peer.id)
      if (dedicated && notify) void save()
      if (notify) events.changed()
    }
  }
  function cancel() {
    generation++
    lookup?.abort()
    lookup = undefined
    if (pending) drop(pending, false)
  }
  function unlist() {
    listing?.stop()
    listing = undefined
  }
  function close() {
    unlist()
    cancel()
    for (const link of links) drop(link, false)
    voice.reset()
    dedicated = false
  }
  function link(signal: Signal, host: boolean, iceServers: RTCIceServer[]) {
    if (pending || lookup || upstream || (!host && (links.size || listing))) throw Error('Busy')
    const pc = new RTCPeerConnection({
      iceServers,
    })
    const channel = pc.createDataChannel('camp', { negotiated: true, id: 0, ordered: true })
    channel.binaryType = 'arraybuffer'
    const peer = {
      pc,
      signal,
      channel,
      online: signal.online,
      id: signal.id,
      host,
      last: performance.now(),
      timer: 0,
      close() {
        channel.close()
        pc.close()
      },
    }
    manual = peer
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(peer)
    }
    waitFor(peer, 180000)
    if (host)
      channel.onopen = () => {
        if (!links.has(peer)) return
        if (!local.join(peer.id, signal.hero)) return drop(peer)
        clearTimeout(peer.timer)
        pending = manual = undefined
        peer.last = performance.now()
        events.connected(false)
      }
    watch(peer)
    return peer
  }
  function waitFor(peer: Link, ms: number) {
    pending = peer
    peer.timer = window.setTimeout(() => drop(peer), ms)
  }
  // Manual invitations and short codes share the same validation and gameplay protocol.
  function watch(peer: Link) {
    links.add(peer)
    if (peer.transport)
      void route(peer.transport)
        .then((value) => {
          peer.path = value
        })
        .catch(() => {})
    const { channel, id, host } = peer
    channel.binaryType = 'arraybuffer'
    channel.addEventListener('close', () => drop(peer))
    channel.addEventListener('error', () => drop(peer))
    if (host) {
      let voiceCount = 0,
        since = 0,
        count = 0
      channel.addEventListener('message', ({ data }) => {
        if (!links.has(peer) || peer === pending) return
        const now = performance.now()
        if (now - since > 1000) {
          voiceCount = 0
          since = now
          count = 0
        }
        if (typeof data === 'string' && data.startsWith(prefix)) {
          if (++voiceCount <= 24) voice.receive(id, data, peer.online !== false)
          return
        }
        if (typeof data !== 'string' || data.length > 1536 || ++count > 160) return drop(peer)
        peer.last = now
        try {
          const msg = JSON.parse(data)
          if (Array.isArray(msg) && msg[0] === 'metrics') {
            if (dedicated) {
              peer.metrics ??= new LinkMetrics()
              peer.metrics.reply(msg[1], msg[2], now)
            }
            return
          }
          if (!paused || msg?.[0] === 'rename') command(local, id, msg)
        } catch {
          drop(peer)
        }
      })
    } else {
      const client = guestController(local, id, (cmd) => {
        // Flush stick changes before sending attacks or skills on the same ordered channel.
        if (upstream === peer) sendMotion(channel, performance.now(), true)
        if (channel.readyState === 'open') channel.send(JSON.stringify(cmd))
      })
      peer.present = client.present
      peer.roster = client.roster
      let reading = false,
        queued: ArrayBuffer | undefined
      channel.addEventListener('message', async ({ data }) => {
        if (typeof data === 'string' && data.startsWith(prefix)) {
          if (upstream === peer) voice.receive(1, data, true)
          return
        }
        if (typeof data === 'string' && data.length < 64 && data.startsWith('["probe",')) {
          if (upstream === peer && channel.readyState === 'open') {
            try {
              const stamp = JSON.parse(data)[1]
              if (Number.isFinite(stamp)) channel.send(JSON.stringify(['metrics', stamp, fps]))
            } catch {
              /* Ignore invalid samples. */
            }
          }
          return
        }
        if (!(data instanceof ArrayBuffer)) return drop(peer)
        // A slow device can skip stale snapshots, never apply them out of order.
        if (reading) {
          queued = data
          return
        }
        reading = true
        try {
          do {
            const text = await unpack(data, 512000)
            if (!links.has(peer)) return
            client.receive(text)
            const now = performance.now()
            if (upstream === peer) peer.interval = (peer.interval ?? 50) * 0.8 + (now - peer.last) * 0.2
            peer.last = now
            if (pending === peer) {
              clearTimeout(peer.timer)
              upstream = peer
              lastInput = ''
              lastFrame = 0
              const byCode = manual !== peer
              pending = manual = undefined
              Object.assign(game, client.controls)
              frames = fps = 0
              sampleStart = now
              channel.send('["metrics"]')
              events.connected(byCode)
            }
            data = queued
            queued = undefined
          } while (data)
        } catch {
          drop(peer)
        } finally {
          reading = false
        }
      })
    }
  }
  async function makeCode(server = dedicated, limit = 4, file?: Save) {
    if (server && !desktopHost) throw Error('desktop')
    const session = server ? world || file?.world || worldId() : undefined
    if (listing || lookup || pending || upstream) throw Error('busy')
    const controller = (lookup = new AbortController())
    try {
      latest = undefined
      const entry = await listRoom(
        controller.signal,
        (wire, hero, key) => {
          if (listing !== entry || local.read().over) return
          if (dedicated && key) {
            const old = [...links].find((link) => link.identity === key)
            if (old) {
              if (performance.now() - old.last < 2000) return 'duplicate'
              drop(old)
            }
          }
          const id = dedicated
            ? local.resume(key ?? '', hero)
            : [2, 3, 4].find((i) => !local.controls(i) && manual?.id !== i)
          if (!id || (!dedicated && !local.join(id, hero))) return
          watch({ ...wire, host: true, identity: key, id, last: performance.now(), timer: 0 })
          events.connected(true)
          return id
        },
        () => {
          if (listing === entry) {
            listing = undefined
            events.unlisted()
          }
        },
        events.listingStatus,
        session,
        (report) => {
          latest = report
        },
      )
      if (controller.signal.aborted) {
        entry.stop()
        throw Error('cancel')
      }
      if (server && !dedicated) {
        try {
          if (file) local.restore(file.data)
          else local.dedicate(limit)
        } catch {
          entry.stop()
          local.start()
          throw Error('save')
        }
        world = session!
        savedAt = file?.date ?? 0
        saveDay = Math.floor(local.raw().time / DAY_SECONDS)
        dedicated = true
      }
      listing = entry
    } finally {
      if (lookup === controller) lookup = undefined
    }
  }
  async function joinCode(
    code: string,
    hero: Hero,
    stage: (s: JoinStage) => void,
    mode: JoinMode = 'auto',
    progress?: (report: IceReport) => void,
  ) {
    if (listing || lookup || links.size) throw Error('busy')
    const controller = (lookup = new AbortController())
    try {
      const { wire, id } = await findRoom(code, hero, controller.signal, stage, mode, progress)
      if (controller.signal.aborted) {
        wire.close()
        throw Error('cancel')
      }
      const peer = { ...wire, host: false, code, id, last: performance.now(), timer: 0 }
      stage('sync')
      waitFor(peer, 12000)
      watch(peer)
    } finally {
      if (lookup === controller) lookup = undefined
    }
  }
  async function invite(online: boolean) {
    const ticket = generation
    const servers = await invitationServers(online)
    if (ticket !== generation) throw Error('Cancelled')
    const id = [2, 3, 4].find((i) => !local.controls(i))
    if (!id) throw Error('Full')
    const token = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const peer = link({ type: 'offer', id, token, online, hero: 'ranger', sdp: '' }, true, servers)
    peer.signal.sdp = await description(peer.pc)
    return location.origin + location.pathname + '#join=' + (await encode(peer.signal))
  }
  async function reply(raw: string, hero: Hero) {
    const ticket = generation
    const s = await decode(raw, 'offer')
    const servers = await invitationServers(s.online)
    if (ticket !== generation) throw Error('Cancelled')
    const peer = link(s, false, servers)
    await peer.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp })
    const sdp = await description(peer.pc)
    return encode({ type: 'answer', id: s.id, online: s.online, token: s.token, hero, sdp })
  }
  async function accept(raw: string) {
    const peer = manual
    const s = await decode(raw, 'answer')
    if (!peer?.host || pending !== peer || peer.signal.token !== s.token || peer.signal.id !== s.id)
      throw Error('Wrong reply')
    peer.signal.hero = s.hero
    await peer.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
    if (peer !== pending) return
    clearTimeout(peer.timer)
    peer.timer = window.setTimeout(() => drop(peer), 25000)
  }
  function sendMotion(ch: RTCDataChannel, now: number, urgent = false) {
    const intent = movement(local.input)
    const input = JSON.stringify(intent)
    if (
      ch.readyState === 'open' &&
      ch.bufferedAmount < 8192 &&
      (now - lastFrame > 250 || (input !== lastInput && (urgent || now - lastFrame >= 14)))
    ) {
      ch.send(JSON.stringify([...intent, Math.round(performance.now())]))
      lastInput = input
      lastFrame = now
    }
  }
  async function tick(now: number) {
    if (dedicated) {
      if (now - measured >= 1000) {
        upload = (bytes * 8) / (now - measured) / 1000
        measured = now
        bytes = 0
      }
      const day = Math.floor(local.raw().time / DAY_SECONDS)
      if (day !== saveDay) {
        saveDay = day
        void save()
      }
    }
    if (!links.size) return
    for (const peer of links) {
      if (peer === pending) continue
      if (now - peer.last > 30000) {
        drop(peer)
        continue
      }
      if (peer.metrics && peer.channel.readyState === 'open' && peer.channel.bufferedAmount < 4096) {
        const probe = peer.metrics.probe(performance.now())
        if (probe)
          try {
            peer.channel.send(probe)
          } catch {
            drop(peer)
            continue
          }
      }
      if (peer.host && now - peer.last > 1200) {
        const input = local.controls(peer.id)!
        input.keys = {}
        input.held = false
        input.stick = input.harvest = undefined
      }
    }
    if (upstream) {
      frames++
      if (now - sampleStart >= 1000) {
        fps = Math.round((frames * 1000) / (now - sampleStart))
        sampleStart = now
        frames = 0
      }
      const ch = upstream.channel
      sendMotion(ch, now)
      return
    }
    const interval = paused
      ? 500
      : dedicated && links.size > 4
        ? Math.min(98, 49 + 10 * (links.size - 4))
        : 49
    if (busy || now - lastFrame < interval) return
    const ready = [...links].filter(
      (l) => l !== pending && l.channel.readyState === 'open' && l.channel.bufferedAmount < 4096,
    )
    if (!ready.length) return
    lastFrame = now
    busy = true
    try {
      const frame = await pack(snapshot(paused))
      for (const peer of ready)
        if (peer.channel.readyState === 'open') {
          if (frame.byteLength > 65535) drop(peer)
          else
            try {
              peer.channel.send(frame)
              if (dedicated) bytes += frame.byteLength
            } catch {
              drop(peer)
            }
        }
    } catch {
      for (const peer of ready) drop(peer)
    } finally {
      busy = false
    }
  }
  window.addEventListener('pagehide', () => {
    if (dedicated) void save()
    if (!upstream) close()
    else drop(upstream, false)
  })
  return {
    voice,
    get voiceParty() {
      return upstream?.roster?.() ?? local.raw().party
    },
    save,
    backup,
    get status() {
      return { savedAt, saveFailed, upload }
    },
    get paused() {
      return paused
    },
    pause() {
      if (dedicated) paused = !paused
    },
    get latest() {
      return latest
    },
    get dedicated() {
      return dedicated
    },
    get guestPath() {
      return upstream?.path
    },
    path(id: number) {
      return [...links].find((l) => l.id === id)?.path
    },
    metrics(id: number, now: number) {
      return [...links].find((link) => link.id === id)?.metrics?.read(now)
    },
    makeCode,
    joinCode,
    unlist,
    get restoring() {
      return !!listing?.restoring
    },
    get code() {
      return listing?.code
    },
    invite,
    reply,
    accept,
    cancel,
    close,
    tick,
    present: (state: Snapshot, now: number) => upstream?.present?.(state, now) ?? state,
    get syncGap() {
      if (upstream)
        return Math.round(Math.max(upstream.interval ?? 0, performance.now() - upstream.last))
    },
    get guest() {
      return !!upstream
    },
    get connected() {
      return links.size > Number(!!pending)
    },
    get waiting() {
      return !!pending || !!lookup
    },
  }
}
export type Room = ReturnType<typeof createRoom>
