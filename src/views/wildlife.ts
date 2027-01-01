import { wildBoss } from '../bosses'
import { titanModels } from './titans'
import { denScale } from '../hunts'
import { fallMotion, fadeShader, type FallMotion } from './fall'
import { special } from '../enemies'
import { beastModels } from './beasts'
import * as T from 'three'
import type { Mob, Point, Fallen } from '../ecs'
import { height, water } from '../terrain'
import { clamp } from '../math'
import { Sculpt, span, v } from './sculpt'

const { sin, cos } = Math
const sides = [-1, 1]
const thornTint = new T.Color(0xb456ff).multiplyScalar(2.6),
  kingTint = new T.Color(0xff4661).multiplyScalar(3)
const umber = 0x452d24,
  cream = 0xffe9bb,
  chestnut = 0xc27840,
  saddle = 0x93522e
const slate = 0x475265,
  silver = 0x8996a0,
  ink = 0x1b1d29

function trunk(deer: boolean) {
  const s = new Sculpt()
    .profile(
      deer ? chestnut : slate,
      [
        [-24, 2, 4],
        [-20, 8, 9],
        [-14, 9, 11],
        [-3, 8, 9, -1],
        [9, 10, 12],
        [15, 10, 13],
        [21, 7, 9],
        [23, 3, 5, -2],
      ],
      8,
      true,
    )
    .oval(deer ? cream : silver, 0, -6, 10, 8, 7.4, 12, -0.1)
  if (deer) {
    s.oval(cream, 0, -1, -20, 8, 7, 5)
    for (const k of sides)
      for (const z of [-16, -10, -4, 3]) s.oval(cream, k * 7.9, 3 + sin(z), z, 1.4, 1, 1.6, 0, 0, 4)
  } else {
    s.oval(ink, 0, 7, 4, 6, 5, 16, -0.24)
    for (const k of sides) s.rod(slate, v(k * 5, 5, 16), v(k * 9, 13, -3), 7, 0.2, 5)
  }
  return s
}
function antlers(s: Sculpt, k: number) {
  const fork = v(k * 11, 31, 3),
    tip = v(k * 15, 39, -2)
  return s
    .rod(umber, v(k * 3, 23, 8), fork, 1.9, 1.35)
    .rod(0xd69a56, fork, tip, 1.45, 1.15)
    .rod(cream, tip, v(k * 12, 46, -5), 1.2, 0.15)
    .rod(cream, tip, v(k * 18, 45, 3), 1, 0.15)
    .rod(cream, fork, v(k * 12, 39, 12), 1.25, 0.2)
}
function stag() {
  const s = new Sculpt()
    .rod(chestnut, v(0, 0, 0), v(0, 18, 8), 8.4, 5)
    .rod(cream, v(0, -4, 5), v(0, 17, 11), 5, 3)
    .oval(saddle, 0, 20, 10, 7.6, 8, 9, 0.19, 0, 10)
    .oval(chestnut, 0, 18, 16, 5.6, 5, 9, 0.52, 0, 8)
    .oval(cream, 0, 14, 19, 4.8, 3.7, 5, 0.48)
    .oval(ink, 0, 15, 23, 4, 2.8, 2.5)
  for (const k of sides) {
    antlers(s, k)
    s.oval(chestnut, k * 9, 25, 7, 3.6, 8, 3, 0.1, -k * 0.98)
      .oval(cream, k * 10, 25.4, 8.6, 2, 5.5, 1.6, 0.1, -k * 0.98)
      .oval(ink, k * 5.6, 21, 15, 1.65, 1.9, 1.65)
  }
  return s
}
function wolf() {
  const s = new Sculpt()
    .rod(slate, v(), v(0, 6, 11), 12, 9, 7)
    .oval(slate, 0, 6, 11, 10.5, 10.3, 11, 0.1, 0, 8)
    .oval(silver, 0, 2, 17, 6.9, 5, 9, 0.24)
    .oval(ink, 0, 2, 24, 4.2, 3.1, 3.1)
  for (const k of sides) {
    s.rod(slate, v(k * 6, 11, 9), v(k * 10, 24, 6), 5.2, 0.1, 5)
      .rod(0xba7966, v(k * 6, 13, 12), v(k * 9, 21, 8), 2.5, 0.2, 4)
      .rod(silver, v(k * 6, 3, 13), v(k * 14, -2, 3), 5, 0.2, 5)
      .oval(0xff7a18, k * 5.6, 7, 19, 2.1, 1.55, 1, 0, k * 0.3, 4)
      .rod(ink, v(k * 2, 7, 20), v(k * 9, 10, 15), 1.3, 1.8, 4)
  }
  return s
}
function crest(king: boolean) {
  const s = new Sculpt()
  if (king) {
    for (const k of sides) {
      s.rod(0xb88942, v(k * 7, 9, 10), v(k * 18, 13, 5), 5, 3).rod(
        0xffdf8c,
        v(k * 18, 13, 5),
        v(k * 21, 23, 11),
        3,
        0.2,
      )
    }
    s.oval(0xff4421, 0, 12, 18, 2.6, 4.4, 2)
  } else {
    for (const k of [-1, 0, 1]) {
      const end = v(k * 15, 31 - Math.abs(k) * 5, -14)
      s.rod(0xac2158, v(k * 6, 6, 3), end, 5, 0.1, 5).rod(
        0xff7142,
        v(k * 11, 18 - Math.abs(k) * 2, -6),
        end,
        3.3,
        0.2,
        5,
      )
    }
  }
  return s
}

type Motion = { x: number; y: number; yaw: number; phase: number; speed: number }
// Each species shares geometry across the herd. Only joint transforms change per frame.
export class WildlifeView {
  private poses = new WeakMap<Mob, Motion>()
  private material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  private depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  private fade = 0
  private dust
  private batches: T.InstancedMesh[] = []
  private part = new T.Object3D()
  private root = new T.Object3D()
  private hip = v()
  private joint = v()
  private paw = v()
  private tint = new T.Color()
  private fur = new T.Color()
  private scene: T.Scene
  private titans
  private beasts
  private stag
  private wolf
  private horns
  private spikes
  private charge
  constructor(scene: T.Scene) {
    this.scene = scene
    this.material.onBeforeCompile = this.depth.onBeforeCompile = fadeShader
    this.dust = this.batch(new Sculpt().oval(0xffffff, 0, 0, 0, 1, 1, 1, 0, 0, 4))
    this.titans = titanModels(
      (s) => this.batch(s),
      this.part,
      (m) => this.stamp(m),
    )
    this.beasts = beastModels(
      (s) => this.batch(s),
      this.part,
      (m) => this.stamp(m),
    )
    this.stag = this.animal(true)
    this.wolf = this.animal(false)
    this.horns = this.batch(crest(true))
    this.spikes = this.batch(crest(false))
    this.charge = this.batch(new Sculpt().oval(0xff5220, 0, 0, 0, 1, 1, 1))
  }
  private batch(s: Sculpt) {
    const mesh = new T.InstancedMesh(s.geometry(), this.material, 32)
    mesh.customDepthMaterial = this.depth
    mesh.geometry.setAttribute(
      'instanceFade',
      new T.InstancedBufferAttribute(new Float32Array(32), 1).setUsage(T.DynamicDrawUsage),
    )
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.enable(1)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.scene.add(mesh)
    this.batches.push(mesh)
    return mesh
  }
  private animal(deer: boolean) {
    return {
      body: this.batch(trunk(deer)),
      head: this.batch(deer ? stag() : wolf()),
      tail: this.batch(
        deer
          ? new Sculpt().oval(cream, 0, 0, -4, 3, 3.5, 7)
          : new Sculpt()
              .profile(
                slate,
                [
                  [-31, 0.3, 0.4, 6],
                  [-24, 4, 4, 7],
                  [-15, 5, 5, 5],
                  [-8, 4, 4, 2],
                  [0, 3, 3],
                ],
                6,
                true,
              )
              .oval(ink, 0, -6, -26, 3.2, 3.3, 6),
      ),
      thigh: this.batch(
        new Sculpt().profile(
          deer ? chestnut : slate,
          [
            [-0.22, 4, 4],
            [0.25, 5, 5.5],
            [1.1, 2.4, 2.4],
          ],
          6,
        ),
      ),
      shin: this.batch(
        new Sculpt().rod(deer ? saddle : silver, v(), v(0, 1, 0), 2.3, deer ? 1.4 : 2, 5),
      ),
      foot: this.batch(
        new Sculpt().oval(deer ? umber : ink, 0, 0, 1, deer ? 2.1 : 3, 2.5, deer ? 3 : 4),
      ),
    }
  }
  private stamp(mesh: T.InstancedMesh, tint = this.tint) {
    if (mesh.count === mesh.instanceMatrix.count) {
      // Reallocate only at a new high-water mark, retaining earlier poses in this frame.
      const matrix = new T.InstancedBufferAttribute(new Float32Array(mesh.count * 32), 16)
      matrix.array.set(mesh.instanceMatrix.array)
      const color = new T.InstancedBufferAttribute(new Float32Array(mesh.count * 6), 3)
      color.array.set(mesh.instanceColor!.array)
      const fade = new T.InstancedBufferAttribute(new Float32Array(mesh.count * 2), 1)
      fade.array.set(mesh.geometry.getAttribute('instanceFade').array)
      mesh.geometry.dispose()
      mesh.geometry.setAttribute('instanceFade', fade.setUsage(T.DynamicDrawUsage))
      mesh.dispose()
      mesh.instanceMatrix = matrix.setUsage(T.DynamicDrawUsage)
      mesh.instanceColor = color.setUsage(T.DynamicDrawUsage)
    }
    this.part.updateMatrix()
    this.part.matrix.premultiply(this.root.matrix)
    mesh.geometry.getAttribute('instanceFade').setX(mesh.count, this.fade)
    mesh.setMatrixAt(mesh.count, this.part.matrix)
    mesh.setColorAt(mesh.count++, tint)
  }
  private battleTime = 0
  render(mobs: Mob[], p: Point, t: number, dt: number, fallen: readonly Fallen[] = [], time = t) {
    this.battleTime = time
    this.fade = 0
    for (const m of this.batches) m.count = 0
    for (const o of mobs) this.pose(o, p, t, dt)
    for (const fall of fallen) {
      const motion = fallMotion(fall)
      this.fade = motion.fade
      this.pose(fall.mob, p, t, 0, motion)
      if (motion.after >= 0 && motion.after < 0.48) this.impact(fall.mob, motion.after)
    }
    for (const m of this.batches) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.needsUpdate = true
      m.geometry.getAttribute('instanceFade').needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
  private impact(o: Mob, age: number) {
    const king = o.type === '王',
      stone = o.type === '岩炉巨像',
      pollen = o.type === '苔灯蛾',
      wet = water(o.x, o.y)
    const size = king ? 2 : stone || o.type === '赤鬃犀' ? 1.5 : 1
    const n = king ? 18 : stone ? 13 : 7
    const u = age / 0.48
    this.root.position.set(o.x, height(o.x, o.y), o.y)
    this.root.rotation.set(0, 0, 0)
    this.root.scale.setScalar(size)
    this.root.updateMatrix()
    const part = this.part
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + o.home.x,
        r = 10 + (18 + (i % 4) * 5) * (1 - (1 - u) ** 2)
      const h = 4 * u * (1 - u) * (7 + (i % 4) * 3)
      part.position.set(r * cos(a), 2 + h + (pollen ? 24 * u : 0), r * sin(a))
      part.rotation.set(a, u * 5, i)
      part.scale.setScalar((1 - u) * (stone ? 6 : 3.8))
      this.tint.setHex(
        wet
          ? 0xa9eeff
          : pollen
            ? 0xeeff8c
            : stone && i % 2
              ? 0x665346
              : king || stone
                ? 0xffb33e
                : 0xc6a773,
      )
      this.stamp(this.dust)
    }
  }
  private pose(o: Mob, p: Point, t: number, dt: number, fall?: FallMotion) {
    const deer = o.type === '鹿',
      king = o.type === '王',
      ranged = o.type === '棘兽'
    const model = deer ? this.stag : this.wolf
    const seed = o.home.x * 0.31 + o.home.y * 0.57
    let pose = this.poses.get(o)
    if (!pose) {
      pose = { x: o.x, y: o.y, yaw: o.facing ?? Math.atan2(p.x - o.x, p.y - o.y), phase: seed, speed: 0 }
      this.poses.set(o, pose)
    }
    const dx = o.x - pose.x,
      dz = o.y - pose.y,
      d = Math.hypot(dx, dz)
    const yaw = o.facing ?? (d > 0.001 ? Math.atan2(dx, dz) : pose.yaw)
    const blend = 1 - Math.exp(-dt * 16)
    pose.yaw += Math.atan2(sin(yaw - pose.yaw), cos(yaw - pose.yaw)) * blend
    pose.x = o.x
    pose.y = o.y
    const scale = wildBoss(o.type) ? 1 : king ? 2.1 : denScale(o)
    pose.phase += d / (scale * (deer ? 9 : 7))
    if (dt > 0) pose.speed += (Math.min(1, d / dt / 35) - pose.speed) * blend
    const { phase: q } = pose
    const fold = fall?.fold ?? 0,
      drop = fall?.drop ?? 0,
      recoil = fall?.recoil ?? 0
    const run = pose.speed * (1 - fold),
      breath = sin(t * 2.3 + seed) * (1 - fold)
    const bite = !deer && !ranged ? (1 - fold) * clamp((o.cd - 0.68) / 0.27, 0, 1) ** 2 : 0
    const charge =
      !fall && king && o.cast?.kind === '裂地震'
        ? Math.min(1, (1 - o.cast.remaining / o.cast.duration) * 1.5)
        : 0
    const graze = deer ? (1 - fold) * clamp(sin(0.83 * t + seed) * 2, 0, 1) * (1 - run) : 0
    const bob = run * (deer ? 4 : 2.1) * sin(q * 2) + breath * 0.6
    const back = (deer ? 32 : 22) + bob - 2 * bite - 3 * charge
    const neck = back + (deer ? 2 : 4),
      front = 15 + bite * 8
    this.root.position.set(o.x, height(o.x, o.y), o.y)
    this.root.rotation.set(0, pose.yaw, 0, 'YXZ')
    if (fall && (deer || king || ranged || o.type === '兽' || o.type === '赤鬃犀')) {
      // Roll around the spine, lowering the centre of mass as the legs give way.
      const bull = o.type === '赤鬃犀',
        spine = bull ? 27 : deer ? 32 : 22,
        rest = bull ? 17 : 9
      const roll = fall.side * (1.5 * drop + 0.07 * fall.bounce)
      this.root.translateZ(-scale * (6 * fold + 3 * recoil))
      this.root.translateX(scale * (spine * sin(roll) - fall.side * drop * rest))
      this.root.position.y +=
        scale * (spine * (1 - cos(roll)) - (spine - rest) * drop + 2 * fall.bounce + recoil)
      this.root.rotation.z = roll
    }
    if (fall && wildBoss(o.type)) {
      this.root.rotation.z = fall.side * drop * 1.48
      this.root.position.y += 17 * drop
    }
    this.root.scale.setScalar(scale)
    this.root.updateMatrix()
    const part = this.part
    this.tint.setScalar(
      fall ? 1 + 2.2 * Math.max(0, 1 - fall.phase * 5) - 0.31 * drop : 1 + Math.max(0, o.flash) * 17,
    )
    part.scale.setScalar(1)
    if (wildBoss(o.type)) {
      this.titans(o, o.type, fall ? 0 : this.battleTime, q, run, fold)
      return
    }
    if (special(o)) {
      this.beasts(o, t, q, run, fall)
      return
    }
    this.fur.copy(this.tint)
    if (ranged) this.fur.multiply(thornTint)
    if (king) this.fur.multiply(kingTint)
    part.scale.setScalar(1)
    part.position.set(0, back, bite * 5)
    part.rotation.set(0.07 * run * sin(q), 0, 0)
    this.stamp(model.body, this.fur)
    if (ranged) this.stamp(this.spikes)
    part.position.set(0, back + 4, -21 + bite * 5)
    part.rotation.set(
      deer ? 0.25 + run * 0.7 : -0.62 + 0.56 * run,
      0.25 * sin(t * 3 + seed) * (1 - fold),
      0,
    )
    this.stamp(model.tail, this.fur)
    part.position.set(0, neck + 3 * recoil - 5 * drop + 6 * charge, front)
    part.rotation.set(
      (deer ? 1.03 : 0.33) * fold -
        0.44 * recoil -
        0.64 * charge +
        0.04 * breath +
        0.12 * run * cos(q) +
        (deer ? 1.91 * graze + 0.32 * run : bite * 0.38),
      0.14 * sin(t + seed) * (1 - run) * (1 - fold),
      0,
    )
    this.stamp(model.head, this.fur)
    if (king) this.stamp(this.horns)
    if (!fall && ranged && o.facing !== undefined && o.cd < 0.55) {
      part.position.set(0, neck + 2, front + 28)
      part.scale.setScalar(3 + 7 * clamp(1 - o.cd / 0.55, 0, 1))
      this.stamp(this.charge)
    }
    part.scale.setScalar(1)
    const { hip, joint, paw } = this
    for (const k of sides)
      for (const j of sides) {
        const swing = k * j * sin(q) * run,
          raise = Math.max(0, k * j * cos(q)) * run
        hip.set(k * 6, back, 14 * j + bite * 5)
        paw.set(
          k * 6,
          2 + raise * (deer ? 10 : 7) + fold * (deer ? 13 : 8),
          j * (14 - 7 * fold) + swing * (deer ? 13 : 10) + bite * (j > 0 ? 11 : 0),
        )
        joint.lerpVectors(hip, paw, 0.52)
        joint.z -= j * ((deer ? 2 : 4.5) + fold * 6) + raise * 4
        span(part, hip, joint, 1)
        this.stamp(model.thigh, this.fur)
        span(part, joint, paw, 1)
        this.stamp(model.shin)
        part.position.copy(paw)
        part.scale.y = 1
        part.rotation.set(-raise * 0.45, 0, 0)
        this.stamp(model.foot)
      }
  }
}
