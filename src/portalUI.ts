import { portalStage } from './views/portalStage'
import { en } from './i18n'
import { trial } from './portals'
import './portals.css'

export function portalUI(
  root: HTMLElement,
  id: number,
  seed: number,
  online: boolean,
  finish: (log: string) => void,
) {
  const instructions = en
    ? [
        '',
        'Tap to fly through the trees for 16 seconds.',
        'Last 60 seconds. Fill a row or stack 3 of one color to clear them.',
        'Go down 100 steps. Stay off red spikes.',
      ]
    : [
        '',
        '点按振翅，在树枝间飞行 16 秒。',
        '坚持 60 秒。填满一行或竖叠三个同色晶石即可消除。',
        '下潜 100 层，左右避开红刺。',
      ]
  root.innerHTML =
    '<small>' +
    instructions[id] +
    (online ? (en ? ' · You are safe. Your friends still fight.' : ' · 仅你在主世界免伤') : '') +
    '</small><canvas width="1080" height="648"></canvas><div class="gate-pad"></div>'
  const canvas = root.querySelector('canvas')!,
    stage = portalStage(canvas, id)
  root.dataset.stage = String(id)
  const pad = root.querySelector('.gate-pad')!
  let g = trial(id, seed),
    running = false,
    last = 0,
    key = 0
  const controller = new AbortController()
  function command(k: number) {
    if (!running) {
      g = trial(id, seed)
      running = true
      key = 0
      last = performance.now()
      buttons()
      return
    }
    key = k
  }
  function buttons() {
    pad.replaceChildren()
    const labels = ['', '◀', '▶', id === 2 ? (en ? 'Flip' : '交换') : en ? 'Fly' : '振翅']
    for (const k of !running ? [0] : id === 1 ? [3] : id === 2 ? [1, 3, 2] : [1, 2]) {
      const b = document.createElement('button')
      b.textContent = k ? labels[k] : g.read().life ? (en ? 'Start' : '开始') : en ? 'Try again' : '重试'
      b.onclick = () => command(k)
      pad.append(b)
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      const k = ['ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) + 1
      if (!k) return
      e.preventDefault()
      if (!e.repeat) command(k)
    },
    { signal: controller.signal },
  )
  canvas.onclick = () => command(3)
  function frame(now: number) {
    if (!canvas.isConnected || !canvas.closest('dialog[open]')) {
      controller.abort()
      return
    }
    while (running && now - last >= 50) {
      last = Math.max(now - 150, last + 50)
      if (id === 2 && key === 3) stage.flip(now)
      g.step(key)
      key = 0
      const s = g.read()
      if (!s.life) {
        running = false
        buttons()
      }

      if (s.won) {
        controller.abort()
        finish(s.log)
        return
      }
    }
    stage.paint(g, running, now, Math.min(1, Math.max(0, (now - last) / 50)))
    requestAnimationFrame(frame)
  }
  buttons()
  requestAnimationFrame(frame)
}
