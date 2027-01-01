import type { FallMotion } from './fall'
import type * as T from 'three'
import type { Mob, Specialist } from '../ecs'
import { water } from '../terrain'
import { Sculpt, v } from './sculpt'

const { sin, cos, PI } = Math
const sides = [-1, 1]
const basalt = 0x433a42,
  soot = 0x261f2a,
  bone = 0xffdf9d,
  lava = 0xff641f,
  amber = 0xffcc37
const red = 0xad361d,
  hide = 0x713329,
  blue = 0x324572,
  ice = 0x75efff
const shell = 0x138d89,
  reef = 0xeb6442,
  jade = 0x408346,
  lime = 0xc6f451

function rhino() {
  const body = new Sculpt()
    .profile(
      hide,
      [
        [-35, 3, 6],
        [-27, 14, 13],
        [-12, 16, 15],
        [6, 19, 20, -1],
        [18, 20, 21, -3],
        [27, 12, 15],
      ],
      10,
      true,
    )
    .oval(red, 0, 9, 13, 21, 18, 17)
  const head = new Sculpt()
    .oval(hide, 0, 1, 8, 16, 16, 14)
    .oval(basalt, 0, -5, 19, 14, 10, 12)
    .rod(bone, v(0, -1, 22), v(0, 19, 42), 7, 0.3, 9)
    .rod(0xe4aa65, v(0, 8, 14), v(0, 19, 21), 4, 0.25)
  for (let i = -1; i <= 1; i++) {
    body.rod(red, v(i * 10, 14, 11), v(i * 13, 29, -18), 9, 0.35)
    body.rod(0xf06520, v(i * 11, 21, 8), v(i * 13, 30, -10), 5, 0.2)
  }
  for (const k of sides) {
    head
      .rod(hide, v(k * 9, 6, 1), v(k * 19, 16, 0), 5, 0.3)
      .oval(amber, k * 11, 4, 16, 3.2, 2.1, 2.2)
      .rod(red, v(k * 5, 7, 18), v(k * 14, 11, 9), 3)
      .oval(soot, k * 5, -5, 29, 2, 1.7, 2)
    body.rod(bone, v(k * 16, 6, 11), v(k * 26, 13, 2), 4, 0.4)
  }
  const leg = new Sculpt()
    .rod(hide, v(0, 3), v(0, -21), 8, 5.5)
    .rod(basalt, v(0, -14), v(0, -21), 7, 7)
    .oval(soot, 0, -23, 1, 7, 5, 9)
  return { body, head, leg }
}
function spider() {
  const body = new Sculpt()
    .oval(blue, 0, 4, -11, 17, 14, 20, -0.22, 0, 10)
    .oval(soot, 0, 0, 10, 13, 10, 13)
    .oval(ice, 0, 16, -12, 7, 4, 10)
  for (const k of sides) {
    body
      .rod(0x4e99d2, v(k * 8, 9, -15), v(k * 19, 24, -27), 6, 0.25)
      .rod(ice, v(k * 6, 8, -3), v(k * 14, 13, -19), 3, 1)
      .rod(bone, v(k * 7, 0, 19), v(k * 5, -9, 24), 3, 0.25)
    for (const w of [1, 2]) body.oval(ice, k * w * 4, 4, 22 - w * 1.4, 2.4, 2.7, 2.4)
  }
  const leg = new Sculpt()
    .rod(blue, v(0, 0, 0), v(17, 12, 0), 3.7, 2.7)
    .rod(ice, v(15, 11, 0), v(21, 11, 0), 3.6, 3.5)
    .rod(blue, v(20, 12, 0), v(30, -14, 0), 3.6, 0.9)
    .rod(ice, v(27, -6, 0), v(30, -14, 0), 1.7, 0.3)
  return { body, leg }
}
function giant() {
  const body = new Sculpt()
    .profile(
      basalt,
      [
        [-17, 14, 11],
        [-9, 17, 14],
        [8, 25, 18],
        [18, 19, 15],
      ],
      7,
    )
    .oval(soot, 0, 19, 4, 13, 15, 13, 0, 0, 8)
    .oval(0x837065, 0, 26, 4, 14, 9, 12)
    .block(amber, 0, 20, 16, 15, 3, 3)
    .oval(lava, 0, 4, 17, 8, 10, 6)
    .oval(amber, 0, 5, 21, 4, 7, 3)
  for (const k of sides) {
    body
      .oval(0x75665d, k * 20, 12, 0, 16, 13, 19, 0, k * 0.4)
      .rod(basalt, v(k * 17, 16, -3), v(k * 28, 33, -7), 9, 0.8)
      .rod(lava, v(k * 20, 21, -5), v(k * 26, 29, -7), 4, 1)
      .rod(lava, v(k * 20, 10, 12), v(k * 8, 1, 16), 2)
  }
  const leg = new Sculpt()
    .rod(soot, v(), v(0, -21), 8, 9)
    .rod(lava, v(0, -12), v(0, -16), 9, 10)
    .oval(0x685951, 0, -23, 3, 13, 10, 15)
  const arm = new Sculpt()
    .rod(soot, v(), v(0, -24, 4), 9, 9)
    .rod(lava, v(0, -15, 2), v(0, -23, 4), 10, 12)
    .oval(0x74645d, 0, -29, 5, 14, 16, 14)
    .rod(0x513f39, v(0, -34, 6), v(0, -41, 6), 14, 10, 7)
  for (const i of [-1, 0, 1]) arm.rod(lava, v(i * 6, -27, 16), v(i * 5, -36, 15), 1.3)
  return { body, arm, leg }
}
function crab() {
  const body = new Sculpt()
    .oval(shell, 0, 0, 0, 23, 14, 19, 0, 0, 10)
    .oval(0x35bbb0, 0, 5, -1, 20, 12, 17)
    .oval(bone, 0, -6, 8, 17, 6, 12)
  for (const k of sides) {
    body
      .rod(shell, v(k * 9, 2, 12), v(k * 11, 11, 17), 3)
      .oval(soot, k * 11, 11, 17, 4, 5, 4)
      .oval(amber, k * 11, 12, 20, 2, 2, 2)
      .rod(bone, v(k * 6, 14, 9), v(k * 12, 14, -8), 2.8, 1)
    for (const z of [-8, 4]) body.rod(shell, v(k * 15, 4, z), v(k * 29, 10, z - 4), 6, 0.4)
  }
  const claw = new Sculpt()
    .rod(shell, v(), v(6, 3, 13), 4, 5)
    .oval(reef, 7, 6, 16, 11, 11, 11)
    .rod(reef, v(12, 6, 19), v(7, 7, 35), 6, 0.7)
    .rod(bone, v(0, 6, 20), v(4, 6, 32), 4, 0.5)
  const leg = new Sculpt()
    .rod(0x105f68, v(), v(14, 3, 0), 3, 4)
    .rod(shell, v(14, 3, 0), v(24, -13, 0), 4, 1)
  return { body, claw, leg }
}
function moth() {
  const body = new Sculpt()
    .oval(jade, 0, 0, 0, 9, 11, 19, 0, 0, 8)
    .oval(lime, 0, -1, -15, 9, 9, 13)
    .oval(0x17584a, 0, 1, 13, 11, 10, 10)
  for (const k of sides) {
    body
      .oval(0xffe884, k * 5, 4, 20, 4, 4, 3)
      .rod(bone, v(k * 5, 6, 15), v(k * 12, 18, 23), 1.5, 0.6)
      .oval(lime, k * 12, 18, 23, 2, 2, 2)
  }
  const wing = new Sculpt()
    .oval(0x256c51, 22, 0, 7, 23, 3, 12, 0.04, 0.14, 10)
    .oval(lime, 23, 2, 7, 18, 2.5, 10, 0.04, 0.14, 10)
    .oval(0x56bc62, 18, 0, -10, 15, 3, 10, 0, -0.22, 8)
    .oval(bone, 29, 5, 8, 6, 2, 6)
    .oval(jade, 29, 6, 8, 3, 2, 3)
    .rod(lime, v(12, 0, -12), v(26, -5, -31), 4, 0.2)
  return { body, wing }
}

// The animation uses the same instance buffers as ordinary wildlife.
export function beastModels(
  batch: (s: Sculpt) => T.InstancedMesh,
  part: T.Object3D,
  stamp: (m: T.InstancedMesh) => void,
) {
  function register<K extends string>(shapes: Record<K, Sculpt>) {
    const models = {} as Record<K, T.InstancedMesh>
    for (const k in shapes) models[k] = batch(shapes[k])
    return models
  }
  const bull = register(rhino()),
    web = register(spider()),
    rock = register(giant()),
    tide = register(crab()),
    lamp = register(moth())
  function put(mesh: T.InstancedMesh, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
    part.position.set(x, y, z)
    part.rotation.set(pitch, yaw, roll, 'YXZ')
    stamp(mesh)
  }
  return (o: Mob & { type: Specialist }, t: number, q: number, run: number, fall?: FallMotion) => {
    const fold = fall?.fold ?? 0,
      drop = fall?.drop ?? 0,
      recoil = fall?.recoil ?? 0,
      bounce = fall?.bounce ?? 0
    const cast = o.cast,
      charge = cast ? (1 - cast.remaining / cast.duration) * (1 - fold) : 0
    const bob = sin(3 * t + o.home.x) * (1 - fold)
    switch (o.type) {
      case '赤鬃犀': {
        const ready = cast?.kind === '冲锋' || cast?.kind === '突进' ? 1 - fold : 0
        const stunned = cast?.kind === '眩晕'
        const y = 27 + Math.abs(sin(q)) * run * 3 + bob
        put(bull.body, 0, y, 0, ready * 0.22)
        put(
          bull.head,
          0,
          y - 8 * ready - 6 * drop + 5 * recoil,
          21,
          (stunned ? 0.45 * (1 - fold) : ready * 0.32 - 0.05) + 0.51 * drop - 0.35 * recoil,
          stunned ? 0.35 * sin(14 * t) * (1 - fold) : 0,
        )
        for (const k of sides)
          for (const j of sides)
            put(bull.leg, k * 11, 27, j * 16, 0.62 * k * j * sin(q) * run + j * 0.76 * fold)
        break
      }
      case '霜网蛛': {
        put(
          web.body,
          0,
          15 + bob + charge * 5 + 7 * recoil - 3 * drop + bounce,
          0,
          -charge * 0.38 + 0.24 * drop,
          0,
          0.33 * drop,
        )
        for (const k of sides)
          for (let i = 0; i < 4; i++) {
            const beat = sin(q * 1.6 + PI * i) * run * k
            put(
              web.leg,
              k * 7,
              14 + Math.max(beat, 0) * 6 + 7 * recoil - 6 * drop,
              10 - 7 * i,
              0,
              (k === 1 ? 0 : PI) + k * ((i - 1.5) * 0.56 + 0.23 * beat),
              charge * 0.23 + fold * (1.28 + 0.12 * i),
            )
          }
        break
      }
      case '岩炉巨像': {
        const step = sin(q * 0.7) * run
        // Lift slowly and bring both fists down just as the damage lands.
        const strike = Math.max(0, (charge - 0.8) * 5) ** 2
        const lift = Math.min(1, charge / 0.68) * (1 - strike)
        const y = 45 + bob + 3 * Math.abs(step) - 11 * strike - 25 * drop + 4 * bounce
        put(
          rock.body,
          0,
          y,
          17 * drop,
          -lift * 0.2 + 0.3 * strike + 0.99 * drop - 0.23 * recoil,
          0.13 * step,
        )
        for (const k of sides) {
          put(
            rock.leg,
            k * 12,
            30 + Math.max(0, k * cos(q * 0.7)) * 7 * run - 14 * fold,
            0,
            0.45 * k * step + fold * 1.32,
          )
          put(
            rock.arm,
            k * (30 + 7 * drop),
            y + 11 - 10 * drop,
            16 * strike + 7 * drop,
            -lift * 2.6 + 0.25 * k * step - 0.77 * drop,
            0,
            k * (0.22 + 0.94 * fold),
          )
        }
        break
      }
      case '潮钳蟹': {
        const guard = cast?.kind === '甲壳' ? 1 - fold : 0,
          y = 16 - guard * 6 + bob * (water(o.x, o.y) ? 3 : 1) + 6 * recoil - 5 * drop + 2 * bounce
        put(tide.body, 0, y, 0, 0.18 * drop, 0, 0.23 * drop)
        for (const k of sides) {
          put(
            tide.claw,
            k * 16,
            y,
            8,
            -guard * 0.52 + Math.max(0, o.cd - 0.5) * (1 - fold) + 0.22 * drop,
            k * (0.16 - 1.3 * guard + 0.82 * fold),
            k === 1 ? 0 : PI,
          )
          for (let i = -1; i <= 1; i++)
            put(
              tide.leg,
              k * 13,
              12 + run * 4 * sin(q * 2 + PI * i) * k + 5 * recoil - 6 * drop,
              i * 7,
              0,
              (k === 1 ? 0 : PI) + k * (i * 0.55 + run * 0.18 * cos(q * 2 + i)),
              0.88 * fold,
            )
        }
        break
      }
      case '苔灯蛾': {
        const y = 46 + 6 * bob + charge * 10 + 4 * recoil - 36 * drop + bounce
        const drift = (fall?.side ?? 1) * sin((fall?.phase ?? 0) * PI * 2) * 13
        put(lamp.body, drift, y, -9 * drop, -0.16 * run + 0.2 * drop, 0.42 * drop)
        for (const k of sides)
          put(
            lamp.wing,
            drift + k * 4,
            y + 4,
            -9 * drop,
            0,
            0.42 * drop,
            (k === 1 ? 0 : PI) +
              k * ((0.26 + 0.59 * sin((cast ? 27 : 16) * t)) * (1 - drop) + drop * 1.23),
          )
        break
      }
    }
  }
}
