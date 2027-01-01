import type * as T from 'three'
import { bosses, type Boss } from '../bosses'
import type { Mob } from '../ecs'
import { Sculpt, v, span } from './sculpt'
import { clamp, tau } from '../math'

const { sin, cos, PI } = Math
const sides = [-1, 1]
const soot = 0x22172b,
  gold = 0xffb62a,
  bone = 0xffe4a6,
  red = 0xb33828,
  steel = 0x3d556d,
  ivory = 0xdddcc4,
  bark = 0x75402c,
  moss = 0x328554,
  leaf = 0x95cf43,
  ice = 0x69faff,
  blue = 0x22599b,
  fire = 0xff3b13
function bull() {
  const torso = new Sculpt()
    .profile(
      0x773026,
      [
        [0, 19, 13],
        [21, 27, 19],
        [42, 42, 24],
        [54, 31, 20],
        [61, 11, 12],
      ],
      12,
    )
    .oval(0x412235, 0, 47, -9, 39, 27, 25)
    .block(gold, 0, 8, 0, 46, 10, 34)
    .block(red, 0, -4, 17, 24, 29, 5)
    .block(gold, 0, 1, 20, 12, 12, 4, PI / 4)
  const head = new Sculpt()
    .oval(0x793523, 0, 0, 0, 24, 22, 22)
    .oval(0x472133, 0, -7, 18, 19, 12, 13)
    .oval(0x301d2b, 0, 14, -5, 25, 14, 19)
  const arm = new Sculpt()
    .rod(0x8b3827, v(), v(0, -43, 0), 17, 12)
    .oval(steel, 0, 0, 0, 22, 17, 20)
    .rod(gold, v(0, -28), v(0, -37), 15, 14)
    .oval(soot, 0, -47, 2, 13, 13, 13)
  const axe = new Sculpt()
    .rod(0x56272a, v(0, -44, -26), v(0, -44, 86), 4, 5)
    .block(gold, 0, -44, 65, 12, 20, 18)
  for (const k of sides) {
    head
      .rod(bone, v(k * 16, 6), v(k * 43, 13), 9, 6)
      .rod(bone, v(k * 43, 13), v(k * 49, 35, -5), 6, 0.3)
      .oval(gold, k * 10, 4, 18, 5, 3, 4, 0, k * 0.27)
      .oval(soot, k * 7, -6, 30, 3, 2, 2)
      .rod(gold, v(k * 4, -9, 30), v(k * 5, -16, 31), 1.7)
      .rod(gold, v(k * 5, -16, 31), v(0, -19, 31), 1.7)
    torso.rod(gold, v(k * 29, 52, 7), v(0, 25, 22), 4)
    axe
      .block(steel, 0, -44 + k * 19, 65, 9, 30, 31, 0, 0, k * 0.28)
      .block(ivory, 0, -44 + k * 34, 63, 6, 8, 43, 0, 0, -k * 0.09)
    arm.rod(bone, v(k * 9, 7, 0), v(k * 20, 27), 6, 0.4)
  }
  return { torso, head, arm, axe }
}
function tree() {
  const torso = new Sculpt().profile(
    bark,
    [
      [-25, 31, 23],
      [6, 23, 16],
      [36, 34, 20],
      [64, 28, 22],
      [89, 40, 24],
    ],
    11,
  )
  const head = new Sculpt().oval(moss, 0, 28, -8, 53, 35, 43).oval(leaf, 0, 42, 2, 40, 24, 33)
  const arm = new Sculpt().rod(bark, v(), v(0, -53, 7), 14, 10).oval(moss, 0, 1, 0, 24, 18, 20)
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8
    torso.rod(0x995735, v(26 * cos(a), 27, 18 * sin(a)), v(45 * cos(a), -36, 41 * sin(a)), 9, 2)
    head
      .oval(j % 2 ? 0x50b443 : 0xa3d837, 39 * cos(a), 30 + sin(a * 4.5) * 12, 31 * sin(a), 26, 21, 25)
      .oval(0xffb33b, 49 * cos(a), 18, 49 * sin(a), 5, 7, 5)
  }
  for (const k of sides) {
    torso
      .rod(bark, v(k * 23, 44), v(k * 60, 91), 13, 5)
      .rod(bark, v(k * 50, 81), v(k * 47, 103), 6, 2)
      .rod(0x462836, v(k * 22, 63, 18), v(k * 2, 52, 23), 6, 5)
      .oval(0xeaff60, k * 12, 49, 21, 8, 4, 4, 0, k * 0.42)
      .rod(moss, v(k * 20, 35, 10), v(k * 5, 7, 23), 10, 2)
    arm.rod(bark, v(k * 5, -42, 8), v(k * 13, -69, 21), 6, 1)
  }
  torso.oval(0xeaff60, 0, 27, 21, 7, 10, 4)
  return { torso, head, arm }
}
function emperor() {
  const launcher = new Sculpt()
  const torso = new Sculpt()
    .block(steel, 0, 24, 0, 53, 56, 37)
    .block(soot, 0, 49, 0, 77, 32, 44)
    .block(gold, 0, 45, 24, 24, 24, 7, PI / 4)
    .oval(ice, 0, 45, 29, 9, 10, 5)
  const head = new Sculpt()
    .block(soot, 0, 0, 0, 35, 28, 26)
    .block(ice, 0, 0, 15, 31, 6, 5)
    .block(ivory, 0, -8, 13, 15, 11, 12)
    .block(gold, 0, 18, 7, 8, 33, 9)
  const arm = new Sculpt()
    .block(steel, 0, -19, 0, 22, 54, 24)
    .block(ivory, 0, 0, 0, 33, 25, 35)
    .block(gold, 0, 3, 0, 35, 5, 37)
    .block(soot, 0, -44, 8, 24, 26, 43)
  for (const k of sides) {
    head.block(gold, k * 19, 17, 8, 7, 39, 8, -k * 0.59)
    torso
      .block(ivory, k * 22, 44, 15, 27, 29, 22, k * 0.38)
      .block(red, k * 24, 13, 8, 17, 26, 31, k * 0.2)
    launcher
      .block(steel, k * 40, 63, -12, 27, 41, 25, 0, 0, -0.28)
      .block(soot, k * 40, 78, 2, 24, 21, 10)
    for (let j = -1; j <= 1; j++) launcher.oval(fire, k * 40 + j * 7, 79, 8, 3, 6, 4)
    arm.rod(steel, v(k * 6, -44, 23), v(k * 6, -44, 50), 6, 5).oval(ice, k * 6, -44, 50, 4, 4, 4)
  }
  return { torso, head, arm, launcher }
}
function shade() {
  const torso = new Sculpt()
    .profile(
      soot,
      [
        [0, 3, 3],
        [22, 15, 12],
        [49, 39, 21],
        [61, 14, 14],
      ],
      9,
    )
    .oval(fire, 0, 42, 19, 15, 16, 6)
    .oval(soot, 0, 42, 23, 10, 11, 5)
  const head = new Sculpt()
    .oval(soot, 0, 5, 0, 19, 23, 16)
    .oval(fire, 0, 10, 16, 10, 10, 4)
    .oval(bone, 0, 10, 20, 4, 8, 2)
  const arm = new Sculpt().rod(soot, v(), v(0, -31, 13), 12, 7).oval(0x641832, 0, -38, 16, 15, 15, 15)
  for (const k of sides) {
    head.rod(0x9f1f2d, v(k * 12, 12), v(k * 24, 44, -12), 9, 1)
    torso.rod(0x70152a, v(k * 24, 49), v(k * 51, 83, -13), 16, 0.3)
    for (let i = 0; i < 3; i++) {
      torso.rod(fire, v(k * 6, 23 + i * 7, 15), v(k * (21 + i * 5), 33 + i * 8, 12), 2, 3)
      arm.rod(i === 1 ? gold : fire, v(k * 8, -35, 10 + i * 6), v(k * 13, -56, 21 + i * 7), 4, 0.6)
    }
  }
  return { torso, head, arm }
}
function dragon() {
  const torso = new Sculpt().oval(0x173261, 0, 16, 0, 55, 39, 44).oval(blue, 0, 38, -6, 53, 24, 42)
  const head = new Sculpt()
    .oval(blue, 0, 0, 0, 12, 13, 15)
    .oval(0x224076, 0, -3, 13, 11, 8, 12)
    .oval(ice, 0, -6, 17, 9, 4, 9)
    .oval(0x203963, 0, -10, 13, 10, 4, 11)
  const arm = new Sculpt().rod(blue, v(), v(0, -19, 32), 15, 11)
  for (const k of sides) {
    head
      .rod(bone, v(k * 7, 6), v(k * 14, 20, -13), 4, 0.4)
      .oval(ice, k * 8, 4, 10, 3, 3, 4)
      .rod(bone, v(k * 7, 0, 20), v(k * 7, -10, 22), 2, 0.3)
    torso
      .rod(blue, v(22 * k, 20, -5), v(102 * k, 54, -55), 16, 3)
      .rod(ice, v(50 * k, 33, -18), v(79 * k, 72, -49), 7, 0.5)
    for (let i = 0; i < 4; i++)
      torso.rod(
        0x307890,
        v(k * (31 + i * 17), 25 + i * 7, -17 - i * 9),
        v(k * (32 + i * 21), 10, -89 + i * 4),
        13,
        2,
      )
    arm.rod(bone, v(k * 6, -20, 31), v(k * 9, -25, 44), 5, 0.4)
  }
  return { torso, head, arm }
}

const recipes = { 牛头人: bull, 神木精: tree, 机械皇帝: emperor, 黑炎魔: shade, 九头魔龙: dragon }
type Kit = {
  torso: T.InstancedMesh
  head: T.InstancedMesh
  arm: T.InstancedMesh
  axe?: T.InstancedMesh
  launcher?: T.InstancedMesh
}
export function titanModels(
  batch: (s: Sculpt) => T.InstancedMesh,
  part: T.Object3D,
  stamp: (m: T.InstancedMesh) => void,
) {
  const kits = new Map<Boss, Kit>()
  const leg = batch(
    new Sculpt()
      .rod(steel, v(), v(0, -32, 0), 12, 10)
      .block(soot, 0, -35, 5, 23, 13, 32)
      .block(gold, 0, -22, 2, 22, 7, 21),
  )
  const neck = batch(new Sculpt().rod(blue, v(), v(0, 1), 9, 8).rod(ice, v(0, 0, 7), v(0, 1, 7), 3, 2))
  const flame = batch(
    new Sculpt()
      .rod(0x901532, v(), v(0, 47, -6), 13, 0)
      .rod(fire, v(0, 2, 6), v(0, 38, 3), 10, 0.2)
      .oval(gold, 0, 11, 12, 5, 12, 3),
  )
  return (m: Mob, type: Boss, time: number, q: number, run: number, fold: number) => {
    let kit = kits.get(type)
    if (!kit) {
      const model = recipes[type]()
      kit = { torso: batch(model.torso), head: batch(model.head), arm: batch(model.arm) }
      if ('axe' in model && model.axe instanceof Sculpt) kit.axe = batch(model.axe)
      if ('launcher' in model && model.launcher instanceof Sculpt) kit.launcher = batch(model.launcher)
      kits.set(type, kit)
    }
    const age = m.barrage ? time - m.barrage.at : 0
    const lift = clamp(age / bosses[type].windup, 0, 1)
    const release = clamp((age - bosses[type].windup) / 0.45, 0, 1)
    const wind = lift * (1 - release),
      hit = m.action ? clamp(1 - (time - m.action.at) / 0.42, 0, 1) : 0
    const swing = sin(PI * release) + hit
    const hover = type === '黑炎魔',
      hydra = type === '九头魔龙',
      oak = type === '神木精'
    const y =
      (hover ? 36 + 9 * sin(time * 3) : hydra ? 24 : 40) +
      4 * run * sin(q * 2) -
      fold * 17 +
      wind * 8 -
      7 * swing
    function put(
      mesh: T.InstancedMesh,
      x: number,
      h: number,
      z: number,
      pitch = 0,
      yaw = 0,
      roll = 0,
      scale = 1,
    ) {
      part.position.set(x, h, z)
      part.rotation.set(pitch, yaw, roll, 'YXZ')
      part.scale.setScalar(scale)
      stamp(mesh)
    }
    put(kit.torso, 0, y, 0, 0.18 * swing - 0.13 * wind, 0.12 * run * sin(q))
    if (kit.launcher && m.launcher !== 0) stamp(kit.launcher)
    if (hydra) {
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.328,
          sway = sin(time * 2 + i * 1.4)
        const from = v(i * 6, y + 21, 12),
          mid = v(66 * sin(a), y + 30 + 43 * cos(a), 8 - sway * 11)
        const tip = v(
          122 * sin(a) + 4 * sway,
          y + 47 + 61 * cos(a) + 6 * sway + 18 * wind + (Math.abs(i) % 2) * 19,
          26 + 15 * swing + 10 * cos(a),
        )
        for (const [start, end] of [
          [from, mid],
          [mid, tip],
        ]) {
          part.scale.setScalar(1)
          span(part, start, end, 1)
          stamp(neck)
        }
        put(
          kit.head,
          tip.x,
          tip.y,
          tip.z,
          -0.28 * wind + 0.35 * swing,
          a * 0.5 + 0.1 * sway,
          0,
          i === 0 ? 1.39 : 1,
        )
      }
    } else
      put(
        kit.head,
        0,
        y + (oak ? 74 : 66) + 2 * sin(time * 3),
        oak ? -8 : 17,
        0.14 * swing - 0.24 * wind,
        0.1 * sin(time * 2),
      )
    if (hover)
      for (let i = 0; i < 18; i++) {
        const a = (i * tau) / 18 + time * 1.2
        put(
          flame,
          cos(a) * 33,
          4 + 12 * sin(time * 6 + i),
          sin(a) * 25,
          -0.24,
          a,
          0.18 * sin(time * 8 + i),
          0.8 + wind + 0.33 * sin(time * 8 + i),
        )
      }
    for (const k of sides) {
      const stride = k * run * sin(q)
      if (!hover && !hydra && !oak) put(leg, k * 16, y, 15 * stride, 0.4 * stride)
      const x = k * (hydra ? 39 : 44),
        h = y + (hydra ? 4 : 46),
        z = hydra ? 13 : 0
      const pitch = hydra
        ? 0.25 * stride
        : 0.32 * stride - (kit.axe && k === 1 ? 1.9 : 1.44) * wind + 0.52 * swing
      put(kit.arm, x, h, z, pitch, 0, k * (0.12 + wind * 0.28))
      if (kit.axe && k === 1) put(kit.axe, x, h, z, pitch, 0, 0.12 + wind * 0.28)
    }
  }
}
