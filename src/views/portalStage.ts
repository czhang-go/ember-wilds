import { cols, rows } from '../crystals'
import { spacing } from '../deepWell'
import { branch, ends, type trial } from '../portals'
import { randomStream, tau } from '../math'
import { en } from '../i18n'

type Trial = ReturnType<typeof trial>
type Paint = string | CanvasGradient
const { sin } = Math
const brass = '#efbc71',
  ivory = '#fff6d6',
  ink = '#0a1529'
const colors = ['#ff7759', '#38e9d2', '#cc88ff', '#ffcd55', '#85b4ff', '#bdff73', '#ff8cc9', '#8f91fc']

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
      box(113, 25, 134, 190, gradient(25, 190, '#c98842', '#fbe8ac', '#754535'), 4)
      box(115, 27, 130, 186, ink, 3)
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) box(117 + i * 14, 29 + j * 14, 13, 13, '#243047', 2)
      for (const x of [79, 281]) {
        box(x - 29, 34, 58, 72, brass, 6)
        box(x - 28, 35, 56, 70, '#221830', 5)
        text(x === 79 ? (en ? 'Rows' : '消行') : en ? 'Next' : '下一个', x, 51, 12, brass)
      }
      for (const side of [32, 328]) glow(side, 108, 46, '#ff821ba8')
    } else {
      box(32, 25, 296, 191, '#06102688')
      c.save()
      c.translate(30, 36)
      c.scale(1, -1)
      spikes(30)
      c.restore()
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
  const gems =
    id === 2
      ? colors.map((tone) =>
          bake(14, 14, () => {
            box(0.3, 0.3, 13.4, 13.4, ink, 3)
            box(0.7, 0.6, 12.6, 12.6, tone, 2.6)
            path('#ffffff9f', 1, 1, 13, 1, 10, 4, 4, 4, 1, 12)
            path('#230e4677', 1, 13, 4, 10, 10, 10, 13, 1, 13, 13)
            path('#ffffff55', 4, 4, 10, 4, 4, 10)
            glint(3, 2.5, 1.7)
          }),
        )
      : null
  const board = id === 2 ? document.createElement('canvas') : null
  if (board) {
    board.width = 126 * scale
    board.height = 182 * scale
  }
  let cached: Trial | undefined,
    locks = -1,
    clearedAt = -1,
    lastRow = 0,
    stepAt = -1
  function shop(g: Trial, now: number) {
    const s = g.shop!
    if (cached !== g || locks !== s.locks) {
      // Rebuild the settled pile only when a piece locks, not once per display frame.
      c = board!.getContext('2d')!
      c.setTransform(scale, 0, 0, scale, 0, 0)
      c.clearRect(0, 0, 126, 182)
      s.board.forEach((v, i) => {
        if (v) gems![v - 1]((i % cols) * 14, Math.floor(i / cols) * 14)
      })
      c = out
      cached = g
      locks = s.locks
      clearedAt = now
      lastRow = 0
      stepAt = -1
    }
    if (s.y !== lastRow) {
      stepAt = s.y === lastRow + 1 ? now : -1
      lastRow = s.y
    }
    const offset = Math.max(0, 1 - (now - stepAt) / 0.1) * 10
    c.drawImage(board!, 117, 29, 126, 182)
    for (const [dx, dy] of s.piece.cells) {
      const x = 117 + (s.x + dx) * 14
      if (s.y !== s.landing) {
        box(x + 0.8, 30 + (s.landing + dy) * 14, 12, 12, '#ffd68099', 3)
        box(x + 2.3, 31.5 + (s.landing + dy) * 14, 9, 9, '#312641', 2)
      }
      if (!s.over) gems![s.kind](x, 29 + (s.y + dy) * 14 - offset)
    }
    const next = s.preview
    for (const [x, y] of next.cells)
      gems![s.next](281 + (x - next.w / 2) * 14, 77 + (y - next.h / 2) * 14)
    text(String(s.lines), 79, 88, 20, ivory)
    const age = (now - clearedAt) / 0.36
    if (age < 1)
      for (const row of s.cleared) {
        c.globalAlpha = 1 - age
        box(117, 29 + row * 14, 126, 14, ivory)
        for (let j = 0; j < cols; j++)
          glint(124 + j * 14, 36 + row * 14 - 24 * age * sin(j + 1), 4, brass)
        c.globalAlpha = 1
      }
    for (const side of [32, 328])
      for (let i = 0; i < 5; i++) glint(side + sin(now + i) * 13, 175 - ((now * 16 + i * 13) % 48), 2)
  }
  function spikes(count: number) {
    for (let j = 0; j < count; j++) {
      const x = j * 10
      path('#a7294c', x, 10, x + 5, 0, x + 10, 10)
      path('#ff9456', x, 10, x + 5, 0, x + 5, 10)
      path(ivory, x + 3, 5, x + 5, 0, x + 6, 4)
    }
  }
  const slabs =
    id === 3
      ? [76, 96, 96, 58].map((w, i) =>
          bake(w, 21, () => {
            const tone = ['#5ee3d9', '#ffbe54', '#ffdf74', '#ff5549'][i]
            if (i === 3) spikes(6)
            path('#0b1a32', 0, 10, w, 10, w - 6, 21, 6, 21)
            box(0, 10, w, 8, gradient(10, 8, tone, '#243c56'), 2)
            box(2, 10, w - 4, 1.4, ivory)
            for (let k = 6; k < w - 4; k += 12) box(k, 14, 4, 2, ink, 1)
          }),
        )
      : null

  function well(g: Trial, now: number, f: number) {
    const s = g.well!
    const { prevX, prevScroll, prevFeet, walk, walkDir } = s
    const scroll = prevScroll + (s.scroll - prevScroll) * f
    const x = prevX + (s.x - prevX) * f,
      y = prevFeet + (s.y - prevFeet) * f - scroll
    for (let i = Math.max(0, Math.floor((scroll + 25) / spacing)); i <= 100; i++) {
      const l = s.ledges[i],
        top = l.y - scroll
      if (top > 226) break
      slabs![i === 100 ? 2 : l.gold ? 1 : 0](l.x - l.half, top - 10)
      if (l.spikes) slabs![3](l.spikes - 29, top - 10)
      if (l.gold) {
        glint(l.x + 29, top - 9, 4 + sin(now * 5), brass)
        text('+♥', l.x - 27, top - 4, 11, '#ff9890')
      }
      box(l.x - 10, top + 1, 20, 11, ink, 3)
      text(String(i), l.x, top + 10, 10, ivory)
    }
    const bounce = s.grounded ? Math.abs(sin(walk)) * 0.48 : 0.9
    c.save()
    c.translate(x, y - 10)
    c.scale(walkDir * 0.68, 0.68)
    if (s.grace && s.grace % 4 < 2) c.globalAlpha = 0.55
    c.rotate(s.grounded ? 0 : 0.1)
    for (const k of [-1, 1]) {
      oval(k * (5 + 4 * bounce), 8 + sin(walk) * k * 2, 4, 6, '#1c1528', -k * 0.45)
      oval(k * 11, -1 - 7 * bounce, 4, 5, '#e4a758', k * 0.5)
      if (!s.grounded) box(k * 6 - 2, -44, 1, 14, '#b4f3fd55')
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
  let lastTick = -1,
    lastLife = 3,
    previousY = 112,
    oldY = 112,
    tilt = 0,
    flash = -2,
    lastDraw = 0
  function paint(g: Trial, running: boolean, ms: number, fraction: number) {
    const s = g.read(),
      now = ms / 1000
    const dt = Math.min(0.1, now - lastDraw)
    lastDraw = now
    if (s.t < lastTick) {
      lastTick = -1
      lastLife = 3
      flash = -2
      oldY = previousY = 112
    }
    if (lastTick !== s.t) {
      if (s.life < lastLife) flash = now
      oldY = previousY
      previousY = s.y
      lastLife = s.life
      lastTick = s.t
    }
    const t = s.t + (running ? fraction : 0)
    background(0, 0)
    c.save()
    c.beginPath()
    c.rect(0, 25, 360, 191)
    c.clip()
    if (id === 1) {
      const nextY = running ? s.y : 112 + sin(now * 3) * 3
      tilt += (Math.max(-4, Math.min(4, nextY - oldY)) - tilt) * (1 - Math.exp(-dt * 16))
      const y = running ? oldY + (nextY - oldY) * fraction : nextY
      for (let i = 0; i < 27; i++) {
        const px = (i * 137.4 + 360 - ((t * 0.8) % 360)) % 360,
          py = 30 + ((i * 73) % 182) + 5 * sin(now + i)
        glint(px, py, 1.7 + sin(now * 2 + i), '#ffedbdaa')
      }
      flight(g, t, now, y, tilt)
    } else if (id === 2) shop(g, now)
    else well(g, now, running ? fraction : 1)
    if (now - flash < 0.28) {
      c.globalAlpha = 0.4 * (1 - (now - flash) / 0.28)
      box(0, 0, 360, 216, '#ff5041')
    }
    c.restore()
    box(0, 0, 360, 25, '#09152bf7')
    const tone = [ivory, '#ffdf8b', '#ffc074', '#81f7e0'][id]
    if (id === 2) text(en ? 'Forge' : '晶石工坊', 42, 17, 12, tone)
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
    const progress = g.well ? g.well.level / 100 : t / ends[id]
    if (progress > 0) box(90, 10, 180 * progress, 5, tone, 3)
    glint(90 + 180 * progress, 12.5, 5, tone)
    text(
      id === 3 ? g.well!.level + ' / 100' : Math.ceil((ends[id] - t) / 20) + 's',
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
  return { paint }
}
