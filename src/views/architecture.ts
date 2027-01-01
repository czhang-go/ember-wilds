import { Sculpt, v } from './sculpt'
import { tau, randomStream } from '../math'

const oak = 0x884927,
  pine = 0xb9773d,
  cut = 0xf3b769,
  beam = 0x552f22,
  iron = 0x37404b,
  brass = 0xf5ad3a
const slate = [0x244459, 0x345e72, 0x406d7d, 0x35627b, 0x497e89]
const masonry = [0x86776b, 0xb09d86, 0x9e8e81, 0xb0a693, 0x958572]
const sides = [-1, 1]
const { PI, cos, sin } = Math

function barrel(s: Sculpt, x: number, z: number) {
  s.rod(oak, v(x, 0, z), v(x, 22, z), 10, 10, 10)
  for (const y of [4, 17]) s.rod(iron, v(x, y, z), v(x, y + 3, z), 10.6, 10.6, 10)
  s.rod(cut, v(x, 22, z), v(x, 23, z), 9, 9, 10)
  for (const i of [-1, 0, 1]) s.block(oak, x, 23, z + i * 4, 15, 1, 0.8)
}
export function workshopModel() {
  const s = new Sculpt(),
    rand = randomStream(281)
  // Limewashed gable, exposed oak frame and a recessed forge.
  s.block(0x7c7267, 0, 5, 0, 101, 13, 78)
    .block(0xe0b077, 0, 34, 0, 90, 51, 68)
    .block(beam, 0, 34, 35, 88, 48, 3)
    .block(0x321e1a, 0, 31, 37, 78, 44, 2)
  for (let i = 0; i < 9; i++) s.block(0xe5ba7e, 0, 60 + i * 4, 0, 91 - 10 * i, 4, 68)
  for (const k of sides) {
    for (const z of [-34, 0, 34]) s.block(beam, k * 45, 33, z, 6, 54, 6)
    s.block(oak, k * 46, 34, 0, 4, 6, 70)
    s.block(beam, 0, 58, k * 36, 101, 7, 6)
    s.block(oak, k * 16, 71, 36, 5, 33, 5, -k * 0.77)
    s.block(beam, 0, 77, k * 36, 6, 37, 6)
    s.block(pine, k * 40, 32, 55, 5, 63, 5)
    s.block(beam, k * 35, 48, 55, 4, 21, 5, k * 0.63)
    s.block(beam, k * 40, 11, 55, 7, 4, 7)
  }
  // Overlapping courses, lighter cut edges and ridge cap.
  for (const k of sides) {
    const slope = -k * 0.678
    s.block(beam, k * 28, 76, 0, 76, 6, 93, slope)
    for (let row = 0; row < 7; row++) {
      const x = 54 - row * 8
      for (let col = 0; col < 9; col++)
        s.block(
          slate[Math.floor(rand() * slate.length)],
          k * x,
          102 - x * 0.805 + rand() * 0.85,
          col * 10 - 40,
          12.5,
          3.8,
          9.85,
          slope + 0.055 * k,
        )
    }
    for (const z of [47, -47]) s.block(oak, 28 * k, 78, z, 77, 6, 5, slope)
    s.block(cut, 28 * k, 79, 50, 77, 2, 1.3, slope)
  }
  s.block(beam, 0, 102, 0, 8, 6, 102).block(pine, 0, 105, 0, 8, 3, 103)
  // Chimney masonry and stepped cap.
  s.block(0x764432, 28, 93, -16, 18, 49, 19)
  for (let i = 0; i < 6; i++)
    for (const k of sides)
      s.block(i % 2 ? 0xac6241 : 0xbd7750, 28 + 4.7 * k, 87 + 5 * i, -16, 9, 4.6, 20)
  s.block(0xd2b38c, 28, 117, -16, 23, 6, 24).block(iron, 28, 120, -16, 15, 1, 16)
  // Copper canopy and sign bearing crossed hammers.
  for (let i = 0; i < 9; i++) {
    s.block(i % 2 ? 0x9f371b : 0xc54d21, i * 10 - 40, 55, 51, 10, 3, 28, 0, 0, 0.31)
    s.block(i % 2 ? 0xbb4120 : 0xd86627, i * 10 - 40, 48, 64, 10, 7, 2)
  }
  s.block(cut, 0, 45, 65, 91, 2, 2)
  s.rod(beam, v(0, 74, 38), v(0, 74, 42), 14, 14, 10)
    .rod(brass, v(0, 74, 42), v(0, 74, 44), 12, 12, 10)
    .rod(iron, v(0, 74, 44), v(0, 74, 45), 10.5, 10.5, 10)
  for (const k of sides)
    s.block(cut, 0, 74, 46, 2, 18, 1, -k * 0.74).block(0xffecc1, k * 5, 79, 46, 7, 4, 2, -k * 0.74)
  // Illuminated hearth, workbench and a small iron anvil.
  s.block(0xb26036, 11, 23, 40, 31, 25, 9)
    .block(0xff6114, 11, 24, 46, 21, 15, 4)
    .block(0xffdb53, 11, 20, 48, 16, 9, 2)
    .block(iron, 11, 34, 45, 28, 4, 12)
    .block(beam, -15, 11, 51, 28, 17, 11)
    .block(pine, -15, 21, 51, 34, 4, 17)
    .block(iron, -15, 27, 51, 10, 9, 9)
    .block(iron, -15, 32, 51, 19, 5, 11)
    .rod(iron, v(-24, 32, 51), v(-34, 33, 51), 3, 0.2)
  barrel(s, -51, 30)
  barrel(s, 51, 14)
  return s.geometry()
}

export function factoryModel() {
  const s = new Sculpt()
  s.block(iron, 0, 5, 0, 76, 10, 64).block(0xb6542a, 0, 27, 0, 66, 38, 52)
  for (const k of sides) {
    s.block(iron, k * 29, 30, 26, 5, 44, 6)
    s.block(0x285569, k * 16, 51, 0, 35, 6, 61, 0, 0, k * 0.19)
    s.rod(iron, v(k * 20, 40, -12), v(k * 20, 90, -12), 8, 6, 10)
    for (const y of [70, 83]) s.rod(brass, v(k * 20, y, -12), v(k * 20, y + 5, -12), 7, 7, 10)
  }
  s.block(0x172936, 0, 22, 27, 38, 26, 3).block(0x79ffe8, 0, 40, 28, 32, 4, 3)
  for (let i = 0; i < 6; i++) s.block(i % 2 ? iron : brass, -15 + i * 6, 10, 34, 6, 3, 13)
  return s.geometry()
}
export function towerModel(kind?: number) {
  const s = new Sculpt()
  s.hipRoof(0x615753, -4, 26, 22, 28)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2,
        r = 23 - i
      for (const k of [-1, 0, 1]) {
        const side = k * r * 0.65
        s.block(
          masonry[(j + i + k + 2) % 5],
          r * sin(a) + side * cos(a),
          4 + 8 * i,
          r * cos(a) - side * sin(a),
          r * 0.64,
          7.6,
          5,
          0,
          a,
        )
      }
    }
  s.block(beam, 0, 26, 0, 46, 6, 46).block(beam, 0, 65, 0, 61, 7, 61)
  for (const k of sides)
    for (const j of sides) {
      s.block(oak, k * 18, 50, j * 18, 7, 54, 7)
      s.block(beam, k * 24, 81, j * 24, 5, 37, 5)
      s.rod(pine, v(k * 18, 49, j * 18), v(k * 29, 63, j * 29), 2.6)
    }
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2,
      x = sin(a),
      z = cos(a)
    for (const k of sides) s.block(k > 0 ? pine : oak, x * 20, 46, z * 20, 4, 50, 4, k * 0.81, a)
    s.block(oak, x * 27, 73, z * 27, 56, 12, 4, 0, a)
    s.block(cut, x * 28, 79, z * 28, 59, 3, 5, 0, a)
    s.block(beam, x * 23, 98, z * 23, 54, 5, 5, 0, a)
    for (const k of [-1, 0, 1])
      s.block(beam, x * 29 + 18 * k * z, 73, z * 29 - 18 * k * x, 3, 11, 3, 0, a)
  }
  s.block(0x38251e, 0, 84, 0, 30, 31, 30)
    .block(0xffad35, 0, 86, 16, 8, 13, 2)
    .block(beam, 0, 98, 0, 74, 4, 74)
    .block(brass, 0, 100, 0, 75, 2, 75)
  if (kind !== undefined) {
    const tone = [0x6eefff, 0xc58dff, 0xe26226, 0x81b647, 0xe9ac36][kind]
    s.block(tone, 0, 104, 0, 69, 7, 69)
    for (const k of sides) for (const j of sides) s.block(brass, 30 * k, 110, 30 * j, 7, 18, 7)
    if (kind === 0) {
      for (const i of [-1, 0, 1]) {
        const h = i === 0 ? 166 : 148
        s.rod(0x328aba, v(i * 14, 105, 0), v(i * 20, 127, 0), 6, 12, 5)
        s.rod(tone, v(i * 20, 127, 0), v(i * 28, h, 0), 12, 0.5, 5)
      }
    } else if (kind === 1) {
      s.rod(iron, v(0, 104, 0), v(0, 145, 0), 11, 6, 8)
      for (const y of [115, 125, 135]) s.rod(brass, v(0, y, 0), v(0, y + 4, 0), 18, 18, 12)
      s.oval(tone, 0, 151, 0, 14, 14, 14)
    } else if (kind === 2) {
      s.oval(iron, 0, 118, 0, 23, 19, 22)
      s.rod(iron, v(0, 118, 0), v(47, 141, 0), 15, 12, 10)
      s.rod(brass, v(38, 137, 0), v(46, 141, 0), 14, 14, 10)
      s.rod(0x101b24, v(46, 141, 0), v(48, 142, 0), 9, 9, 10)
    } else if (kind === 3) {
      for (const z of [-14, 14]) {
        s.block(beam, 0, 121, z, 57, 10, 9)
        s.rod(brass, v(-13, 128, z), v(43, 128, z), 3, 2, 6)
        s.block(tone, 16, 116, z, 9, 8, 30)
      }
    } else {
      s.rod(beam, v(0, 102, 0), v(0, 140, 0), 10, 7, 8)
      s.rod(brass, v(-17, 132, 0), v(39, 148, 0), 9, 14, 12)
      s.rod(0x67e9f8, v(39, 148, 0), v(41, 149, 0), 10, 10, 12)
    }
    return s.geometry()
  }
  for (let i = 0; i < 5; i++) s.hipRoof(slate[i], 101 + 6 * i, 38 - i * 7, 29 - i * 7, 7)
  s.rod(beam, v(0, 129, 0), v(0, 157, 0), 2)
    .oval(brass, 0, 157, 0, 3, 3, 3)
    .block(0xc62a12, 11, 148, 0, 21, 12, 2)
    .block(0xe94519, 23, 146, 0, 9, 11, 2, -0.23)
    .block(brass, 6, 148, 1, 3, 12, 1)
  // Front shield with a gold chevron.
  s.block(0x972f1e, 0, 70, 32, 15, 17, 2)
  for (const k of sides) s.block(brass, k * 3, 70, 33.5, 3, 10, 1, k * 0.8)
  return s.geometry()
}

// Half a wall runs from a section centre to its neighbour's midpoint.
export function wallModel() {
  const s = new Sculpt()
  for (let i = 0; i < 3; i++) {
    const x = 4.7 + 9.4 * i,
      h = [47, 39, 43][i]
    s.rod([oak, pine, 0xa45f32][i], v(x, -5, 0), v(x, h, 0), 5.4, 5.1, 8)
      .rod(cut, v(x, h, 0), v(x, h + 10, 0), 5.2, 0.45, 8)
      .rod(beam, v(x, 0, 0), v(x, 7, 0), 5.5, 5.5, 8)
  }
  for (const k of sides) {
    for (const y of [13, 32]) s.block(beam, 14, y, k * 5, 28, 5, 4)
    for (const y of [13, 32]) s.oval(brass, 5, y, k * 7, 1.8, 1.8, 1.3)
  }
  for (const y of [29, 32, 35]) s.block(0xe0a85e, 23, y, 0, 3, 2, 15)
  return s.geometry()
}
export function hearthModel() {
  const s = new Sculpt(),
    rand = randomStream(34)
  s.rod(0x442620, v(0, -2, 0), v(0, 4, 0), 37, 35, 18)
  for (let i = 0; i < 15; i++) {
    const a = (i * tau) / 15
    s.oval(
      masonry[i % 5],
      35 * cos(a),
      5,
      35 * sin(a),
      9 + rand() * 3,
      7 + rand() * 4,
      9 + rand() * 3,
      rand(),
      rand(),
    )
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9,
      dx = cos(a),
      dz = sin(a)
    s.rod(i % 2 ? beam : oak, v(28 * dx, 6, 28 * dz), v(-3 * dx, 26, -3 * dz), 5.7, 4, 8)
    s.rod(cut, v(28 * dx, 6, 28 * dz), v(29 * dx, 5.4, 29 * dz), 4.8)
  }
  for (let i = 0; i < 16; i++)
    s.oval(i % 2 ? 0xff621b : 0xf79b28, rand() * 36 - 18, 8, rand() * 36 - 18, 4, 4, 5)
  return s.geometry()
}
