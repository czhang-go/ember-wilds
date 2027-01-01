import { dens, ranks, timeLeft, guardReward } from '../hunts'
import { dist } from '../math'
import { en, tr } from '../i18n'
import { sites } from '../region'
import { bridges, landDepth, landWidth, lakes, river } from '../terrain'
import type { Snapshot } from '../simulation'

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
    const r = 12 * n.size
    const pine = n.grove === 'pine',
      maple = n.grove === 'maple'
    disc(x, y + 2, r + 2, '#152e23b8')
    if (pine) {
      for (let i = 0; i < 2; i++) {
        g.fillStyle = i ? '#548666' : '#133f35'
        g.beginPath()
        g.moveTo(x - r + i * 2, y + r * 0.8 - i * 3)
        g.lineTo(x, y - r * 1.5 + i)
        g.lineTo(x + r - i * 2, y + r * 0.8 - i * 3)
        g.fill()
      }
    } else {
      disc(x, y, r, maple ? '#a4482a' : '#406435')
      disc(x - 1, y - 3, r * 0.8, maple ? '#e38938' : '#93af46')
    }
  }
  for (const b of bridges) {
    const x = X(river(b)),
      y = Y(b)
    g.fillStyle = '#523921'
    g.fillRect(x - 24, y - 9, 48, 18)
    g.fillStyle = '#dca865'
    for (let i = -23; i < 24; i += 5) g.fillRect(x + i, y - 7, 4, 14)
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
  for (const l of lakes) text(l.x, l.y - (l === lakes[0] ? (en ? 180 : 116) : 0), l.name, '#c8ffff')
  for (const [x, y, name] of [
    [-1900, -1370, '苍松山脊'],
    [2040, -549, '东岩岭'],
    [-1030, 340, '西岭'],
    [790, -110, '双峰峡谷'],
    [20, 1650, '南风草甸'],
    [0, -1700, '北境林海'],
    [1114, 1030, '湖岸草原'],
  ] as const)
    text(x, y, name, '#f1ebc5', 20)
  for (const [x, y, side] of [
    [286, -372, 1],
    [1030, 260, -1],
    [-795, 370, -1],
    [-107, -945, 1],
    [-700, 988, -1],
    [-1730, -502, -1],
    [1750, -496, 1],
    [763, 1450, 1],
    [-1240, -1570, -1],
  ] as const)
    text(x, y, side > 0 ? '→' : '←', '#ffda81', 27)
  for (const site of sites) {
    const color = state.looted.has(site.name) ? '#c6cec1' : '#ffd074'
    // Keep the mine and ruin captions clear of their nearby crystal veins.
    const dy = site.name === '霜石矿场' ? -335 : -98
    const dx = site.name === '月湾遗迹' ? 160 : 0
    text(site.x + dx, site.y + dy, site.name, color, 23)
    text(site.x, site.y + 45, state.looted.has(site.name) ? '✓' : '✦', color, 31)
  }
  text(50, -192, '机械库', '#f7eac0', 20)
  text(0, 135, '营火', '#ffcd62')
  disc(X(0), Y(0), 11, '#732d17')
  disc(X(0), Y(0), 7, '#ff7843')
  for (const m of state.mobs) if (m.raid) disc(X(m.x), Y(m.y), 8, '#ff5f50')
  for (const actor of state.party)
    if (actor !== state.p) {
      disc(X(actor.x), Y(actor.y), 9, '#75f4fb')
      text(actor.x, actor.y - 95, 'P' + actor.seat, '#75f4fb', 18)
    }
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
  for (const drop of state.drops) text(drop.x, drop.y - 110, '✦', '#fff2ae', 33)
  const x = X(state.p.x),
    y = Y(state.p.y)
  disc(x, y, 16, '#ffde6870')
  disc(x, y, 11, '#1e322a')
  disc(x, y, 8, '#ffdb48')
  disc(x, y, 4, '#fffce1')
}

export function denAt(canvas: HTMLCanvasElement, event: MouseEvent) {
  const box = canvas.getBoundingClientRect()
  let best = Math.max(22, box.width * 0.029),
    index = -1
  dens.forEach((den, id) => {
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
        ? 'Tap a beast mark to see prizes and follow the arrow. Gray marks show when beasts return.'
        : '点兽头看掉落并标记方向。灰色标记显示刷新时间。')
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
          ? ' · Leader drop · ' + r.chance + '% gear, else ' + (d.tier === 1 ? 'gems or ore' : '2 gems')
          : ' · 头领掉落 ' + r.chance + '% 装备，其余为' + (d.tier === 1 ? '星晶或矿石' : '2 星晶')
  return (
    `<b style="color:${r.color}">${tr(d.name)} · ${tr(r.label)}</b>　${Math.round(dist(d, state.p) / 10)} m　${status}<br>${pack} · ${rewards}${prizes}<br>` +
    (en ? 'Tap again to stop tracking.' : '再点一次取消标记。')
  )
}
