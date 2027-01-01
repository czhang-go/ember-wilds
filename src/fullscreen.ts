import { en } from './i18n'

type ScreenDocument = Document & {
  webkitFullscreenElement?: Element
  webkitExitFullscreen?: () => Promise<void>
}
type ScreenRoot = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }

// Keep the game, HUD, and dialogs together when switching in and out.
export function screenButton() {
  const doc = document as ScreenDocument
  const root = doc.documentElement as ScreenRoot
  const button = document.createElement('button')
  button.id = 'fullscreen'
  const active = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement)
  const refresh = () => {
    button.textContent = active() ? (en ? 'Exit full screen' : '退出全屏') : en ? 'Full screen' : '全屏'
    button.setAttribute('aria-pressed', String(active()))
  }
  for (const event of ['fullscreenchange', 'webkitfullscreenchange'])
    doc.addEventListener(event, refresh)
  button.onclick = async () => {
    const note = doc.getElementById('msg')!
    note.textContent = ''
    try {
      if (active()) await (doc.exitFullscreen ?? doc.webkitExitFullscreen!).call(doc)
      else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' })
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen()
      else throw new Error('No full screen support')
      refresh()
    } catch {
      note.textContent = en
        ? 'This browser cannot go full screen here. Add the game to your Home Screen and open it there.'
        : '浏览器未能进入全屏。可从浏览器菜单选择“添加到主屏幕”，再从主屏幕打开游戏。'
      note.scrollIntoView({ block: 'nearest' })
    }
  }
  return (parent: HTMLElement) => {
    refresh()
    parent.prepend(button)
  }
}
