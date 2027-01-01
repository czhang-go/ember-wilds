import { heroes, skills } from '../heroes'
import type { Point } from '../ecs'
import { clamp, dist, tau, along } from '../math'
import { inBounds } from '../terrain'
import type { Snapshot } from '../simulation'

export function magic(
  c: CanvasRenderingContext2D,
  state: Snapshot,
  screen: (p: Point) => Point,
  zoom: number,
  pitch: number,
  aim: Point,
) {
  const { p, mobs, time, helpers } = state
  c.save()
  function at(point: Point, fn: () => void) {
    const v = screen(point)
    c.save()
    c.translate(v.x, v.y)
    c.scale(zoom, zoom)
    fn()
    c.restore()
  }
  function ring(r: number, color: string, fill: string, angle = 0) {
    c.beginPath()
    c.ellipse(0, 0, r, r * pitch, 0, 0, tau)
    c.fillStyle = fill
    c.fill()
    c.lineWidth = 1.7 / zoom
    c.strokeStyle = color
    c.stroke()
    if (angle) {
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8 + angle
        c.beginPath()
        c.ellipse(0, 0, r * 0.92, r * 0.92 * pitch, 0, a, a + 0.48)
        c.stroke()
      }
    }
  }
  function orb(x: number, y: number, r: number, color: string) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, '#fffbe3')
    gradient.addColorStop(0.32, color)
    gradient.addColorStop(1, color + '00')
    c.fillStyle = gradient
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (const f of p.fields) {
    const { kind, age } = f
    const { color, radius } = skills[kind]
    const r = kind === 'fire' ? 54 : radius
    const ratio = age / f.duration
    const center = kind === 'wheel' ? along(f.from, f, Math.min(1, age / 0.35)) : f
    at(center, () => {
      c.globalAlpha = Math.min(1, (1 - ratio) * 7)
      const burst = kind === 'fire' || kind === 'quake' || kind === 'frog' || kind === 'volley'
      if (burst) {
        c.globalAlpha *= 1 - ratio
        ring(r * Math.sqrt(ratio), color, color + '56', age)
        for (let i = 0; i < 14; i++) {
          const a = (i * tau) / 14
          orb(
            Math.cos(a) * r * ratio,
            Math.sin(a) * r * ratio * pitch - 40 * Math.sin(ratio * Math.PI),
            14,
            color,
          )
        }
        return
      }
      if (kind === 'wheel' || kind === 'spin') {
        c.translate(0, -24)
        c.scale(1, pitch)
        c.rotate(age * 12)
        for (let i = 0; i < 6; i++) {
          c.rotate(tau / 6)
          c.fillStyle = i % 2 ? color : '#fff3c0'
          c.beginPath()
          c.moveTo(0.57 * r, 0)
          c.quadraticCurveTo(r, 0, 0.75 * r, 0.6 * r)
          c.quadraticCurveTo(0.8 * r, 0.3 * r, 0.36 * r, 0.3 * r)
          c.fill()
        }
        c.lineWidth = 7
        c.strokeStyle = color
        c.beginPath()
        c.arc(0, 0, r * 0.47, 0, tau)
        c.stroke()
        if (kind === 'wheel') orb(0, 0, 34, color)
        return
      }
      if (kind === 'haste' || kind === 'ward') {
        c.translate(0, -29)
        if (kind === 'ward') {
          c.fillStyle = '#77ddfa28'
          c.strokeStyle = color
          c.lineWidth = 2.5
          c.beginPath()
          c.arc(0, 0, 53, 0, tau)
          c.fill()
          c.stroke()
        }
        for (let i = 0; i < 5; i++) {
          const a = (i * tau) / 5 + age * 4
          orb(42 * Math.cos(a), pitch * 42 * Math.sin(a) - Math.cos(a * 3) * 8, 10, color)
        }
        return
      }
      ring(r, color, color + '28', age * 0.7)
      const snow = kind === 'ice',
        rain = kind === 'rain',
        roots = kind === 'roots'
      for (let i = 0; i < (snow ? 80 : rain ? 30 : 16); i++) {
        const a = i * 2.4 + (snow ? age * 0.8 : 0)
        const d = r * Math.sqrt((i * 0.618 + 0.025) % 1) * 0.95
        const x = Math.cos(a) * d,
          y = Math.sin(a) * d * pitch
        const u = (age * (rain ? 2 : 1.3) + i * 0.372) % 1
        if (snow || rain) {
          const dx = x + u * (rain ? 54 : 24),
            dy = y - u * 128
          c.strokeStyle = rain ? '#ffd781' : '#c1f9ff'
          c.lineWidth = rain ? 3 : 2
          c.beginPath()
          c.moveTo(dx, dy)
          c.lineTo(dx + (rain ? 11 : 2), dy - (rain ? 25 : 7))
          c.stroke()
          c.fillStyle = 'white'
          c.fillRect(dx - 2, dy - 2, 4, 4)
          if (u < 0.08) orb(x, y, 12, color)
        } else if (roots) {
          c.strokeStyle = '#89be46'
          c.lineWidth = 5
          c.beginPath()
          c.moveTo(x, y)
          c.quadraticCurveTo(x - 20, y - 30, x + Math.sin(age * 5 + i) * 8, y - 45)
          c.stroke()
          orb(x + Math.sin(age * 5 + i) * 8, y - 45, 8, color)
        } else {
          c.fillStyle = '#bcffce'
          c.fillRect(x - 2, y - u * 70 - 8, 4, 16)
          c.fillRect(x - 8, y - u * 70 - 2, 16, 4)
          orb(x, y - u * 70, 9, color)
        }
      }
    })
  }
  for (const b of p.fireballs)
    at(b, () => {
      for (let j = 4; j >= 0; j--)
        orb(
          -j * 8 * Math.cos(b.angle),
          -20 - j * 8 * pitch * Math.sin(b.angle),
          22 - j * 3,
          j ? '#ff5723' : '#ffba31',
        )
    })
  for (const m of mobs) {
    if ((m.stunUntil ?? 0) > time || (m.frogUntil ?? 0) > time)
      at(m, () => {
        const frog = (m.frogUntil ?? 0) > time
        c.translate(0, frog ? -41 : -72)
        for (let i = 0; i < 3; i++) {
          const a = time * 5 + (i * tau) / 3
          orb(Math.cos(a) * 21, Math.sin(a) * 6, 8, frog ? '#abff61' : '#ffdc42')
        }
      })
  }
  for (const h of helpers) {
    if (h.hp === h.max) continue
    at(h, () => {
      c.fillStyle = '#152a2f'
      c.fillRect(-26, -65, 52, 7)
      c.fillStyle = h.reviveAt ? '#f5c177' : '#99febd'
      c.fillRect(
        -25,
        -64,
        50 * (h.reviveAt ? clamp(1 - (h.reviveAt - time) / 12, 0, 1) : h.hp / h.max),
        5,
      )
      if (h.reviveAt) {
        c.fillStyle = '#fff'
        c.font = 'bold 18px system-ui'
        c.fillText('+' + Math.ceil(h.reviveAt - time), 0, -72)
      }
    })
  }
  if (p.targeting !== null) {
    const { range, radius, color } = skills[heroes[p.hero].skills[p.targeting]]
    const valid = dist(p, aim) <= range && inBounds(aim.x, aim.y)
    at(p, () => {
      c.setLineDash([10, 7])
      ring(range, color + 'c9', color + '0d')
    })
    at(aim, () => {
      const tint = valid ? color : '#ff7b60'
      ring(radius, tint, tint + '40', time * 0.6)
      orb(0, 0, 10, tint)
    })
  }
  c.restore()
}
