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
        'Fill whole rows. Last 60 seconds. Space to turn, ↓ to drop.',
        'Hold ◀ or ▶ to fall to floor 100. Avoid spikes. Gold heals.',
      ]
    : [
        '',
        '点按振翅，在树枝间飞行 16 秒。',
        '填满整行消除，坚持 60 秒。空格旋转，↓ 直落。',
        '长按左右走下平台，到达第 100 层。避开红刺，金台回血。',
      ]
  root.innerHTML =
    '<small>' +
    instructions[id] +
    (online ? (en ? ' · You are safe. Your friends still fight.' : ' · 仅你在主世界免伤') : '') +
    '</small><canvas width="720" height="432"></canvas><div class="gate-pad"></div>'
  const canvas = root.querySelector('canvas')!,
    stage = portalStage(canvas, id)
  root.dataset.stage = String(id)
  const pad = root.querySelector('.gate-pad')!
  let g = trial(id, seed),
    running = false,
    last = 0,
    lastPaint = -Infinity,
    repeat = 0
  const controller = new AbortController()
  const opts = { signal: controller.signal }
  const held = new Map<string, number>()
  const queue: number[] = []
  function clear() {
    held.clear()
    queue.length = 0
    repeat = 0
  }
  function command(k: number, source?: string) {
    if (!running) {
      g = trial(id, seed)
      running = true
      clear()
      last = performance.now()
      buttons()
      return
    }
    if (k === 1 || k === 2) {
      if (source) held.set(source, k)
      repeat = id === 2 ? 4 : 0
    }
    if (queue.length < 4) queue.push(k)
  }
  function buttons() {
    pad.replaceChildren()
    const labels = [
      '',
      '◀',
      '▶',
      id === 2 ? (en ? 'Turn' : '旋转') : en ? 'Fly' : '振翅',
      en ? 'Drop' : '直落',
    ]
    for (const k of !running ? [0] : id === 1 ? [3] : id === 2 ? [1, 3, 2, 4] : [1, 2]) {
      const b = document.createElement('button')
      b.textContent = k ? labels[k] : g.read().life ? (en ? 'Start' : '开始') : en ? 'Try again' : '重试'
      if (!k) b.onclick = () => command(0)
      else {
        b.onpointerdown = (e) => {
          if (e.button !== 0) return
          b.setPointerCapture(e.pointerId)
          command(k, String(e.pointerId))
        }
        b.onlostpointercapture =
          b.onpointercancel =
          b.onpointerup =
            (e) => held.delete(String(e.pointerId))
        b.onclick = (e) => {
          if (!e.detail) command(k)
        }
      }
      pad.append(b)
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      const k =
        e.key === 'ArrowLeft'
          ? 1
          : e.key === 'ArrowRight'
            ? 2
            : e.key === ' ' || e.key === 'ArrowUp'
              ? 3
              : e.key === 'ArrowDown'
                ? 4
                : 0
      if (!k) return
      e.preventDefault()
      if (!e.repeat && (!running || (id === 1 ? k === 3 : id === 3 ? k <= 2 : true))) command(k, e.key)
    },
    opts,
  )
  window.addEventListener('keyup', (e) => held.delete(e.key), opts)
  window.addEventListener('blur', clear, opts)
  document.addEventListener('visibilitychange', clear, opts)
  canvas.onclick = () => {
    if (!running || id !== 3) command(3)
  }
  function frame(now: number) {
    if (!canvas.isConnected || !canvas.closest('dialog[open]')) {
      controller.abort()
      return
    }
    while (running && now - last >= 50) {
      last = Math.max(now - 150, last + 50)
      let key = queue.shift() ?? 0
      if (!key && held.size && repeat-- <= 0) {
        for (const dir of held.values()) key = dir
        repeat = id === 2 ? 1 : 0
      }
      g.step(key)
      const s = g.read()
      if (!s.life) {
        running = false
        clear()
        lastPaint = -Infinity
        buttons()
      }

      if (s.won) {
        controller.abort()
        finish(s.log)
        return
      }
    }
    // Menus need only one still frame. Falling clusters change at most once per tick.
    if (lastPaint === -Infinity || (running && now - lastPaint >= (id === 2 ? 48 : 15))) {
      stage.paint(g, running, now, Math.min(1, Math.max(0, (now - last) / 50)))
      lastPaint = now
    }
    requestAnimationFrame(frame)
  }
  buttons()
  requestAnimationFrame(frame)
}
