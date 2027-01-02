import { description } from './room'
import type { VoiceBus, VoiceHandler } from './voiceBus'

export type Mode = 'off' | 'listen' | 'push' | 'open'
export const levels = new Float32Array(10)
type Link = {
  pc: RTCPeerConnection
  sender?: RTCRtpSender
  analyser?: AnalyserNode
  source?: MediaStreamAudioSourceNode
  gain?: GainNode
  player?: HTMLAudioElement
  timer?: number
}

export function voiceChat(bus: VoiceBus, refresh: () => void) {
  const links = new Map<number, Link>()
  const members = new Map<number, boolean>()
  const muted = new Set<number>()
  let mode: Mode = 'off',
    seat = 0,
    request = 0,
    held = false
  let localSource: MediaStreamAudioSourceNode | undefined
  let audio: AudioContext | undefined,
    mic: MediaStreamTrack | undefined,
    localMeter: AnalyserNode | undefined
  let meterTimer = 0,
    warning: 'mic' | 'sound' | 'waiting' | undefined
  const samples = new Float32Array(256)
  function measure(id: number, meter?: AnalyserNode) {
    if (!meter) {
      levels[id] = 0
      return
    }
    meter.getFloatTimeDomainData(samples)
    let power = 0
    for (const v of samples) power += v * v
    levels[id] = Math.max(levels[id] * 0.45, Math.min(1, Math.sqrt(power / samples.length) * 10))
  }
  function meter(source: MediaStreamAudioSourceNode) {
    const node = audio!.createAnalyser()
    node.fftSize = samples.length
    source.connect(node)
    return node
  }
  function discard(id: number) {
    const link = links.get(id)
    if (!link) return
    links.delete(id)
    clearTimeout(link.timer)
    link.pc.close()
    link.source?.disconnect()
    link.gain?.disconnect()
    if (link.player) link.player.srcObject = null
    levels[id] = 0
  }
  function retry(id: number, link: Link, delay = 3500) {
    if (links.get(id) !== link) return
    clearTimeout(link.timer)
    link.timer = window.setTimeout(() => {
      if (links.get(id) !== link) return
      if (seat < id) void connect(id)
      else {
        bus.send(id, 'retry')
        retry(id, link, 12000)
      }
    }, delay)
  }
  async function attach(link: Link) {
    const sender = link.sender
    if (!sender) return
    await sender.replaceTrack(mic ?? null)
    if (!mic || link.pc.signalingState !== 'stable') return
    try {
      const options = sender.getParameters()
      if (options.encodings?.length) {
        options.encodings[0].maxBitrate = 24000
        await sender.setParameters(options)
      }
    } catch {
      /* Some browsers manage their audio bitrate internally. */
    }
  }
  async function connect(id: number, offer?: string) {
    discard(id)
    const pc = new RTCPeerConnection({
      iceServers: members.get(id) ? [{ urls: 'stun:stun.cloudflare.com:3478' }] : [],
    })
    const link: Link = { pc }
    links.set(id, link)
    retry(id, link, 16000)
    refresh()
    pc.onconnectionstatechange = () => {
      if (links.get(id) !== link) return
      if (pc.connectionState === 'connected') clearTimeout(link.timer)
      else if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) retry(id, link)
      refresh()
    }
    pc.ontrack = ({ track }) => {
      if (!audio || links.get(id) !== link || track.kind !== 'audio') return
      const stream = new MediaStream([track])
      // A muted element keeps Chromium pulling remote WebRTC audio. Only the
      // Web Audio graph is audible and it owns each teammate's mute switch.
      const player = (link.player = new Audio())
      player.muted = true
      player.srcObject = stream
      void player.play().catch(() => {})
      const source = (link.source = audio.createMediaStreamSource(stream))
      link.analyser = meter(source)
      const gain = (link.gain = audio.createGain())
      gain.gain.value = muted.has(id) ? 0 : 1
      source.connect(gain).connect(audio.destination)
    }
    try {
      if (offer) await pc.setRemoteDescription({ type: 'offer', sdp: offer })
      if (links.get(id) !== link) return
      const transceiver = pc.getTransceivers()[0] ?? pc.addTransceiver('audio')
      transceiver.direction = 'sendrecv'
      link.sender = transceiver.sender
      await attach(link)
      const sdp = await description(pc)
      if (links.get(id) !== link) return
      bus.send(id, offer ? 'answer' : 'offer', sdp)
      if (offer) await attach(link)
    } catch {
      retry(id, link)
    }
  }
  const receive: VoiceHandler = (id, kind, data, online) => {
    if (kind === 'leave') {
      discard(id)
      muted.delete(id)
      members.delete(id)
    } else if (kind === 'join') {
      members.set(id, online)
      if (seat < id) void connect(id)
    } else if (members.has(id)) {
      if (kind === 'offer' && seat > id) void connect(id, data)
      if (kind === 'retry' && seat < id) void connect(id)
      const link = links.get(id)
      if (kind === 'answer' && link?.pc.signalingState === 'have-local-offer')
        void link.pc
          .setRemoteDescription({ type: 'answer', sdp: data })
          .then(() => attach(link))
          .catch(() => retry(id, link))
    }
    refresh()
  }
  function transmit(value: boolean) {
    held = value && mode === 'push'
    if (mic) mic.enabled = mode === 'open' || held
    if (!mic?.enabled) levels[seat] = 0
    refresh()
  }
  function stopMic() {
    mic?.stop()
    mic = undefined
    localSource?.disconnect()
    localSource = undefined
    localMeter?.disconnect()
    localMeter = undefined
    held = false
    levels[seat] = 0
    for (const [id, link] of links) void attach(link).catch(() => retry(id, link))
  }
  function stop() {
    request++
    bus.stop()
    for (const id of links.keys()) discard(id)
    members.clear()
    muted.clear()
    stopMic()
    clearInterval(meterTimer)
    void audio?.close().catch(() => {})
    audio = undefined
    warning = undefined
    mode = 'off'
    refresh()
  }
  async function select(next: Mode, self: number) {
    if (next === 'off') return stop()
    const token = ++request
    seat = self
    warning = undefined
    try {
      audio ??= new AudioContext()
      void audio.resume().catch(() => {})
    } catch {
      warning = 'sound'
      refresh()
      return
    }
    if (mode === 'off') {
      mode = 'listen'
      bus.start(self, receive)
      meterTimer = window.setInterval(() => {
        measure(seat, mic?.enabled ? localMeter : undefined)
        for (const [id, l] of links) measure(id, muted.has(id) ? undefined : l.analyser)
      }, 100)
    }
    if (next === 'listen') {
      mode = next
      stopMic()
    } else if (!mic) {
      warning = 'waiting'
      refresh()
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        const track = stream.getAudioTracks()[0]
        track.enabled = false
        if (token !== request) {
          track.stop()
          return
        }
        mic = track
        localSource = audio.createMediaStreamSource(stream)
        localMeter = meter(localSource)
        track.onended = () => {
          if (mic !== track) return
          stopMic()
          mode = 'listen'
          warning = 'mic'
          refresh()
        }
        for (const [id, link] of links) void attach(link).catch(() => retry(id, link))
        warning = undefined
        mode = next
      } catch {
        if (token !== request) return
        stopMic()
        warning = 'mic'
        mode = 'listen'
      }
    } else mode = next
    transmit(false)
  }
  return {
    select,
    stop,
    transmit,
    muted,
    get mode() {
      return mode
    },
    get held() {
      return held
    },
    get warning() {
      return warning
    },
    status(id: number) {
      return !members.has(id)
        ? 'off'
        : links.get(id)?.pc.connectionState === 'connected'
          ? 'on'
          : 'connecting'
    },
    volume(id: number, value: number) {
      const gain = links.get(id)?.gain
      if (gain && !muted.has(id)) gain.gain.setTargetAtTime(value, gain.context.currentTime, 0.06)
    },
    mute(id: number) {
      if (muted.has(id)) muted.delete(id)
      else muted.add(id)
      const gain = links.get(id)?.gain
      if (gain) {
        gain.gain.cancelScheduledValues(0)
        gain.gain.value = muted.has(id) ? 0 : 1
      }
      refresh()
    },
    resume() {
      if (audio && audio.state !== 'running') void audio.resume().catch(() => {})
    },
  }
}
