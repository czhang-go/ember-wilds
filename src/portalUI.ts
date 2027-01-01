import { en, tr } from './i18n'
import { trial, ends, gateNames } from './portals'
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
        'Dodge red lanes. You shoot on your own. Then throw a star when the pet is near the ring.',
        'Tap to fly through the trees for 16 seconds.',
        'Last 60 seconds. Fill a row or stack 3 of one color to clear them.',
        'Go down 100 steps. Stay off red spikes.',
      ]
    : [
        '左右躲红区，自动攻击守卫。进捕获室后，等星兽靠近中心投星球。',
        '点按振翅，在树枝间飞行 16 秒。',
        '坚持 60 秒。填满一行或竖叠三个同色晶石即可消除。',
        '下潜 100 层，左右避开红刺。',
      ]
  root.innerHTML =
    '<small>' +
    instructions[id] +
    (online ? (en ? ' · The world keeps moving!' : ' · 联机不暂停！') : '') +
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
    const labels = [
      '',
      '◀',
      '▶',
      id === 2 ? (en ? 'Flip' : '交换') : id === 1 ? (en ? 'Fly' : '振翅') : en ? 'Throw' : '投球',
    ]
    for (const k of !running
      ? [0]
      : id === 1 || (id === 0 && g.read().t >= 200)
        ? [3]
        : id === 2
          ? [1, 3, 2]
          : [1, 2]) {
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
    const { t, life, lane, shot, col, y } = g.read(),
      x = 90 + lane * 90
    const sky = c.createLinearGradient(0, 0, 0, 216)
    sky.addColorStop(0, ['#311b52', '#143752', '#132649', '#1a203d'][id])
    sky.addColorStop(1, id === 0 && t >= 200 ? '#a3587b' : '#21605d')
    c.fillStyle = sky
    c.fillRect(0, 0, 360, 216)
    for (let n = 0; n < 56; n++)
      disc((n * 109) % 360, (n * 37 + t * 0.35) % 216, (n % 3) * 0.6, '#e1fff783')
    if (id === 0 && t >= 200) {
      const target = 180 + g.aim()
      disc(180, 99, 40, gold)
      disc(180, 99, 37, '#312143')
      spirit(target, 99, 1.6, mint)
      disc(180, 191 - shot * 12, 10, gold)
      text('✦', 180, 196 - shot * 12, 16, '#451e52')
    } else if (id === 0 || id === 3) {
      const fight = id === 0,
        phase = (t % (fight ? 20 : 9)) / (fight ? 20 : 9)
      for (let i = 0; i < 3; i++) {
        const bad = i === g.danger(),
          left = 52 + i * 90
        box(left, 31, 76, 180, bad ? '#ff684c47' : '#78deff18')
        if (fight && bad) {
          box(left, 205 - 150 * phase, 76, 150 * phase, '#ff613c88')
          text('!', left + 38, 143, 32, red)
        } else if (!fight) {
          const y = 207 - 61 * phase
          box(left, y, 76, 8, bad ? red : mint)
          if (bad) text('▲▲▲', left + 38, y, 19, red)
        }
      }
      if (fight) {
        const j = (t % 10) / 10
        disc(x + (180 - x) * j, 164 - j * 100, 5, gold)
        spirit(180, 63, 2, red)
        box(125, 30, 110 * (1 - t / 200), 5, red)
      }
      spirit(x, fight ? 179 : 131 + phase * 5, 1, mint)
    } else if (id === 1) {
      for (let i = 0; i < 10; i++) {
        const x = 330 + i * 150 - t * 5,
          y = g.gap(i)
        box(x - 10, 0, 20, y - 51, '#337b6b')
        box(x - 10, y + 51, 20, 175, '#337b6b')
        for (const sign of [-1, 1]) {
          disc(x, y + sign * 64, 13, '#78c992')
          disc(x - 4, y + sign * 61, 6, mint)
        }
      }
      spirit(64, y, 0.75, gold)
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
        gem(col, 48 + (144 - g.stacks[col].length * 18) * ((t % 20) / 20) - j * 18, k),
      )
    }
    box(0, 0, 360, 25, '#09162cc9', 0)
    text(id === 0 && t >= 200 ? (en ? 'Catch room' : '捕获室') : tr(gateNames[id]), 74, 18, 14, mint)
    text(
      id === 3
        ? Math.floor(t / 9) + ' / 100'
        : Math.ceil(((id === 0 && t >= 200 ? 1200 : ends[id]) - t) / 20) + 's',
      294,
      18,
    )
    if (id === 0 || id === 3) text('♥'.repeat(life), 180, 18, 14, red)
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
      if (id === 0 && s.t === 200) buttons()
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
