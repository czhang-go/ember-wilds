import { branch, ends, type trial } from '../portals'
import { randomStream, tau } from '../math'
import { en } from '../i18n'

type Trial = ReturnType<typeof trial>
type Paint = string | CanvasGradient
const { sin, cos, PI } = Math
const brass = '#efbc71',
  ivory = '#fff6d6',
  ink = '#0a1529'
const colors = ['#ff7759', '#38e9d2', '#cc88ff']

// Draw in the simulation's 360 × 216 space. Only the camera and poses interpolate.
export function portalStage(canvas: HTMLCanvasElement, id: number) {
  const out = canvas.getContext('2d')!
  let c = out
  const scale = canvas.width / 360
  out.scale(scale, scale)
  function box(x: number, y: number, w: number, h: number, paint: Paint, r = 0) {
    c.fillStyle = paint
    if (!r) {
      c.fillRect(x, y, w, h)
      return
    }
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function path(paint: Paint, ...v: number[]) {
    c.fillStyle = paint
    c.beginPath()
    c.moveTo(v[0], v[1])
    for (let i = 2; i < v.length; i += 2) c.lineTo(v[i], v[i + 1])
    c.closePath()
    c.fill()
  }
  function oval(x: number, y: number, w: number, h: number, paint: Paint, angle = 0) {
    c.fillStyle = paint
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, tau)
    c.fill()
  }
  function gradient(y: number, h: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  function glow(x: number, y: number, r: number, tone: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, tone)
    g.addColorStop(1, tone.slice(0, 7) + '00')
    box(x - r, y - r, 2 * r, 2 * r, g)
  }
  function glint(x: number, y: number, r: number, color = ivory) {
    path(
      color,
      x,
      y - r,
      x + r * 0.17,
      y - r * 0.18,
      x + r * 0.78,
      y,
      x + r * 0.17,
      y + r * 0.18,
      x,
      y + r,
      x - r * 0.17,
      y + r * 0.18,
      x - r * 0.78,
      y,
      x - r * 0.17,
      y - r * 0.18,
    )
  }
  function text(
    str: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'center',
  ) {
    c.font = 'bold ' + size + 'px system-ui'
    c.textAlign = align
    c.fillStyle = color
    c.fillText(str, x, y)
  }
  function bake(w: number, h: number, paint: () => void) {
    const layer = document.createElement('canvas')
    layer.width = w * scale
    layer.height = h * scale
    c = layer.getContext('2d')!
    c.scale(scale, scale)
    paint()
    c = out
    return (x: number, y: number) => c.drawImage(layer, x, y, w, h)
  }
  const random = randomStream(3245)
  function pine(x: number, y: number, h: number, tone: string) {
    box(x - h * 0.016, y - h, h * 0.032, h, tone)
    for (let i = 0; i < 8; i++) {
      const r = h * (0.038 + i * 0.019),
        b = y - h * (0.86 - i * 0.097)
      path(
        tone,
        x,
        b - h * 0.19,
        x - r,
        b,
        x - r * 0.33,
        b - r * 0.21,
        x - r * 0.54,
        b + r * 0.17,
        x,
        b - r * 0.09,
        x + r * 0.85,
        b + r * 0.05,
        x + r * 0.52,
        b - r * 0.19,
        x + r,
        b,
      )
    }
  }
  function forest() {
    box(0, 0, 360, 216, gradient(0, 178, '#11183e', '#445692', '#ee9a8e', '#ffdb9e'))
    for (let i = 0; i < 88; i++) oval(random() * 360, random() * 98, 0.6, 0.6, '#ffeccea6')
    glow(241, 83, 82, '#ffd899c9')
    oval(241, 83, 23, 23, gradient(60, 46, '#fffde0', '#ffdb9c'))
    for (let i = 0; i < 19; i++)
      oval(random() * 360, 75 + random() * 48, random() * 50 + 8, random() * 1.7 + 0.4, '#ffceaa73')
    for (let j = 0; j < 3; j++) {
      const ridge: number[] = [0, 216]
      for (let x = 0; x <= 360; x += 5)
        ridge.push(x, 111 + j * 19 + sin(x * 0.031 + j * 5) * 18 + sin(x * 0.092 + j) * 7 + random() * 5)
      path(['#875887', '#493f72', '#26355f'][j], ...ridge, 360, 216)
    }
    for (let i = 0; i < 88; i++) pine(random() * 360, 181, random() * 43 + 27, '#1a2c4e')
    box(0, 171, 360, 45, gradient(171, 45, '#ffac8e', '#625d92', '#152b4d'))
    for (let i = 0; i < 115; i++)
      box(242 + (random() - 0.5) * 100, 171 + random() * 40, random() * 16, 1, '#ffdda776')
  }
  function chain(x: number, n: number) {
    box(x - 1, 0, 2, n, ink)
    for (let y = 2; y < n; y += 9) {
      box(x - 2.5, y, 5, 8, '#9c7a59', 2)
      box(x - 1.3, y + 1, 2.6, 6, ink, 1)
      box(x - 0.8, y + 5, 1.6, 6, brass, 1)
    }
  }
  function masonry() {
    box(0, 0, 360, 216, gradient(0, 216, '#101329', id === 2 ? '#49283d' : '#214965', '#101528'))
    for (let j = 0; j < 13; j++)
      for (let i = -1; i < 11; i++) {
        const x = i * 36 + (j % 2) * 18,
          y = j * 18
        box(x, y, 35, 17, id === 2 ? '#78495744' : '#405b7955', 3)
        box(x + 3, y, 29, 1, '#e9c4a122')
      }
    glow(180, 120, 160, id === 2 ? '#f2773666' : '#43bdd655')
    for (const side of [1, -1]) {
      c.save()
      c.translate(side === 1 ? 0 : 360, 0)
      c.scale(side, 1)
      const x = id === 2 ? 70 : 21
      box(x - 11, 0, 22, 216, ink)
      for (let i = 0; i < 6; i++) {
        const y = i * 40
        box(x - 9, y, 18, 38, gradient(y, 38, '#77607a', '#32324a', '#1c223c'), 2)
        box(x + 4, y, 2, 37, '#ffe4c52c')
        box(x - 11, y + 34, 22, 4, '#795345')
        box(x - 11, y + 34, 22, 1, brass)
        path(brass, x, y + 8, x + 4, y + 17, x, y + 26, x - 4, y + 17)
        path(ink, x, y + 11, x + 2, y + 17, x, y + 23, x - 2, y + 17)
      }
      if (id === 2) {
        chain(32, 74)
        path('#b17856', 8, 88, 32, 68, 56, 88, 51, 93, 13, 93)
        path('#ffe0a0', 8, 88, 32, 68, 22, 87)
        box(16, 92, 32, 37, gradient(92, 37, '#e85c31', '#ffda68', '#ac3837'), 6)
        for (const v of [16, 26, 36, 46]) box(v, 92, 2, 37, '#42202e')
        box(12, 126, 40, 6, '#ad6840', 2)
        path(brass, 16, 132, 48, 132, 32, 145)
        for (let i = 0; i < 3; i++) box(7 + i * 3, 179 + i * 12, 49 - i * 6, 11, '#242138', 2)
      } else chain(42, 216)
      c.restore()
    }
    if (id === 2) {
      box(85, 24, 190, 192, gradient(24, 192, '#c98842', '#fbe8ac', '#754535'), 4)
      box(87, 25, 186, 188, '#201c32', 4)
      for (let i = 0; i < 6; i++) box(91 + i * 30, 28, 28, 182, '#0c1529', 3)
      for (let j = 0; j < 10; j++) box(91, 29 + j * 18, 178, 1, '#55749340')
    } else
      for (let i = 0; i < 3; i++) {
        const x = 90 + i * 90
        box(x - 41, 24, 82, 192, '#060c2396', 10)
        for (const k of [-1, 1]) box(x + 39 * k, 24, 1, 192, '#76cace55')
      }
  }
  const background = bake(360, 216, id === 1 ? forest : masonry)
  const trees =
    id === 1
      ? bake(360, 216, () => {
          for (let i = 0; i < 27; i++) pine(i * 14, 229, random() * 46 + 22, '#0b1c37')
        })
      : null
  const bough =
    id === 1
      ? bake(54, 172, () => {
          path('#12283a', 14, 172, 18, 106, 15, 64, 21, 16, 34, 12, 39, 56, 35, 105, 41, 172)
          path('#435053', 19, 172, 23, 94, 20, 60, 25, 10, 33, 13, 27, 63, 30, 116)
          path('#94715c', 18, 107, 16, 63, 22, 22, 23, 59)
          for (const k of [-1, 1]) {
            path('#233d42', 27, 79, 27 + k * 22, 50, 27 + k * 11, 83, 27, 98)
            for (let i = 0; i < 4; i++)
              oval(27 + k * (15 + i * 2), 51 + i * 2, 6, 3, i % 2 ? '#349377' : '#166254', k * 0.6)
          }
          for (let i = 0; i < 43; i++) {
            const x = 5 + random() * 44,
              y = 7 + random() * 15 + 0.014 * (x - 27) ** 2
            oval(x, y, 5 + random() * 5, 4, ['#16384a', '#115052', '#278060'][i % 3], random())
          }
          for (let i = 0; i < 13; i++)
            oval(6 + i * 3.5, 5 + random() * 5, 5, 2.3, i % 2 ? '#74c578' : '#c1d476', -0.5)
          for (const x of [9, 39, 25]) {
            glow(x, 12, 10, '#ffe5699c')
            oval(x, 12, 1.7, 1.7, '#fff7bb')
          }
        })
      : null
  function flight(g: Trial, t: number, now: number, y: number, tilt: number) {
    const offset = -((t * 1.12) % 360)
    trees!(offset, 0)
    trees!(offset + 360, 0)
    for (let i = 0; i < 7; i++) {
      const x = branch(i, t)
      if (x < -30 || x > 390) continue
      const gap = g.gap(i)
      bough!(x - 27, gap + 60)
      c.save()
      c.translate(x, gap - 60)
      c.scale(-1, -1)
      bough!(-27, 0)
      c.restore()
      for (const sign of [-1, 1]) glint(x, gap + sign * 55, 2.5 + sin(now * 4 + i))
    }
    const safe = t < g.read().grace
    for (let j = 1; j <= 13; j++) {
      const x = 64 - j * 4,
        h = y + sin(j * 0.68 + now * 6) * j * 0.5 - tilt * j
      oval(x, h, 2 - j * 0.12, 2 - j * 0.12, safe ? '#94ffed' : '#ffe37d')
    }
    c.save()
    c.translate(64, y)
    c.rotate(tilt * 0.12)
    glow(0, 0, 25, safe ? '#58f6ffcc' : '#ffb32ddd')
    const flap = sin(now * 23) * 0.85
    for (const k of [-1, 1]) {
      c.save()
      c.rotate(flap + k * 0.34)
      oval(-7, -7, 11, 4, k < 0 ? '#61dce7' : '#fcf9cd', 0.78)
      oval(-7, -7, 8, 1, '#ffffff', 0.78)
      c.restore()
      if (k < 0) {
        path('#ff9854', -5, 1, -19, -2, -13, 4, -19, 8, -4, 6)
        oval(-2, 1, 10, 7, gradient(-7, 16, '#fff5a4', '#ffb337', '#dd5935'))
        oval(5, -2, 7, 7, ivory)
        oval(7, -3, 3.6, 4, ink)
        oval(8, -4, 1.4, 1.5, 'white')
        path('#ffad33', 11, -3, 17, -1, 11, 1)
      }
    }
    c.restore()
  }
  const jewels =
    id === 2
      ? colors.map((tone, i) =>
          bake(30, 18, () => {
            const edge = [4, 8, 6][i],
              a = 15 - edge
            const low = ['#921e42', '#036378', '#532396'][i],
              bright = ['#ffce8d', '#baffda', '#ffccff'][i]
            path(low, 1, 8, a, 1, 30 - a, 1, 29, 8, 30 - a, 17, a, 17)
            path(bright, 1, 8, a, 1, 30 - a, 1, 29, 8)
            path(tone, 1, 8, 10, 5, 20, 5, 29, 8, 20, 13, 10, 13)
            path(bright, 1, 8, 10, 5, 10, 13)
            path('#ffffff65', 10, 5, 20, 5, 12, 12, 10, 12)
            path(low, 20, 5, 29, 8, 20, 13)
            path(tone, 10, 13, 20, 13, 30 - a, 17)
            path('#ffffff66', 10, 13, 15, 17, a, 17)
            box(a, 1, edge * 2, 1, ivory)
            if (i === 0) oval(15, 9, 3.2, 3.2, low)
            if (i === 1) path(low, 15, 5, 19, 9, 15, 13, 11, 9)
            if (i === 2) path(low, 11, 12, 15, 5, 19, 12)
            glint(a, 3, 2.3)
          }),
        )
      : null
  function shop(g: Trial, t: number, now: number, x: number) {
    for (const side of [32, 328]) {
      glow(side, 108, 46 + 3 * sin(now * 5), '#ff821ba8')
      for (let i = 0; i < 3; i++) glow(side - 10 + i * 10, 111 + sin(now * 4 + i) * 3, 8, '#fff7a66d')
      for (let i = 0; i < 7; i++) glint(side + sin(now + i) * 15, 175 - ((now * 16 + i * 13) % 48), 1.8)
    }
    const { col } = g.read(),
      top = 192 - g.stacks[col].length * 18
    box(x - 14, 28, 28, 182, '#ffd37a22', 3)
    box(x - 13, top + 15, 26, 2, brass)
    g.stacks.forEach((a, i) => a.forEach((k, j) => jewels![k](90 + i * 30, 192 - j * 18)))
    const y = 48 + ((top - 48) * (t % 30)) / 30
    const angle = PI * Math.max(0, 1 - (now - flippedAt) / 0.16)
    g.pair().forEach((k, j) => {
      const sign = j === 0 ? 1 : -1
      const cx = x + sign * sin(angle) * 9,
        cy = y - 9 + sign * cos(angle) * 9
      glow(cx, cy + 9, 20, colors[k] + '60')
      jewels![k](cx - 15, cy)
      glint(cx - 6, cy + 3, 3 + sin(now * 5))
    })
  }
  function well(g: Trial, t: number, now: number, x: number) {
    const phase = (t % 12) / 12
    for (let i = 0; i < 3; i++) {
      const bad = i === g.danger(),
        left = 51 + i * 90,
        y = 207 - 61 * phase
      const tone = bad ? '#ff523d' : '#62efd7'
      for (let j = 0; j < 6; j++) {
        const h = 43 + j * 39 - 39 * phase
        for (const side of [left + 3, left + 71]) box(side, h, 4, 11, '#93c3de48', 2)
      }
      glow(left + 39, y - 6, 60, tone + '55')
      if (bad) {
        box(left, 25, 78, 190, gradient(25, 190, '#ff46261a', '#ff3c2166'))
        path('#ff6f4d', left + 39, 37, left + 49, 55, left + 29, 55)
        text('!', left + 39, 53, 13, ink)
        for (let k = 0; k < 6; k++) {
          const u = left + 13 * k
          path('#af213a', u, y, u + 6.5, y - 19, u + 13, y)
          path('#ff8d51', u, y, u + 6.5, y - 19, u + 7, y)
          path(ivory, u + 3, y - 10, u + 6.5, y - 19, u + 8, y - 14)
        }
      }
      path('#18293e', left, y, left + 78, y, left + 72, y + 12, left + 8, y + 12)
      box(left, y, 78, 8, gradient(y, 8, tone, '#34465b'), 2)
      box(left + 2, y, 74, 1.6, ivory)
      for (let k = 0; k < 4; k++) box(left + 10 + k * 18, y + 4, 5, 2, ink, 1)
    }
    const bounce = sin(phase * PI),
      y = 130 - 18 * bounce
    if (t > 0 && phase < 0.35) {
      const u = phase / 0.35
      for (let i = 0; i < 8; i++)
        glint(x + (i - 3.5) * 9 * u, 144 - sin(u * PI) * 10 + (i % 2) * 4, 3 * (1 - u), '#8ff7e1')
    }
    c.save()
    c.translate(x, y)
    c.rotate((x - (90 + 90 * g.read().lane)) * 0.003)
    glow(0, -8, 28, '#78eccb5e')
    for (const k of [-1, 1]) {
      oval(k * (5 + 3 * bounce), 8, 4, 6, '#1c1528', -k * 0.45)
      oval(k * 11, -1 - 7 * bounce, 4, 5, '#e4a758', k * 0.5)
      box(k * 6 - 2, -54 + phase * 10, 1, 21, '#b4f3fd55')
    }
    path('#198886', -7, -7, -11, 6, 0, 9, 11, 6, 7, -7)
    path('#ff7141', -4, -4, -20, -9, -29, -21 + sin(now * 8) * 5, -18, -16, -3, -12)
    oval(0, -13, 13, 12, gradient(-25, 24, '#9dffdf', '#1b8a92', '#13223c'))
    oval(0, -11, 10, 8, '#11152c')
    for (const k of [-1, 1]) oval(k * 4, -11, 1.5, 2.7, '#fff7b1')
    box(-10, -5, 20, 4, '#ffad4c', 2)
    glint(0, -21, 4)
    c.restore()
  }
  let flippedAt = -1,
    previousY = 112
  let lastTick = -1,
    lastLife = 3,
    oldY = 112,
    oldCol = 2,
    oldLane = 1,
    previousCount = 0
  let y = 112,
    tilt = 0,
    x = 165,
    flash = -2,
    lastDraw = 0
  const shards: { x: number; y: number; at: number; tone: string; angle: number }[] = []
  function paint(g: Trial, running: boolean, ms: number, fraction: number) {
    const s = g.read(),
      now = ms / 1000
    const dt = Math.min(0.1, now - lastDraw)
    lastDraw = now
    if (s.t < lastTick) {
      lastTick = -1
      lastLife = 3
      previousCount = 0
      shards.length = 0
      flash = -2
      oldCol = 2
      oldLane = 1
      oldY = previousY = y = 112
      flippedAt = -1
    }
    if (lastTick !== s.t) {
      if (s.life < lastLife) flash = now
      if (id === 2 && s.t > 0 && s.t % 30 === 0) {
        flippedAt = -1
        const count = g.stacks.reduce((n, a) => n + a.length, 0)
        const cleared = previousCount + 2 - count
        for (let i = 0; i < (cleared ? 24 : 7); i++) {
          const col = cleared >= 6 ? i % 6 : oldCol
          shards.push({
            x: 105 + col * 30,
            y: cleared >= 6 ? 199 : 198 - g.stacks[col].length * 18,
            at: now,
            tone: cleared ? colors[i % 3] : brass,
            angle: i * 2.4,
          })
        }
        previousCount = count
      }
      oldY = previousY
      previousY = s.y
      oldCol = s.col
      oldLane = s.lane
      lastLife = s.life
      lastTick = s.t
    }
    const t = s.t + (running ? fraction : 0)
    const nextY = running ? s.y : 112 + sin(now * 3) * 3
    tilt += (Math.max(-4, Math.min(4, nextY - oldY)) - tilt) * (1 - Math.exp(-dt * 16))
    y = running ? oldY + (nextY - oldY) * fraction : nextY
    const target = id === 2 ? 105 + oldCol * 30 : 90 + oldLane * 90
    x += (target - x) * (1 - Math.exp(-dt * 34))
    background(0, 0)
    c.save()
    c.beginPath()
    c.rect(0, 25, 360, 191)
    c.clip()
    for (let i = 0; i < 27; i++) {
      const px = (i * 137.4 + 360 - ((t * 0.8) % 360)) % 360,
        py = 30 + ((i * 73) % 182) + 5 * sin(now + i)
      if (id === 1 || px < 75 || px > 285) glint(px, py, 1.7 + sin(now * 2 + i), '#ffedbdaa')
    }
    if (id === 1) flight(g, t, now, y, tilt)
    else if (id === 2) shop(g, t, now, x)
    else well(g, t, now, x)
    for (let i = shards.length - 1; i >= 0; i--) {
      const p = shards[i],
        u = (now - p.at) * 2
      if (u > 1) {
        shards.splice(i, 1)
        continue
      }
      glint(
        p.x + cos(p.angle) * 24 * u,
        p.y - (33 + sin(p.angle) * 18) * u + 26 * u * u,
        4 * (1 - u),
        p.tone,
      )
    }
    if (now - flash < 0.28) {
      c.globalAlpha = 0.4 * (1 - (now - flash) / 0.28)
      box(0, 0, 360, 216, '#ff5041')
    }
    c.restore()
    box(0, 0, 360, 25, '#09152bf7')
    const tone = [ivory, '#ffdf8b', '#ffc074', '#81f7e0'][id]
    if (id === 2) for (let j = 0; j < 3; j++) jewels![j](6 + j * 25, 3.5)
    else
      for (let j = 0; j < 3; j++) {
        const u = 18 + j * 19
        c.fillStyle = j < s.life ? '#ff746b' : '#4e3747'
        c.beginPath()
        c.moveTo(u, 20)
        c.bezierCurveTo(u - 16, 9, u - 4, 3, u, 9)
        c.bezierCurveTo(u + 4, 3, u + 16, 9, u, 20)
        c.fill()
        oval(u - 3, 9, 1.6, 1, '#fffb')
      }
    box(90, 10, 180, 5, '#304059', 3)
    if (t > 0) box(90, 10, (180 * t) / ends[id], 5, tone, 3)
    glint(90 + (180 * t) / ends[id], 12.5, 5, tone)
    text(
      id === 3 ? Math.floor(t / 12) + ' / 100' : Math.ceil((ends[id] - t) / 20) + 's',
      348,
      17,
      13,
      tone,
      'right',
    )
    if (!s.life) {
      box(0, 25, 360, 191, '#08112699')
      text(en ? 'Try again' : '挑战失败', 180, 122, 20, ivory)
    }
  }
  return {
    paint,
    flip: (ms: number) => {
      flippedAt = ms / 1000
    },
  }
}
