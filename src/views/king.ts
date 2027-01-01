import type * as T from 'three'
import { kingPhase } from '../hornKing'
import type { Mob } from '../ecs'
import { clamp } from '../math'
import { Sculpt, v, span } from './sculpt'
import type { FallMotion } from './fall'

const obsidian = 0x201934,
  iron = 0x43405b,
  brass = 0xc97923,
  gold = 0xffc04a,
  bone = 0xffefae,
  red = 0xab2332,
  flame = 0xff531c,
  black = 0x110e22
const sides = [-1, 1],
  { sin, cos, PI } = Math

// Build only when the king first enters view. Each moving part uses one shared mesh.
export function kingModel(
  batch: (s: Sculpt) => T.InstancedMesh,
  part: T.Object3D,
  stamp: (m: T.InstancedMesh) => void,
) {
  const body = new Sculpt()
    .profile(
      obsidian,
      [
        [-26, 4, 5],
        [-20, 12, 11],
        [-9, 10, 10],
        [4, 14, 14],
        [14, 17, 17, -2],
        [23, 10, 13],
        [27, 5, 6],
      ],
      12,
      true,
    )
    .oval(red, 0, 1, 12, 19, 18, 15, 0, 0, 10)
    .oval(brass, 0, -5, 23, 10, 11, 5)
    .oval(flame, 0, -4, 26, 6, 8, 4)
  const face = new Sculpt()
    .oval(obsidian, 0, 4, 7, 13, 13, 13, 0, 0, 12)
    .oval(iron, 0, 1, 16, 9, 6, 10, 0.12, 0, 10)
    .oval(black, 0, 2, 24, 5, 3, 3)
    .rod(gold, v(0, 10, 18), v(0, 24, 6), 4, 0.1)
    .oval(flame, 0, 13, 17, 2.7, 4, 2, 0.48)
  const jaw = new Sculpt()
    .oval(black, 0, -1, 7, 7, 3, 10)
    .oval(red, 0, 0.7, 9, 6, 2, 7)
    .rod(brass, v(0, -2, 8), v(0, -10, 5), 5, 0.1)
  for (const k of sides) {
    // Layered mane, shoulder pauldrons and a swept double set of horns.
    for (let i = 0; i < 5; i++) {
      const x = k * (16 + 5 * sin(i * 0.8)),
        y = 18 - i * 7
      body
        .rod(i % 2 ? red : flame, v(k * 9, y * 0.6, 16), v(x, y, 1), 6, 0.25, 5)
        .rod(brass, v(k * 11, y * 0.7, 16), v(x, y, 5), 2.3, 0.1, 5)
    }
    body
      .oval(iron, 15 * k, 6, 9, 9, 10, 12, -0.2, k * 0.2, 8)
      .rod(gold, v(15 * k, 7, 18), v(22 * k, 13, 3), 3, 0.9)
      .rod(bone, v(18 * k, 11, 8), v(26 * k, 18, -1), 3, 0.1)
    // Overlapping flanks protect the softer belly. Thin seams catch the light from above.
    for (let i = 0; i < 3; i++) {
      const z = -6 - i * 6
      body
        .oval(i % 2 ? iron : obsidian, k * 8, 5, z, 6, 9, 6, -0.36, 0, 8)
        .rod(brass, v(k * 6, 13, z + 2), v(k * 13, 7, z - 2), 1.8, 1.3)
        .rod(gold, v(k * 13, 7, z - 2), v(k * 12, 0, z - 3), 1.3, 0.45)

      body.rod(iron, v(k * 4, 8, 4 - 8 * i), v(k * 10, 13, -7 - 8 * i), 6, 0.5)
      body.rod(flame, v(k * 2, 11, 5 - 8 * i), v(k * 6, 15, -4 - 8 * i), 2, 0.15)
    }
    face
      .rod(red, v(k * 8, 5, 10), v(k * 19, -7, 0), 6, 0.1)
      .rod(bone, v(k * 6, -1, 20), v(k * 6, -10, 22), 1.8, 0.1)
      .oval(flame, k * 7, 6, 17, 4, 2, 1.9, 0, k * 0.39)
      .oval(bone, k * 6, 6, 18, 2, 1.3, 1.4)
      .rod(gold, v(k * 3, 7, 19), v(k * 15, 14, 9), 1.5, 3)
      .rod(brass, v(k * 9, 11, 7), v(k * 22, 15, 1), 6, 4.8, 8)
      .rod(gold, v(k * 22, 15, 1), v(k * 27, 23, 6), 4.8, 3.3, 8)
      .rod(bone, v(k * 27, 23, 6), v(k * 24, 32, 17), 3.3, 0.1, 8)
      .rod(brass, v(k * 13, 8, 6), v(k * 24, 11, -5), 4, 0.2)
    jaw.rod(bone, v(k * 4, 0, 14), v(k * 4, 4, 15), 1, 0.1)
  }
  const ember = batch(
    new Sculpt().rod(flame, v(0, -5), v(0, 1), 0.1, 2.5, 5).rod(bone, v(0, 1), v(0, 5), 2.5, 0.1, 5),
  )
  const torso = batch(body),
    head = batch(face),
    mouth = batch(jaw)
  const blade = batch(
    new Sculpt()
      .rod(red, v(), v(0, 33, -11), 5, 0.1, 5)
      .rod(gold, v(0, 4, 3), v(0, 33, -11), 2, 0.2, 5)
      .rod(flame, v(0, 4, -2), v(0, 26, -13), 4, 0.1, 5),
  )
  const tail = batch(
    new Sculpt().rod(obsidian, v(), v(0, 5, -20), 4, 2).rod(gold, v(0, 4, -16), v(0, 5, -19), 3, 3),
  )
  const thigh = batch(
    new Sculpt().rod(obsidian, v(), v(0, 1), 6, 4, 8).oval(iron, 0, 0.18, 0, 7, 0.44, 7),
  )
  const shin = batch(
    new Sculpt().rod(iron, v(), v(0, 1), 4, 3).rod(gold, v(0, 0.57), v(0, 0.82), 4.6, 4.4),
  )
  const foot = new Sculpt().oval(black, 0, 0, 1, 5, 3.8, 6)
  for (const x of [-3, 0, 3]) foot.rod(bone, v(x, 0, 4), v(x, -2, 9), 1.5, 0.1)
  const claw = batch(foot),
    hip = v(),
    knee = v(),
    paw = v()
  return (m: Mob, t: number, q: number, run: number, time: number, fall?: FallMotion) => {
    const phase = fall ? (m.crown ?? 1) : kingPhase(m),
      fold = fall?.fold ?? 0
    const kind = m.cast?.kind
    const wind = !fall && m.cast ? clamp(1 - m.cast.remaining / m.cast.duration, 0, 1) : 0
    const surge = fall ? 0 : sin(PI * clamp((time - (m.awakened ?? -2)) / 0.9, 0, 1))
    const lift = Math.max(surge, Math.sin(wind * 1.55))
    const roar = kind === '日蚀咆哮' || kind === '坠星雨'
    const slam = fall ? 0 : clamp(1 - (time - (m.action?.at ?? -2)) / 0.42, 0, 1) ** 2
    const bite = fall || kind || slam ? 0 : clamp((m.cd - 0.8) / 0.35, 0, 1)
    const leap = kind === '破城飞扑'
    const rise = lift * (leap ? -7 : roar ? 10 : 6) - slam * 7
    if (leap) run = 0
    const y = 24 + run * 2 * sin(q * 2) + sin(t * 2.7) * 0.65 + rise * 0.45
    const z = 7 * bite + 4 * slam
    part.scale.setScalar(1)
    part.position.set(0, y, z)
    part.rotation.set(-rise * 0.024, 0, 0.055 * run * sin(q))
    stamp(torso)
    for (const k of sides) {
      part.position.set(3 * k, y, -21 + z)
      part.rotation.set(0.2 + 0.28 * sin(t * 3 + k), k * 0.46 + 0.23 * sin(q + t), 0)
      stamp(tail)
      part.position.set(3 * k - 20 * sin(part.rotation.y), y + 10 + 4 * sin(t * 3 + k), -38 + z)
      part.rotation.set(-0.83, k * 0.2, 0)
      part.scale.setScalar(0.5)
      stamp(blade)
      // The shoulder fans open another pair of blades at each threshold.
      for (let i = 0; i <= phase; i++) {
        const spread = (0.23 + i * 0.32 + lift * 0.33) * (1 - fold)
        part.position.set(k * (6 + i * 3), y + 10 - i * 2, 10 + z)
        part.rotation.set(-0.72 + 0.75 * lift + 0.08 * sin(t * 4 + i), 0, -k * spread, 'ZXY')
        part.scale.setScalar((0.68 + 0.27 * lift + 0.11 * phase) * (1 - fold * 0.6))
        stamp(blade)
      }
    }
    part.scale.setScalar(1)
    if (!fall && (phase > 1 || kind)) {
      // A rotating solar crown rises above the mane and contracts into the slam.
      const count = 4 + 2 * phase
      for (let i = 0; i < count; i++) {
        const a = t * (0.85 + 0.23 * phase) + (i * 2 * PI) / count
        const r = (18 + 3 * phase + 7 * lift) * (1 - 0.65 * slam)
        part.position.set(r * cos(a), y + 25 + 7 * lift + 4 * sin(2 * a), r * sin(a) + 5)
        part.rotation.set(0, a, -0.45 * cos(a))
        part.scale.setScalar(0.48 + 0.2 * lift + 0.11 * phase)
        stamp(ember)
      }
    }
    part.scale.setScalar(1)
    const pitch = 0.1 - (leap ? 0.05 : 0.65) * lift + 0.62 * slam + 0.39 * bite + 0.42 * fold
    part.position.set(0, y + 6 + rise * 0.64 - 6 * fold, 18 + z)
    part.rotation.set(pitch, 0.12 * sin(t * 2) * (1 - lift), 0, 'YXZ')
    stamp(head)
    part.translateY(-3)
    part.translateZ(8)
    part.rotateX(0.05 + 0.75 * lift + 0.38 * bite + 0.25 * slam)
    stamp(mouth)
    for (const k of sides)
      for (const j of sides) {
        const swing = k * j * sin(q) * run,
          high = Math.max(0, k * j * cos(q)) * run
        hip.set(k * 10, y + rise * j * 0.4, 15 * j + z)
        paw.set(
          k * (11 + 2 * slam),
          3 + 7 * high + 9 * fold + (j > 0 ? lift * 10 : 0),
          j * (16 - 9 * fold) + 11 * swing + (j > 0 ? z + (leap ? 13 : 6) * lift : 0),
        )
        knee.lerpVectors(hip, paw, 0.5)
        knee.z -= j * (5 + fold * 7) + high * 3
        span(part, hip, knee, 1)
        stamp(thigh)
        span(part, knee, paw, 1)
        stamp(shin)
        part.position.copy(paw)
        part.scale.setScalar(1)
        part.rotation.set(-high * 0.4, 0, 0)
        stamp(claw)
      }
  }
}
