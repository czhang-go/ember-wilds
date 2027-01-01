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
export function tankTurret() {
  const color = paint[0],
    s = new Sculpt()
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
export function barrel(mode: number) {
  const s = new Sculpt(),
    small = mode === 5,
    length = small ? 29 : 61
  const r = small ? 2.7 : 4.4
  for (const k of small ? sides : [0]) {
    const x = k * 7
    const tube = (z: number, end: number, r1: number, r2: number, color: number) =>
      s.rod(color, v(x, 0, z), v(x, 0, end), r1, r2, 10)
    tube(0, length - 4, r, r, steel)
    tube(2, length * 0.52, r * 1.65, r * 1.35, iron)
    tube(length * 0.5, length * 0.58, r * 1.46, r * 1.46, brass)
    tube(length - 11, length, r * 1.3, r * 1.36, iron)
    tube(length - 5, length - 3, r * 1.4, r * 1.4, brass)
    tube(length, length + 0.5, r * 0.82, r * 0.82, black)
  }
  return { shape: s, length }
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
