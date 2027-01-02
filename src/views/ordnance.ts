import { burstAt } from './bursts'
import type { MachineEffect, Point } from '../ecs'
import { clamp, tau } from '../math'
import { halo, shard, sparks, sweep, type Brush } from './radiance'
const { sin, cos, PI } = Math

// Retain the launch point when the pilot turns, moves, or transforms during the burst.
export function ordnance(
  c: Brush,
  f: MachineEffect,
  screen: (p: Point) => Point,
  zoom: number,
  pitch: number,
) {
  const a = screen(f)
  c.save()
  c.translate(a.x, a.y)
  c.scale(zoom, zoom)
  if (f.kind !== 'salvo') {
    const land = f.kind === 'land',
      wood = f.kind === 'wood',
      t = 1 - f.life / (land ? 0.55 : 0.8)
    const color = land ? '#efc785' : wood ? '#ac7131' : '#93adc3'
    c.globalAlpha = 1 - t * t
    if (land) {
      burstAt(c, 'dust', t, 115)
      c.strokeStyle = '#ffe9bb'
      c.lineWidth = 6 * (1 - t)
      c.beginPath()
      c.ellipse(0, 0, 110 * Math.sqrt(t), 110 * pitch * Math.sqrt(t), 0, 0, tau)
      c.stroke()
    } else if (wood) {
      c.save()
      c.rotate(Math.min(1, t * 2) ** 2 * 1.45)
      c.fillStyle = '#6d4529'
      c.fillRect(-6, -95, 12, 95)
      for (let j = 0; j < 5; j++) {
        c.fillStyle = j % 2 ? '#43683f' : '#74a53d'
        c.beginPath()
        c.ellipse(15 * sin(j * 4), -85 + 14 * cos(j * 4), 26 * (1 - t), 33 * (1 - t), 0, 0, tau)
        c.fill()
      }
      c.restore()
    }
    for (let j = 0; j < 19; j++) {
      const r = (land ? 102 : 87) * (0.5 + (0.5 * (j % 7)) / 6) * Math.sqrt(t),
        x = cos(j * 2.4) * r,
        y = sin(j * 2.4) * r * pitch
      c.fillStyle = color + '52'
      c.beginPath()
      c.arc(x, y - 22 * t, 6 + t * 16, 0, tau)
      c.fill()
      shard(
        c,
        x,
        y - sin(PI * t) * (land ? 21 : 50 + (j % 6) * 14),
        wood ? 4 : 7,
        wood ? 18 : 11,
        j + t * 7,
        color,
        wood ? (j % 3 ? '#ffc478' : '#86cc42') : '#eae4d8',
      )
    }
    c.restore()
    return
  }
  const b = screen(f.end),
    age = 0.58 - f.life,
    dx = (b.x - a.x) / zoom,
    dy = (b.y - a.y) / zoom
  const mode = f.mode,
    heavy = mode === 1,
    pulse = mode === 3,
    sky = mode === 4
  const color = ['#ff8e33', '#ff641e', '#5ffcff', '#3edbff', '#bc80ff'][mode]
  if (mode === 2 && !f.vehicle) {
    const t = clamp(age / 0.32, 0, 1)
    c.globalAlpha = 1 - t * t
    burstAt(c, 'arc', t, 74, cos(f.angle) * 92, sin(f.angle) * pitch * 92 - 24)
    c.translate(0, -34)
    c.scale(1, pitch)
    c.rotate(f.angle)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(1, side)
      c.translate(0, side * (t - 0.5) * 55)
      sweep(c, 92 + 45 * t, -1.24 + 2.48 * Math.sqrt(t), 2.48 * Math.sqrt(t), 24, '#25eefece')
      sweep(c, 73 + 48 * t, -1.24 + 2.48 * Math.sqrt(t), 2.12 * Math.sqrt(t), 7, '#fffcec')
      c.restore()
    }
    c.translate(94, 0)
    halo(c, 0, 0, 65, color, 0.75)
    sparks(c, 75, t, color, 1)
    c.restore()
    return
  }
  const flight = heavy ? 0.17 : sky ? 0.115 : 0.13
  const z = (f.altitude + (f.vehicle ? 36 : [43, 98, 28, 66, 66][mode])) * Math.sqrt(1 - pitch * pitch)
  const side = f.vehicle ? 12 : 31,
    forward = heavy ? 68 : 44
  for (const k of mode ? [-1, 1] : [0]) {
    const x0 = cos(f.angle) * forward - k * side * sin(f.angle)
    const y0 = (sin(f.angle) * forward + k * side * cos(f.angle)) * pitch - z
    const u = clamp(age / flight, 0, 1)
    const blast = 1 - u
    if (blast > 0) {
      halo(c, x0, y0, 54 * blast, color)
      sparks(c, 48, u, color, 1, 8)
    }
    if (age > flight + 0.055) continue
    // Paired shells arc above the ground. Sky rockets fan out and home back in.
    for (let i = 10; i >= 0; i--) {
      const s = clamp((age - i * 0.005) / flight, 0, 1)
      const arc = sin(s * PI),
        spread = (sky ? 92 : pulse ? 32 : 12) * arc * k
      const x = x0 + (dx - x0) * s - sin(f.angle) * spread
      const y =
        y0 + (dy - 16 - y0) * s + pitch * cos(f.angle) * spread - (heavy ? 69 : sky ? 42 : 14) * arc
      const radius = (heavy ? 24 : 18) * (1 - i / 13)
      halo(c, x, y, radius, color, i === 0 ? 0.98 : 0.32)
      if (i === 0) shard(c, x, y, 7, 20, Math.atan2(dy - y0, dx - x0) + PI / 2, color)
      if (pulse && i % 3 === 0) {
        c.beginPath()
        c.ellipse(x, y, radius, radius * 0.65, Math.atan2(dy - y0, dx - x0) + PI / 2, 0, tau)
        c.strokeStyle = '#b4fdfa'
        c.lineWidth = 2
        c.stroke()
      }
    }
  }
  const t = clamp((age - flight) / (0.58 - flight), 0, 1)
  if (t > 0) {
    c.translate(dx, dy - 8)
    const r = heavy ? 148 : mode === 0 ? 75 : 60
    c.globalAlpha = 1 - t * t
    burstAt(c, pulse || sky ? 'arc' : 'fire', t, r * 1.23, 0, -12)
    halo(c, 0, -12, r * (1 - t), color, 0.55)
    sparks(c, r, t, color, pitch, heavy ? 28 : 14)
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4
      halo(
        c,
        cos(a) * r * t * 0.56,
        sin(a) * r * t * 0.42 - Math.sin(PI * t) * i * r * 0.073,
        r * 0.37 * (1 - t),
        color,
        0.67,
      )
    }
    c.scale(1, pitch)
    for (let j = 0; j < 3; j++)
      sweep(c, r * Math.sqrt(t), t * 2 + (j * tau) / 3, 2.06, 12 * (1 - t), color)
  }
  c.restore()
}
