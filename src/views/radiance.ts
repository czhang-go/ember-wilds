// Local coordinates in world units. Fade multiplies the enclosing effect's opacity.
import { tau } from '../math'
const { sin, cos, PI } = Math
export type Brush = CanvasRenderingContext2D

export function halo(c: Brush, x: number, y: number, r: number, color: string, strength = 1) {
  if (r <= 0 || strength <= 0) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, '#fffde2')
  g.addColorStop(0.22, color)
  g.addColorStop(1, color + '00')
  c.save()
  c.globalAlpha *= strength
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.restore()
}
export function shard(
  c: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  color: string,
  light = '#ffffec',
) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(0, -h)
  c.lineTo(-w, 0)
  c.lineTo(0, h * 0.42)
  c.lineTo(w, 0)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.fillStyle = light
  c.beginPath()
  c.moveTo(0, -h)
  c.lineTo(-w, 0)
  c.lineTo(0, h * 0.42)
  c.fill()
  c.restore()
}
// Tapered arc with a luminous leading edge. Draw it on the ground plane or around a weapon.
export function sweep(c: Brush, r: number, a: number, len: number, width: number, color: string) {
  if (r <= 0) return
  c.save()
  c.rotate(a)
  c.beginPath()
  c.arc(0, 0, r, -len, 0)
  for (let i = 0; i <= 20; i++) {
    const t = i / 20,
      d = r - width * (1 - t) ** 0.65
    c.lineTo(cos(-len * t) * d, sin(-len * t) * d)
  }
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.beginPath()
  c.arc(0, 0, r, -len * 0.85, 0)
  c.lineWidth = 2
  c.strokeStyle = '#fffde4'
  c.stroke()
  c.restore()
}
export function sparks(c: Brush, r: number, t: number, color: string, pitch: number, count = 16) {
  if (t <= 0 || t >= 1) return
  c.save()
  c.globalAlpha *= 1 - t * t
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      d = r * (0.4 + (0.6 * ((i * 17) % 19)) / 19) * (1 - (1 - t) ** 2)
    const lift = sin(PI * t) * r * (0.16 + 0.46 * cos(i) ** 2)
    shard(c, d * cos(a), pitch * d * sin(a) - lift, 2.7, 5 + 10 * (1 - t), a + PI / 2 + t * 2, color)
  }
  c.restore()
}
export function seal(c: Brush, r: number, pitch: number, time: number, color: string, n = 8) {
  c.save()
  c.scale(1, pitch)
  c.rotate(time)
  c.lineWidth = 1.7
  c.strokeStyle = color
  for (let i = 0; i < n; i++) {
    c.rotate(tau / n)
    c.beginPath()
    c.moveTo(r * 0.75, 0)
    c.lineTo(r * 0.94 * cos(PI / n), r * 0.94 * sin(PI / n))
    c.lineTo(r * 0.75 * cos(tau / n), r * 0.75 * sin(tau / n))
    c.stroke()
    shard(c, r * 0.91, 0, 4, r * 0.12, PI / 2, color)
  }
  c.restore()
}
