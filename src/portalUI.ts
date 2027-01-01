import { en, tr } from './i18n'
import { branch, trial, ends, gateNames } from './portals'
import './portals.css'

const gold = '#ffdc8a',
  mint = '#7ef8dc',
  red = '#ff817a',
  purple = '#da99ff'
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
    '</small><canvas width="720" height="432"></canvas><div class="gate-pad"></div>'
  const canvas = root.querySelector('canvas')!,
    c = canvas.getContext('2d')!
  c.scale(2, 2)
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
  function box(x: number, y: number, w: number, h: number, color: string, r = 4) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function text(s: string, x: number, y: number, size = 15, color = gold) {
    c.font = 'bold ' + size + 'px system-ui'
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(s, x, y)
  }
  function disc(x: number, y: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  function spirit(x: number, y: number, scale: number, color: string) {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    for (const sign of [-1, 1]) {
      c.save()
      c.scale(sign, 1)
      c.rotate(0.16 * Math.sin(g.read().t * 0.45))
      c.fillStyle = color
      c.beginPath()
      c.moveTo(3, 1)
      c.lineTo(20, -15)
      c.quadraticCurveTo(20, 5, 6, 7)
      c.fill()
      c.restore()
    }
    disc(0, 0, 11, color)
    box(-8, -4, 16, 10, '#132644')
    for (const sign of [-1, 1]) disc(sign * 4, 0, 1.6, 'white')
    c.restore()
  }
  function draw() {
    const { t, life, lane, grace, col, y } = g.read(),
      x = 90 + lane * 90
    const sky = c.createLinearGradient(0, 0, 0, 216)
    sky.addColorStop(0, ['#311b52', '#143752', '#132649', '#1a203d'][id])
    sky.addColorStop(1, '#21605d')
    c.fillStyle = sky
    c.fillRect(0, 0, 360, 216)
    for (let n = 0; n < 56; n++)
      disc((n * 109) % 360, (n * 37 + t * 0.35) % 216, (n % 3) * 0.6, '#e1fff783')
    if (id === 3) {
      const phase = (t % 12) / 12
      for (let i = 0; i < 3; i++) {
        const bad = i === g.danger(),
          left = 52 + i * 90,
          y = 207 - 61 * phase
        box(left, 31, 76, 180, bad ? '#ff684c47' : '#78deff18')
        box(left, y, 76, 8, bad ? red : mint)
        if (bad) text('▲▲▲', left + 38, y, 19, red)
      }
      spirit(x, 131 + phase * 5, 1, mint)
    } else if (id === 1) {
      for (let i = 0; i < 7; i++) {
        const x = branch(i, t),
          y = g.gap(i)
        box(x - 10, 0, 20, y - 60, '#337b6b')
        box(x - 10, y + 60, 20, 175, '#337b6b')
        for (const sign of [-1, 1]) {
          disc(x, y + sign * 73, 13, '#78c992')
          disc(x - 4, y + sign * 70, 6, mint)
        }
      }
      spirit(64, y, 0.75, t < grace ? mint : gold)
    } else {
      const gem = (i: number, y: number, k: number) => {
        const x = 105 + i * 30
        box(x - 13, y, 26, 16, [red, mint, purple][k])
        text(['●', '◆', '▲'][k], x, y + 12, 11, '#142437')
      }
      g.stacks.forEach((a, i) => {
        box(91 + i * 30, 29, 28, 182, i === col ? '#ffffff2a' : '#00103058')
        a.forEach((k, j) => gem(i, 192 - j * 18, k))
      })
      g.pair().forEach((k, j) =>
        gem(col, 48 + (144 - g.stacks[col].length * 18) * ((t % 30) / 30) - j * 18, k),
      )
    }
    box(0, 0, 360, 25, '#09162cc9', 0)
    text(tr(gateNames[id]), 74, 18, 14, mint)
    text(id === 3 ? Math.floor(t / 12) + ' / 100' : Math.ceil((ends[id] - t) / 20) + 's', 294, 18)
    if (id !== 2) text('♥'.repeat(life), 180, 18, 14, red)
    if (!running) {
      box(0, 84, 360, 48, '#07172cd9')
      text(
        life ? (en ? 'Arrows · Space · Tap' : '方向键 · 空格 · 触控') : en ? 'Try again' : '挑战失败',
        180,
        114,
        18,
      )
    }
  }
  function frame(now: number) {
    if (!canvas.isConnected || !canvas.closest('dialog[open]')) {
      controller.abort()
      return
    }
    while (running && now - last >= 50) {
      last = Math.max(now - 150, last + 50)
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
      draw()
    }
    requestAnimationFrame(frame)
  }
  buttons()
  draw()
  requestAnimationFrame(frame)
}
