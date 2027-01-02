import { burstAt } from './bursts'
import type { Mob, Point } from '../ecs'
import { bosses, type Boss, type Zone } from '../bosses'
import { tau, clamp } from '../math'
import { halo, shard, sparks, sweep, type Brush } from './radiance'
const { sin, cos, PI } = Math

// Project the actual rings over slopes. The unfilled hole is a safe spot.
function warning(c: Brush, zone: Zone, screen: (o: Point) => Point, t: number) {
  const contour = (r: number) => {
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48
      const pt = screen({ x: zone.x + cos(a) * r, y: zone.y + sin(a) * r })
      if (!i) c.moveTo(pt.x, pt.y)
      else c.lineTo(pt.x, pt.y)
    }
    c.closePath()
  }
  c.beginPath()
  contour(zone.radius)
  if (zone.inner) contour(zone.inner)
  c.fillStyle = '#e0282f35'
  c.fill('evenodd')
  c.strokeStyle = '#6d1518cc'
  c.lineWidth = 4
  c.stroke()
  c.strokeStyle = t > 0.75 ? '#ffe289' : '#ff7451'
  c.lineWidth = 2
  c.stroke()
  c.beginPath()
  contour(zone.inner + (zone.radius - zone.inner) * t)
  if (zone.inner) contour(zone.inner)
  c.fillStyle = '#ff3c233e'
  c.fill('evenodd')
  c.strokeStyle = '#ffde8a'
  c.lineWidth = 1
  c.stroke()
}
export function bossMagic(
  c: Brush,
  m: Mob,
  type: Boss,
  time: number,
  screen: (p: Point) => Point,
  zoom: number,
  pitch: number,
) {
  const spec = bosses[type],
    color = spec.color,
    b = m.barrage,
    origin = screen(m)
  c.save()
  c.translate(origin.x, origin.y)
  c.scale(zoom, zoom)
  if (type === '黑炎魔') {
    for (let i = 0; i < 21; i++) {
      const u = (time * 1.35 + i / 21) % 1,
        x = sin(i * 2.4 + u) * 52
      halo(c, x, -15 - u * 107, 16 * (1 - u), '#ff390d', 0.7)
      shard(c, x, -20 - u * 107, 3 * (1 - u), 14 * (1 - u), 0.3, '#ff441a', '#ffd548')
    }
  }
  if (m.action && time - m.action.at < 0.37) {
    const u = (time - m.action.at) / 0.37
    c.globalAlpha = 1 - u
    if (spec.reach < 100) {
      c.scale(1, pitch)
      c.rotate(Math.PI / 2 - (m.facing ?? 0))
      sweep(c, 110, u * 2.5 - 1, 1.85, 21, color)
    } else halo(c, 0, -69, 46, color)
  }
  if (!b) {
    c.restore()
    return
  }
  const age = time - b.at
  const wind = clamp(age / spec.windup, 0, 1)
  if (age < spec.windup) {
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10 + age * 4
      const r = 98 - 45 * wind
      shard(c, cos(a) * r, sin(a) * r * pitch - 105 * wind, 4, 17, a + PI / 2, color)
    }
    halo(c, 0, -85, 50 * wind, color, 0.5)
  }
  c.restore()
  for (const [i, z] of b.zones.entries()) {
    const delay = spec.windup + z.delay,
      elapsed = age - delay
    if (elapsed >= 0.7) continue
    const target = screen(z)
    const u = clamp(elapsed / 0.7, 0, 1),
      r = z.radius
    c.save()
    if (elapsed < 0) warning(c, z, screen, age / delay)
    c.translate(target.x, target.y)
    c.scale(zoom, zoom)
    if (elapsed < 0) {
      if (type === '机械皇帝') {
        const h = -elapsed * 570
        c.fillStyle = '#ffdf7c'
        c.fillRect(-17, -1, 34, 2)
        c.fillRect(-1, -13, 2, 26)
        if (h < 490) {
          halo(c, 0, -h - 46, 29, '#ff6020')
          shard(c, 0, -h - 18, 10, 30, PI, '#284977', '#ffcd51')
          for (let j = 1; j < 6; j++) halo(c, 0, -h - 40 - 11 * j, 16 - j * 2, '#ff9426')
        }
      }
      if (type === '九头魔龙' && elapsed > -0.52) {
        const v = -elapsed / 0.52
        const x = ((origin.x - target.x) / zoom + (i - 4) * 24) * v
        const y = ((origin.y - target.y) / zoom - 110) * v - 90 * sin(v * PI)
        halo(c, x, y, 34, color)
        shard(c, x, y, 9, 24, PI + v, color)
      }
      c.restore()
      continue
    }
    c.globalAlpha = 1 - u
    if (!z.inner)
      burstAt(
        c,
        type === '机械皇帝' ? 'arc' : type === '牛头人' || type === '神木精' ? 'dust' : 'fire',
        u,
        r,
      )
    const wave = sin(PI * Math.sqrt(u))
    if (type === '黑炎魔') {
      for (let j = 0; j < 52; j++) {
        const a = j * 2.4,
          d = z.inner + ((r - z.inner) * (j % 5)) / 4
        const x = cos(a + u * 0.42) * d,
          y = sin(a + u * 0.42) * pitch * d
        shard(c, x, y, 19, 136 * wave, 0.37 * sin(j), '#250d27', '#ae1333')
        shard(c, x, y, 12, 92 * wave, 0.37 * sin(j), '#ff4536', '#ffbd28')
        halo(c, x, y - 44 * wave, 36, '#ff4222', 0.75)
      }
    } else {
      sparks(c, r * 1.42, u, color, pitch)
      halo(c, 0, -4, r, color, 0.65)
      for (let j = 0; j < 8; j++) {
        const x = cos(j * 2.4) * r * 0.62,
          y = sin(j * 2.4) * r * 0.62 * pitch,
          h = (75 + 44 * cos(j * 5)) * wave
        if (type === '神木精') {
          c.strokeStyle = '#793f26'
          c.lineWidth = 12
          c.beginPath()
          c.moveTo(x, y)
          c.quadraticCurveTo(x * 1.7, y - h * 0.7, x * 0.68, y - h)
          c.stroke()
          shard(c, x * 0.68, y - h, 11, 32, cos(j) * 1.1, '#51b936', color)
        } else if (type === '机械皇帝') {
          halo(c, x * u, y - h * 0.65, 46, '#ff6420')
          halo(c, x * u, y - h * 0.31, 25, color)
        } else {
          const rock = type === '牛头人'
          shard(c, x, y, 13 * wave, h, cos(j) * 0.37, rock ? '#69322a' : '#166fe0', color)
        }
      }
    }
    c.scale(1, pitch)
    for (let j = 0; j < 3; j++)
      sweep(c, z.inner + (r - z.inner) * Math.sqrt(u), (j * tau) / 3 + u * 3, 2, 12, color)
    c.restore()
  }
}
