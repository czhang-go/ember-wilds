import { pullTime } from '../den'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Player } from '../ecs'
import { height } from '../terrain'
import { clamp } from '../math'
import { Sculpt, v, hinge, span } from './sculpt'

const { sin, cos, PI } = Math
const pants = 0x233149,
  coat = 0x354e69,
  trim = 0xffb344,
  boot = 0x45291f,
  leather = 0x8e4d28,
  red = 0xd13617,
  steel = 0x9bb6c4
const smooth = (x: number) => {
  const k = clamp(x, 0, 1)
  return k * k * (3 - 2 * k)
}
const sides = [-1, 1]
function torso() {
  const s = new Sculpt()
    .profile(
      coat,
      [
        [-7, 11, 7, -1],
        [0, 8, 6],
        [11, 10, 7],
        [17, 12, 6],
        [20, 7, 5],
      ],
      14,
    )
    .profile(leather, [
      [0, 9, 6.6],
      [4, 9, 6.6],
    ])
    .profile(trim, [
      [-7, 11.4, 7.4, -1],
      [-5.7, 11, 7, -1],
    ])
    .profile(red, [
      [16, 12, 7.5],
      [20, 13, 9],
      [24, 8, 7],
    ])
    .rod(0x583321, v(-9, 17, 4), v(6, 3, 6), 1.7)
    .oval(trim, 0, 2, 6.6, 2.5, 2, 0.8)
    .oval(boot, 7, 1, -4, 4.4, 4, 4.5)
    .oval(leather, 0, 10, -6.5, 8, 8, 4)
    .rod(0xbe834b, v(-8, 14, -10), v(8, 14, -10), 3)
  for (const k of sides) s.rod(boot, v(5 * k, 14, -13), v(5 * k, 14, -6), 0.8)
  return s
}
function hood(color = 0xf47516) {
  const s = new Sculpt()
    .profile(
      color,
      [
        [-6, 8, 7, -2],
        [-1, 10.7, 10, -1],
        [6, 10.4, 10],
        [11, 8, 8, -1],
        [14, 4.5, 5, -3],
        [15, 1, 1, -5],
      ],
      16,
    )
    .oval(0x622f1d, 0, 1, 6.8, 8.6, 8, 5, 0, 0, 12)
    .oval(0xd88e58, 0, 0.5, 9.2, 6.4, 6.2, 3.8, 0, 0, 12)
    .oval(0x263243, 0, -2.2, 10, 6.7, 3.7, 3.7, 0, 0, 12)
  for (const k of sides) {
    s.oval(0x271914, k * 2.8, 2, 12.6, 1, 0.95, 0.55)
      .rod(0x55281a, v(k * 1, 3.5, 12.9), v(k * 5, 4.1, 11.5), 0.55)
      .rod(trim, v(0, 7.4, 12), v(k * 7, 5, 10.5), 1.05)
      .rod(trim, v(k * 7, 5, 10.5), v(k * 8.3, -3, 7), 1)
  }
  return s
}
function mageHat() {
  const s = hood(0x6c62c9)
  s.profile(
    0x4a429e,
    [
      [6, 20, 18],
      [8, 20, 18],
      [10, 12, 11],
      [21, 8, 7, -2],
      [30, 4, 4, -9],
      [31, 0.5, 0.5, -17],
    ],
    16,
  )
    .profile(
      0x82d5ff,
      [
        [9, 13, 12],
        [12, 12, 11],
      ],
      16,
    )
    .oval(0xbaffff, 0, 11, 12, 3, 4, 2)
  for (const k of sides) s.rod(0xcbeafa, v(k * 9, 6, 5), v(k * 11, -12, 4), 3, 1)
  return s
}
function helm() {
  const s = hood(0x495a73)
  s.profile(
    steel,
    [
      [-1, 12, 12],
      [9, 12, 12],
      [15, 7, 7],
      [16, 2, 2],
    ],
    12,
  )
    .block(pants, 0, -1, 12, 19, 11, 5)
    .block(trim, 0, 1, 15, 3, 13, 2)
    .profile(red, [
      [14, 3, 6],
      [23, 4, 9, -4],
      [26, 2, 8, -8],
    ])
  for (const k of sides)
    s.block(trim, k * 6, 5, 12, 12, 2, 4, k * 0.16).block(0xffcd69, k * 5, 1, 15, 5, 1.4, 1)
  return s
}
function wreath() {
  const s = hood(0x2f996c)
  for (const k of sides) {
    s.rod(0xffd57e, v(k * 5, 8, 3), v(k * 13, 21, 0), 1.5, 0.7)
      .rod(0xffd57e, v(k * 9, 14, 1), v(k * 17, 16, 0), 1, 0.4)
      .rod(0xb2f483, v(k * 3, 8, 8), v(k * 16, 15, 3), 4, 0.5)
      .rod(0xffbf8b, v(k * 7, 2, 5), v(k * 17, 6, 5), 3, 0.2)
  }
  return s.oval(trim, 0, 8, 10, 2, 3, 2)
}
function mantle(heavy: boolean) {
  const s = new Sculpt()
  const color = heavy ? 0x506580 : 0x504196
  s.profile(color, [
    [-13, 14, 10],
    [-6, 12, 9],
    [1, 10, 8],
    [15, 15, 10],
    [20, 9, 8],
  ]).profile(heavy ? trim : 0x96ecff, [
    [-14, 14, 10],
    [-11, 14, 10],
  ])
  for (const k of sides) {
    s.oval(color, 14 * k, 15, 0, heavy ? 10 : 6, 9, 10).oval(
      heavy ? trim : 0x96ecff,
      14 * k,
      18,
      0,
      heavy ? 10 : 6,
      4,
      10,
    )
    if (heavy) s.oval(steel, 14 * k, 20, 0, 9, 5, 9)
  }
  return s
}
function weapon(kind: string) {
  const s = new Sculpt()
  if (kind === 'spear') {
    return s
      .rod(leather, v(0, 0, -28), v(0, 0, 65), 1.6)
      .rod(trim, v(0, 0, 55), v(0, 0, 66), 2.5)
      .profile(
        0x8dfafa,
        [
          [63, 1.7, 1.2],
          [70, 6, 2.6],
          [92, 0.05, 0.05],
        ],
        4,
        true,
      )
      .rod(red, v(0, 0, 59), v(4, 5, 43), 3.6, 0.5)
  }
  if (kind === 'battleaxe') {
    s.rod(boot, v(0, 0, -13), v(0, 0, 53), 2.2)
    for (const k of sides)
      s.rod(steel, v(0, 0, 43), v(k * 15, 0, 47), 5, 9).rod(
        0xffb053,
        v(k * 15, 0, 36),
        v(k * 19, 0, 57),
        2,
        2,
      )
    return s.oval(trim, 0, 0, 46, 5, 6, 6)
  }
  if (kind === 'triple') {
    s.rod(boot, v(0, 0, -14), v(0, 0, 28), 4)
    for (const k of [-1, 0, 1]) s.rod(0x70fff9, v(k * 6, 2, -5), v(k * 6, 2, 32), 1.6, 0.6)
    for (const k of sides)
      s.rod(trim, v(0, 0, 22), v(k * 22, 0, 11), 3, 1.6).rod(steel, v(k * 22, 0, 11), v(0, 0, -5), 0.5)
    return s
  }
  if (kind === 'staff') {
    s.rod(0x493484, v(0, 0, -28), v(0, 0, 45), 1.6, 2.2)
      .rod(trim, v(0, 0, 33), v(0, 0, 41), 3)
      .oval(0x7cffff, 0, 0, 52, 5, 5, 9)
    for (const k of sides)
      s.rod(0x90aafb, v(0, 0, 40), v(k * 9, 0, 52), 3, 1).rod(
        trim,
        v(k * 9, 0, 52),
        v(k * 6, 0, 60),
        1,
        0.3,
      )
    return s
  }
  if (kind === 'longbow') {
    for (const k of sides) {
      s.rod(0xe0a347, v(0, 0, 6), v(0, k * 17, 4), 2.2, 1.7)
        .rod(0xa5ec79, v(0, k * 17, 4), v(0, k * 29, -5), 1.7, 0.6)
        .rod(0xffedb3, v(0, k * 29, -5), v(0, 0, -14), 0.4)
    }
    return s.rod(trim, v(0, 0, -14), v(0, 0, 29), 0.9)
  }
  if (kind === 'sword') {
    return s
      .rod(boot, v(0, 0, -7), v(0, 0, 8), 1.65)
      .rod(trim, v(-8, 0, 6), v(8, 0, 6), 1.6)
      .oval(trim, 0, 0, -7, 2.4, 2.4, 2.5)
      .profile(
        0xd2edfa,
        [
          [7, 3.1, 1.45],
          [38, 2.6, 1.1],
          [48, 0.05, 0.05],
        ],
        4,
        true,
      )
  }
  if (kind === 'bow') {
    s.rod(leather, v(0, 0, -9), v(0, 0, 25), 2.7, 2)
    for (const k of sides) {
      s.rod(0xb67b3c, v(0, 0, 20), v(k * 18, 0, 13), 2, 1)
      s.rod(0xffe1a3, v(k * 18, 0, 13), v(0, 0, -3), 0.45)
    }
    return s.rod(steel, v(0, 2, -3), v(0, 2, 32), 1, 0.6)
  }
  s.rod(leather, v(0, 0, -13), v(0, 0, 42), 2.2, 1.65).rod(trim, v(0, 0, 31), v(0, 0, 35), 2.5)
  if (kind === 'axe')
    return s
      .profile(
        0x627787,
        [
          [34, 4, 4],
          [41, 4.4, 9],
          [45, 3, 11],
        ],
        8,
        true,
      )
      .profile(
        0xe4f2f2,
        [
          [45, 3, 11],
          [48, 0.35, 11],
        ],
        8,
        true,
      )
  for (const k of sides)
    s.rod(steel, v(0, 0, 38), v(0, k * 10, 39), 4, 3).rod(
      0xc5dce3,
      v(0, k * 10, 39),
      v(0, k * 21, 46),
      3,
      0.3,
    )
  return s
}

// Sample the same sweep as the blade, so the fading edge tracks both combo directions.
const sweepAt = (t: number) => smooth((t - 0.065) / 0.18)
const sweepAngle = (progress: number, sign: number) => sign * (0.5 - progress) * 2.76
const bladeTilt = (progress: number) => 0.22 - 0.48 * progress
class SwordTrail {
  private readonly segments = 14
  private points = new T.BufferAttribute(new Float32Array((this.segments + 1) * 6), 3)
  readonly mesh
  constructor() {
    const geometry = new T.BufferGeometry(),
      indices: number[] = [],
      colors: number[] = []
    for (let i = 0; i <= this.segments; i++) {
      const j = i * 2
      if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
      const alpha = i / this.segments
      colors.push(1, 0.38, 0.05, 0, 1, 0.9, 0.48, alpha * 0.9)
    }
    geometry.setAttribute('position', this.points)
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
    geometry.setIndex(indices)
    this.mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    this.mesh.frustumCulled = false
  }
  render(sw: Player['swing'], hip: number, step: number) {
    this.mesh.visible = !!sw && sw.t > 0.065 && sw.t < 0.315
    if (!sw || !this.mesh.visible) return
    for (let i = 0; i <= this.segments; i++) {
      const f = i / this.segments,
        u = sweepAt(sw.t - 0.07 * (1 - f)),
        a = sweepAngle(u, sw.sign),
        tilt = bladeTilt(u)
      for (let j = 0; j < 2; j++) {
        const length = 48 - (1 - j) * 18 * f
        const r = length * cos(tilt)
        this.points.setXYZ(
          2 * i + j,
          sin(a) * (21 + r),
          hip + 9 + sin(tilt) * length,
          9 - step * 10 + cos(a) * (20 + r),
        )
      }
    }
    this.points.needsUpdate = true
    this.mesh.material.opacity = smooth((0.315 - sw.t) / 0.07)
  }
}

export class RangerView {
  private bones: T.Bone[] = []
  private sections: T.BufferGeometry[] = []
  private joint(name: string, part: Sculpt) {
    const bone = new T.Bone(),
      geometry = part.geometry(),
      n = geometry.attributes.position.count
    const indices = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      indices[i * 4] = this.bones.length
      weights[i * 4] = 1
    }
    geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    bone.name = name
    this.bones.push(bone)
    this.sections.push(geometry)
    return bone
  }
  private body = this.joint('coat', torso())
  private head = this.joint('hood', hood())
  private hats = {
    ranger: this.head,
    mage: this.joint('mage', mageHat()),
    guard: this.joint('helm', helm()),
    link: this.joint(
      'star',
      new Sculpt()
        .block(0xe958b7, 0, 10, 0, 20, 5, 20)
        .block(0xffdc66, 0, 15, 10, 9, 9, 4, 0.78)
        .block(0xff89ce, 10, 15, 0, 4, 15, 5, -0.5)
        .block(0xff89ce, -10, 15, 0, 4, 15, 5, 0.5),
    ),
    sage: this.joint('leaves', wreath()),
  }
  private plate = this.joint('plate', mantle(true))
  private robe = this.joint('robe', mantle(false))
  private shield = this.joint(
    'shield',
    new Sculpt()
      .oval(0xe8a34c, 0, 0, 0, 14, 19, 4)
      .oval(0x354b66, 0, 0, 2, 12, 16, 4)
      .block(trim, 0, 0, 6, 4, 23, 2)
      .block(trim, 0, 0, 6, 18, 4, 2),
  )
  private scarf = this.joint(
    'scarf',
    new Sculpt().profile(red, [
      [-32, 0.1, 0.2, 1],
      [-24, 5, 1.4, 1],
      [-12, 5, 1.5, -1],
      [0, 4, 2],
    ]),
  )
  private limbs = sides.map((k) => ({
    thigh: this.joint(
      'thigh' + k,
      new Sculpt().profile(pants, [
        [-2, 4, 4],
        [3, 5.5, 6],
        [13, 4.1, 4],
        [18, 3.5, 4],
      ]),
    ),
    shin: this.joint(
      'shin' + k,
      new Sculpt()
        .profile(boot, [
          [-2, 4, 4],
          [5, 4, 4.8],
          [17, 3.3, 3.8],
        ])
        .profile(leather, [
          [1, 4.8, 5],
          [4, 4.8, 5],
        ]),
    ),
    foot: this.joint(
      'boot' + k,
      new Sculpt().oval(boot, 0, -1, 2, 4, 4, 7.6).oval(0x241d1a, 0, -3, 2, 4.1, 2, 7.9),
    ),
    sleeve: this.joint(
      'sleeve' + k,
      new Sculpt()
        .profile(coat, [
          [-3, 3, 3],
          [2, 5, 5],
          [13, 3.6, 3.6],
        ])
        .oval(leather, 0, 1, 0, 5.6, 5.6, 5.5)
        .profile(trim, [
          [3, 5.5, 5.5],
          [4, 5, 5],
        ]),
    ),
    arm: this.joint(
      'bracer' + k,
      new Sculpt()
        .profile(0x553120, [
          [-1, 3.6, 3.6],
          [4, 4, 4],
          [12, 3, 3],
        ])
        .profile(0xb1733a, [
          [6, 4, 4],
          [9, 3.8, 3.8],
        ])
        .oval(boot, 0, 13, 0, 3.8, 4.5, 3.8),
    ),
  }))
  private tools = [
    'sword',
    'bow',
    'axe',
    'pick',
    'staff',
    'longbow',
    'spear',
    'battleaxe',
    'triple',
  ].map((name) => this.joint(name, weapon(name)))
  private mesh: T.SkinnedMesh
  private yaw = 0
  private trail = new SwordTrail()
  constructor(scene: T.Scene) {
    const mesh = new T.SkinnedMesh(
      mergeGeometries(this.sections),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }),
    )
    mesh.add(...this.bones, this.trail.mesh)
    mesh.bind(new T.Skeleton(this.bones))
    mesh.frustumCulled = false
    mesh.layers.enable(1)
    mesh.receiveShadow = mesh.castShadow = true
    scene.add(mesh)
    this.mesh = mesh
    this.sections = []
  }
  hide() {
    this.mesh.visible = false
  }
  render(p: Player, t: number, dt: number, riding: boolean) {
    this.mesh.visible = !riding
    if (riding) return
    const heavy = p.hero === 'guard',
      mage = p.hero === 'mage' || p.hero === 'link',
      sage = p.hero === 'sage'
    this.mesh.scale.set(heavy ? 1.23 : 1, heavy ? 1.12 : 1, heavy ? 1.17 : 1)
    if (p.boosted) this.mesh.scale.multiplyScalar(1.4)
    const sw = p.swing,
      work = p.work?.ready ? p.work : null
    const angle = PI / 2 - (sw?.angle ?? p.angle)
    this.yaw +=
      Math.atan2(sin(angle - this.yaw), cos(angle - this.yaw)) * (1 - Math.exp(-dt * (sw ? 50 : 20)))
    this.mesh.position.set(p.x, height(p.x, p.y), p.y)
    const spin = p.fields.find((f) => f.kind === 'spin')
    this.mesh.rotation.y = this.yaw + (spin ? spin.age * PI * 5 : 0)
    if (p.visit) {
      const u = smooth(p.visit.age / pullTime)
      this.mesh.visible = u < 1
      this.mesh.position.set(
        p.x + (p.visit.x - p.x) * u,
        height(p.x, p.y) + u * 42 + Math.sin(u * PI) * 26,
        p.y + (p.visit.y - p.y) * u,
      )
      this.mesh.scale.multiplyScalar(1 - u * u)
      this.mesh.rotation.y += u * PI * 3
    }
    const phase = work?.phase ?? 0,
      down = smooth((phase - 0.39) / 0.23)
    const lift = smooth(phase / 0.39) * (1 - down),
      impact = down * (1 - smooth((phase - 0.69) / 0.31))
    const u = sw ? sweepAt(sw.t) : 0,
      sweep = sw ? sweepAngle(u, sw.sign) : 0
    const power = sw ? smooth(sw.t / 0.065) * smooth((0.39 - sw.t) / 0.145) : 0
    const thrust = sin(u * PI),
      walk = p.walk,
      q = p.stride,
      step = walk * sin(q)
    const hip = 35 - 2.4 * step ** 2 - 5 * impact - 3 * thrust + lift + 0.55 * sin(3 * t) * (1 - walk)
    const spear = !work && !p.bow && p.meleeWeapon === 'spear'
    this.trail.render(work || spear ? null : sw, hip, step)
    const lean = 0.15 * walk + 0.38 * impact + 0.28 * thrust - 0.15 * lift
    const twist =
      step * 0.21 + sweep * power * 0.51 + (lift * 0.65 - impact * 0.38) * -Math.sign(cos(p.angle))
    this.body.position.set(0, hip, thrust * 4)
    this.body.rotation.set(lean, twist, 0, 'YXZ')
    const neck = v(0, 21, 0).applyQuaternion(this.body.quaternion).add(this.body.position)
    this.head.position.copy(neck)
    this.head.rotation.set(lean * 0.43 + 0.07, twist * 0.3, step * 0.05)
    for (const hat of Object.values(this.hats)) {
      hat.scale.setScalar(this.hats[p.hero] === hat ? 1 : 0.00001)
      hat.position.copy(neck)
      hat.rotation.copy(this.head.rotation)
    }
    for (const part of [this.plate, this.robe]) {
      part.position.copy(this.body.position)
      part.rotation.copy(this.body.rotation)
      part.scale.setScalar((part === this.plate ? heavy : mage) ? 1 : 0.00001)
    }
    this.scarf.position.copy(neck).add(v(-5, 0, -5))
    this.scarf.rotation.set(0.45 + walk * 0.86 + 0.1 * sin(t * 5), 0.45 + 0.22 * cos(q), -0.26)
    const wood = work?.target.type === '木',
      side = cos(p.angle) >= 0 ? -1 : 1
    const recoil = clamp(p.aim / 0.26, 0, 1) ** 3
    const az = spear
      ? 0.24 * (1 - power)
      : work
        ? side * (wood ? 0.5 + 1.86 * lift - 0.5 * impact : 0.32 * (1 - impact))
        : p.bow
          ? 0
          : 0.45 * (1 - power) + sweep * power
    const tilt = spear
      ? 0.42 * (1 - power)
      : work
        ? wood
          ? 0.47 + 0.46 * lift - 0.58 * impact
          : 0.62 + 1.09 * lift - 0.84 * impact
        : p.bow
          ? mage && p.rangedWeapon !== 'triple'
            ? 0.85 - 0.69 * recoil
            : 0.12 * recoil
          : 0.69 * (1 - power) + bladeTilt(u) * power
    const shot = p.rangedWeapon === 'triple' ? 8 : mage ? 4 : sage ? 5 : 1
    const tool =
      this.tools[work ? (wood ? 2 : 3) : p.bow ? shot : spear ? 6 : p.meleeWeapon === 'axe' ? 7 : 0]
    for (const part of this.tools) part.scale.setScalar(part === tool ? 1 : 0.00001)
    if (heavy && !work && !p.bow && p.meleeWeapon === 'blade') tool.scale.set(2.1, 1.5, 1.05)
    this.shield.scale.setScalar(heavy && !work && !p.bow ? 1 : 0.00001)
    this.shield.position.set(-18, hip + 2, 10 + step * 7)
    this.shield.rotation.y = -0.43
    tool.rotation.set(spin && !work && !p.bow ? -0.04 : -tilt, az, 0, 'YXZ')
    if (work)
      tool.position.set(
        side * ((wood ? 12 : 9) * (1 - impact) + lift * 5),
        hip + 2 + lift * (wood ? 6 : 16),
        16 + impact * 7 + lift * (wood ? -8 : 7),
      )
    else if (spear) tool.position.set(10, hip + 6, 10 + thrust * 21)
    else if (p.bow) tool.position.set(2, hip + 12, 17 - recoil * 6)
    else
      tool.position.set(
        15 * (1 - power) + sin(az) * 21 * power,
        hip - 1 + power * 10,
        9 - step * 10 + cos(az) * 20 * power,
      )
    for (let i = 0; i < 2; i++) {
      const k = sides[i],
        l = this.limbs[i]
      const stride = k * step * 14 + k * (impact * 6 + thrust * 8 + 2 * (1 - walk)),
        raise = Math.max(0, k * cos(q)) * walk
      const ankle = v(k * 6, 5 + raise * 8, stride)
      const pelvis = v(k * 5, hip - 1, thrust * 4)
      const knee = hinge(pelvis, ankle, v(0.13 * k, 0, 1), 16.4)
      span(l.thigh, pelvis, knee, 17)
      span(l.shin, knee, ankle, 16)
      l.foot.position.copy(ankle)
      l.foot.rotation.set(-raise * 0.44, k * 0.12, 0)
      const shoulder = v(k * 11, 16, 0)
        .applyQuaternion(this.body.quaternion)
        .add(this.body.position)
      const hand =
        work || p.bow
          ? v(0, 0, work ? k * 5 * side : -k * 8)
              .applyQuaternion(tool.quaternion)
              .add(tool.position)
          : k === 1
            ? tool.position
            : v(-15, hip - 3 + 3 * power, step * 12 - 7 * thrust)
      const elbow = hinge(shoulder, hand, v(k * 0.72, -1, -0.72), 13.8)
      span(l.sleeve, shoulder, elbow, 13)
      span(l.arm, elbow, hand, 13)
    }
  }
}
