import { quality } from '../quality'
import type { Brush } from './radiance'

// Four 16-frame effects baked from 00GameDevs. No particle systems on clients.
const row = { fire: 0, arc: 1, ice: 2, dust: 3 }
let atlas: HTMLImageElement | undefined
let remaining = 0
export function beginBursts() {
  remaining = quality.bursts
  if (remaining && !atlas) {
    atlas = new Image()
    atlas.decoding = 'async'
    atlas.src = new URL('../../art/bursts.webp', import.meta.url).href
  }
}
export function burstAt(c: Brush, kind: keyof typeof row, t: number, radius: number, x = 0, y = 0) {
  if (!remaining || !atlas?.naturalWidth || t < 0 || t >= 1 || radius <= 0) return
  const cell = row[kind] * 16 + Math.floor(16 * t)
  const r = radius * (kind === 'dust' ? 1.6 : 1.28)
  const transform = c.getTransform()
  const cx = transform.e + x * transform.a + y * transform.c,
    cy = transform.f + x * transform.b + y * transform.d
  const pad = r * Math.max(Math.abs(transform.a), Math.abs(transform.d))
  if (cx < -pad || cy < -pad || cx > c.canvas.width + pad || cy > c.canvas.height + pad) return
  remaining--
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= Math.min(0.8, (1 - t) * 3)
  c.drawImage(atlas, (cell % 8) * 128, Math.floor(cell / 8) * 128, 128, 128, x - r, y - r, r * 2, r * 2)
  c.restore()
}
