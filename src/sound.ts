import type { Snapshot } from './simulation'
import { en } from './i18n'

// Volume, randomness, frequency, envelope, shape, curve, pitch slide and noise.
const effects = {
  blade: [0.65, 0, 490, 0.018, 0.012, 0.09, 0, 1.4, -7, 0, 0, 0, 0, 0.42],
  bow: [0.58, 0, 740, 0.002, 0.01, 0.13, 1, 1, -9, 0, 0, 0, 0, 0.09],
  cannon: [0.85, 0, 116, 0.003, 0.035, 0.24, 3, 1, -1.3, 0, 0, 0, 0, 0.3],
  spell: [0.5, 0, 295, 0.022, 0.025, 0.2, 0, 1, 5, -7, 0, 0, 0, 0.02],
  wood: [0.8, 0, 177, 0.002, 0.012, 0.08, 1, 1, -2.4, 0, 0, 0, 0, 0.12],
  stone: [0.48, 0, 1190, 0.001, 0.008, 0.17, 0, 1, -1.2, 0, 0, 0, 0, 0.035, 38],
  hurt: [0.7, 0, 125, 0.004, 0.015, 0.14, 1, 1, -1.5, 0, 0, 0, 0, 0.18],
  shift: [0.55, 0, 89, 0.02, 0.09, 0.15, 2, 1, 1.7, 0, -60, 0.1, 0, 0.04],
}
type Cue = keyof typeof effects

// Both local and network snapshots may reuse objects. Track only scalar edges
// of our player's actions, without scanning the battle or sending sound events.
export function soundEvents(play: (cue: Cue) => void) {
  let lastTime = -Infinity,
    seat = -1,
    hero = '',
    visit: number | undefined
  let hp = 0,
    attack = 0,
    chip = Infinity,
    shift: number | undefined
  const cooldowns = [0, 0, 0]
  return ({ time, p, riding, tank, visit: v }: Snapshot) => {
    const age = p.chips?.age ?? Infinity
    const transform = riding ? tank?.shiftAt : undefined
    if (
      time >= lastTime &&
      time - lastTime < 0.75 &&
      seat === p.seat &&
      hero === p.hero &&
      visit === v?.id
    ) {
      if (p.cd > attack) play(riding ? 'cannon' : p.bow ? 'bow' : 'blade')
      if (p.cooldowns.some((cd, i) => cd > cooldowns[i])) play('spell')
      if (age < chip) play(p.chips?.wood ? 'wood' : 'stone')
      if (p.hp < hp) play('hurt')
      if (transform !== undefined && transform !== shift && transform >= lastTime) play('shift')
    }
    lastTime = time
    seat = p.seat
    hero = p.hero
    visit = v?.id
    hp = p.hp
    attack = p.cd
    chip = age
    shift = transform
    for (let i = 0; i < 3; i++) cooldowns[i] = p.cooldowns[i]
  }
}

async function loadAudio() {
  const { ZZFX } = await import('zzfx')
  const ctx = ZZFX.audioContext
  const gain = ctx.createGain()
  gain.gain.value = 0.16
  gain.connect(ctx.destination)
  const clips = new Map<Cue, AudioBuffer>()
  for (const key of Object.keys(effects) as Cue[]) {
    const samples = ZZFX.buildSamples(...effects[key])
    const buffer = ctx.createBuffer(1, samples.length, ZZFX.sampleRate)
    buffer.getChannelData(0).set(samples)
    clips.set(key, buffer)
  }
  const active = new Set<AudioBufferSourceNode>()
  const last = new Map<Cue, number>()
  function play(cue: Cue) {
    // Limit game events independently of a suspended or stalled device clock.
    const now = performance.now()
    if (ctx.state !== 'running' || active.size >= 4 || now - (last.get(cue) ?? -Infinity) < 80) return
    last.set(cue, now)
    const source = ctx.createBufferSource()
    source.buffer = clips.get(cue)!
    source.connect(gain)
    active.add(source)
    source.onended = () => active.delete(source)
    source.start()
  }
  function stop() {
    for (const source of active) source.stop()
    active.clear()
    last.clear()
    void ctx.suspend().catch(() => {})
  }
  return { ctx, play, stop }
}

export function gameSound() {
  const button = document.createElement('button')
  button.id = 'sound'
  let audio: Awaited<ReturnType<typeof loadAudio>> | undefined
  let listen: ReturnType<typeof soundEvents> | undefined
  function label() {
    button.setAttribute('aria-pressed', String(!!listen))
    button.textContent = en ? (listen ? 'Sound on' : 'Sound off') : listen ? '音效 · 开' : '音效 · 关'
  }
  // Safari can require another gesture after the async import or an interruption.
  function resume() {
    if (listen && audio && audio.ctx.state !== 'running') void audio.ctx.resume().catch(() => {})
  }
  for (const event of ['touchend', 'click', 'keydown']) document.addEventListener(event, resume, true)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio?.stop()
    else resume()
    if (listen && audio) listen = soundEvents(audio.play)
  })
  button.onclick = async () => {
    if (listen) {
      listen = undefined
      audio?.stop()
    } else {
      button.disabled = true
      try {
        audio ??= await loadAudio()
        listen = soundEvents(audio.play)
        resume()
        audio.play('wood')
      } catch {
        button.textContent = en ? 'Try sound again' : '重试音效'
        return
      } finally {
        button.disabled = false
      }
    }
    label()
  }
  return {
    show(parent: HTMLElement, fullscreen?: (container: HTMLElement) => void) {
      label()
      const row = document.createElement('div')
      row.className = 'play-settings'
      if (fullscreen) fullscreen(row)
      row.append(button)
      parent.prepend(row)
    },
    sample(state: Snapshot) {
      if (listen && !document.hidden) listen(state)
    },
  }
}
