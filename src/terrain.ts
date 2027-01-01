// Coordinates are shared by the ground mesh, navigation and the atlas.
export const limitX = 3950,
  limitY = 3000
export const landWidth = (limitX + 100) * 2,
  landDepth = (limitY + 150) * 2
export const inBounds = (x: number, y: number) => Math.abs(x) <= limitX && Math.abs(y) <= limitY
export const workshopSite = { x: 47, y: -192 }
export const river = (y: number) => -420 + 60 * Math.sin(y / 210)
export const bridges = [-2270, -1280, 0, 590, 1430, 2330]
export function nearestBridge(y: number) {
  return bridges.reduce((best, b) => (Math.abs(b - y) < Math.abs(best - y) ? b : best))
}
export const lakes = [
  { name: '翡翠湖', x: 555, y: 645, rx: 388, ry: 264 },
  { name: '雾松湖', x: -1020, y: -660, rx: 325, ry: 260 },
  { name: '月湾湖', x: 1560, y: -1330, rx: 400, ry: 285 },
  { name: '芦苇泽', x: -1900, y: 1050, rx: 315, ry: 378 },
  { name: '镜花池', x: 1920, y: 1015, rx: 240, ry: 185 },
  { name: '冰镜湖', x: 1010, y: -2640, rx: 415, ry: 224 },
  { name: '琥珀泉', x: -2930, y: -1590, rx: 393, ry: 325 },
  { name: '星落湖', x: 3140, y: 955, rx: 415, ry: 344 },
  { name: '千帆湾', x: 2290, y: 2510, rx: 445, ry: 302 },
  { name: '莲叶泽', x: -1520, y: 2440, rx: 460, ry: 306 },
]
export const ridges = [
  // x bounds, y bounds, height, ramp end (-1 west or 1 east)
  [1490, 1880, 128, 326, 78, -1],
  [2070, 2450, 128, 326, 78, 1],
  [2590, 2890, 128, 339, 82, 1],
  [3080, 3550, 128, 339, 82, 1],
  [172, 1170, -650, -122, 105, -1],
  [300, 1150, 128, 336, 74, 1],
  [-1430, -685, 175, 506, 87, 1],
  [-220, 264, -1110, -790, 72, -1],
  [-1270, -590, 808, 1120, 66, 1],
  [-2470, -1610, -950, -340, 98, 1],
  [1630, 2350, -790, -250, 84, -1],
  [650, 1430, 1230, 1700, 91, -1],
  [-2080, -1130, -1800, -1430, 79, 1],
  [-3380, -2640, -970, -277, 92, 1],
  [-3360, -2600, 420, 1050, 83, -1],
  [-2330, -1150, -2900, -2400, 104, 1],
  [1820, 3130, -2860, -2380, 94, -1],
  [2710, 3480, -1090, -332, 85, -1],
  [2640, 3330, 1540, 1910, 92, 1],
  [-3370, -2570, 2270, 2800, 94, 1],
  [40, 1190, 2200, 2770, 100, -1],
]
const sat = (n: number) => Math.max(0, Math.min(1, n))
export function shore(x: number, y: number) {
  let result = Infinity
  for (const l of lakes) {
    const u = (x - l.x) / l.rx,
      v = (y - l.y) / l.ry
    if (Math.abs(u) > 1.4 || Math.abs(v) > 1.4) continue
    const a = Math.atan2(v, u)
    const d =
      (Math.hypot(u, v) -
        1 +
        0.085 * Math.sin(3 * a) +
        0.044 * Math.cos(5 * a) +
        0.025 * Math.sin(8 * a)) *
      l.ry
    result = Math.min(result, l === lakes[0] ? Math.max(d, 85 - Math.hypot(x - 609, y - 664)) : d)
  }
  return result
}
export function water(x: number, y: number) {
  return shore(x, y) < 0 || (Math.abs(x - river(y)) < 94 && !bridges.some((b) => Math.abs(y - b) < 65))
}
export function height(x: number, y: number) {
  for (const [west, east, north, south, peak, side] of ridges) {
    if (x < west - 32 || x > east + 32 || y < north - 32 || y > south + 32) continue
    const offset = 13 * Math.sin(x * 0.026) + 8 * Math.cos(x * 0.047)
    const cross = Math.min(y - north - offset, south + offset - y)
    const end = side < 0 ? east - x : x - west
    const ramp = side < 0 ? x - west : east - x
    return peak * sat(Math.min(cross / 47, (end + 11 * Math.sin(y * 0.04)) / 48, ramp / 235))
  }
  return 0
}
export function cliff(x: number, y: number) {
  const h = height(x, y)
  if (!h) return false
  return (
    Math.abs(height(x + 8, y) - height(x - 8, y)) > 11 ||
    Math.abs(height(x, y + 8) - height(x, y - 8)) > 11
  )
}
export function blocked(x: number, y: number) {
  return water(x, y) || cliff(x, y)
}
export function flat(x: number, y: number) {
  const h = height(x, y)
  for (let i = 0; i < 8; i++) {
    const u = x + 24 * Math.cos((i * Math.PI) / 4),
      v = y + 24 * Math.sin((i * Math.PI) / 4)
    if (water(u, v) || Math.abs(height(u, v) - h) > 6) return false
  }
  return !blocked(x, y)
}
// Wavy biome edges keep adjoining regions from forming straight bands.
export function biome(x: number, y: number) {
  if (y < -1960 + 58 * Math.sin(x / 154)) return 'snow'
  if (y > 1950 + 64 * Math.sin(x / 155)) return 'bay'
  if (x < -2520 + 59 * Math.sin(y / 143)) return 'dune'
  if (x > 2520 + 60 * Math.sin(y / 160)) return 'bloom'
  return 'woods'
}
export function district(x: number, y: number) {
  if (x > 1170 && Math.abs(y) < 360) return '妖兽山谷'
  if (Math.hypot(x - 609, y - 664) < 86) return '湖心岛'
  if (shore(x, y) < 70)
    return (
      lakes.find((l) => Math.abs(x - l.x) < l.rx + 120 && Math.abs(y - l.y) < l.ry + 120)?.name ?? '湖岸'
    )
  switch (biome(x, y)) {
    case 'snow':
      return '极光雪原'
    case 'bay':
      return '南海群湾'
    case 'dune':
      return '赤沙峡谷'
    case 'bloom':
      return '紫藤花林'
  }
  if (x < -1500 && y < -300) return '苍松山脊'
  if (x < -1400 && y < 550) return '金穗原'
  if (x < -1400 && y > 550) return '赤枫林'
  if (y < -1050) return x < -500 ? '霜石岭' : '北境林海'
  if (y > 1150) return x > 550 ? '落日台地' : '南风草甸'
  if (x > 1500) return y < 0 ? '东岩岭' : '花谷'
  if (height(x, y) > 45) return x < -550 ? '西岭' : y < 0 ? '松风高地' : '赤岩台地'
  if (x > 300 && Math.abs(y) < 150) return '双峰峡谷'
  return x < -500 ? '西岸林地' : '双桥营地'
}
// Cache passability for distant detours. Nearby trunks are handled by the local search.
const grid = new Map<number, boolean>()
type Point = { x: number; y: number }
export function terrainRoute(a: Point, b: Point) {
  const step = 22
  type Cell = Point & { i: number; j: number; score: number; cost: number; parent?: Cell }
  const open: Cell[] = [{ ...a, i: 0, j: 0, cost: 0, score: 0 }]
  const seen = new Set<number>()
  let best = open[0],
    distance = Infinity
  const gx = Math.round(a.x / step),
    gy = Math.round(a.y / step)
  for (let n = 0; open.length && n < 2000; n++) {
    let pick = 0
    for (let i = 1; i < open.length; i++) if (open[i].score < open[pick].score) pick = i
    const current = open[pick]
    open[pick] = open[open.length - 1]
    open.pop()
    const d = Math.hypot(current.x - b.x, current.y - b.y)
    if (d < distance) {
      best = current
      distance = d
    }
    if (d < step) break
    for (let i = current.i - 1; i <= current.i + 1; i++)
      for (let j = current.j - 1; j <= current.j + 1; j++) {
        const x = (gx + i) * step,
          y = (gy + j) * step,
          key = (gx + i) * 1000 + gy + j
        if (seen.has(key) || !inBounds(x, y)) continue
        if (!grid.has(key)) grid.set(key, blocked(x, y))
        if (grid.get(key) || blocked((x + current.x) / 2, (y + current.y) / 2)) continue
        seen.add(key)
        const cost = current.cost + Math.hypot(x - current.x, y - current.y)
        open.push({ i, j, x, y, cost, score: cost + Math.hypot(x - b.x, y - b.y), parent: current })
      }
  }
  const route: Point[] = []
  while (best.parent) {
    route.push({ x: best.x, y: best.y })
    best = best.parent
  }
  return route
}
