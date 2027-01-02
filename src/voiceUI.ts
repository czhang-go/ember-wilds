import type { Room } from './room'
import type { Game } from './simulation'
import { en } from './i18n'
import { playerTag } from './playerName'
import { voiceChat } from './voice'
import './voice.css'

export function voiceUI(room: Room, game: Game, dialog: HTMLDialogElement) {
  const root = document.createElement('div')
  root.id = 'voice'
  root.hidden = true
  const button = (name: string, id: string, parent: HTMLElement = root) => {
    const b = document.createElement('button')
    b.id = id
    b.textContent = name
    parent.append(b)
    return b
  }
  const toggle = button('', 'voice-toggle')
  const talk = button('', 'voice-talk')
  const panel = document.createElement('section')
  panel.hidden = true
  root.append(panel)
  document.body.append(root)
  const chat = voiceChat(room.voice, refresh)
  const words = (cn: string, english: string) => (en ? english : cn)
  let nearby = false,
    lastMix = 0
  let key = '',
    finger: number | undefined
  function refresh() {
    const { mode, warning } = chat
    toggle.textContent =
      mode === 'open'
        ? words('● 开麦', '● Mic on')
        : mode === 'listen'
          ? words('只听', 'Listen')
          : words('语音', 'Voice')
    toggle.dataset.mode = mode
    toggle.setAttribute('aria-expanded', String(!panel.hidden))
    talk.hidden = mode !== 'push'
    talk.textContent = chat.held ? words('正在说话', 'Talking') : words('按住说话', 'Hold to talk')
    talk.setAttribute('aria-pressed', String(chat.held))
    if (panel.hidden) return
    panel.replaceChildren()
    const modes = document.createElement('div')
    panel.append(modes)
    for (const m of ['off', 'listen', 'push', 'open'] as const) {
      const b = button(
        {
          off: words('关闭', 'Off'),
          listen: words('只听', 'Listen'),
          push: words('按住说话', 'Hold to talk'),
          open: words('常开麦', 'Mic on'),
        }[m],
        'voice-' + m,
        modes,
      )
      b.setAttribute('aria-pressed', String(mode === m))
      b.onclick = () => void chat.select(m, game.read().p.seat)
    }
    const hint = document.createElement('small')
    hint.setAttribute('role', 'status')
    hint.textContent =
      warning === 'mic'
        ? words(
            '无法开麦，已切到只听。请检查 HTTPS 和麦克风权限。',
            'Listen only. Check mic access and HTTPS.',
          )
        : warning === 'sound'
          ? words('设备无法播放语音', 'Voice unavailable')
          : warning === 'waiting'
            ? words('请允许使用麦克风', 'Allow mic access')
            : mode === 'open'
              ? words(
                  '麦克风已打开，加入语音的队友都能听到你。',
                  'Your mic is on for everyone in voice.',
                )
              : mode === 'push'
                ? words(
                    '按住 T 键或屏幕按钮说话，松开静音。',
                    'Hold T or the talk button. Let go to mute.',
                  )
                : words(
                    '只听无需麦克风。仅与信任的队友开启语音直连。',
                    'Listen without a mic. Use voice only with friends you trust.',
                  )
    panel.append(hint)
    if (mode !== 'off') {
      if (game.read().hostOnly) {
        const near = button(words('只听附近队友', 'Hear nearby players only'), 'voice-near', panel)
        near.setAttribute('aria-pressed', String(nearby))
        near.onclick = () => {
          nearby = !nearby
          if (!nearby) for (const player of room.voiceParty) chat.volume(player.seat, 1)
          refresh()
        }
      }
      const party = room.voiceParty,
        p = game.read().p
      for (const other of party) {
        const id = other.seat
        if (id === p.seat) continue
        const b = button(playerTag(other), 'voice-peer-' + id, panel)
        const status = chat.status(id)
        b.disabled = status === 'off'
        const state = document.createElement('span')
        state.textContent =
          status === 'off'
            ? words('未加入', 'Off')
            : status === 'connecting'
              ? words('连接中', 'Linking')
              : chat.muted.has(id)
                ? words('取消静音', 'Unmute')
                : words('静音', 'Mute')
        b.append(state)
        b.onclick = () => chat.mute(id)
      }
    }
    button(words('收起', 'Close'), 'voice-hide', panel).onclick = hide
  }
  function hide() {
    panel.hidden = true
    refresh()
  }
  toggle.onclick = () => {
    panel.hidden = !panel.hidden
    refresh()
  }
  function release() {
    finger = undefined
    if (chat.held) chat.transmit(false)
  }
  talk.onpointerdown = (e) => {
    e.preventDefault()
    if (finger !== undefined) return
    try {
      talk.setPointerCapture(e.pointerId)
    } catch {
      return
    }
    finger = e.pointerId
    chat.transmit(true)
  }
  talk.onpointerup =
    talk.onpointercancel =
    talk.onlostpointercapture =
      (e) => {
        if (finger === e.pointerId) release()
      }
  // Safari may end a gesture without delivering the captured pointerup.
  const finishTouch = (e: TouchEvent) => {
    if (finger !== undefined && !Array.from(e.touches).some((t) => t.target === talk)) release()
  }
  for (const event of ['touchend', 'touchcancel'] as const)
    window.addEventListener(event, finishTouch, true)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (root.hidden) return
      chat.resume()
      if (!panel.hidden && !root.contains(e.target as Node)) hide()
    },
    true,
  )
  window.addEventListener('keydown', (e) => {
    if (root.hidden || dialog.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'KeyT' && chat.mode === 'push') {
      chat.resume()
      chat.transmit(true)
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyT') release()
  })
  window.addEventListener('blur', release)
  function leave() {
    release()
    panel.hidden = true
    nearby = false
    chat.stop()
    key = ''
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave()
  })
  window.addEventListener('pagehide', leave)
  return (over: boolean) => {
    const hidden = !room.connected || over
    if (hidden !== root.hidden) {
      root.hidden = hidden
      if (hidden) leave()
      else refresh()
    }
    if (hidden) return
    if (nearby && chat.mode !== 'off' && performance.now() - lastMix >= 200) {
      lastMix = performance.now()
      const me = game.read().p
      for (const other of room.voiceParty) {
        if (other.seat === me.seat) continue
        const d = Math.hypot(other.x - me.x, other.y - me.y)
        chat.volume(
          other.seat,
          game.read().visit || other.visit ? 0 : Math.min(1, Math.max(0, (780 - d) / 480)),
        )
      }
    }
    if (dialog.open) {
      release()
      if (!panel.hidden) hide()
    }
    if (!panel.hidden) {
      const roster = room.voiceParty.map(playerTag).join('|')
      if (key !== roster) {
        key = roster
        refresh()
      }
    }
  }
}
