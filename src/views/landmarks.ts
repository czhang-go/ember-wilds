import * as T from 'three'
import { chest, sites } from '../region'
import { height } from '../terrain'
import { randomStream, tau } from '../math'
import { Sculpt, v } from './sculpt'

const wood = 0x754024,
  beam = 0x492919,
  cut = 0xc48042,
  canvas = 0xffdf9b,
  slate = 0x294658,
  brass = 0xffbf47
const sides = [-1, 1]
function mill() {
  const s = new Sculpt()
  s.profile(
    0xd9b57e,
    [
      [0, 45, 45],
      [56, 37, 37],
      [103, 29, 29],
    ],
    12,
  )
  for (const [y, r] of [
    [5, 46],
    [49, 40],
    [93, 34],
  ])
    s.rod(wood, v(0, y), v(0, y + 6), r, r, 12)
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10
    s.rod(wood, v(44 * Math.sin(a), 0, 44 * Math.cos(a)), v(30 * Math.sin(a), 101, 30 * Math.cos(a)), 3)
  }
  s.block(beam, 0, 19, 43, 26, 36, 5).block(cut, 0, 18, 46, 19, 30, 3)
  for (const k of sides) s.block(slate, k * 25, 67, 24, 12, 18, 6, 0, k * 0.77)
  for (let i = 0; i < 5; i++)
    s.rod(i % 2 ? 0xab3c23 : 0xcb5228, v(0, 100 + i * 9), v(0, 112 + i * 9), 44 - i * 8, 32 - i * 8, 12)
  s.rod(brass, v(0, 139), v(0, 156), 3).block(0xf37429, 12, 151, 0, 24, 10, 2)
  // Two small wheat plots beside the mill, with a walking lane in between.
  const rng = randomStream(83)
  for (const k of sides) {
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 9; i++) {
        const x = k * (77 + i * 8) + rng() * 4,
          z = -45 + j * 12 + rng() * 6
        s.block(i % 3 ? 0xdda333 : 0xe7bc4d, x, 6, z, 7, 13 + rng() * 11, 9, 0.14 * k)
        s.oval(0xfada68, x, 16 + rng() * 5, z, 3, 6, 4, 0, -0.33)
      }
    for (let j = 0; j < 4; j++) s.block(wood, k * (70 + j * 28), 10, 45, 5, 28, 5)
    s.block(cut, k * 112, 17, 45, 88, 5, 4)
  }
  return s
}
function rotor() {
  const s = new Sculpt()
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4,
      u = Math.cos(a),
      w = Math.sin(a)
    s.block(wood, 40 * u, 40 * w, 0, 85, 5, 5, a)
    s.block(canvas, 52 * u - 10 * w, 52 * w + 10 * u, 0, 54, 16, 2, a)
    for (let j = 24; j <= 81; j += 14) s.block(cut, j * u - 10 * w, j * w + 10 * u, 2, 2, 19, 2, a)
  }
  return s.rod(brass, v(0, 0, -24), v(0, 0, 7), 9, 7, 12)
}
function ruin() {
  const s = new Sculpt()
  const stone = [0x889189, 0x7a8382, 0xa99f88]
  for (const k of sides) {
    s.block(stone[0], k * 39, 6, 0, 37, 14, 44)
    for (let i = 0; i < 4; i++)
      s.block(stone[i % 3], k * 39, 19 + i * 15, 0, 26, 14, 29, 0, 0.045 * k * i)
    s.block(stone[2], k * 39, 74, 0, 36, 9, 34)
    for (let j = 0; j < 5; j++) {
      const a = ((j + 0.5) * Math.PI) / 10
      s.block(stone[j % 3], k * 39 * Math.cos(a), 78 + 39 * Math.sin(a), 0, 27, 12, 30, k * a)
    }
    s.block(0x4b6344, 39 * k, 80, 0, 33, 5, 37)
    s.block(0x666e69, k * 65, 10, 18, 24, 18, 28, 0.12 * k, 0.3)
  }
  s.block(0x4a565b, 0, 115, 16, 21, 21, 8, Math.PI / 4)
    .block(0x54ffeb, 0, 115, 21, 12, 12, 4, Math.PI / 4)
    .rod(0x586064, v(0, 0), v(0, 18), 31, 23)
    .rod(0x42bfc6, v(0, 17), v(0, 42), 7, 16, 6)
    .rod(0x86fff1, v(0, 42), v(0, 68), 16, 0.3, 6)
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8
    s.block(stone[j % 3], Math.cos(a) * 71, 1, Math.sin(a) * 61, 20, 4, 16, 0, -a)
  }
  return s
}
function camp() {
  const s = new Sculpt()
  s.profile(
    0xb8522c,
    [
      [0, 52, 47],
      [13, 45, 41],
      [55, 22, 21],
      [83, 5, 5],
    ],
    10,
  )
    .rod(canvas, v(0, 28), v(0, 38), 39, 33, 10)
    .block(beam, 0, 15, 40, 23, 30, 6)
  for (const k of sides) {
    s.rod(wood, v(51 * k, 0, 0), v(-8 * k, 100, 0), 3)
    s.rod(canvas, v(k * 19, 0, 45), v(0, 43, 28), 5, 3)
  }
  for (let j = 0; j < 3; j++) {
    const y = j === 2 ? 17 : 6,
      x = -59 + j * 10
    s.rod(wood, v(x, y, 21), v(x, y, 65), 6).rod(0xe8b068, v(x, y, 65), v(x, y, 66), 5)
  }
  s.rod(beam, v(45, 0, -24), v(45, 114, -24), 3)
    .block(0xb44022, 61, 100, -24, 33, 26, 3)
    .block(brass, 60, 100, -22, 12, 12, 2, 0.785)
  return s
}
function mine() {
  const s = new Sculpt()
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4
    s.oval(
      i % 2 ? 0x685b55 : 0x8e8375,
      39 * Math.sin(a),
      16,
      -8 + 23 * Math.cos(a),
      34,
      35 + i * 4,
      25,
      0.16 * i,
      0.26 * i,
      5,
    )
  }
  s.block(0x221c1d, 0, 29, 38, 69, 59, 9)
  for (const k of sides) {
    s.block(wood, 33 * k, 33, 47, 11, 67, 10, 0.05 * k)
    s.block(cut, 25 * k, 52, 49, 9, 33, 8, -k * 0.74)
    s.block(slate, 12 * k, 3, 73, 4, 5, 72)
    s.block(0xffb328, 42 * k, 42, 49, 10, 15, 9)
  }
  for (let j = 0; j < 6; j++) s.block(wood, 0, 1, 53 + j * 11, 38, 3, 6)
  s.block(cut, 0, 68, 47, 98, 12, 12)
    .block(wood, 0, 17, 72, 31, 17, 29)
    .block(slate, 0, 26, 72, 34, 4, 32)
  for (let i = 0; i < 5; i++)
    s.oval(0x5beee2, Math.sin(i * 5) * 9, 29, 73 + Math.cos(i * 5) * 8, 6, 10, 5, 0.3 * i, 0.2 * i)
  return s
}
function supplyBox() {
  const s = new Sculpt().block(wood, 0, 10, 0, 39, 20, 25).block(cut, 0, 23, 0, 40, 9, 27)
  for (const k of sides) s.block(brass, k * 14, 15, 0, 4, 27, 29)
  return s.block(brass, 0, 16, 14, 9, 10, 4).block(beam, 0, 15, 17, 3, 5, 1)
}
export function landmarks(scene: T.Scene) {
  const shapes = {
    mill: mill().geometry(),
    ruin: ruin().geometry(),
    camp: camp().geometry(),
    mine: mine().geometry(),
  }
  const blades = rotor().geometry(),
    box = supplyBox().geometry()
  const mat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  function mesh(geo: T.BufferGeometry, x: number, y: number, z: number) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    m.layers.enable(1)
    scene.add(m)
    return m
  }
  const models = sites.map((s) => {
    const h = height(s.x, s.y),
      c = chest(s)
    mesh(shapes[s.kind], s.x, h, s.y)
    return {
      name: s.name,
      rotor: s.kind === 'mill' ? mesh(blades, s.x, h + 83, s.y + 51) : null,
      box: mesh(box, c.x, height(c.x, c.y), c.y),
    }
  })
  return (t: number, looted: ReadonlySet<string>) => {
    for (const m of models) {
      if (m.rotor) m.rotor.rotation.z = t * 0.59 + 0.4
      m.box.visible = !looted.has(m.name)
    }
  }
}
