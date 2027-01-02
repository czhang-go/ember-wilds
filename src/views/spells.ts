import { burstAt } from './bursts'
import type { SkillAim } from '../skillStick'
import { halo, seal, shard, sparks, sweep } from './radiance'
import { hookFlight, reelProgress, heroes, skills, skillStats } from '../heroes'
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
  gesture?: SkillAim,
) {
  const { p, mobs, time, helpers } = state
  c.save()
  const transform = c.getTransform()
  const margin = 600 * zoom
  function at(point: Point, fn: () => void) {
    const v = screen(point)
    if (
      v.x < -margin ||
      v.y < -margin ||
      v.x * transform.a > c.canvas.width + margin * transform.a ||
      v.y * transform.d > c.canvas.height + margin * transform.d
    )
      return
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
    const { color } = skills[kind]
    const r = f.radius
    const ratio = age / f.duration
    const center = kind === 'wheel' ? along(f.from, f, Math.min(1, age / 0.35)) : f
    if (kind === 'hook') {
      const a = screen(f.from),
        b = screen(along(f.from, f, age < hookFlight ? age / hookFlight : 1 - reelProgress(age)))
      c.save()
      c.strokeStyle = color
      c.lineWidth = 4
      c.setLineDash([6, 2])
      c.beginPath()
      c.moveTo(a.x, a.y - 15)
      c.lineTo(b.x, b.y - 15)
      c.stroke()
      orb(b.x, b.y - 15, 14, color)
      c.restore()
      continue
    }
    if (kind === 'blink') {
      for (const pt of [f.from, f])
        at(pt, () => {
          c.globalAlpha = 1 - ratio
          burstAt(c, 'arc', ratio, 68)
          seal(c, 20 + ratio * 38, pitch, age * 6, color, 6)
        })
      continue
    }
    at(center, () => {
      c.globalAlpha = Math.min(1, (1 - ratio) * 7)
      const wave = Math.sin(Math.PI * ratio)
      const pulse = age % (kind === 'wheel' ? 0.3 : kind === 'spin' ? 0.4 : 0.5)
      const { sin, cos, PI } = Math
      if (kind === 'ice' || kind === 'heal' || kind === 'roots' || kind === 'rain') {
        c.save()
        c.globalAlpha *= 0.52 + 0.26 * cos((pulse * tau) / 0.5)
        seal(c, r, pitch, age * (kind === 'ice' ? 0.62 : -0.4), color, kind === 'ice' ? 6 : 10)
        c.scale(1, pitch)
        halo(c, 0, 0, r, color, 0.19)
        for (let i = 0; i < 3; i++)
          sweep(c, r * (0.76 + pulse * 0.4), age * 3 + (i * tau) / 3, 1.8, 7, color + '80')
        c.restore()
      }
      if (kind === 'ice') {
        burstAt(c, 'ice', (age % 0.8) / 0.8, r)
        for (let i = 0; i < 12; i++) {
          const a = i * 2.4,
            h = Math.max(0, sin(age * 4 - i)) * Math.min(1, age * 4)
          const x = cos(a) * r * 0.85,
            y = sin(a) * r * pitch * 0.85
          shard(c, x, y, 9 * h, 56 * h, -0.38 * cos(a), '#1384d0', '#beffff')
          halo(c, x, y - 24 * h, 19 * h, color, 0.7)
        }
      }
      const burst = kind === 'fire' || kind === 'quake' || kind === 'frog' || kind === 'volley'
      if (burst) {
        burstAt(c, kind === 'fire' ? 'fire' : kind === 'quake' ? 'dust' : 'arc', ratio, r)
        c.globalAlpha *= 1 - ratio
        ring(r * Math.sqrt(ratio), color, color + '56', age)
        if (kind === 'quake') {
          for (let i = 0; i < 12; i++) {
            const a = (i * tau) / 12
            c.save()
            c.scale(1, pitch)
            c.rotate(a)
            c.beginPath()
            for (let j = 0; j < 7; j++)
              c.lineTo((r * Math.sqrt(ratio) * (j + 1)) / 7, sin(j * 4 + i) * 8)
            c.lineWidth = 8
            c.strokeStyle = '#7d3522'
            c.stroke()
            c.lineWidth = 3
            c.strokeStyle = '#ffed99'
            c.stroke()
            c.restore()
            shard(
              c,
              cos(a) * r * 0.83,
              sin(a) * r * 0.83 * pitch,
              12 * wave,
              48 * wave,
              -cos(a) * 0.45,
              '#854937',
              '#ffc365',
            )
          }
        } else if (kind === 'fire') {
          for (let i = 0; i < 9; i++) {
            const a = i * 2.4
            halo(
              c,
              cos(a) * r * ratio,
              sin(a) * r * ratio * pitch - wave * (15 + i * 5),
              r * 0.56,
              '#ff5317',
              0.85,
            )
          }
        } else {
          seal(c, r * Math.sqrt(ratio), pitch, age * 3, color, kind === 'frog' ? 5 : 10)
          if (kind === 'frog')
            for (let i = 0; i < 9; i++) {
              const a = i * 2.4 + age * 6
              c.strokeStyle = '#eaffcb'
              c.beginPath()
              c.arc(cos(a) * r * 0.68, sin(a) * r * pitch - 95 * ratio, 5 + i * 0.8, 0, tau)
              c.stroke()
            }
        }
        sparks(c, r, ratio, color, pitch)
        halo(c, 0, -20, 70 * wave, color, 0.8)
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
        if (kind === 'wheel') burstAt(c, 'arc', (age - 0.35) / 0.45, r * 1.24)
        else burstAt(c, 'dust', age / 0.58, r)
        c.translate(0, -24)
        c.scale(1, pitch)
        c.rotate(age * 12)
        for (let i = 0; i < 3; i++) {
          sweep(c, r, (i * tau) / 3, 1.95, 14 + 9 * sin((PI * pulse) / 0.4), color + 'da')
          sweep(c, r * 0.84, (i * tau) / 3 + 0.25, 1.6, 6, '#fffab0ab')
        }
        sparks(c, r, pulse / 0.35, color, 1, 9)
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
          for (let i = 0; i < 9; i++) {
            const a = (i * tau) / 9 + age * 1.7,
              x = cos(a) * 50,
              y = sin(a) * pitch * 48
            c.save()
            c.translate(x, y)
            c.scale(0.28 + 0.72 * Math.abs(sin(a)), 1)
            c.beginPath()
            for (let j = 0; j < 6; j++) c.lineTo(18 * sin((j * PI) / 3), 20 * cos((j * PI) / 3))
            c.closePath()
            c.strokeStyle = color
            c.fillStyle = '#49baff33'
            c.fill()
            c.stroke()
            c.restore()
          }
        } else {
          c.save()
          c.scale(1, pitch)
          for (let j = 0; j < 4; j++) {
            c.translate(0, -8)
            sweep(c, 48 - j * 4, age * 10 + j * 2, 3.5, 7, color + 'ad')
          }
          c.restore()
        }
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
          if (rain) {
            shard(c, dx, dy, 4, 12, -2.73, '#ffc24b')
            halo(c, dx, dy, 11, color, 0.6)
          } else if (i % 4 === 0) {
            shard(c, dx, dy, 3, 13, age * 3 + i, color)
            shard(c, dx, dy, 2, 10, age * 3 + i + PI / 2, color)
          } else c.fillRect(dx - 2, dy - 2, 4, 4)
          if (u < 0.08) orb(x, y, 12, color)
        } else if (roots) {
          const tip = x + sin(age * 5 + i) * 8
          for (const side of [-1, 1])
            shard(c, tip + side * 6, y - 40, 6, 19, side * 1.1, '#519b36', color)
          c.strokeStyle = '#89be46'
          c.lineWidth = 5
          c.beginPath()
          c.moveTo(x, y)
          c.quadraticCurveTo(x - 20, y - 30, x + Math.sin(age * 5 + i) * 8, y - 45)
          c.stroke()
          orb(x + Math.sin(age * 5 + i) * 8, y - 45, 8, color)
        } else {
          if (i % 2 === 0) {
            const a = i * 2.4 + age
            shard(
              c,
              cos(a) * r * 0.72,
              sin(a) * r * 0.72 * pitch - u * 90,
              5,
              16,
              cos(a) * 1.8,
              '#36e5a5',
              '#fff4a2',
            )
          }
          c.fillStyle = '#bcffce'
          c.fillRect(x - 2, y - u * 70 - 8, 4, 16)
          c.fillRect(x - 8, y - u * 70 - 2, 16, 4)
          orb(x, y - u * 70, 9, color)
        }
      }
    })
  }
  // Anchor the launch flash to the cast position even while the mage runs.
  const leading = p.fireballs[0]
  if (leading && leading.travel < 130) {
    const { x, y, travel, angle } = leading
    at({ x: x - Math.cos(angle) * travel, y: y - Math.sin(angle) * travel }, () => {
      burstAt(c, 'fire', travel / 130, 82, 0, -20)
    })
  }
  for (const b of p.fireballs)
    at(b, () => {
      c.save()
      c.translate(0, -20)
      c.rotate(Math.atan2(pitch * Math.sin(b.angle), Math.cos(b.angle)))
      for (let i = 0; i < 7; i++) {
        const t = (time * 3 + i / 7) % 1
        shard(
          c,
          -t * 62,
          Math.sin(time * 21 + i) * 12 * t,
          5 * (1 - t),
          23 * (1 - t),
          -Math.PI / 2,
          '#ff4822',
          '#fff39a',
        )
      }
      halo(c, 0, 0, 32, '#ff4822')
      c.restore()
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
  const slot = gesture?.slot ?? p.targeting
  if (slot !== null) {
    const { range, radius, color } = skillStats(heroes[p.hero].skills[slot], p)
    const valid = !gesture?.cancel && dist(p, aim) <= range && inBounds(aim.x, aim.y)
    if (range)
      at(p, () => {
        c.setLineDash([10, 7])
        ring(range, color + 'c9', color + '0d')
      })
    if (gesture && range) {
      const a = screen(p),
        b = screen(aim)
      c.strokeStyle = valid ? color : '#ff7b60'
      c.lineWidth = 2
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(b.x, b.y)
      c.stroke()
    }
    at(aim, () => {
      const tint = valid ? color : '#ff7b60'
      ring(radius, tint, tint + '40', time * 0.6)
      orb(0, 0, 10, tint)
    })
  }
  c.restore()
}
