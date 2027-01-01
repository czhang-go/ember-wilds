import * as T from 'three'
import { Sculpt, v } from './sculpt'

export const iron = 0x303942,
  steel = 0x76838b,
  brass = 0xe5a34c,
  black = 0x17232c,
  enamel = 0xf5ddac,
  ice = 0x8afafa,
  orange = 0xff6518
export const paint = [0x668354, 0xc34224, 0x376acc, 0x189b90, 0xf6ac26, 0x479ad8]
export const sides = [-1, 1]
const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.58 })
export function mount(parent: T.Object3D, shape: Sculpt, name: string) {
  const mesh = new T.Mesh(shape.geometry(), metal)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.layers.enable(1)
  parent.add(mesh)
  return mesh
}
export function joint(parent: T.Object3D, name: string) {
  const g = new T.Group()
  g.name = name
  parent.add(g)
  return g
}

function hatch(s: Sculpt, x: number, y: number, z: number, r: number) {
  s.rod(iron, v(x, y, z), v(x, y + 3, z), r, r, 12)
    .rod(brass, v(x, y + 3, z), v(x, y + 4, z), r * 0.87, r * 0.87, 12)
    .rod(steel, v(x, y + 4, z), v(x, y + 5, z), r * 0.71, r * 0.71, 12)
    .block(iron, x, y + 6, z, r, 2, 3)
}
function visor(s: Sculpt, w: number, y: number, z: number) {
  s.block(black, 0, y, z, w, 10, 7)
    .block(ice, 0, y + 1, z + 4, w * 0.78, 4, 2)
    .block(enamel, 0, y + 6, z, w + 2, 2, 8)
}
export function hull() {
  const s = new Sculpt()
    .block(iron, 0, 16, 0, 39, 17, 66)
    .profile(
      paint[0],
      [
        [-37, 12, 5, -21],
        [-26, 24, 10, -23],
        [16, 25, 10, -23],
        [35, 18, 7, -20],
      ],
      8,
      true,
    )
    .block(black, 0, 31, -22, 24, 3, 17)
  for (let i = 0; i < 5; i++) s.block(steel, 0, 33, -28 + i * 3.3, 21, 1, 1.4)
  for (const k of sides) {
    s.block(black, k * 24, 12, 0, 14, 19, 54)
    for (let i = -2; i <= 2; i++) {
      const z = i * 12
      s.rod(iron, v(k * 23, 12, z), v(k * 32, 12, z), i % 2 ? 7 : 9)
        .rod(steel, v(k * 32, 12, z), v(k * 33, 12, z), 5, 5, 10)
        .rod(brass, v(k * 33, 12, z), v(k * 34, 12, z), 2.4)
    }
    s.block(paint[0], k * 22, 27, 0, 13, 6, 53)
      .block(brass, k * 22, 30, 16, 13, 2, 5)
      .oval(enamel, k * 17, 22, 32, 4, 4, 3)
      .rod(iron, v(k * 15, 23, -29), v(k * 15, 37, -31), 3)
      .rod(black, v(k * 15, 36, -31), v(k * 15, 38, -31), 2)
  }
  return s
}
export function upper(mode: number) {
  const color = paint[mode],
    s = new Sculpt()
  if (!mode) {
    s.profile(
      iron,
      [
        [-5, 20, 21],
        [0, 21, 21],
        [3, 19, 20],
      ],
      14,
    )
      .profile(
        color,
        [
          [1, 21, 21],
          [9, 22, 21],
          [17, 16, 15, -2],
        ],
        12,
      )
      .block(iron, 0, 10, 17, 20, 13, 12)
      .block(brass, 0, 10, 23, 16, 11, 3)
      .block(black, 9, 16, 9, 9, 6, 5)
      .block(ice, 9, 17, 12, 7, 3, 2)
      .rod(iron, v(-13, 11, -9), v(-15, 37, -12), 1.5, 0.5)
      .oval(orange, -15, 37, -12, 1.5, 2, 1.5)
    hatch(s, -3, 17, -4, 10)
    return s
  }
  const heavy = mode === 1,
    aqua = mode === 3
  const w = heavy ? 25 : aqua ? 23 : 18
  s.profile(
    iron,
    [
      [-17, 12, 11],
      [-6, w - 2, 15],
      [9, w, 16],
    ],
    10,
  )
    .profile(
      color,
      [
        [-9, w - 4, 15, 2],
        [3, w, 19, 3],
        [13, w - 3, 14, -1],
      ],
      12,
    )
    .block(black, 0, 0, -16, 23, 24, 8)
    .oval(iron, 0, 15, 1, 14, 12, 13, 0, 0, 10)
    .oval(color, 0, 20, -1, 14, 10, 13, 0, 0, 10)
    .block(brass, 0, 28, -1, 4, 3, 18)
  visor(s, 24, 17, 11)
  for (const k of sides) {
    s.block(steel, k * 8, -1, -21, 7, 20, 5)
      .rod(black, v(k * w, 3, 0), v(k * (w + 9), 3, 0), 9)
      .oval(color, k * (w + 7), 7, 1, heavy ? 14 : 10, 11, 17, 0, 0, 8)
      .block(enamel, k * (w + 7), 15, 4, 4, 4, 15)
      .block(brass, k * 8, -1, 18, 4, 15, 5, k * 0.76)
    if (heavy) {
      s.block(iron, k * 33, 7, -7, 19, 22, 29)
        .block(color, k * 33, 17, -6, 19, 5, 28)
        .block(brass, k * 33, 20, -10, 19, 2, 5)
        .rod(black, v(k * 16, 5, -13), v(k * 16, 27, -16), 4)
        .rod(steel, v(k * 16, 23, -16), v(k * 16, 27, -16), 4.4)
    } else if (aqua) {
      s.rod(color, v(k * 28, -4, -20), v(k * 28, -4, 19), 9, 7, 10)
        .rod(enamel, v(k * 28, -4, 18), v(k * 28, -4, 29), 7, 1, 10)
        .rod(iron, v(k * 28, -4, -25), v(k * 28, -4, -18), 8)
        .oval(ice, k * 28, -4, -26, 5, 5, 2)
        .block(enamel, k * 27, 7, -15, 3, 21, 10, -k * 0.25, 0, -0.55)
    } else {
      s.rod(iron, v(k * 13, 6, -10), v(k * 19, 15, -27), 7, 5)
        .oval(ice, k * 19, 15, -28, 4, 4, 4)
        .rod(brass, v(k * 9, 17, -2), v(k * 21, 35, -14), 3, 0.4)
    }
  }
  return s
}
export function barrel(mode: number) {
  const s = new Sculpt(),
    heavy = mode === 1,
    small = mode === 5,
    length = small ? 29 : heavy ? 62 : mode === 3 ? 47 : 61
  const r = small ? 2.7 : heavy ? 6 : 4.4
  for (const k of heavy || small ? sides : [0]) {
    const x = k * (heavy ? 33 : 7)
    const tube = (z: number, end: number, r1: number, r2: number, color: number) =>
      s.rod(color, v(x, 0, z), v(x, 0, end), r1, r2, 10)
    tube(0, length - 4, r, r, steel)
    tube(2, length * 0.52, r * 1.65, r * 1.35, iron)
    tube(length * 0.5, length * 0.58, r * 1.46, r * 1.46, brass)
    tube(length - 11, length, r * 1.3, r * 1.36, iron)
    tube(length - 5, length - 3, r * 1.4, r * 1.4, mode === 3 ? ice : brass)
    tube(length, length + 0.5, r * 0.82, r * 0.82, black)
  }
  return { shape: s, length }
}
export function swordArm() {
  const s = new Sculpt()
    .rod(iron, v(0, 0, 0), v(0, -19, 5), 5, 6)
    .oval(steel, 0, -19, 5, 7, 7, 7)
    .rod(paint[2], v(0, -19, 5), v(0, -11, 27), 7, 5)
    .block(brass, 0, -11, 26, 6, 24, 5)
    .profile(
      steel,
      [
        [26, 3, 8, 11],
        [64, 2, 7, 9],
        [82, 0.3, 0.4, 2],
      ],
      4,
      true,
    )
    .rod(ice, v(0, -17, 28), v(0, -13, 64), 2, 2.7)
    .rod(ice, v(0, -13, 64), v(0, -2, 83), 2.7, 0.2)
  return s
}

export function leg(parent: T.Group, mode: number, k: number, j: number) {
  const amphibious = mode === 3,
    r = mode === 1 ? 8 : mode === 2 ? 6 : 5
  const upper = mount(
    parent,
    new Sculpt()
      .rod(iron, v(), v(0, 20), r, r * 0.8)
      .rod(brass, v(4, 1, 4), v(4, 17, 4), 2.5, 2)
      .oval(steel, 0, 19, 0, r + 1, 5, r + 1),
    'hip',
  )
  const lower = mount(
    parent,
    new Sculpt()
      .rod(black, v(), v(0, 20), r * 0.9, r * 0.9)
      .rod(paint[mode], v(0, 2, 0), v(0, 15, 0), r + 2, r + 1, 8)
      .rod(enamel, v(0, 4, 0), v(0, 7, 0), r + 2.2, r + 2.2, 8),
    'shin',
  )
  const shoe = mount(
    parent,
    new Sculpt()
      .profile(
        iron,
        [
          [-4, r + 3, amphibious ? 18 : 13, 2],
          [0, r + 3, amphibious ? 19 : 14, 3],
          [6, r, 11],
        ],
        8,
      )
      .block(amphibious ? enamel : paint[mode], 0, 2, 9, 2 * r + 1, 7, 10, 0, 0, 0.22),
    'foot',
  )
  return { upper, lower, shoe, k, j }
}

export function robot(collector: boolean) {
  const s = new Sculpt(),
    color = paint[collector ? 4 : 5]
  s.profile(
    iron,
    [
      [-11, 7, 7],
      [-6, 14, 12],
      [6, 14, 13],
    ],
    10,
  )
    .profile(
      color,
      [
        [-4, 14, 13],
        [6, 15, 14],
        [12, 10, 9],
      ],
      12,
    )
    .block(enamel, 0, 12, 0, 5, 2, 18)
    .rod(iron, v(6, 8, -5), v(10, 21, -7), 1)
    .oval(collector ? orange : ice, 10, 21, -7, 2.8, 2.8, 2.8)
  visor(s, 20, 3, 11)
  for (const k of sides) {
    s.rod(steel, v(k * 9, 0, 0), v(k * 19, 0, 0), 3)
      .rod(iron, v(k * 19, -5, 0), v(k * 19, 3, 0), 7, 9, 10)
      .rod(color, v(k * 19, 2, 0), v(k * 19, 5, 0), 9, 9, 10)
      .rod(black, v(k * 19, 5, 0), v(k * 19, 6, 0), 7)
      .oval(ice, k * 19, -6, 0, 5, 3, 5)
  }
  if (collector) s.block(iron, 0, 0, -12, 19, 19, 8).block(brass, 0, 0, -17, 13, 11, 3)
  return s
}
export function saw() {
  const shape = new Sculpt().rod(steel, v(-1.5, 0, 0), v(1.5, 0, 0), 10, 10, 16)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    shape.block(enamel, 0, 10 * Math.cos(a), 10 * Math.sin(a), 2, 4, 3, 0, 0, a + 0.35)
  }
  return shape.rod(iron, v(-3, 0, 0), v(3, 0, 0), 4)
}
