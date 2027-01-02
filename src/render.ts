import { objectives, protectedCamp, storyText } from './story'
import { levels } from './voice'
import { beginBursts, burstAt } from './views/bursts'
import { playerTag } from './playerName'
import { center, arenaRadius, denRadius, denThemes, pullTime } from './den'
import { weaponName } from './weapons'
import type { SkillAim } from './skillStick'
import { bossMagic } from './views/bossMagic'
import { bosses, bossType, wildBoss, bossTypes } from './bosses'
import { ordnance } from './views/ordnance'
import { towers, towerName } from './towers'
import { mapTargets } from './views/atlas'
import { dens, ranks, denScale, relics, timeLeft, dropLife } from './hunts'
import { en, tr } from './i18n'
import { heroes, skills } from './heroes'
import { face } from './heroUI'
import { magic } from './views/spells'
import { costs, symbols, shortfall } from './economy'
import { chest, sites } from './region'
import { kingPhase, kingSkills, type KingMove } from './hornKing'
import { drone, xpRequired } from './combat'
import { book, special, webRadius, slamRadius, rushRadius } from './enemies'
import { mobile, bounds } from './device'
import { bakeLand } from './views/landscape'
import { landWidth, landDepth, river, bridges, height, district } from './terrain'
import { paintRelief } from './relief'
import { World } from './world'
import { tau, clamp, dist, nearest, alive, pos, randomStream } from './math'
import { altitude, atGarage, formName, melee, shiftTime, shifting } from './mechs'
import { weaponDelay, towerRange, DAY_SECONDS, RESPAWN_SECONDS, type Snapshot } from './simulation'
import type { Point, Player, Preview } from './ecs'

export const canvas = document.querySelector('canvas')!
const c = canvas.getContext('2d')!
const trial = new URLSearchParams(location.search).get('trial')
const beastTrial = trial === 'beasts',
  patrolTrial = trial === 'patrol'
const rand = randomStream(57)
let W: number, H: number, S: number
let safe = bounds()
function resize() {
  safe = bounds()
  S = mobile ? 1 : Math.min(innerWidth / 1080, innerHeight / 680, 1.35)
  W = innerWidth / S
  H = innerHeight / S
  const ratio = mobile ? Math.min(2, devicePixelRatio) : devicePixelRatio
  canvas.width = innerWidth * ratio
  canvas.height = innerHeight * ratio
  c.setTransform(S * ratio, 0, 0, S * ratio, 0, 0)
}
resize()
window.onresize = resize

export const mouse = pos(-100, -100)
export function pointer(e: PointerEvent) {
  if (mobile) {
    const box = canvas.getBoundingClientRect()
    mouse.x = ((e.clientX - box.left) * W) / box.width
    mouse.y = ((e.clientY - box.top) * H) / box.height
  } else {
    mouse.x = e.clientX / S
    mouse.y = e.clientY / S
  }
  return mouse
}
let buttons: { x: number; y: number; w: number; h: number; k: string }[] = []
export function buttonAtPointer() {
  return buttons.find(
    (b) => mouse.x >= b.x && mouse.x < b.x + b.w && mouse.y >= b.y && mouse.y < b.y + b.h,
  )?.k
}
// Use the same scale for the camera, projected effects and pointer picking.
const Y = 0.63
let magnification = 1
function cameraScale() {
  if (mobile) return clamp(Math.min(W, H) / 740, 0.47, 0.77)
  return Math.max(W / 2950, H / 1580) * magnification
}
let zoom = cameraScale(),
  cameraLift = 0
function changeZoom(factor: number) {
  magnification = clamp(magnification * factor, 0.94, 2.5)
  zoom = cameraScale()
}
export function zoomForTrial(zoomLevel = 2.3) {
  if (mobile) return
  magnification = zoomLevel
  zoom = cameraScale()
}
window.addEventListener('resize', () => {
  zoom = cameraScale()
})
const vertical = Math.sqrt(1 - Y * Y)
let arenaCamera: Point | undefined
export const project = (o: Point, p: Point, lift = 0) => {
  if (arenaCamera) p = arenaCamera
  return pos(
    W / 2 + (o.x - p.x) * zoom,
    H / 2 +
      ((o.y - p.y) * Y - (height(o.x, o.y) + lift - height(p.x, p.y) - cameraLift) * vertical) * zoom,
  )
}
// Walk the camera ray from the highest possible point to the visible floor.
export function pick(p: Point, o: Point = mouse) {
  if (arenaCamera) p = arenaCamera
  const x = p.x + (o.x - W / 2) / zoom
  const y = p.y + ((o.y - H / 2) / zoom - (height(p.x, p.y) + cameraLift) * vertical) / Y
  for (let z = 106; z > 0; z -= 1) {
    const depth = y + (z * vertical) / Y
    if (height(x, depth) >= z) return pos(x, depth)
  }
  return pos(x, y)
}
canvas.addEventListener(
  'wheel',
  (e) => {
    if (mobile || document.querySelector('dialog')?.open || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)
    changeZoom(Math.exp(-pixels * 0.0012))
  },
  { passive: false },
)
function poly(color: string, ...v: number[]) {
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < v.length; i += 2) c.lineTo(v[i], v[i + 1])
  c.closePath()
  c.fill()
}
function voiceMeter(id: number, x: number, y: number) {
  const level = levels[id]
  if (level < 0.055) return
  for (let i = 0; i < 4; i++) {
    const h = 3 + level * (i === 1 ? 14 : i === 3 ? 6 : 10)
    rect(x + i * 4, y - h / 2, 3, h, '#70ffd2', 1)
  }
}
function oval(x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, tau)
  c.fill()
}
function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | CanvasGradient,
  r = 0,
  edge = '',
) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = 1.5
    c.stroke()
  }
}
function line(x: number, y: number, a: number, b: number, col: string, w = 2) {
  c.strokeStyle = col
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.stroke()
}
function label(
  s: string | number,
  x: number,
  y: number,
  n = 15,
  col = '#fff2cf',
  align: CanvasTextAlign = 'center',
  weight = 600,
) {
  c.fillStyle = col
  c.font = weight + ' ' + n + 'px system-ui,"PingFang SC",sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(typeof s === 'string' ? tr(s) : String(s), x, y)
}
function nameLabel(
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  width: number,
  align: CanvasTextAlign = 'center',
) {
  c.font = '600 ' + size + 'px system-ui,"PingFang SC",sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(s, x, y, width)
}
function textWidth(text: string, size: number) {
  c.font = '600 ' + size + 'px system-ui,"PingFang SC",sans-serif'
  return Math.ceil(c.measureText(text).width)
}
function at(x: number, y: number, s: number, fn: () => void) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  fn()
  c.restore()
}
function glow(x: number, y: number, r: number, color: string) {
  let g = c.createRadialGradient(x, y, 1, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  oval(x, y, r, r, g)
}
function rock(x: number, y: number, s: number) {
  at(x, y, s, () => {
    poly('#3e505b', -23, 0, -17, -21, -5, -32, 14, -28, 24, -9, 16, 2, -5, 7)
    poly('#849899', -23, 0, -17, -21, -5, -32, 2, -14, -5, 7)
    poly('#cbd4c2', -17, -21, -5, -32, 14, -28, 2, -14)
    poly('#61777e', 2, -14, 14, -28, 24, -9, -5, 7)
    poly('#8fe6df', -10, -9, -13, -23, -8, -20, -6, -12)
    poly('#91e0d2', 6, -7, 12, -24, 16, -19, 12, -10)
  })
}
function flame() {
  poly('#ed6425', -15, -8, -18, -24, -9, -19, -5, -46, 6, -33, 10, -40, 17, -17, 10, -6, 0, -3)
  poly('#ffcb46', -11, -12, -5, -31, 1, -22, 7, -30, 10, -13, 4, -5, -5, -5)
  poly('#fff6a1', -6, -9, 1, -21, 6, -9, 0, -5)
}
function machine(o: { mode: number }) {
  if (o.mode != null) {
    for (let x of [-29, 12]) rect(x, -31, 18, 34, '#23343e', 5)
    rect(-27, -37, 54, 27, '#567b75', 7, '#202f35')
    rect(-24, -38, 45, 9, '#9cb48e', 4)
    if (o.mode) {
      rect(-19, -68, 38, 38, ['', '#974135', '#385d96', '#218987', '#7853c2'][o.mode], 8)
      for (let x of [-34, 19]) rect(x, -60, 15, 32, '#dba451', 5)
    }
    at(0, o.mode ? -55 : -36, 1, () => {
      rect(-16, -14, 32, 24, '#344957', 6)
      rect(-9, -9, 21, 6, '#86fff4')
      line(9, 1, 39, -9, '#1c303b', 10)
      line(9, -2, 39, -12, '#97a9a0', 5)
    })
  }
}
function structure(type: string) {
  for (let i = -1; i <= 1; i++) {
    let x = i * 15
    rect(x - 7, -40, 14, 41, '#855336', 2, '#523526')
    poly('#d9a262', x - 7, -40, x, -51, x + 7, -40)
    rect(x - 5, -40, 4, 38, '#ae7744')
  }
  rect(-25, -23, 50, 7, '#523722')
  if (type === '塔') {
    rect(-24, -65, 48, 24, '#51392b')
    rect(-29, -47, 58, 7, '#dc9952')
    poly('#244c5b', -34, -63, 0, -93, 34, -63, 0, -57)
    poly('#558e90', -34, -63, 0, -93, 0, -57)
    rect(-6, -59, 12, 10, '#ffca61')
  }
}
async function terrain(progress: (fraction: number) => void) {
  const bg = document.createElement('canvas')
  bg.width = mobile ? 2160 : 4050
  bg.height = mobile ? 1120 : 2100
  let g = bg.getContext('2d')!
  g.translate(bg.width / 2, bg.height / 2)
  g.scale(bg.width / landWidth, bg.height / landDepth)
  const depth = await bakeLand(g, progress)
  function dot(x: number, y: number, w: number, h: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, tau)
    g.fill()
  }
  for (let y of bridges) {
    let x = river(y)
    g.fillStyle = '#493b2d'
    g.fillRect(x - 134, y - 67, 268, 139)
    for (let j = -7; j <= 7; j++) {
      g.fillStyle = ['#bd8950', '#a97641', '#c8975a'][Math.abs(j) % 3]
      g.fillRect(x + j * 18 - 8, y - 64, 16, 125)
      for (let a of [-50, 50]) dot(x + j * 18, y + a, 2.5, 4, '#634532')
    }
    for (let a of [-63, 60]) {
      g.fillStyle = '#68452d'
      g.fillRect(x - 135, y + a - 8, 270, 9)
      for (let j = -2; j <= 2; j++) {
        g.fillRect(x + j * 62 - 7, y + a - 20, 14, 25)
        dot(x + j * 62, y + a - 20, 8, 8, '#e0ac69')
      }
    }
  }
  paintRelief(g, rand)
  return { bg, depth }
}
export let atlas: HTMLCanvasElement
let view: World
export type LoadStep = (percent: number, zh: string, en: string) => void
export async function prepareWorld(step: LoadStep) {
  const { bg, depth } = await terrain((ratio) =>
    step(18 + Math.round(ratio * 48), '绘制山谷和湖泊', 'Drawing hills and lakes'),
  )
  atlas = bg
  step(69, '种植树林，搭建营地', 'Growing trees and building camp')
  await new Promise((resolve) => setTimeout(resolve, 0))
  view = new World(atlas, Y, depth)
}
export function skillPoint({ p, mobs }: Snapshot) {
  if (p.targeting !== null && heroes[p.hero].skills[p.targeting] === 'frog') {
    const nearestBody = nearest(
      mouse,
      mobs
        .filter((o) => alive(o) && o.type !== '鹿' && !bossType(o.type))
        .map((o) => ({ ...project(o, p, nameHeight(o.type) * 0.48), o })),
      24,
    )
    if (nearestBody) return nearestBody.o
  }
  return pick(p)
}
export function overWorkshop() {
  return view.hitWorkshop((2 * mouse.x) / W - 1, 1 - (2 * mouse.y) / H)
}
function bar(x: number, y: number, w: number, h: number, f: number, col: string) {
  rect(x, y, w, h, '#0b2024', h / 2)
  if (f > 0) rect(x + 1, y + 1, (w - 2) * clamp(f, 0, 1), h - 2, col, h / 2)
}
const kingTrial = trial === 'boss' || trial === 'boss2' || trial === 'boss3'
const bossTrial = bossTypes.find((key) => bosses[key].trial === trial)
function bossLabel(m: Snapshot['mobs'][number], time: number) {
  if (!wildBoss(m.type))
    return tr('裂角兽王') + ' · ' + ['', 'I', 'II', 'III'][kingPhase(m)] + ' · ' + Math.max(0, m.hp)
  const spec = bosses[m.type]
  const zone = m.barrage?.zones[m.barrage.next]
  if (!m.barrage || !zone) return tr(m.type)
  const remaining = spec.windup + zone.delay + m.barrage.at - time
  return (
    (mobile ? '' : tr(m.type) + ' · ') + tr(spec.skill) + ' · ' + Math.max(0, remaining).toFixed(1) + 's'
  )
}
function nameHeight(type: string) {
  if (wildBoss(type)) return 151
  if (type === '王') return 185
  if (type === '塔') return 135
  if (type === '鹿' || type === '战车' || type === '营火') return 88
  return type === '岩炉巨像' ? 95 : type === '苔灯蛾' ? 82 : 62
}
// Project both edges onto the terrain. The bright center of a roar stays safe.
function kingMagic(m: Snapshot['mobs'][number], p: Point, time: number) {
  const phase = kingPhase(m)
  const burst = time - (m.awakened ?? -2)
  if (burst >= 0 && burst < 1) {
    const a = project(m, p),
      r = zoom * (45 + 180 * Math.sqrt(burst))
    c.save()
    c.globalAlpha = 1 - burst
    for (let i = 0; i < 16; i++) {
      const u = (i * tau) / 16
      const x = a.x + Math.cos(u) * r,
        y = a.y + Math.sin(u) * r * Y
      line(
        x,
        y,
        x,
        y - zoom * (40 + 30 * Math.sin(i * 3)) * Math.sin(Math.PI * burst),
        i % 2 ? '#ffb73e' : '#fff4a5',
        3,
      )
    }
    c.restore()
  }
  function zones(kind: KingMove, points: Point[], f: number, impact: boolean) {
    const { radius, inner } = kingSkills[kind]
    const tint = kind === '坠星雨' ? '#ff8ecc' : inner ? '#ff9159' : '#ff5432'
    const count = points.length > 1 ? 28 : 56
    c.save()
    c.lineJoin = 'round'
    if (impact) c.globalAlpha = 1 - f
    for (const at of points) {
      const point = (a: number, r: number) =>
        project(pos(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r), p)
      function loop(r: number) {
        for (let i = 0; i < count; i++) {
          const b = point((i * tau) / count, r)
          if (!i) c.moveTo(b.x, b.y)
          else c.lineTo(b.x, b.y)
        }
        c.closePath()
      }
      const a = project(at, p)
      if (impact && !inner) burstAt(c, kind === '坠星雨' ? 'fire' : 'dust', f, radius * zoom, a.x, a.y)
      c.beginPath()
      loop(radius)
      if (inner) loop(inner)
      c.fillStyle = impact ? '#ff9a494d' : tint + '33'
      c.fill('evenodd')
      c.lineWidth = impact ? 3 : 2
      c.strokeStyle = impact || f > 0.78 ? '#ffe495' : tint
      c.stroke()
      const wave = inner + (radius - inner) * (impact ? Math.sqrt(f) : f)
      c.beginPath()
      loop(wave)
      c.strokeStyle = impact ? '#fff6bb' : '#ffd695'
      c.lineWidth = impact ? 4 : 1.6
      c.stroke()
      if (!impact) {
        if (inner) {
          c.beginPath()
          loop(inner - 5)
          c.strokeStyle = '#64f7e3'
          c.stroke()
        } else {
          const r = zoom * 12
          line(a.x - r, a.y, a.x + r, a.y, '#ffe5b7')
          line(a.x, a.y - r, a.x, a.y + r, '#ffe5b7')
        }
        if (kind === '坠星雨' || kind === '终焉之心') {
          const y = a.y - (1 - f) * zoom * 250
          line(a.x, y, a.x, y - 64 * zoom, '#ff706488', 15 * zoom)
          line(a.x, y, a.x, y - 48 * zoom, '#ffe898', 6 * zoom)
          oval(a.x, y, 12 * zoom, 12 * zoom, tint)
          oval(a.x, y, 7 * zoom, 7 * zoom, '#fff5d0')
        }
      }
      const n = points.length === 1 ? 12 : 5
      for (let i = 0; i < n; i++) {
        const u = (tau * i) / n,
          b = point(u, impact ? wave : radius * 0.96)
        if (impact) {
          const h = zoom * (40 + 25 * Math.cos(i * 4)) * Math.sin(Math.PI * f)
          poly(tint, b.x - 8 * zoom, b.y, b.x + 5 * zoom, b.y, b.x + 9 * zoom, b.y - h)
          line(b.x, b.y, b.x + 9 * zoom, b.y - h, '#fff0aa')
        } else {
          const d = point(u, radius * 0.84)
          line(b.x, b.y, d.x, d.y, '#ffe49a', 2)
        }
      }
    }
    c.restore()
  }
  const impact = m.action,
    cast = m.cast
  if (impact?.move && time >= impact.at && time - impact.at < 0.51)
    zones(impact.move, impact.marks ?? [impact], (time - impact.at) / 0.51, true)
  if (!cast) return
  const kind = cast.kind as KingMove
  const f = clamp(1 - cast.remaining / cast.duration, 0, 1)
  if (cast.launch) {
    const ground = project(m, p)
    oval(ground.x, ground.y, 48 * zoom, 27 * zoom, '#160b2499')
    const end = project(cast.aim, p)
    c.save()
    c.setLineDash([7, 6])
    line(ground.x, ground.y, end.x, end.y, '#ffdf89', 2)
    c.restore()
  }
  zones(kind, cast.marks ?? [cast.aim], f, false)
  const { inner, radius } = kingSkills[kind]
  const hint = inner
    ? en
      ? 'Move in'
      : '贴近圆心'
    : kind === '熔岩裂隙'
      ? en
        ? 'Step aside'
        : '横向闪避'
      : kind === '终焉之心'
        ? en
          ? 'Out, then in'
          : '先出后进'
        : en
          ? 'Move out'
          : '离开红圈'
  const text = tr(kind) + ' · ' + hint + ' · ' + cast.remaining.toFixed(1) + 's'
  const size = mobile ? 11 : 13,
    w = textWidth(text, size) + 18
  const aim = cast.aim,
    anchor = project(pos(aim.x, aim.y + radius), p)
  const x = clamp(anchor.x, w / 2 + 4, W - w / 2 - 4),
    y = clamp(anchor.y + 17, 44, H - 40)
  rect(
    x - w / 2,
    y - 11,
    w,
    22,
    f > 0.76 ? '#a12014' : '#421716f5',
    7,
    phase === 3 ? '#ffd573' : '#ff9265',
  )
  label(text, x, y, size, '#fff5d1')
}
function kingBar(m: Snapshot['mobs'][number], x: number, y: number, w: number, h: number) {
  const phase = kingPhase(m)
  bar(x, y, w, h, m.hp / m.max, phase === 3 ? '#ff394e' : phase === 2 ? '#ff863f' : '#efb350')
  for (const pct of [0.35, 0.7]) rect(x + w * pct - 1, y - 1, 2, h + 2, '#ffe4b0')
}
function drawWarnings({ mobs, p, time }: Snapshot, active: boolean) {
  function ring(o: Point, radius: number, color: string, progress: number, web = false) {
    const a = project(o, p),
      r = radius * zoom
    oval(a.x, a.y, r, r * Y, color + '2b')
    oval(a.x, a.y, r * progress, r * progress * Y, color + '4d')
    c.strokeStyle = color
    c.lineWidth = 1.7
    c.beginPath()
    c.ellipse(a.x, a.y, r, r * Y, 0, 0, tau)
    c.stroke()
    if (web)
      for (let i = 0; i < 8; i++) {
        const u = (tau * i) / 8
        line(a.x, a.y, a.x + r * Math.cos(u), a.y + r * Y * Math.sin(u), color + 'aa', 1)
      }
  }
  for (const m of mobs) {
    if (wildBoss(m.type)) {
      if (dist(m, p) < 1100) bossMagic(c, m, m.type, time, (o) => project(o, p), zoom, Y)
      continue
    }
    if (m.type === '王') {
      if (dist(m, p) < 1200) kingMagic(m, p, time)
      continue
    }
    if (!special(m)) continue
    const a = project(m, p),
      color = book[m.type].color,
      cast = m.cast
    if (m.action && time - m.action.at < 0.38) {
      const f = (time - m.action.at) / 0.38,
        web = m.type === '霜网蛛'
      c.save()
      c.globalAlpha = 1 - f
      ring(m.action, (web ? webRadius : slamRadius) * (1 + 0.32 * f), color, 1, web)
      c.restore()
    }
    if ((!active && (beastTrial || dist(m, p) < 500)) || cast) {
      const y = a.y - nameHeight(m.type) * denScale(m) * zoom - (m.leader || m.hp < m.max ? 14 : 7)
      const text = tr(cast?.kind ?? m.type)
      const width = textWidth(text, mobile ? 11 : 13) + 14
      rect(a.x - width / 2, y - 10, width, 20, '#0b1c20e8', 6)
      label(text, a.x, y, mobile ? 11 : 13, color)
    }
    if (!cast) continue
    const { kind, aim, ally } = cast,
      f = 1 - cast.remaining / cast.duration
    if (kind === '霜网' || kind === '重砸') {
      ring(aim, kind === '霜网' ? webRadius : slamRadius, color, f, kind === '霜网')
    } else if (kind === '冲锋' || kind === '突进') {
      const b = project(aim, p)
      const theta = Math.atan2(aim.y - m.y, aim.x - m.x)
      const dx = -Math.sin(theta) * rushRadius * zoom,
        dy = Math.cos(theta) * rushRadius * Y * zoom
      poly('#ff58214a', a.x + dx, a.y + dy, b.x + dx, b.y + dy, b.x - dx, b.y - dy, a.x - dx, a.y - dy)
      for (const k of [-1, 1]) line(a.x + k * dx, a.y + k * dy, b.x + k * dx, b.y + k * dy, color)
      const step = kind === '突进' ? 1 : f
      line(a.x, a.y, a.x + (b.x - a.x) * step, a.y + (b.y - a.y) * step, '#ffdc91', 2.5)
    } else if (kind === '回春' && ally && alive(ally)) {
      const from = project(m, p, 46),
        to = project(ally, p, 30)
      line(from.x, from.y, to.x, to.y, '#5be92965', 6)
      line(from.x, from.y, to.x, to.y, color, 1.5)
      label('+', from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, 23, '#efffc6')
    } else if (kind === '甲壳') {
      const b = project(m, p, 17)
      oval(b.x, b.y, 42 * zoom, 34 * zoom, '#5afff543')
      c.strokeStyle = color
      c.lineWidth = 1.8
      c.stroke()
    } else if (kind === '眩晕') {
      for (let i = 0; i < 3; i++) {
        const t = time * 6 + (i * tau) / 3
        label('✦', a.x + 24 * zoom * Math.cos(t), a.y - zoom * (45 + 7 * Math.sin(t)), 12, '#ffe684')
      }
    }
  }
  if ((p.slowedUntil ?? 0) > time) ring(p, 30, book.霜网蛛.color, 0, true)
}

export function draw(
  state: Snapshot,
  clock: number,
  speed: number,
  active: boolean,
  preview: Preview | null,
  tracked = -1,
  aim?: SkillAim,
) {
  const { p, base, nodes, mobs, builds, helpers, tank, riding, fx, time, placing } = state
  const arena = state.arena
  zoom = arena
    ? Math.min(W / 810, H / 660, 1.22)
    : state.visit?.den
      ? Math.min(W / 495, H / 435, 1.72)
      : cameraScale()
  // Keep the view still near the middle. Pan only as needed to keep room to dodge.
  if (arena) {
    const dx = (W / 2 - Math.min(130, W * 0.27)) / zoom,
      dy = (H / 2 - Math.min(165, H * 0.33)) / (zoom * Y)
    arenaCamera = pos(clamp(center.x, p.x - dx, p.x + dx), clamp(center.y, p.y - dy, p.y + dy))
  } else arenaCamera = undefined
  cameraLift = !arena && riding && tank ? altitude(tank) * 0.62 : 0
  const screen = (o: Point) => project(o, p)

  beginBursts()
  c.clearRect(0, 0, W, H)
  let origin = screen(base)
  const info = view.render(
    W / zoom,
    H / zoom,
    p,
    base,
    state.workshop,
    preview,
    nodes,
    mobs,
    builds,
    helpers,
    tank,
    state.party,
    state.driver,
    time,
    clock,
    state.fallen,
    state.looted,
    state.respawns,
    state.drops,
    cameraLift,
    arenaCamera,
    state.visit?.den ? (state.visit.layout ?? 0) : undefined,
    state.visit ? undefined : state.story,
  )
  if (!state.visit && !arena) {
    const { story } = state
    const q = story.active
    const tone = '#78ffdb'
    if (protectedCamp(story, time)) {
      at(origin.x, origin.y, zoom, () => {
        glow(0, 0, 138, '#42edcf40')
        c.strokeStyle = tone
        c.setLineDash([18, 10])
        c.lineDashOffset = clock * 15
        c.lineWidth = 3
        c.beginPath()
        c.ellipse(0, 0, 120, 120 * Y, 0, 0, tau)
        c.stroke()
      })
    }
    const npc = story.engineer ?? q?.npc
    if (npc) {
      const a = screen(npc)
      label(en ? 'Builder' : '工程师', a.x, a.y - 64 * zoom, 12, tone)
    }
    if (q) {
      for (const o of q.npc ? [q.npc] : q.points) {
        const a = screen(o)
        if (a.x < -120 || a.y < -120 || a.x > W + 120 || a.y > H + 150) continue
        at(a.x, a.y, zoom, () => {
          const r = q.kind === 'beacon' ? 110 : 48
          c.strokeStyle = tone
          c.lineWidth = 3
          c.beginPath()
          c.ellipse(0, 0, r, r * Y, 0, 0, tau)
          c.stroke()
          const y = (q.kind === 'relic' || q.kind === 'ember' ? -81 : -113) + 5 * Math.sin(clock * 3)
          glow(0, y, 53, '#4afbdab0')
          poly(tone, 0, y - 23, 17, y, 0, y + 23, -17, y)
          label('!', 0, y, 24, '#073844')
        })
      }
    }
  }
  for (const gate of state.gates) {
    const a = screen(gate)
    if (a.x < -75 || a.y < -75 || a.x > W + 75 || a.y > H + 120) continue
    const tone = '#80f9fa'
    c.save()
    c.translate(a.x, a.y)
    c.scale(zoom, zoom)
    glow(0, -34, 62, tone + '66')
    c.beginPath()
    c.ellipse(0, -34, 24, 36, 0, 0, tau)
    c.fillStyle = '#241844db'
    c.fill()
    c.strokeStyle = tone
    c.lineWidth = 4
    c.stroke()
    c.lineDashOffset = -clock * 30
    c.setLineDash([10, 5])
    c.beginPath()
    c.ellipse(0, -34, 31, 42, 0, 0, tau)
    c.stroke()
    c.restore()
    label('✦', a.x, a.y - 34 * zoom, 18, tone)
  }
  const visit = state.visit
  if (visit && visit.age < pullTime) {
    const u = visit.age / pullTime,
      a = screen(visit)
    c.save()
    for (let i = 0; i < 40; i++) {
      const f = (u + i / 40) % 1,
        r = zoom * (1 - f) ** 2 * 220,
        theta = f * tau * 1.3 + i * 2.4
      c.globalAlpha = Math.sin(f * Math.PI)
      glow(
        a.x + r * Math.cos(theta),
        a.y - 34 * zoom + r * Math.sin(theta) * Y,
        9,
        i % 3 ? '#8fffee' : '#ffe0a9',
      )
    }
    c.globalAlpha = u ** 6
    glow(a.x, a.y, Math.max(W, H) * 1.4, '#acfff7')
    c.restore()
  }
  if (visit?.den || arena) {
    const tone = denThemes[(visit?.layout ?? 0) % denThemes.length].tone
    const a = screen(center),
      r = (arena ? arenaRadius : denRadius) * zoom
    c.save()
    c.strokeStyle = arena ? '#ffcf75cc' : tone + 'bb'
    c.lineWidth = 2
    c.beginPath()
    c.ellipse(a.x, a.y, r, r * Y, 0, 0, tau)
    c.stroke()
    c.save()
    if (arena) {
      c.translate(a.x, a.y)
      c.scale(1, Y)
      c.translate(-a.x, -a.y)
    }
    const veil = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, r * 1.65)
    veil.addColorStop(0, '#17183400')
    veil.addColorStop(0.62, '#1424435e')
    veil.addColorStop(1, '#090d21fa')
    c.rect(W, -H, -W, 3 * H)
    c.fillStyle = veil
    c.fill('evenodd')
    c.restore()
    for (let i = 0; i < 85; i++) {
      const phase = clock * 0.8 + i
      c.globalAlpha = 0.32 + 0.22 * Math.sin(phase)
      const x = (i * 179.72) % W,
        y = H - ((i * 83.8 + clock * 12) % H)
      if (Math.hypot(x - a.x, (y - a.y) / Y) > r) oval(x, y, 1.4, 1.4, '#bef5ff')
    }
    c.globalAlpha = 1
    c.restore()
    for (let j = 0; j < 24; j++) {
      const t = (j * tau) / 24
      glow(
        a.x + Math.cos(t) * r,
        a.y + Math.sin(t) * r * Y - 8 - 6 * Math.sin(clock * 4 + j),
        8,
        arena ? '#ffc66e' : tone,
      )
    }
    const m = mobs[0]
    if (m && !arena) {
      const h = project(m, p, 142)
      bar(h.x - 55, h.y, 110, 8, m.hp / m.max, '#ff8465')
      label(en ? 'Star guard' : '星巢守卫', h.x, h.y - 11, 14, '#fff1bd')
    }
    if (visit?.ball) {
      const t = visit.age - visit.ball.at,
        u = clamp(t / 0.4, 0, 1),
        from = project(p, p, 35)
      const shake = Math.sin(clamp((t - 0.53) / 0.9, 0, 1) * tau * 2) * 0.42
      const x = from.x + (a.x - from.x) * u + shake * 12,
        y = from.y + (a.y - 18 - from.y) * u - 65 * Math.sin(u * Math.PI)
      if (t < 1.54 || visit.ball.won) {
        glow(x, y, 36, '#ffc967bb')
        at(x, y, 1, () => {
          c.rotate(shake + u * tau)
          oval(0, 0, 15, 15, '#ffe9ac')
          oval(0, 0, 12, 12, '#4e3396')
          label('✦', 0, 0, 19, '#fff1a2')
        })
      }
      if (t > 1.54)
        for (let j = 0; j < 12; j++) {
          const theta = (j * tau) / 12,
            r = (t - 1.54) * 150
          glow(
            x + Math.cos(theta) * r,
            y + Math.sin(theta) * r,
            12,
            visit.ball.won ? '#ffe984' : '#89fafa',
          )
        }
    }
  }
  // Keep the canopy opaque. Only indicate where the ranger is when leaves cross the camera ray.
  if (
    !riding &&
    nodes.some((n) => {
      if (
        n.type !== '木' ||
        n.hp <= 0 ||
        n.y <= p.y ||
        Math.abs(n.x - p.x) > 54 * n.size ||
        n.y - p.y > 290
      )
        return false
      const canopy = project(n, p, 130 * n.size)
      return Math.abs(canopy.y - H / 2 + 30 * vertical * zoom) < 70 * n.size * zoom
    })
  ) {
    const x = W / 2,
      y = H / 2 - 44 * zoom
    poly('#172b28', x - 9, y - 9, x + 9, y - 9, x, y + 3)
    poly('#ffdc70', x - 6, y - 7, x + 6, y - 7, x, y)
  }
  for (const bot of helpers)
    if (bot.cargo && bot.hp > 0) {
      const a = project(bot, p, 68)
      rect(a.x - 17, a.y - 9, 34, 18, '#10262ddd', 6)
      label((en ? (bot.cargo === '木' ? 'W' : 'Ore') : bot.cargo) + ' 2', a.x, a.y, 11, gold)
    }
  for (let o of [...mobs, ...builds]) {
    if (arena && 'raid' in o) {
      const target = screen(o)
      const dx = target.x - W / 2,
        dy = target.y - H / 2
      if (Math.abs(dx) > W / 2 - 8 || Math.abs(dy) > H / 2 - 8) {
        const k = Math.max(Math.abs(dx) / (W / 2 - 17), Math.abs(dy) / (H / 2 - 34))
        at(W / 2 + dx / k, H / 2 + dy / k, 1, () => {
          c.rotate(Math.atan2(dy, dx))
          poly('#461725', 12, 0, -7, -10, -7, 10)
          poly('#ffae64', 9, 0, -5, -7, -5, 7)
        })
      }
    }
    if (Math.abs(o.x - (arenaCamera ?? p).x) * zoom > W / 2 + 85) continue
    if (o.tower !== undefined || o.type === '工厂') {
      const a = project(o, p, o.type === '工厂' ? 108 : 172)
      const name = o.tower === undefined ? tr('工厂') : towerName(o.tower, en)
      const w = textWidth(name, 11) + 14
      rect(a.x - w / 2, a.y - 10, w, 19, '#10262dee', 6)
      label(name, a.x, a.y, 11, o.tower === undefined ? gold : towers[o.tower].color)
    }
    let a = screen(o)
    if ('raid' in o && o.raid && o.type !== '王') {
      const y = a.y - nameHeight(o.type) * zoom - 9
      poly('#ff754c', a.x - 5, y - 4, a.x + 5, y - 4, a.x, y + 3)
    }
    if ((o.rageUntil ?? 0) > time)
      label(en ? 'Rage' : '狂怒', a.x, a.y - nameHeight(o.type) * zoom - 31, 13, '#ff8750')
    if (o.launcher) {
      const y = a.y - nameHeight(o.type) * zoom - 45
      bar(a.x - 24, y, 48, 5, o.launcher / 240, '#83eaff')
      label(en ? 'Shoot from 12m+' : '12米外打肩炮', a.x, y - 9, 11, '#83eaff')
    }
    if (o.leader && o.den !== undefined) {
      const d = dens[o.den],
        rank = ranks[d.tier]
      const y = a.y - nameHeight(o.type) * (wildBoss(o.type) ? 1 : denScale(o)) * zoom
      bar(a.x - 28, y, 56, 6, o.hp / o.max, rank.color)
      if (!o.barrage && !o.cast && (active || !special(o)) && (tracked === o.den || dist(o, p) < 400)) {
        const title = tr(d.name)
        const w = textWidth(title, 11) + 16
        rect(a.x - w / 2, y - 22, w, 19, '#0c2125eb', 6)
        label(title, a.x, y - 12, 11, rank.color)
      }
    } else if (o.max && (arena || o.hp < o.max || o.type === '王'))
      bar(a.x - 25, a.y - (o.dummy ? 82 : nameHeight(o.type)) * zoom, 50, 6, o.hp / o.max, '#fa7861')
  }
  let shade = c.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, Math.max(W, H) * 0.62)
  shade.addColorStop(0, '#082e3100')
  shade.addColorStop(1, '#001c2975')
  rect(0, 0, W, H, shade)
  let night = arena ? 0 : Math.max(0, -Math.sin((time / DAY_SECONDS) * tau))
  rect(0, 0, W, H, 'rgba(10,20,68,' + night * 0.42 + ')')
  const hearth = project(base, p, 98)
  bar(hearth.x - 28, hearth.y, 56, 6, base.hp / base.max, '#ffc35a')
  at(hearth.x, hearth.y - 1, 0.43, flame)
  glow(origin.x, origin.y - 18 * zoom, 165 * zoom, '#ffac3738')
  if (patrolTrial) {
    const r = drone.radius * zoom
    c.save()
    c.setLineDash([5, 6])
    c.strokeStyle = '#92eeffc4'
    c.lineWidth = 1.5
    c.beginPath()
    c.ellipse(W / 2, H / 2, r, r * Y, 0, 0, tau)
    c.stroke()
    c.restore()
  }
  for (const b of helpers) {
    const target = b.scout?.target
    if (!target || !alive(target)) continue
    const a = screen(target)
    const y = a.y - nameHeight(target.type) * zoom - 9 - (target.cast ? 20 : 0)
    poly('#7cecff', a.x - 5, y - 5, a.x + 5, y - 5, a.x, y + 1)
  }
  if (!visit && !arena)
    for (const site of sites) {
      if (state.looted.has(site.name)) continue
      const a = project(chest(site), p, 32)
      if (a.x < 0 || a.x > W || a.y < 0 || a.y > H) continue
      const y = a.y - 8 + Math.sin(clock * 3) * 2
      glow(a.x, y, 16, '#ffcc5f8a')
      label('✦', a.x, y, 16, '#fff0a6')
    }
  for (const [id, deadline] of state.respawns.entries()) {
    const den = dens[id]
    if (!deadline || dist(den, p) > 460) continue
    const a = screen(den)
    const text =
      deadline > time
        ? tr(den.name) + ' · ' + timeLeft(deadline, time)
        : en
          ? 'Step away to let them return'
          : '离开营地后刷新'
    const w = textWidth(text, 12) + 16
    rect(a.x - w / 2, a.y + 20, w, 22, '#0e242ad9', 7)
    label(text, a.x, a.y + 31, 12, '#c8d5d5')
  }
  if (!visit && !arena && tracked >= 0) {
    const d = mapTargets[tracked],
      a = screen(d),
      length = dist(d, p)
    const dx = a.x - W / 2,
      dy = a.y - H / 2
    const rx = mobile ? Math.max(78, W / 2 - 85) : W * 0.35
    const ry = mobile ? Math.max(60, H / 2 - (H > W ? 270 : 118)) : H * 0.26
    const k = Math.hypot(dx / rx, dy / ry)
    if (tracked >= dens.length && k <= 1 && length > 56) {
      const text = tr(d.name)
      const width = textWidth(text, 12) + 16
      const yy = a.y - 56 * zoom - 14
      rect(a.x - width / 2, yy - 11, width, 22, '#172a2aeb', 7, d.color)
      label(text, a.x, yy, 12, d.color)
    }
    if (k > 1 && (length > 210 || tracked >= dens.length)) {
      const text = tr(d.name) + ' ' + Math.round(length / 10) + 'm'
      const tone = d.color
      const w = textWidth(text, 12) + 34
      const portrait = mobile && H > W
      const x = portrait ? safe.left + 8 + w / 2 : W / 2 + dx / k
      const y = portrait ? safe.top + 111 + (tank ? 49 : 0) : H / 2 + dy / k
      rect(x - w / 2, y - 12, w, 24, '#0b2229ed', 8, tone)
      at(x - w / 2 + 13, y, 1, () => {
        c.rotate(Math.atan2(dy, dx))
        poly(tone, 7, 0, -5, -5, -3, 0, -5, 5)
      })
      label(text, x + 8, y, 12, tone)
    }
  }
  drawWarnings(state, active)
  magic(c, state, screen, zoom, Y, aim?.point ?? (p.targeting === null ? p : skillPoint(state)), aim)
  for (const actor of state.party) {
    if (!alive(actor)) continue
    if (actor.link) {
      const mate = state.party.find((o) => o.seat === actor.link!.seat)
      if (mate) {
        const a = screen(actor),
          b = screen(mate)
        c.save()
        c.beginPath()
        c.moveTo(a.x, a.y - 18)
        c.lineTo(b.x, b.y - 18)
        c.strokeStyle = '#fc70d997'
        c.lineWidth = 7
        c.stroke()
        c.strokeStyle = '#fff4df'
        c.lineWidth = 2
        c.setLineDash([9, 6])
        c.lineDashOffset = -time * 48
        c.stroke()
        c.restore()
      }
    }
    if (actor === p && actor.nickname && (mobile || arena)) {
      const a = project(actor, p, state.driver === actor && tank ? 190 + altitude(tank) : 119)
      const w = Math.min(110, textWidth(actor.nickname, 12) + 14)
      rect(a.x - w / 2, a.y - 9, w, 18, '#10252bd9', 6)
      nameLabel(actor.nickname, a.x, a.y, 12, '#ffdf9e', w - 10)
    }
    if (actor !== p) {
      const a = screen(actor)
      const x = Math.max(33, Math.min(W - 33, a.x)),
        y = Math.max(33, Math.min(H - 40, a.y - 85 * zoom))
      const tone = [
        '',
        '#82f7dc',
        '#72e5ff',
        '#ffadf9',
        '#b9ff82',
        '#ffc27d',
        '#ec98a1',
        '#a5aaff',
        '#ffd84b',
        '#89ffe9',
      ][actor.seat]
      voiceMeter(actor.seat, x + 21, y)
      bar(x - 19, y, 38, 5, actor.hp / actor.max, tone)
      const far = x !== a.x || a.y < 0 || a.y > H
      nameLabel(
        arena
          ? en
            ? 'Friend'
            : '陪练'
          : playerTag(actor) + (far ? ' · ' + Math.round(dist(actor, p) / 10) + 'm' : ''),
        clamp(x, 68, W - 68),
        y - 10,
        12,
        tone,
        128,
      )
      if (actor.fields.length || actor.fireballs.length)
        magic(
          c,
          { ...state, p: { ...actor, targeting: null }, mobs: [], helpers: [] },
          screen,
          zoom,
          Y,
          actor,
        )
    }
    for (let b of actor.bolts) {
      let a = screen(b)
      at(a.x, a.y - (b.z - height(b.x, b.y)) * vertical * zoom, zoom, () => {
        c.rotate(Math.atan2((b.target.y - b.y) * Y, b.target.x - b.x))
        if (b.triple) {
          line(-23, 0, 1, 0, '#18b4bd', 5)
          line(-15, 0, 2, 0, '#eafffc', 2)
          poly('#b8feff', 7, 0, -3, -4, -3, 4)
          return
        }
        if (actor.hero === 'mage' || actor.hero === 'link' || b.star) {
          const tone = b.star ? '#fff385' : '#7bdefe'
          for (let i = 5; i >= 0; i--) glow(-i * 6, Math.sin(clock * 27 - i) * 3, 15 - i * 2, tone)
          oval(0, 0, 6, 5, '#fff')
          return
        }
        line(-19, 0, 0, 0, '#743c21', 4)
        line(-19, -1, 0, -1, '#ffc967', 2)
        poly('#fffdda', 7, 0, -3, -4, -3, 4)
      })
    }
  }
  for (const pet of helpers) {
    const cast = pet.petCast
    if (!cast || time - cast.at > 0.68 || pet.reviveAt) continue
    const a = screen(pet),
      b = screen(cast),
      u = (time - cast.at) / 0.68
    const fire = pet.type === '焰尾狐',
      horn = pet.type === '紫角兽'
    const tone = fire ? '#ff893b' : horn ? '#cf87ff' : '#59ffcf'
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 7; k++) {
        const t = (u - k * 0.017 - j * 0.03) * 2.5
        if (t < 0 || t > 1) continue
        const bow = Math.sin(Math.PI * t) * zoom
        const x = a.x + (b.x - a.x) * t + bow * (j - 1) * 32
        const y =
          a.y +
          (b.y - a.y) * t -
          zoom * (32 - 14 * t) -
          bow * (fire ? 65 : horn ? 18 + 26 * j : 44 + 15 * Math.sin(t * 10 + j))
        c.globalAlpha = 1 - k / 7
        glow(x, y, (16 - k) * zoom, tone)
        oval(x, y, 3 * zoom, 4 * zoom, '#fff9dd')
      }
    if (u > 0.39) {
      const t = (u - 0.39) / 0.61
      c.globalAlpha = 1 - t
      const r = (fire ? 93 : 45) * Math.sqrt(t) * zoom
      c.beginPath()
      c.ellipse(b.x, b.y, r, r * Y, 0, 0, tau)
      c.strokeStyle = tone
      c.lineWidth = 3
      c.stroke()
      for (let j = 0; j < 10; j++) {
        const angle = (tau * j) / 10 + t,
          x = b.x + Math.cos(angle) * r,
          y = b.y + Math.sin(angle) * r * Y
        if (horn) poly(tone, x - 5, y, x + 5, y, x, y - 54 * zoom * Math.sin(t * Math.PI))
        else if (cast.heal) label('+', x, y - 44 * t, 18, tone)
        else glow(x, y - zoom * 36 * t, zoom * 16, tone)
      }
    }
    c.restore()
  }
  const colors = { player: '#ffdf8e', enemy: '#ff8875', drone: '#71eaff', ally: '#d6fdc4' }
  for (let f of fx) {
    if (Math.abs(f.x - p.x) * zoom > W / 2 + 650 * zoom) continue
    if ('machine' in f) {
      ordnance(c, f, screen, zoom, Y)
      continue
    }
    let a = screen(f)
    if ('amount' in f) {
      if (a.x < 0 || a.x > W || a.y < 0 || a.y > H + 130) continue
      const x = a.x + (f.source === 'drone' ? 16 : f.source === 'enemy' ? -14 : 0)
      const y = a.y - nameHeight(f.subject) * zoom - 12 - (0.68 - f.life) * 44
      c.save()
      c.globalAlpha = Math.min(1, f.life * 5)
      c.shadowColor = '#091817'
      c.shadowBlur = 3
      c.shadowOffsetY = 1
      const size = (mobile ? 13 : 16) + (f.source === 'drone' ? -2 : 0)
      const amount = '−' + f.amount + (f.hits > 1 ? '×' + f.hits : '')
      label(amount, x + 1, y + 1, size, '#162121')
      label(amount, x, y, size, colors[f.source])
      c.restore()
      continue
    }
    if (f.spark) {
      at(a.x, a.y - 23 * zoom, zoom, () => {
        let k = 1 - f.life / 0.18
        c.globalAlpha = 1 - k
        for (let i = 0; i < 8; i++) {
          c.rotate(tau / 8)
          line(k * 28, 0, 12 + k * 30, 0, i % 2 ? '#fffacf' : '#ff9e37', 3)
        }
      })
      continue
    }
    let b = screen(f.end)
    if (f.tower) {
      const start = a.y - 86 * vertical * zoom
      const dx = b.x - a.x,
        dy = b.y - 20 * zoom - start
      const u = clamp(1 - f.life / 0.14, 0, 1)
      if (f.color === towers[1].color) {
        burstAt(c, 'arc', u, 56 * zoom, b.x, b.y - 18 * zoom)
        for (let j = 0; j < 6; j++)
          line(
            a.x + (dx * j) / 6 + (j % 2) * 9,
            start + (dy * j) / 6,
            a.x + (dx * (j + 1)) / 6 + ((j + 1) % 2) * 9,
            start + (dy * (j + 1)) / 6,
            f.color,
            3,
          )
      }
      if (f.color === towers[2].color && u > 0.5) glow(b.x, b.y, 120 * zoom * (u - 0.5) * 2, '#ff9435cc')
      at(a.x + dx * u, start + dy * u, zoom, () => {
        c.rotate(Math.atan2(dy, dx))
        line(-30, 0, 0, 0, f.color, 4)
        if (f.color === towers[2].color) {
          c.fillStyle = f.color
          c.beginPath()
          c.arc(0, 0, 10, 0, tau)
          c.fill()
        }
        poly('#fffbe6', 6, 0, -4, -4, -4, 4)
      })
    } else line(a.x, a.y - 22 * zoom, b.x, b.y - 20 * zoom, f.color, 3 * zoom)
  }
  const indicators = new Set<number>()
  for (const o of mobs) {
    if (!o.raid) continue
    let a = screen(o),
      x = clamp(a.x, mobile ? safe.left + 16 : 28, mobile ? safe.right - 16 : W - 28),
      y = clamp(a.y, mobile ? safe.top + 92 : 118, mobile ? safe.bottom - 94 : H - 120)
    if (a.x === x && a.y === y) continue
    const sector = Math.floor(x / 26) * 10000 + Math.floor(y / 26)
    if (indicators.has(sector)) continue
    indicators.add(sector)
    at(x, y, 1, () => {
      c.rotate(Math.atan2(a.y - y, a.x - x))
      poly('#ff6853', 12, 0, -8, -9, -4, 0, -8, 9)
    })
  }
  for (const drop of state.drops) {
    const a = screen(drop)
    const gem = drop.item === 'gem',
      ore = drop.item === 'ore'
    const hue = gem ? '#e3acff' : ore ? '#93f7ff' : '#ffda71'
    const text =
      (drop.item === 'gem' || drop.item === 'ore'
        ? tr(gem ? '星晶' : '矿石') + ' ×' + drop.amount
        : tr(relics[drop.item].name)) +
      ' · ' +
      Math.ceil(dropLife + drop.born - time) +
      's'
    const w = textWidth(text, 12) + 20
    const lift = Math.max(45, 88 * zoom)
    glow(a.x, a.y - 15 * zoom, 29, hue + '90')
    const beam = c.createLinearGradient(0, a.y, 0, a.y - lift)
    beam.addColorStop(0, hue + 'aa')
    beam.addColorStop(1, hue + '00')
    rect(a.x - 4, a.y - lift, 8, lift, beam)
    const lx = clamp(a.x, w / 2 + 4, W - w / 2 - 4)
    rect(lx - w / 2, a.y - lift - 19, w, 21, '#182127ed', 7, hue)
    label(text, lx, a.y - lift - 9, 12, hue)
  }
  const shop = screen(state.workshop)
  const canOpen =
    !mobile &&
    !placing &&
    !buttonAtPointer() &&
    Math.abs(mouse.x - shop.x) < 95 * zoom &&
    Math.abs(mouse.y - shop.y + 45 * zoom) < 95 * zoom &&
    overWorkshop()
  canvas.style.cursor = canOpen ? 'pointer' : ''
  if (canOpen || (tank && !tank.lift && !placing && dist(p, state.workshop) < 380)) {
    panel(shop.x - 53, shop.y - 117 * zoom - 29, 106, 27, 8)
    label(
      tr('机械库') + (atGarage(p) && !mobile ? ' · B' : ''),
      shop.x,
      shop.y - 117 * zoom - 16,
      14,
      gold,
    )
  }
  if (tank && riding) {
    if (shifting(tank, time)) {
      bar(W / 2 - 42, H / 2 + 20, 84, 6, (time - tank.shiftAt!) / shiftTime, '#6af9fc')
    } else {
      // Show where the next shot goes, including when there is no enemy to lock on to.
      const dx = Math.cos(p.angle),
        dy = Math.sin(p.angle)
      const a = project(pos(p.x + dx * 112, p.y + dy * 112), p, altitude(tank))
      at(a.x, a.y, 1, () => {
        c.rotate(Math.atan2(dy * Y, dx))
        poly('#12373d', 13, 0, -7, -9, -3, 0, -7, 9)
        poly('#98ffff', 10, 0, -5, -6, -1, 0, -5, 6)
      })
    }
  }
  if (preview) {
    const centre = preview,
      cursor = screen(centre),
      validPlacement = preview.valid,
      range = placing === '塔' ? towerRange(centre) : 0
    const color = validPlacement ? '#8dffbc' : '#ff867b'
    c.save()
    c.strokeStyle = color
    c.lineWidth = 1.8
    c.beginPath()
    c.ellipse(cursor.x, cursor.y, 32 * zoom, 32 * Y * zoom, 0, 0, tau)
    c.stroke()
    if (range) {
      c.setLineDash([6, 5])
      c.globalAlpha = 0.72
      c.beginPath()
      for (let i = 0; i <= 128; i++) {
        const angle = (tau * i) / 128
        const a = screen(pos(centre.x + range * Math.cos(angle), centre.y + range * Math.sin(angle)))
        c.lineTo(a.x, a.y)
      }
      c.stroke()
    }
    c.restore()
    if (preview.row) {
      c.save()
      c.fillStyle = color
      c.globalAlpha = 0.7
      for (const pt of preview.row) {
        const a = screen(pt)
        c.beginPath()
        c.ellipse(a.x, a.y, 25 * zoom, 16 * zoom, 0, 0, tau)
        c.fill()
      }
      c.restore()
    }
    const hint = preview.row
      ? (en ? 'Wall × ' : '木墙 × ') +
        preview.row.length +
        ' · ' +
        preview.row.length * costs.墙[0] +
        (en ? ' wood' : ' 木材')
      : !preview.affordable
        ? (en ? 'Need ' : '缺 ') + shortfall(costs[preview.type], state.bag, en)
        : !validPlacement
          ? '不可建造'
          : range
            ? range === 360
              ? '高地射程 360'
              : '射程 280'
            : '木墙'
    const w = Math.max(106, textWidth(tr(hint), 13) + 16)
    panel(cursor.x - w / 2, cursor.y + 25 * zoom, w, 25, 7)
    label(hint, cursor.x, cursor.y + 25 * zoom + 12, 13, color)
  }
  if (p.reviveAt !== undefined && !state.over) {
    buttons = []
    const left = Math.max(0, p.reviveAt - time)
    const w = Math.min(320, W - 36),
      x = W / 2,
      y = H * 0.68
    panel(x - w / 2, y - 54, w, 108, 16, gold)
    label(
      en ? 'You fell · Lost ' + p.goldLost + ' gold' : '阵亡 · 损失 ' + p.goldLost + ' 金币',
      x,
      y - 33,
      15,
      '#ffad92',
    )
    label(
      en ? 'Back at camp in ' + Math.ceil(left) + 's' : Math.ceil(left) + ' 秒后在营地复活',
      x,
      y - 7,
      20,
      gold,
    )
    bar(x - w / 2 + 22, y + 11, w - 44, 6, 1 - left / RESPAWN_SECONDS, mint)
    label((en ? 'Campfire ' : '营火 ') + base.hp + ' / ' + base.max, x, y + 34, 14, cream)
  } else if (arena) {
    buttons = []
    const x = safe.left + 9,
      y = safe.top + 9
    panel(x, y, 157, 69, 11)
    at(x + 23, y + 25, 0.58, () => face(c, p.hero))
    const unit = riding && tank ? tank : p
    label(
      riding && tank ? tr(formName(tank)) : tr(heroes[p.hero].name),
      x + 45,
      y + 13,
      11,
      gold,
      'left',
    )
    label(unit.hp + '/' + unit.max, x + 150, y + 13, 11, cream, 'right')
    bar(x + 45, y + 24, 105, 8, unit.hp / unit.max, '#ff8467')
    bar(
      x + 45,
      y + 34,
      105,
      5,
      riding && tank ? 1 - p.cd / weaponDelay[tank.mode] : p.mana / 100,
      '#67ceff',
    )
    label(
      (en ? 'Damage ' : '伤害 ') + arena.damage + '   ·   ' + time.toFixed(1) + 's',
      x + 78,
      y + 55,
      12,
      cream,
    )
    const foe =
      arena.enemy === 'pack'
        ? en
          ? 'Pack'
          : '狼群'
        : arena.enemy === 'target'
          ? en
            ? 'Target'
            : '练习靶'
          : tr(arena.enemy === '王' ? '裂角兽王' : arena.enemy)
    const hp = mobs.reduce((n, m) => n + m.hp, 0)
    const cx = W / 2,
      cy = mobile && W < 570 ? y + 91 : y + 19
    panel(cx - 85, cy - 14, 170, 35, 10, '#ad754c')
    label(
      mobs[0]?.type === '王' ? bossLabel(mobs[0], time) : foe + '  ·  ' + hp + ' HP',
      cx,
      cy - 2,
      13,
      gold,
    )
    if (mobs[0]?.type === '王') kingBar(mobs[0], cx - 75, cy + 7, 150, 6)
    else bar(cx - 75, cy + 7, 150, 6, hp / arena.health, '#ff7e60')
    const help =
      state.ttl > 0
        ? en
          ? state.noticeEn
          : state.notice
        : mobile
          ? ''
          : riding
            ? (en ? 'Space  Fire    R  Change    F  Exit' : '空格 攻击　R 变形　F 下车') +
              (tank?.mode === 4 ? (en ? '    G  Fly' : '　G 飞行') : '')
            : (en ? 'Space  Attack    R  Switch    Z X C  Skills' : '空格 攻击　R 换武器　Z X C 技能') +
              (tank ? (en ? '    F  Drive' : '　F 上车') : '')
    if (help) {
      const width = textWidth(help, 13) + 24,
        py = mobile ? cy + 44 : H - 28
      panel(cx - width / 2, py - 14, width, 28, 10)
      label(help, cx, py, 13, cream)
    }
  } else if (visit?.den) {
    buttons = []
    const x = safe.left + 10,
      y = safe.top + 10
    panel(x, y, 149, 62, 12)
    at(x + 24, y + 30, 0.66, () => face(c, p.hero))
    label((en ? 'Lv.' : '等级 ') + p.lv, x + 48, y + 14, 11, gold, 'left')
    label(p.hp + '/' + p.max, x + 140, y + 14, 11, cream, 'right')
    bar(x + 48, y + 23, 92, 9, p.hp / p.max, '#ff8477')
    bar(x + 48, y + 34, 92, 6, p.mana / 100, '#64d8ff')
    label(tr('营火') + ' ' + base.hp + '/' + base.max, x + 48, y + 50, 10, cream, 'left')
    const theme = denThemes[(visit.layout ?? 0) % denThemes.length]
    panel(x, y + 66, 149, 24, 10, theme.tone)
    label(
      (en ? theme.en : theme.name) + '  ·  ' + ((visit.layout ?? 0) + 1),
      x + 74,
      y + 78,
      12,
      theme.tone,
    )
    if (!visit.species) {
      const m = mobs[0]
      const help = m?.barrage
        ? en
          ? 'Dodge the red circles!'
          : '躲开红圈！'
        : mobile
          ? en
            ? 'Beat the guard'
            : '击败守卫，捕获星兽'
          : en
            ? 'Space · Attack    R · Switch    Z X C · Skills'
            : '空格 攻击　R 切换　Z X C 技能'
      const width = textWidth(help, 13) + 26
      panel(W / 2 - width / 2, H * 0.23 - 15, width, 30, 12, m?.barrage ? '#ff8b78' : gold)
      label(help, W / 2, H * 0.23, 13, cream)
    }
  } else if (mobile) phoneHUD(state, speed, active, aim)
  else hud(state, speed, active)
  if (!state.visit && !arena && protectedCamp(state.story, time)) {
    const q = state.story.active
    const goal = q && nearest(p, objectives(q, p, base))
    const message = storyText(state.story, time, en, false, p.seat)
    const size = mobile ? 12 : 15
    const width = textWidth(message, size) + 54
    const y = mobile ? safe.top + (safe.right - safe.left < 648 ? 120 : 79) : 110
    panel((W - width) / 2, y - 14, width, 28, 14, '#67ffcc')
    label(message, W / 2 + 11, y, size, '#95ffda')
    if (goal) {
      const a = screen(goal),
        h = screen(p)
      at((W - width) / 2 + 18, y, 1, () => {
        c.rotate(Math.atan2(a.y - h.y, a.x - h.x))
        poly('#67ffcc', 10, 0, -7, -7, -4, 0, -7, 7)
      })
    } else label('✦', (W - width) / 2 + 18, y, 15, gold)
  }
  if (state.paused) {
    panel(W / 2 - 106, H / 2 - 21, 212, 42)
    label(en ? 'Paused by host' : '主机已暂停游戏', W / 2, H / 2, 16, gold)
  }
  return info
}
const gold = '#ffd47a',
  cream = '#fff0cc',
  mint = '#a8e1c9'
function panel(x: number, y: number, w: number, h: number, r = 12, edge = '#839476') {
  rect(x, y + 4, w, h, '#081d2555', r)
  rect(x, y, w, h, '#11272bf2', r, edge)
}
function icon(type: string, x: number, y: number, p: Player, riding: boolean, s = 1, mode = 0) {
  at(x, y, s, () => {
    if (type === '装') {
      poly(
        '#79d5be',
        -14,
        -10,
        -6,
        -14,
        0,
        -8,
        6,
        -14,
        14,
        -10,
        18,
        0,
        11,
        3,
        10,
        14,
        -10,
        14,
        -11,
        3,
        -18,
        0,
      )
      poly('#1d4347', -6, -3, 0, 1, 6, -3, 0, 8)
    }
    if (type === '木') {
      for (let i of [-6, 5]) {
        line(-9, i + 4, 10, i - 4, '#904e28', 11)
        line(-9, i + 1, 10, i - 7, '#df9552', 3)
        oval(-9, i + 4, 5, 6, '#ffd18a')
        oval(-9, i + 4, 2, 3, '#af6633')
      }
    }
    if (type === '矿') rock(0, 11, 0.64)
    if (type === '晶') {
      poly('#633a92', 0, -15, 11, -3, 0, 14, -11, -3)
      poly('#d385ff', 0, -14, 9, -3, 0, 10, -9, -3)
      poly('#f9ddff', 0, -14, 0, -4, -9, -3)
      poly('#9d55ed', 9, -3, 0, 10, 0, -4)
    }
    if (type === '金') {
      oval(0, 0, 12, 12, '#d98a2a')
      oval(0, -2, 11, 11, '#ffdf69')
      oval(0, -2, 8, 8, '#ecaa30')
      rect(-2, -7, 4, 10, '#fff3a9')
    }
    if (type === '肉') {
      line(-10, 10, 7, -6, cream, 6)
      oval(3, -3, 12, 10, '#a34335')
      oval(3, -6, 11, 8, '#f07c54')
      oval(6, -8, 4, 3, '#ffcea6')
    }
    if (type === '射' && riding && mode !== 2) {
      for (const offset of mode === 1 ? [-6, 6] : [0])
        at(offset, offset, 1, () => {
          line(-12, 10, 12, -13, '#738e92', 10)
          line(-10, 6, 12, -15, '#d1d7c6', 4)
          line(6, -7, 13, -14, mode === 3 ? mint : gold, 9)
          oval(-10, 11, 9, 7, '#465e60')
        })
      return
    }
    if (type === '射' && !riding && p.bow && p.rangedWeapon === 'triple') {
      for (const dx of [-8, 0, 8]) {
        line(dx - 5, 12, dx + 5, -9, mint, 3)
        poly(cream, dx + 9, -16, dx + 8, -6, dx + 1, -10)
      }
      return
    }
    if (type === '射' && !riding && !p.bow && p.meleeWeapon !== 'blade') {
      line(-15, 16, 9, -10, '#d7894c', 4)
      if (p.meleeWeapon === 'axe') poly(gold, -12, -11, -2, -17, 15, 0, 10, 12, 6, 3, -5, -8)
      else poly(mint, 17, -17, 11, -3, 3, -2, 4, -10)
      return
    }
    if (type === '射' && p.bow && !riding && (p.hero === 'mage' || p.hero === 'link')) {
      line(-13, 13, 9, -9, '#bc9adc', 4)
      poly('#9defff', 1, -11, 12, -16, 16, -4, 5, -3)
      glow(10, -9, 12, '#70dcff')
      return
    }
    if (type === '射' && p.bow && !riding) {
      line(-12, 10, 12, -12, '#eaa957', 5)
      line(-9, -12, 11, -10, cream, 3)
      line(11, -10, 13, 11, cream, 3)
      return
    }
    if (type === '射') {
      line(-12, 13, 12, -14, '#eee8cf', 5)
      poly('#ffe396', 15, -18, 12, -5, 3, -13)
      line(-13, 1, 0, 13, '#d58938', 5)
    }
    if (type === '采') {
      line(-12, 14, 7, -10, '#cd8340', 6)
      poly('#a8d7d4', -15, -12, -3, -17, 9, -14, 16, -5, 17, 6, 8, -5, -3, -11)
    }
    if (type === '工') {
      line(-10, 13, 6, -10, '#e0a559', 6)
      c.rotate(0.55)
      rect(-13, -17, 27, 14, '#a7c1c1', 2)
      rect(-8, -18, 7, 16, '#496774')
    }
    if (type === '塔' || type === '墙') at(0, 16, type === '塔' ? 0.39 : 0.65, () => structure(type))
    if (type === '飞')
      poly(
        '#a6fff6',
        0,
        -19,
        6,
        -4,
        19,
        8,
        18,
        12,
        4,
        7,
        3,
        14,
        7,
        19,
        -7,
        19,
        -3,
        14,
        -4,
        7,
        -18,
        12,
        -19,
        8,
        -6,
        -4,
      )
    if (type === '车') at(-2, mode ? 16 : 11, mode ? 0.4 : 0.5, () => machine({ mode }))
  })
}
export function towerAt({ builds, p }: Snapshot) {
  let selected,
    best = Infinity
  for (const b of builds) {
    if (b.type !== '塔' || b.hp <= 0) continue
    const bottom = project(b, p),
      top = project(b, p, 145)
    const d = Math.hypot(mouse.x - bottom.x, mouse.y - clamp(mouse.y, top.y, bottom.y))
    if (d < Math.max(18, 32 * zoom) && d < best) {
      best = d
      selected = b
    }
  }
  return selected
}
function raidStatus(state: Snapshot) {
  if (protectedCamp(state.story, state.time)) return en ? 'Camp hidden' : '营地隐身中'
  const untilNight = DAY_SECONDS / 2 - (state.time % DAY_SECONDS)
  if (untilNight > 0) return (en ? 'Night in ' : '夜袭倒计时 ') + Math.ceil(untilNight) + 's'
  let attackers = 0
  for (const m of state.mobs) if (m.raid) attackers++
  return (en ? 'Raid · ' : '夜袭 · ') + attackers + (en ? ' foes' : ' 只来敌')
}
function locationName(p: Point) {
  return tr(sites.find((site) => dist(p, site) < 150)?.name ?? district(p.x, p.y))
}

function hud(state: Snapshot, speed: number, active: boolean) {
  const { p, base, nodes, bag, mobs, won, round, tank, riding, ttl, placing } = state
  const notice = en ? state.noticeEn : state.notice
  const { day, bossTimer, raidTimer, keys } = state
  const screen = (o: Point) => project(o, p)
  buttons = []
  function button(x: number, y: number, w: number, h: number, k: string) {
    buttons.push({ x, y, w, h, k })
    return mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h
  }
  panel(22, 20, 255, 86)
  oval(66, 63, 31, 31, '#456251')
  at(66, 63, 1, () => face(c, p.hero))
  voiceMeter(p.seat, 78, 85)
  button(22, 20, 255, 86, 'v')
  nameLabel(
    (state.party.length > 1 ? 'P' + p.seat + ' · ' : '') + (p.nickname || tr(heroes[p.hero].name)),
    110,
    43,
    18,
    cream,
    98,
    'left',
  )
  label('Lv. ' + p.lv, 255, 43, 15, gold, 'right')
  bar(109, 60, 146, 12, p.hp / p.max, '#f07659')
  bar(109, 75, 146, 10, p.mana / 100, '#4abaff')
  label('MP ' + Math.floor(p.mana), 182, 80, 10, '#fff')
  bar(109, 89, 146, 5, p.xp / xpRequired(p.lv), '#72ddbc')
  label(p.hp + ' / ' + p.max, 182, 66, 11, '#fff')
  panel(W / 2 - 128, 20, 256, 73)
  let sun = W / 2 - 88
  for (let i = 0; i < 8; i++)
    at(sun, 54, 1, () => {
      c.rotate((i * tau) / 8)
      line(15, 0, 20, 0, gold, 3)
    })
  oval(sun, 54, 11, 11, gold)
  label(en ? 'Day ' + day + ' / 30' : '第 ' + day + ' 天  /  30', W / 2 + 19, 43, 19, gold)
  label(
    won
      ? '荒野探索'
      : kingTrial
        ? en
          ? 'Boss Practice'
          : '首领试战'
        : round === 4
          ? '首领来袭'
          : (en ? 'Boss in ' : '首领倒计时  ') + bossTimer,
    W / 2 + 19,
    71,
    14,
    mint,
  )
  panel(W - 398, 20, 316, 53)
  symbols.forEach((v, i) => {
    icon(v, W - 380 + i * 62, 47, p, riding, 0.86)
    label(bag[i], W - 364 + i * 62, 47, bag[i] > 999 ? 12 : 16, cream, 'left')
  })
  let hot = button(W - 72, 20, 51, 53, 'h')
  panel(W - 72, 20, 51, 53, 12, hot ? gold : '#839476')
  if (state.party.length > 1)
    label(state.party.length + '/' + (state.capacity ?? 4), W - 46, 46, 15, mint)
  else {
    rect(W - 54, 38, 5, 18, cream, 1)
    rect(W - 44, 38, 5, 18, cream, 1)
  }
  panel(22, 118, 216, 65)
  at(47, 161, 0.68, flame)
  label('营火', 70, 139, 15, cream, 'left')
  label(base.hp + ' / ' + base.max, 220, 139, base.max > 9999 ? 11 : 13, gold, 'right')
  bar(70, 155, 150, 9, base.hp / base.max, '#ffc35a')
  if (tank) {
    panel(22, 195, 216, riding ? 86 : 62)
    const critical = tank.hp < tank.max * 0.35
    const accent = critical ? '#ff896d' : mint
    label(
      tr(formName(tank)) +
        (riding ? '' : state.driver ? ' · P' + state.driver.seat : en ? ' · Parked' : ' · 停放'),
      36,
      214,
      en ? 12 : 15,
      cream,
      'left',
    )
    label(tank.hp + ' / ' + tank.max, 224, 214, 13, accent, 'right')
    bar(36, 232, 188, 9, tank.hp / tank.max, accent)
    if (riding) {
      const ready = clamp(1 - p.cd / weaponDelay[tank.mode], 0, 1)
      label(
        ['主炮', '双炮', tank.vehicle ? '主炮' : '双刃', '脉冲炮', '光束炮'][tank.mode],
        36,
        261,
        13,
        gold,
        'left',
      )
      bar(92, 257, 132, 8, ready, gold)
    }
  }
  if (tank && !riding && dist(tank, p) > 160) {
    let a = screen(tank)
    at(255, 219, 1, () => {
      c.rotate(Math.atan2(a.y - H / 2, a.x - W / 2))
      poly(gold, 11, 0, -8, -8, -4, 0, -8, 8)
    })
  }
  button(W - 246, 86, 224, 80, 'm')
  panel(W - 246, 86, 224, 80)
  label(
    '◆  ' + locationName(p) + (en ? ' · M Map' : '   ·   M 地图'),
    W - 228,
    110,
    en ? 14 : 16,
    gold,
    'left',
  )
  label(
    won
      ? '首领已击败 · 自由探索'
      : protectedCamp(state.story, state.time) || round === 4 || state.nextRaid - state.time > 30
        ? raidStatus(state)
        : en
          ? `Wave ${round + 1} in ${raidTimer}`
          : '第 ' + (round + 1) + ' 关  ·  ' + raidTimer + ' 后遭袭',
    W - 228,
    141,
    14,
    cream,
    'left',
  )
  const showCamp = !kingTrial && !bossTrial && dist(p, base) > 330
  if (showCamp) {
    let a = screen(base)
    at(W / 2, 124, 1, () => {
      panel(-72, -16, 144, 32)
      label(tr('营地') + ' ' + Math.round(dist(p, base) / 10) + ' m', 12, 1, 14)
      c.translate(-51, 0)
      c.rotate(Math.atan2(a.y - H / 2, a.x - W / 2))
      poly(gold, 10, 0, -6, -7, -3, 0, -6, 7)
    })
  }
  let x = W / 2 - 306,
    y = H - 100
  if (!riding || tank?.mode) {
    panel(x + 618, y + 14, 98, 56)
    button(x + 618, y + 14, 98, 56, 'r')
    label(
      riding
        ? 'R · ' + tr('变形')
        : (en ? 'R · ' : 'R 换') + tr(weaponName(p, p.bow ? p.meleeWeapon : p.rangedWeapon)),
      x + 667,
      y + 42,
      en ? 13 : 15,
      gold,
    )
  }
  panel(x, y, 612, 84, 16)
  ;[
    [
      '射',
      riding
        ? tank && melee(tank)
          ? '横扫'
          : '开火'
        : !p.bow && p.meleeWeapon === 'blade'
          ? '挥剑'
          : weaponName(p, p.bow ? p.rangedWeapon : p.meleeWeapon),
      '空格',
      ' ',
    ],
    riding && tank?.mode === 4
      ? ['飞', tank.flying ? '降落' : '起飞', 'G', 'g']
      : ['采', '采集', 'E', 'e'],
    ['塔', '箭塔', '1', '1'],
    ['墙', '木墙', '2', '2'],
    ['肉', '吃肉', 'Q', 'q'],
    ['车', riding ? '下车' : '驾驶', 'F', 'f'],
    ['工', tank && atGarage(p) ? '机械库' : '工坊', 'B', 'b'],
    ['装', '装备', 'I', 'i'],
  ].forEach(([v, t, key, k], i) => {
    let a = x + 9 + i * 75,
      hover = button(a, y + 7, 70, 70, k),
      on = hover || keys[k] || placing === v || (!placing && i === 0)
    rect(a, y + 7, 70, 70, on ? '#50563a' : '#233b3c', 9, on ? gold : '#435957')
    icon(v, a + 28, y + 32, p, riding, 1, tank?.vehicle && tank.mode === 2 ? 0 : tank?.mode)
    label(key, a + 65, y + (en && i === 0 ? 16 : 20), en && i === 0 ? 10 : 12, gold, 'right')
    label(t, a + 35, y + 62, en ? 13 : 14)
  })
  let boss =
    nearest(
      p,
      mobs.filter((o) => wildBoss(o.type)),
      540,
    ) ?? mobs.find((o) => o.type === '王')
  if (boss) {
    const bossY = kingTrial || bossTrial ? 102 : 152
    panel(W / 2 - 148, bossY, 296, 45)
    label(bossLabel(boss, state.time), W / 2, bossY + 15, 15, gold)
    if (boss.type === '王') kingBar(boss, W / 2 - 135, bossY + 29, 270, 8)
    else bar(W / 2 - 135, bossY + 29, 270, 8, boss.hp / boss.max, '#f15e50')
  }
  let near = p.work?.target || nearest(p, nodes.filter(alive), 116)
  let tip =
    !active && kingTrial
      ? en
        ? 'Move with WASD · Dodge red and enter the safe center'
        : '按 WASD 开始试战，避开红色区域，青色内圈安全'
      : !active && patrolTrial
        ? '巡逻试战　·　按 R 换弩开始　·　蓝圈为机器人巡逻范围'
        : !active && beastTrial
          ? '荒野试战　·　横移躲开冲锋，按 R 换弩打断治疗'
          : !active && riding
            ? tank?.mode === 4
              ? en
                ? 'R · Change   G · Fly or land   Space · Fire   F · Get out'
                : 'R 变形　·　G 起降　·　空格向前开火　·　F 下车换装'
              : tank?.mode === 3
                ? 'D 向右入水　·　空格攻击　·　靠岸后按 F 下车'
                : 'WASD 驾驶　·　空格攻击　·　F 下车　·　滚轮缩放'
            : ttl > 0
              ? notice
              : placing
                ? en
                  ? 'Click to build a ' + tr(placing) + '. Right-click to stop.'
                  : '点击空地建造' + placing + ' · 右键取消'
                : !active
                  ? 'WASD 移动　·　空格挥剑　·　R 切换连弩　·　长按 E 采集'
                  : near && !riding
                    ? (p.work ? '' : en ? 'Hold E · ' : '长按 E ') +
                      tr(near.type === '木' ? '伐木' : near.crystal ? '开采星晶' : '采矿') +
                      '　' +
                      (3 - near.hp) +
                      '/3'
                    : tank && dist(p, tank) < 95 && !riding
                      ? (en ? 'F · Drive ' : '按 F 驾驶') + tr(formName(tank))
                      : ''
  if (!active && bossTrial) tip = tr(bosses[bossTrial].tip)
  if (!active && trial === 'climb')
    tip = en ? 'Hold W to climb, then S to jump down' : '按住 W 攀上高地，按 S 跳下'
  if (!active && trial === 'skills')
    tip = en ? 'Level 6 · Press Z and click the middle wolf' : '6 级试战 · 按 Z 释放暴雪，点击中间的狼'
  if (p.targeting !== null)
    tip =
      ttl > 0
        ? notice
        : tr(skills[heroes[p.hero].skills[p.targeting]].name) +
          (en ? ' · Click to aim · Right-click to stop' : ' · 左键选定目标 · 右键取消')
  if (tip) {
    const w = textWidth(tr(tip), 15) + 36
    rect(W / 2 - w / 2, y - 54, w, 37, '#102528e8', 18)
    label(tip, W / 2, y - 35, 15, gold)
  }
  label('余 烬 荒 野  3D', 26, H - 48, 19, cream, 'left')
  label(
    (en ? 'V Hero   H Help   P Stats  ×' : 'V 主角  H 帮助  P 性能  ×') + speed,
    26,
    H - 24,
    en ? 12 : 13,
    cream,
    'left',
  )
}

function phoneHUD(state: Snapshot, speed: number, active: boolean, aim?: SkillAim) {
  const {
    p,
    base,
    tank,
    riding,
    bag,
    mobs,
    round,
    raidTimer,
    bossTimer,
    day,
    won,
    ttl,
    notice,
    placing,
  } = state
  const x = safe.left + 8,
    y = safe.top + 7,
    width = safe.right - safe.left - 16,
    mid = x + width / 2
  const compact = width < 632,
    slim = width < 350
  const stats = slim ? 116 : 139
  const calendar = compact ? Math.min(127, width - stats - 104) : 125
  const dayX = x + stats + 5,
    dayMid = dayX + calendar / 2
  panel(x, y, stats, 51, 12)
  if (!slim) at(x + 22, y + 26, 0.59, () => face(c, p.hero))
  voiceMeter(p.seat, x + 24, y + 39)
  const tx = x + (slim ? 7 : 43),
    tw = stats - (tx - x) - 8
  label(
    (state.party.length > 1 ? 'P' + p.seat + ' ' : '') + 'Lv.' + p.lv,
    tx,
    y + 11,
    state.party.length > 1 ? 9 : 11,
    gold,
    'left',
  )
  label(p.hp + '/' + p.max, x + stats - 8, y + 11, 11, cream, 'right')
  bar(tx, y + 20, tw, 7, p.hp / p.max, '#ed7955')
  bar(tx, y + 28, tw, 5, p.mana / 100, '#4abaff')
  bar(tx, y + 34, tw, 2, p.xp / xpRequired(p.lv), '#75e5bd')
  at(tx + 10, y + 48, 0.32, flame)
  bar(tx + 26, y + 38, tw - 26, 7, base.hp / base.max, '#ffbb51')
  panel(dayX, y, calendar, 51, 12)
  label(
    (en ? 'Day ' + day : '第 ' + day + ' 天') + (speed > 1 ? ' ×' + speed : ''),
    dayMid,
    y + 11,
    12,
    gold,
  )
  label(
    won
      ? '荒野探索'
      : kingTrial
        ? en
          ? 'Boss Practice'
          : '首领试战'
        : round === 4
          ? '首领来袭'
          : (en ? 'Boss ' : '首领 ') + bossTimer,
    dayMid,
    y + 26,
    slim ? 10 : 11,
    mint,
  )
  label(
    won
      ? locationName(p)
      : protectedCamp(state.story, state.time) || round === 4 || state.nextRaid - state.time > 30
        ? raidStatus(state)
        : (en ? 'Wave ' : '兽群 ') + raidTimer,
    dayMid,
    y + 40,
    10,
    cream,
  )
  const rx = compact ? x : dayX + calendar + 5,
    ry = compact ? y + 56 : y
  const rw = compact ? Math.min(width, 280) : Math.min(275, safe.right - 109 - rx)
  panel(rx, ry, rw, compact ? 30 : 44, 10)
  for (const [i, type] of symbols.entries()) {
    const px = rx + (rw / symbols.length) * i,
      py = ry + (compact ? 15 : 22)
    icon(type, px + 13, py, p, riding, 0.63)
    label(bag[i], px + 23, py, bag[i] > 999 ? 10 : 12, cream, 'left')
  }
  const metaY = y + (compact ? 91 : 56)
  if (tank) {
    panel(x, metaY, stats, riding ? 42 : 32, 9)
    label(formName(tank), x + 7, metaY + 11, slim && en ? 10 : 11, gold, 'left')
    label(tank.hp + '/' + tank.max, x + stats - 7, metaY + 11, 11, cream, 'right')
    bar(
      x + 7,
      metaY + 21,
      stats - 14,
      6,
      tank.hp / tank.max,
      tank.hp < tank.max * 0.35 ? '#f97762' : mint,
    )
    if (riding) bar(x + 7, metaY + 30, stats - 14, 6, 1 - p.cd / weaponDelay[tank.mode], gold)
  }
  const showCamp = !kingTrial && !bossTrial && dist(p, base) > 330
  if (showCamp) {
    const a = project(base, p),
      bx = safe.right - 106
    panel(bx, metaY, 98, 26, 9)
    at(bx + 14, metaY + 13, 1, () => {
      c.rotate(Math.atan2(a.y - H / 2, a.x - W / 2))
      poly(gold, 8, 0, -6, -6, -3, 0, -6, 6)
    })
    label(tr('营地') + ' ' + Math.round(dist(p, base) / 10) + 'm', bx + 58, metaY + 13, 11, cream)
  }
  const boss =
    nearest(
      p,
      mobs.filter((o) => wildBoss(o.type)),
      540,
    ) ?? mobs.find((o) => o.type === '王')
  if (boss) {
    const alignLeft = W > H || (showCamp && width < 390)
    const meterX = alignLeft ? x + 79 : mid
    const by = metaY + (tank && (compact || alignLeft) ? 49 : 0)
    panel(meterX - 79, by, 158, 30, 9)
    label(bossLabel(boss, state.time), meterX, by + 10, 11, gold)
    if (boss.type === '王') kingBar(boss, meterX - 69, by + 19, 138, 6)
    else bar(meterX - 69, by + 19, 138, 6, boss.hp / boss.max, '#ff784b')
  }
  const note = en ? state.noticeEn : notice.replace('按 B', '打开工坊').replace('按 F', '点驾驶')
  let hint =
    !active && kingTrial
      ? en
        ? 'Move to start · Dodge red'
        : '摇杆移动 · 躲红圈，进青圈'
      : !active && patrolTrial
        ? '点换弩开始 · 蓝圈内巡逻'
        : !active && beastTrial
          ? '荒野试战 · 躲冲锋 · 换弩打灯蛾'
          : placing
            ? shortfall(costs[placing], bag)
              ? (en ? 'Need ' : '还缺 ') + shortfall(costs[placing], bag, en)
              : '拖动定位 · 点建造确认'
            : p.work
              ? tr(p.work.target.type === '木' ? '伐木' : p.work.target.crystal ? '开采星晶' : '采矿') +
                '  ' +
                (3 - p.work.target.hp) +
                (en ? '/3 · Move to stop' : '/3 · 移动停止')
              : !active
                ? riding
                  ? tank?.mode
                    ? en
                      ? 'Hold Fire to aim'
                      : '长按锁敌 · 点地面定向攻击'
                    : '左手驾驶 · 右手攻击'
                  : '左手移动 · 长按攻击 · 点按采集'
                : ttl > 0
                  ? note
                  : ''
  if (!active && bossTrial) hint = tr(bossTrial) + (en ? ' · Move to start' : ' · 推摇杆开始')
  if (!active && trial === 'climb')
    hint = en ? 'Move up to climb, down to jump' : '向上推摇杆攀爬，向下跳回'
  if (!active && trial === 'skills')
    hint = en ? 'Tap Snow, then tap the middle wolf' : '6 级试战 · 点暴雪，再点中间的狼'
  if (p.targeting !== null)
    hint =
      ttl > 0
        ? note
        : tr(skills[heroes[p.hero].skills[p.targeting]].name) +
          (en ? ' · Tap a spot or tap the skill to stop' : ' · 点选目标 · 再点技能取消')
  if (aim)
    hint = aim.cancel
      ? en
        ? 'Let go to cancel'
        : '松手取消'
      : (aim.ranged ? (en ? 'Drag to aim · ' : '拖动瞄准 · ') : '') +
        (en ? 'Let go to cast · Drag far to cancel' : '松手施放 · 拖远取消')
  if (hint) {
    const aboveKeys = safe.bottom - (H >= W ? 295 : H >= 650 ? 174 : 142)
    const top = H >= W && aboveKeys < H / 2 + 45 ? H / 2 - 84 : aboveKeys
    const maxWidth = compact ? width : width - 322
    hint = tr(hint)
    const size = clamp(((maxWidth - 20) * 13) / textWidth(hint, 13), 10, 13)
    const w = Math.min(maxWidth, textWidth(hint, size) + 20)
    rect(mid - w / 2, top - 13, w, 26, '#10292ceb', 13)
    label(hint, mid, top, size, gold)
  }
}
