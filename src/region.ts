import { dens } from './hunts'
import type { Resource } from './ecs'
import { clamp, dist, randomStream, tau } from './math'
import { landWidth, landDepth, flat, limitX, limitY, river, shore } from './terrain'

export const sites = [
  { name: '金穗磨坊', kind: 'mill', x: -1180, y: -173 },
  { name: '松风石门', kind: 'ruin', x: 988, y: -460 },
  { name: '湖畔猎营', kind: 'camp', x: 1080, y: 689 },
  { name: '霜石矿场', kind: 'mine', x: -2070, y: -684 },
  { name: '月湾遗迹', kind: 'ruin', x: 790, y: -1440 },
  { name: '花谷磨坊', kind: 'mill', x: 2220, y: 386 },
  { name: '落日矿场', kind: 'mine', x: 1155, y: 1420 },
  { name: '赤枫猎营', kind: 'camp', x: -1484, y: 1519 },
  { name: '雪松堡', kind: 'keep', x: 110, y: -2420 },
  { name: '日轮神殿', kind: 'sun', x: -3130, y: -535 },
  { name: '繁星台', kind: 'stars', x: 3240, y: -690 },
  { name: '白帆灯塔', kind: 'beacon', x: 1760, y: 2450 },
  { name: '寒铁矿场', kind: 'mine', x: -2000, y: -2660 },
  { name: '流沙磨坊', kind: 'mill', x: -3040, y: 1400 },
  { name: '花海猎营', kind: 'camp', x: 3490, y: 2035 },
  { name: '沉船石门', kind: 'ruin', x: -2180, y: 2600 },
] as const
export type Site = (typeof sites)[number]
export const supplies = {
  keep: { item: 1, amount: 18, label: '矿石' },
  sun: { item: 2, amount: 24, label: '金币' },
  stars: { item: 4, amount: 1, label: '星晶' },
  beacon: { item: 0, amount: 20, label: '木材' },
  mill: { item: 3, amount: 2, label: '鲜肉' },
  camp: { item: 0, amount: 8, label: '木材' },
  mine: { item: 1, amount: 8, label: '矿石' },
  ruin: { item: 2, amount: 12, label: '金币' },
}
export const chest = (s: Site) => ({ x: s.x + 43, y: s.y + 82 })

// Hand-authored lanes follow the valleys and connect on level bridge approaches.
export const paths: number[][][] = [
  [
    [-2470, -95],
    [-1910, 18],
    [-1510, -40],
    [-1050, 0],
    [-610, 0],
    [-220, 0],
    [0, 0],
    [450, 5],
    [770, -16],
    [1160, 0],
    [1580, 73],
    [1930, -12],
    [2490, 56],
  ],
  [
    [0, 0],
    [-168, 325],
    [-143, 590],
    [-165, 950],
    [-42, 1230],
    [265, 1430],
    [620, 1450],
    [1230, 1525],
  ],
  [
    [-143, 590],
    [-570, 590],
    [-940, 666],
    [-1440, 625],
    [-1710, 442],
    [-1910, 18],
  ],
  [
    [-1440, 625],
    [-1410, 1030],
    [-1330, 1310],
    [-993, 1430],
    [-630, 1430],
    [-244, 1430],
    [265, 1430],
  ],
  [
    [-1330, 1310],
    [-1390, 1620],
    [-1800, 1700],
    [-2270, 1590],
  ],
  [
    [-1510, -40],
    [-1490, -460],
    [-1540, -820],
    [-1330, -1200],
    [-884, -1280],
    [-575, -1280],
    [-194, -1280],
    [340, -1320],
    [835, -1350],
  ],
  [
    [-1490, -460],
    [-1840, -548],
    [-2100, -585],
  ],
  [
    [-884, -1280],
    [-970, -1580],
    [-1570, -1660],
  ],
  [
    [0, 0],
    [153, -145],
    [201, -340],
    [530, -397],
    [1040, -358],
  ],
  [
    [-216, 0],
    [-185, -377],
    [135, -738],
    [537, -815],
    [990, -774],
    [1400, -648],
    [1580, 73],
  ],
  [
    [537, -815],
    [725, -1080],
    [835, -1350],
    [1090, -1710],
    [1860, -1740],
    [2160, -1380],
    [2100, -943],
    [1580, -878],
    [1400, -648],
  ],
  [
    [1400, -648],
    [1780, -520],
    [2210, -495],
  ],
  [
    [1160, 0],
    [1310, 242],
    [1180, 541],
    [1198, 791],
    [1385, 1114],
    [1610, 1452],
    [2080, 1580],
  ],
  [
    [1310, 242],
    [920, 225],
    [585, 232],
  ],
  [
    [1198, 791],
    [913, 1014],
    [456, 1040],
    [113, 969],
    [-165, 950],
  ],
  [
    [1930, -12],
    [2020, 295],
    [2170, 493],
    [2315, 910],
    [2080, 1580],
  ],
  [
    [-1910, 18],
    [-2310, 439],
    [-2375, 1071],
    [-2270, 1590],
  ],
  // The outer road loops back to the valley from all four directions.
  [
    [-2470, -95],
    [-2760, -44],
    [-3550, -20],
    [-3610, -1100],
    [-3520, -2060],
    [-2440, -2240],
    [-1530, -2260],
    [-720, -2270],
    [-235, -2270],
    [210, -2270],
    [1410, -2150],
    [2350, -2200],
    [3510, -2260],
    [3690, -1120],
    [3660, 45],
    [3020, 10],
    [2490, 56],
  ],
  [
    [-3550, -20],
    [-3530, 803],
    [-3590, 1540],
    [-3490, 2080],
    [-2390, 2040],
    [-1540, 1970],
    [-850, 2040],
    [-655, 2330],
    [-172, 2330],
    [-70, 2010],
    [590, 1930],
    [1380, 2040],
    [2190, 1960],
    [3010, 2110],
    [3535, 2165],
    [3640, 2010],
    [3730, 900],
    [3660, 45],
  ],
  [
    [-1530, -2260],
    [-915, -2000],
    [-884, -1280],
  ],
  [
    [1090, -1710],
    [1410, -2150],
    [1670, -2590],
    [2560, -2580],
  ],
  [
    [-1540, -820],
    [-1550, -1030],
    [-1960, -1120],
    [-2500, -1120],
    [-3180, -1040],
    [-3610, -1100],
  ],
  [
    [-2375, 1071],
    [-2540, 1250],
    [-2890, 1520],
    [-3590, 1540],
  ],
  [
    [-2270, 1590],
    [-2390, 2040],
    [-2320, 2600],
    [-2950, 2580],
  ],
  [
    [-993, 1430],
    [-850, 2040],
  ],
  [
    [620, 1450],
    [590, 1930],
  ],
  [
    [2080, 1580],
    [2190, 1960],
    [1690, 2150],
    [1580, 2540],
    [1350, 2740],
    [1380, 2040],
  ],
  [
    [2315, 910],
    [2490, 1020],
    [2500, 1710],
    [2530, 1990],
    [3010, 2110],
  ],
  [
    [3020, 10],
    [2960, 380],
    [3660, 510],
    [3730, 900],
  ],
  [
    [2100, -943],
    [2500, -1270],
    [2800, -1540],
    [3690, -1120],
  ],
  // Ramp roads and the last approaches to the landmark chests.
  [
    [-2760, -44],
    [-2510, -235],
    [-2520, -585],
    [-2800, -496],
    [-3087, -453],
  ],
  [
    [-3530, 803],
    [-3060, 740],
  ],
  [
    [-1530, -2260],
    [-1020, -2270],
    [-1030, -2560],
    [-1957, -2578],
  ],
  [
    [2490, 56],
    [2590, -530],
    [2900, -610],
    [3283, -608],
  ],
  [
    [3640, 2010],
    [3480, 1710],
    [2850, 1710],
  ],
  [
    [-172, 2330],
    [380, 2440],
    [880, 2490],
  ],
  [
    [1580, 2540],
    [1803, 2532],
  ],
  [
    [-2320, 2600],
    [-2290, 2720],
    [-2137, 2682],
  ],
  [
    [-2890, 1520],
    [-2997, 1482],
  ],
]
// Bake distances once. Paths, resource clearance and ground texture share this field.
const step = 6,
  cols = landWidth / step + 1,
  rows = landDepth / step + 1
const trails = new Float32Array(cols * rows).fill(500)
for (const [k, path] of paths.entries()) {
  for (let j = 1; j < path.length; j++) {
    const [ax, ay] = path[j - 1],
      [bx, by] = path[j],
      dx = bx - ax,
      dy = by - ay
    const width = k === 0 ? 44 : k < 6 ? 32 : 24
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) + landWidth / 2 - 180) / step))
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) + landDepth / 2 - 180) / step))
    for (let row = y0; row < rows && row * step - landDepth / 2 < Math.max(ay, by) + 180; row++)
      for (let col = x0; col < cols && col * step - landWidth / 2 < Math.max(ax, bx) + 180; col++) {
        const x = col * step - landWidth / 2 - ax,
          y = row * step - landDepth / 2 - ay
        const f = clamp((x * dx + y * dy) / (dx * dx + dy * dy), 0, 1)
        const index = row * cols + col
        trails[index] = Math.min(trails[index], Math.hypot(x - dx * f, y - dy * f) - width)
      }
  }
}
export function trail(x: number, y: number) {
  const u = (x + landWidth / 2) / step,
    v = (y + landDepth / 2) / step
  const i = Math.floor(u),
    j = Math.floor(v)
  if (i < 0 || j < 0 || i >= cols - 1 || j >= rows - 1) return 500
  const at = i + j * cols,
    f = u - i,
    h = v - j
  return (
    (trails[at] * (1 - f) + trails[at + 1] * f) * (1 - h) +
    (trails[at + cols] * (1 - f) + trails[at + cols + 1] * f) * h
  )
}

// Grove centre, radii, target tree count and dominant species.
export const groves: [number, number, number, number, number, NonNullable<Resource['grove']>][] = [
  [-165, -594, 151, 198, 8, 'pine'],
  [566, -552, 199, 98, 6, 'pine'],
  [853, -226, 175, 60, 5, 'birch'],
  [-943, 332, 214, 105, 8, 'maple'],
  [-1106, 954, 165, 123, 7, 'pine'],
  [553, 1144, 200, 104, 6, 'birch'],
  [1464, 482, 199, 219, 12, 'maple'],
  [-1517, 210, 165, 145, 8, 'birch'],
  [-2080, -1380, 314, 230, 17, 'pine'],
  [-1920, -220, 269, 127, 10, 'maple'],
  [-2214, 450, 267, 207, 13, 'birch'],
  [-1665, 1585, 237, 153, 10, 'maple'],
  [-730, 1768, 224, 139, 10, 'birch'],
  [-725, -1636, 206, 218, 10, 'pine'],
  [244, -1627, 376, 216, 17, 'pine'],
  [1040, -1007, 261, 138, 11, 'birch'],
  [2232, -1660, 208, 187, 10, 'pine'],
  [1962, -635, 247, 133, 10, 'pine'],
  [1804, 388, 181, 241, 9, 'birch'],
  [2290, 1308, 201, 171, 10, 'maple'],
  [789, 1812, 245, 101, 8, 'birch'],
  [1520, 1638, 192, 195, 12, 'maple'],
  [168, -960, 105, 114, 4, 'maple'],
  [1336, -316, 116, 169, 6, 'pine'],
  [137, 518, 91, 161, 5, 'birch'],
  [-682, -377, 77, 191, 5, 'pine'],
  [-3420, -2570, 310, 260, 16, 'pine'],
  [-2540, -2740, 230, 210, 12, 'pine'],
  [-1570, -2780, 312, 160, 13, 'pine'],
  [-623, -2700, 233, 204, 10, 'pine'],
  [310, -2680, 220, 204, 13, 'pine'],
  [1570, -2630, 220, 265, 13, 'pine'],
  [2200, -2750, 320, 175, 15, 'pine'],
  [3260, -2640, 336, 249, 17, 'pine'],
  [-3530, -1710, 220, 285, 10, 'maple'],
  [-2790, -1170, 201, 174, 8, 'birch'],
  [-2870, -817, 208, 160, 9, 'maple'],
  [-3440, 315, 260, 202, 10, 'maple'],
  [-2820, 821, 211, 206, 10, 'maple'],
  [-3090, 1730, 398, 134, 13, 'birch'],
  [2880, -1840, 307, 228, 15, 'birch'],
  [3400, -1320, 287, 275, 13, 'maple'],
  [3010, -856, 190, 148, 9, 'birch'],
  [3150, -207, 326, 167, 12, 'birch'],
  [2730, 364, 200, 292, 12, 'birch'],
  [3530, 700, 199, 267, 14, 'maple'],
  [2720, 1260, 247, 198, 13, 'birch'],
  [3370, 1380, 300, 200, 12, 'birch'],
  [-3600, 2630, 218, 315, 14, 'birch'],
  [-2820, 2270, 292, 228, 13, 'pine'],
  [-2250, 2430, 177, 236, 12, 'maple'],
  [-815, 2625, 190, 240, 10, 'birch'],
  [160, 2760, 285, 171, 12, 'birch'],
  [940, 2330, 223, 220, 14, 'birch'],
  [1590, 2770, 234, 164, 12, 'maple'],
  [3010, 2700, 302, 245, 16, 'birch'],
  [3530, 2490, 244, 273, 12, 'pine'],
]
export function resources() {
  const rng = randomStream(72),
    nodes: Resource[] = []
  function add(x: number, y: number, size: number, grove?: Resource['grove']) {
    const node: Resource = { x, y, size, type: grove ? '木' : '矿', grove, hp: 3, regrow: 0 }
    nodes.push(node)
    return node
  }
  // Two short stands near the camp keep the first harvest within reach.
  add(234, -110, 0.68, 'birch')
  add(-172, 139, 0.69, 'pine')
  add(-238, 203, 0.76, 'pine')
  add(218, 102, 1)
  add(-114, -123, 1)
  add(609, 664, 1.2)
  function clear(x: number, y: number, gap: number) {
    return (
      Math.abs(x) < limitX - 55 &&
      Math.abs(y) < limitY - 55 &&
      flat(x, y) &&
      shore(x, y) > 26 &&
      Math.abs(x - river(y)) > 133 &&
      Math.hypot(x, y) > 310 &&
      dens.every((d) => dist(d, { x, y }) > 116) &&
      sites.every((s) => dist(s, { x, y }) > 158) &&
      nodes.every((n) => (n.x - x) ** 2 + (n.y - y) ** 2 > gap * gap)
    )
  }
  for (const [x, y, crystal] of [
    [510, -305],
    [775, -334],
    [-1120, 345],
    [-773, -206],
    [358, 433],
    [815, 292],
    [-839, 740],
    [-2220, -750, true],
    [-2020, -494],
    [-1380, -1510, true],
    [563, -1650, true],
    [1630, -842],
    [2180, -360, true],
    [1680, 901],
    [988, 1350],
    [1293, 1500, true],
    [-1180, 1660, true],
    [-2180, 1413],
    [2320, 185],
    [10, 1500],
    [1080, 926],
    [-3220, -2700, true],
    [-1740, -2780],
    [410, -2540],
    [2200, -2710, true],
    [3600, -2540],
    [-3340, -740, true],
    [-2860, 495],
    [-3660, 1210],
    [-2590, 1730],
    [3140, -1860],
    [3340, -960, true],
    [2650, 680],
    [3030, 1710],
    [-3180, 2690, true],
    [-2290, 2290],
    [760, 2610],
    [2990, 2560, true],
  ] as const) {
    let placed = 0
    for (let i = 0; i < 34 && placed < 3; i++) {
      const a = rng() * tau,
        r = i === 0 ? 0 : 80 + rng() * 54
      const u = x + Math.cos(a) * r,
        v = y + Math.sin(a) * r
      if (!clear(u, v, 82) || trail(u, v) <= 32) continue
      const ore = add(u, v, 0.8 + rng() * 0.38)
      if (crystal && !placed) ore.crystal = true
      placed++
    }
  }
  for (const [x, y, rx, ry, count, grove] of groves) {
    let placed = 0
    for (let i = 0; i < count * 36 && placed < count; i++) {
      const a = rng() * tau,
        r = Math.sqrt(rng())
      const u = x + Math.cos(a) * r * rx,
        v = y + Math.sin(a) * r * ry
      if (!clear(u, v, 77) || trail(u, v) < 47) continue
      // The camera looks north. Keep the projected canopy off the path behind each trunk.
      const clearance = Math.min(trail(u, v - 55), trail(u, v - 110))
      if (clearance < 14) continue
      const size = Math.min(clearance < 47 ? 0.63 : 1, 0.64 + rng() * 0.26 + 0.1 * (1 - r))
      add(u, v, size, grove)
      placed++
    }
  }
  return nodes.filter((n) => n.x < 340 || Math.abs(n.y) > 105 || n.crystal)
}
