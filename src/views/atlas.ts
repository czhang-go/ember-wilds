import { playerTag } from '../playerName'
import { dens, ranks, timeLeft, guardReward } from '../hunts'
import { dist } from '../math'
import { en, tr } from '../i18n'
import { sites, chest, supplies } from '../region'
import { biome, bridges, landDepth, landWidth, lakes, river } from '../terrain'
import type { Snapshot } from '../simulation'

// One index keeps map hit testing, the selected icon and the compass in sync.
export const mapTargets = [
  ...dens.map((den) => ({ ...den, color: ranks[den.tier].color })),
  ...sites.map((site) => ({ ...site, ...chest(site), color: '#ffda79' })),
  { x: 2200, y: 0, color: '#ff9663', name: '妖兽山谷' },
]

// North-up map. Draw the actual living canopy each time the player opens the atlas.
export function drawAtlas(
  g: CanvasRenderingContext2D,
  ground: HTMLCanvasElement,
  state: Snapshot,
  compact: boolean,
  tracked = -1,
) {
  const { width: w, height: h } = g.canvas
  const X = (x: number) => w * (0.5 + x / landWidth),
    Y = (y: number) => h * (0.5 + y / landDepth)
  g.drawImage(ground, 0, 0, w, h)
  g.fillStyle = '#122b2442'
  g.fillRect(0, 0, w, h)
  function disc(x: number, y: number, r: number, c: string) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = c
    g.fill()
  }
  for (const n of state.nodes) {
    if (n.hp <= 0) continue
    const x = X(n.x),
      y = Y(n.y)
    if (n.type === '矿') {
      g.save()
      g.translate(x, y)
      g.rotate(Math.PI / 4)
      if (n.crystal) g.scale(1.85, 1.85)
      g.fillStyle = n.crystal ? '#41175a' : '#203c40'
      g.fillRect(-5, -5, 10, 10)
      g.fillStyle = n.crystal ? '#ea9aff' : '#8cebe5'
      g.fillRect(-3.4, -3.4, 6.8, 6.8)
      if (n.crystal) {
        g.fillStyle = '#fff'
        g.fillRect(-2, -2, 3, 3)
      }
      g.restore()
      continue
    }
    const r = 8.8 * n.size
    const zone = biome(n.x, n.y)
    const pine = zone === 'snow' || n.grove === 'pine',
      maple = n.grove === 'maple'
    disc(x, y + 2, r + 2, '#152e23b8')
    if (pine) {
      for (let i = 0; i < 2; i++) {
        g.fillStyle = i ? (zone === 'snow' ? '#cef5ff' : '#548666') : '#133f35'
        g.beginPath()
        g.moveTo(x - r + i * 2, y + r * 0.8 - i * 3)
        g.lineTo(x, y - r * 1.5 + i)
        g.lineTo(x + r - i * 2, y + r * 0.8 - i * 3)
        g.fill()
      }
    } else {
      disc(x, y, r, maple ? '#a4482a' : '#406435')
      disc(x - 1, y - 3, r * 0.8, zone === 'bloom' ? '#ed99ed' : maple ? '#e38938' : '#93af46')
    }
  }
  for (const b of bridges) {
    const x = X(river(b)),
      y = Y(b)
    g.fillStyle = '#523921'
    g.fillRect(x - 17, y - 7, 34, 14)
    g.fillStyle = '#dca865'
    for (let i = -16; i < 17; i += 4) g.fillRect(x + i, y - 6, 3, 12)
  }
  function text(x: number, y: number, s: string, color: string, size = 22) {
    s = tr(s)
    g.font = 'bold ' + (size + (compact ? 4 : 0)) + 'px system-ui'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = 5
    g.strokeStyle = '#102721ec'
    g.strokeText(s, X(x), Y(y), en ? 132 : undefined)
    g.fillStyle = color
    g.fillText(s, X(x), Y(y), en ? 132 : undefined)
  }
  for (const l of lakes)
    if (!compact || Math.abs(l.x) > 2500 || Math.abs(l.y) > 1950) text(l.x, l.y, l.name, '#ccffff', 18)
  for (const [x, y, name] of [
    [98, -2850, '极光雪原'],
    [-3160, -257, '赤沙峡谷'],
    [3130, -398, '紫藤花林'],
    [465, 2750, '南海群湾'],
  ] as const)
    text(x, y, name, '#fff4d4', 25)
  if (!compact)
    for (const [x, y, side] of [
      [286, -372, 1],
      [1030, 230, -1],
      [-795, 370, -1],
      [-107, -945, 1],
      [-700, 988, -1],
      [-1730, -502, -1],
      [1750, -496, 1],
      [763, 1450, 1],
      [-1240, -1570, -1],
      [-2750, -690, -1],
      [-3210, 653, 1],
      [-1280, -2660, -1],
      [1940, -2630, 1],
      [2840, -760, 1],
      [3220, 1750, -1],
      [-2700, 2450, -1],
      [185, 2450, 1],
    ] as const)
      text(x, y, side > 0 ? '→' : '←', '#ffda81', 23)
  for (const [i, site] of sites.entries()) {
    const { x, y } = chest(site),
      selected = tracked === dens.length + i
    const open = state.looted.has(site.name)
    const color = open ? '#a6c7bd' : '#ffce55'
    if (selected) disc(X(x), Y(y), 26, '#fff9d6')
    disc(X(x), Y(y), 18, '#192926')
    disc(X(x), Y(y), 15, color)
    disc(X(x), Y(y), 12, '#493622')
    text(x, y, open ? '✓' : '✦', open ? '#acddd0' : '#ffe895', 21)
    if (selected || ['keep', 'sun', 'stars', 'beacon'].includes(site.kind))
      text(x, y - 235, site.name, '#ffe396', 20)
  }
  g.save()
  g.strokeStyle = '#ff9458'
  g.lineWidth = 5
  g.setLineDash([14, 10])
  g.beginPath()
  g.moveTo(X(3930), Y(0))
  g.lineTo(X(230), Y(0))
  g.stroke()
  g.restore()
  text(2200, -133, '妖兽山谷', '#ffca78', 30)
  for (const b of state.builds) disc(X(b.x), Y(b.y), 5, b.type === '工厂' ? '#f9bc59' : '#91ffd7')
  if (!compact) text(10, -315, '机械库', '#f7eac0', 18)
  disc(X(0), Y(0), 11, '#732d17')
  text(0, -94, '🔥', '#ffb642', 34)
  for (const m of state.mobs) if (m.raid) disc(X(m.x), Y(m.y), 8, '#ff5f50')
  for (const [id, den] of dens.entries()) {
    const deadline = state.respawns[id]
    if (!deadline && !state.mobs.some((m) => m.den === id)) continue
    const x = X(den.x),
      y = Y(den.y)
    const hue = deadline ? '#acb6ae' : ranks[den.tier].color
    if (id === tracked) {
      disc(x, y, 30, '#fff8c7')
      disc(x, y, 27, '#172629')
    }
    disc(x, y, 23, '#0b1721')
    disc(x, y, 20, hue)
    disc(x, y, 17, '#232737')
    g.save()
    g.translate(x, y)
    g.fillStyle = hue
    g.beginPath()
    g.moveTo(-14, -12)
    for (const [a, b] of [
      [-5, -7],
      [5, -7],
      [14, -12],
      [11, 2],
      [0, 14],
      [-11, 2],
    ])
      g.lineTo(a, b)
    g.fill()
    for (const k of [-1, 1]) {
      g.fillStyle = '#12272e'
      g.beginPath()
      g.moveTo(k * 9, -3)
      g.lineTo(k * 2, 0)
      g.lineTo(k * 3, 4)
      g.lineTo(k * 8, 2)
      g.fill()
    }
    disc(0, 8, 2.5, '#12272e')
    g.restore()
    if (deadline) text(den.x, den.y + 182, timeLeft(deadline, state.time), '#fff4d5', 21)
  }
  for (const o of state.gates) {
    const color = '#80f9fa'
    disc(X(o.x), Y(o.y), 15, color)
    disc(X(o.x), Y(o.y), 10, '#312047')
  }
  const q = state.story.active
  if (q) {
    for (const o of q.npc
      ? [q.npc, state.base]
      : q.carrier !== undefined
        ? [...q.points, state.base]
        : q.points) {
      disc(X(o.x), Y(o.y), 21, '#073844')
      disc(X(o.x), Y(o.y), 17, '#67ffcc')
      text(o.x, o.y, '!', '#073844', 30)
    }
  }
  for (const drop of state.drops) text(drop.x, drop.y - 110, '✦', '#fff2ae', 33)
  for (const actor of state.party)
    if (actor.seat !== state.p.seat) {
      const tone = actor.hp > 0 ? '#70fffa' : '#c4cacf'
      disc(X(actor.x), Y(actor.y), 13, '#142237')
      disc(X(actor.x), Y(actor.y), 9, tone)
      const side = actor.seat % 2 ? -1 : 1
      const dx = side * (Math.abs(actor.x) < 240 ? 300 : 165)
      const dy = actor.seat <= 2 ? -168 : 168
      text(actor.x + dx, actor.y + dy, playerTag(actor) + (actor.hp > 0 ? '' : ' ×'), tone, 29)
    }
  text(state.p.x, state.p.y + 172, (en ? 'You ' : '你 ') + playerTag(state.p), '#ffe38c', 29)
  const x = X(state.p.x),
    y = Y(state.p.y)
  disc(x, y, 16, '#ffde6870')
  disc(x, y, 11, '#1e322a')
  disc(x, y, 8, '#ffdb48')
  disc(x, y, 4, '#fffce1')
}

export function targetAt(canvas: HTMLCanvasElement, event: MouseEvent) {
  const box = canvas.getBoundingClientRect()
  let best = Math.max(22, box.width * 0.029),
    index = -1
  mapTargets.forEach((den, id) => {
    const dx = box.left + box.width * (0.5 + den.x / landWidth) - event.clientX
    const dy = box.top + box.height * (0.5 + den.y / landDepth) - event.clientY
    const d = Math.hypot(dx, dy)
    if (d < best) {
      best = d
      index = id
    }
  })
  return index
}

export function huntInfo(state: Snapshot, id: number) {
  if (id < 0) {
    const names = ranks.map((r) => `<b style="color:${r.color}">● ${tr(r.label)}</b>`).join('　')
    return (
      names +
      '<br>' +
      (en
        ? 'Tap a beast or a gold star to track it. Gray means the pack is gone.'
        : '点兽头看掉落，点金星追踪补给。灰色兽头显示刷新时间。')
    )
  }
  if (id === dens.length + sites.length)
    return en
      ? 'Beast Valley · Foes come from the east. Build towers on the hills.'
      : '妖兽山谷 · 妖兽从东边不断来袭。占据两侧高地，点击箭塔升级。'
  if (id >= dens.length) {
    const site = sites[id - dens.length],
      prize = supplies[site.kind]
    const reward = state.looted.has(site.name)
      ? en
        ? 'Opened'
        : '已开启'
      : tr(prize.label) + ' +' + prize.amount
    const metres = Math.round(dist(chest(site), state.p) / 10)
    return (
      `<b style="color:#ffda79">✦ ${tr(site.name)}</b>　${metres} m　${reward}<br>` +
      (en
        ? 'Follow the arrow. Land or walk up to the chest. Tap again to stop.'
        : '跟随箭头靠近箱子，飞行中请先降落。再点一次取消标记。')
    )
  }
  const d = dens[id],
    r = ranks[d.tier]
  const live = state.mobs.filter((m) => m.den === id)
  const left = state.respawns[id]
  const moving = left && left <= state.time
  const status = left
    ? moving
      ? en
        ? 'Step away to let them return'
        : '离开营地后刷新'
      : (en ? 'Back in ' : '刷新 ') + timeLeft(left, state.time)
    : live.length + '/' + d.pack.length
  const pack = d.pack.map((type) => (!en && type === '兽' ? '野狼' : tr(type))).join(' · ')
  const gold = live.reduce((total, m) => total + (m.leader ? r : guardReward).gold, 0)
  const xp = live.reduce((total, m) => total + (m.leader ? r : guardReward).xp, 0)
  const rewards = en ? gold + ' gold · ' + xp + ' XP left' : '剩余 ' + gold + ' 金币 · ' + xp + ' 经验'
  const prizes =
    d.tier === 0
      ? ''
      : !live.some((m) => m.leader)
        ? en
          ? ' · Leader down'
          : ' · 头领已击败'
        : en
          ? ' · Leader drop · ' + r.chance + '% gear, else ' + (d.tier === 1 ? 'gems or ore' : '3 gems')
          : ' · 头领掉落 ' + r.chance + '% 装备，其余为' + (d.tier === 1 ? '星晶或矿石' : '3 星晶')
  return (
    `<b style="color:${r.color}">${tr(d.name)} · ${tr(r.label)}</b>　${Math.round(dist(d, state.p) / 10)} m　${status}<br>${pack} · ${rewards}${prizes}<br>` +
    (en ? 'Tap again to stop tracking.' : '再点一次取消标记。')
  )
}
