import * as T from 'three'
import type { Entity, Helper, Tank } from '../ecs'
import { clamp, tau } from '../math'
import { height, water } from '../terrain'
import { Sculpt, hinge, span, v } from './sculpt'
import {
  mount,
  joint,
  iron,
  steel,
  brass,
  ice,
  sides,
  hull,
  upper,
  barrel,
  swordArm,
  leg,
  robot,
  saw,
} from './machinery'

const { cos, sin, PI } = Math
const approach = (from: number, to: number, rate: number) =>
  from + Math.atan2(sin(to - from), cos(to - from)) * rate
const fade = (age: number, duration: number) => clamp(1 - age / duration, 0, 1)
const originHeight = (o: Entity) => height(o.x, o.y)

function glow(parent: T.Object3D, geometry: T.BufferGeometry, color: number) {
  const m = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  parent.add(m)
  return m
}

// A tread follows two straight runs and the end sprockets. Opposite belts counter-rotate in a turn.
function tracks(parent: T.Group) {
  mount(parent, hull(), 'armoured hull')
  const plates = new T.InstancedMesh(
    new T.BoxGeometry(19, 3.7, 5.6),
    new T.MeshStandardMaterial({ color: 0x444751, metalness: 0.3 }),
    48,
  )
  plates.castShadow = plates.receiveShadow = true
  plates.frustumCulled = false
  plates.layers.enable(1)
  plates.name = 'treads'
  parent.add(plates)
  const matrix = new T.Matrix4(),
    arc = 10 * PI,
    loop = 104 + 2 * arc
  return (travel: number, heading: number) => {
    let index = 0
    for (const k of sides)
      for (let i = 0; i < 24; i++) {
        const d = ((((i * loop) / 24 + travel - k * 24 * heading) % loop) + loop) % loop
        let y, z, a
        if (d < 52) {
          y = 22
          z = d - 26
          a = 0
        } else if (d < 52 + arc) {
          a = (d - 52) / 10
          y = 12 + 10 * cos(a)
          z = 26 + 10 * sin(a)
        } else if (d < 104 + arc) {
          a = PI
          y = 2
          z = 78 + arc - d
        } else {
          a = PI + (d - 104 - arc) / 10
          y = 12 + 10 * cos(a)
          z = -26 + 10 * sin(a)
        }
        matrix.makeRotationX(a).setPosition(k * 24, y, z)
        plates.setMatrixAt(index++, matrix)
      }
    plates.instanceMatrix.needsUpdate = true
  }
}

function legs(parent: T.Group, mode: number) {
  const aqua = mode === 3
  const limbs = sides.flatMap((k) => (aqua ? sides : [1]).map((j) => leg(parent, mode, k, j)))
  const wakes = aqua ? sides.map(() => glow(parent, new T.RingGeometry(0.94, 1, 40), 0xbafff8)) : []
  return (travel: number, speed: number, t: number, floating: boolean) => {
    const q = (travel * tau) / (mode === 2 ? 88 : 72)
    const hipY =
      (aqua ? 27 : mode === 1 ? 47 : 42) - speed * 3 * cos(2 * q) + (floating ? 2 * sin(4 * t) : 0)
    for (const { upper, lower, shoe, k, j } of limbs) {
      const phase = k * j,
        lift = speed * Math.max(0, phase * cos(q))
      const hip = v(k * 12, hipY, aqua ? j * 11 : 0)
      const foot = v(
        k * (aqua ? 32 : 18),
        4 + lift * (floating ? 3 : 12),
        (aqua ? j * 24 : k * 3) + phase * speed * sin(q) * (floating ? 7 : 18),
      )
      const knee = hinge(hip, foot, aqua ? v(k, 1, j * 0.58) : v(0.22 * k, 0, 1), aqua ? 23 : 25)
      span(upper, hip, knee, 20)
      span(lower, knee, foot, 20)
      shoe.position.copy(foot)
      shoe.rotation.set(-0.36 * lift, k * 0.1, 0)
    }
    for (let i = 0; i < wakes.length; i++) {
      const wake = wakes[i],
        u = (t * 1.4 + i * 0.5) % 1
      wake.visible = floating
      wake.rotation.x = -PI / 2
      wake.position.set(0, 1.2, -speed * 50 * u)
      wake.scale.set(33 + u * 33, 27 + u * 44, 1)
      wake.material.opacity = (1 - u) * 0.65
    }
    return hipY + 13
  }
}

function rotors(parent: T.Group) {
  const fans = sides.map((k) => {
    const fan = mount(
      parent,
      new Sculpt()
        .block(steel, 0, 0, 0, 16, 1.6, 3)
        .block(steel, 0, 0, 0, 3, 1.6, 16)
        .oval(brass, 0, 1, 0, 3, 2, 3),
      'fan',
    )
    fan.position.set(19 * k, 7, 0)
    return fan
  })
  return (t: number) => fans.forEach((fan, i) => (fan.rotation.y = sides[i] * t * 31))
}

function tools(parent: T.Group) {
  const arm = mount(
    parent,
    new Sculpt().rod(iron, v(), v(0, 18), 3.6).rod(brass, v(), v(0, 11), 4.7),
    'boom',
  )
  const ram = mount(
    parent,
    new Sculpt().rod(steel, v(), v(0, 18), 2.7).oval(iron, 0, 0, 0, 5, 4, 5),
    'ram',
  )
  const blade = mount(parent, saw(), 'saw')
  const bit = mount(
    parent,
    new Sculpt().rod(steel, v(0, 0, -6), v(0, 0, 13), 6, 0.4, 8).block(brass, 0, 0, -2, 3, 14, 4),
    'drill',
  )
  const sparks = glow(parent, new T.OctahedronGeometry(1), 0xffda68)
  return (o: Entity, age: number, t: number) => {
    const job = o.action
    const extension = fade(Math.max(0, age - 0.48), 0.36)
    const wood = job?.wood ?? true
    const reach = job ? Math.hypot(job.x - o.x, job.y - o.y) - (wood ? 17 : 28) : 0
    const end = v(0, -11 - 7 * extension, 18 + extension * clamp(reach - 18, 0, 38))
    const shoulder = v(0, -7, 5),
      elbow = v(0, -22, end.z * 0.55)
    span(arm, shoulder, elbow, 18)
    span(ram, elbow, end, 18)
    blade.visible = wood
    bit.visible = !wood
    blade.position.copy(end)
    bit.position.copy(end)
    blade.rotation.x = t * 3 + Math.min(0.84, age) * 32
    bit.rotation.z = t * 6 + Math.min(0.84, age) * 27
    sparks.visible = age < 0.48
    sparks.position.copy(end)
    sparks.position.z += 10
    sparks.scale.set(4, 4 + sin(age * 65) * 4, 4)
  }
}

function blades(parent: T.Group) {
  const pair = sides.map((k) => {
    const arm = mount(parent, swordArm(), 'blade')
    arm.position.set(k * 26, 5 + 3 * k, 1)
    const edge = glow(parent, new T.RingGeometry(70, 85, 32, 1, 0, 1.45), ice)
    edge.rotation.x = -PI / 2
    edge.position.y = -8
    return { arm, edge, k }
  })
  return (age: number) => {
    const u = clamp(age / 0.25, 0, 1)
    for (const { arm, edge, k } of pair) {
      const a = k * (1.25 - 1.94 * sin(u * PI))
      arm.rotation.set(0.17 - 0.4 * sin(u * PI), a, k * 0.22, 'YXZ')
      edge.visible = u < 1
      edge.rotation.z = a - PI / 2 - (k < 0 ? 1.45 : 0)
      edge.position.x = arm.position.x
      edge.material.opacity = 0.65 * sin(PI * u)
    }
  }
}

function gun(parent: T.Group, mode: number) {
  const { shape, length } = barrel(mode)
  const pivot = joint(parent, 'gun elevation')
  const tube = mount(pivot, shape, 'cannon')
  const plasma = mode === 3 || mode === 5
  const color = plasma ? ice : 0xffb635
  const muzzles = (mode === 1 || mode === 5 ? sides : [0]).map((k) => {
    const x = k * (mode === 1 ? 33 : 7)
    const flare = glow(tube, new T.OctahedronGeometry(1), color)
    flare.position.set(x, 0, length + 3)
    const streak = glow(pivot, new T.CylinderGeometry(1.9, 1.1, 1, 6), color)
    return { x, flare, streak }
  })
  pivot.position.y = [10, 7, 0, 6, 0, -8][mode]
  const impact = glow(parent, new T.RingGeometry(0.86, 1, 36), color)
  impact.rotation.x = -PI / 2
  return (distance: number, dy: number, age: number) => {
    const h = dy - pivot.position.y
    pivot.rotation.x = clamp(-Math.atan2(h, distance), -0.35, 0.45) * fade(Math.max(0, age - 0.24), 0.32)
    const recoil = fade(age, 0.29) ** 2
    tube.position.z = -recoil * (mode === 5 ? 4 : 10)
    const reach = Math.hypot(distance, h)
    for (const { x, flare, streak } of muzzles) {
      const size = fade(age, 0.115) * (mode === 5 ? 6 : 13)
      flare.visible = size > 0
      flare.scale.set(size, size, size * 1.7)
      streak.visible = age < 0.14 && reach > length
      if (streak.visible) {
        const a = v(x, 0, length),
          b = v(0, 0, reach),
          u = age / 0.14
        span(
          streak,
          a.clone().lerp(b, Math.max(0, u - 0.3)),
          a.clone().lerp(b, Math.min(1, u + 0.07)),
          1,
        )
      }
    }
    impact.visible = age < 0.31 && age >= 0.085
    if (impact.visible) {
      const f = fade(age - 0.085, 0.225)
      impact.position.set(0, dy - 18, distance)
      impact.scale.setScalar(7 + (1 - f) * (mode === 1 ? 138 : 32))
      impact.material.opacity = 0.85 * f
    }
  }
}

class Rig {
  readonly root = new T.Group()
  private chassis = joint(this.root, 'chassis')
  private turret = joint(this.root, 'turret')
  private drive?
  private stride?
  private spin?
  private gather?
  private slash?
  private fire?
  private smoke
  private last?: Entity
  private x = 0
  private y = 0
  private heading = 0.67
  private speed = 0
  private travel = 0
  private actionYaw = 0.67
  constructor(
    scene: T.Scene,
    readonly mode: number,
  ) {
    this.root.name = ['tank', 'artillery', 'assault', 'amphibious', 'collector', 'sentry'][mode]
    scene.add(this.root)
    if (mode === 0) this.drive = tracks(this.chassis)
    else if (mode < 4) this.stride = legs(this.chassis, mode)
    else this.spin = rotors(this.turret)
    mount(this.turret, mode < 4 ? upper(mode) : robot(mode === 4), 'body')
    if (mode === 4) this.gather = tools(this.turret)
    else if (mode === 2) this.slash = blades(this.turret)
    else this.fire = gun(this.turret, mode)
    this.smoke =
      mode < 4 ? [0, 1, 2].map(() => glow(this.chassis, new T.IcosahedronGeometry(1, 0), 0x302925)) : []
  }
  pose(o: Entity, clock: number, time: number, dt: number) {
    if (o !== this.last) {
      this.x = o.x
      this.y = o.y
      this.last = o
      this.speed = this.travel = 0
      this.actionYaw = this.heading = 0.67
    }
    const dx = o.x - this.x,
      dz = o.y - this.y,
      d = Math.hypot(dx, dz)
    this.x = o.x
    this.y = o.y
    const mix = 1 - Math.exp(-dt * 16)
    this.speed += ((d > 0.01 ? 1 : 0) - this.speed) * mix
    if (d > 0.01) {
      this.travel += d
      this.heading = approach(this.heading, Math.atan2(dx, dz), mix)
    }
    const level = originHeight(o),
      floating = this.mode === 3 && water(o.x, o.y)
    this.root.position.set(o.x, level - (o.reviveAt ? 20 : 0), o.y)
    this.root.rotation.z = o.reviveAt ? 0.32 : 0
    this.chassis.rotation.y = this.heading
    this.drive?.(this.travel, this.heading)
    this.spin?.(o.reviveAt ? 0 : clock)
    const bodyY =
      this.stride?.(this.travel, this.speed, clock, floating) ??
      (this.mode === 0 ? 32 : 37 + 3 * sin(clock * 5 + o.x * 0.01))
    const action = o.action,
      age = action ? time - action.at : Infinity
    const engaged = !!action && age < (this.gather ? 1.15 : 0.88)
    const distance = action ? Math.hypot(action.x - o.x, action.y - o.y) : 0
    if (engaged) this.actionYaw = Math.atan2(action.x - o.x, action.y - o.y)
    else if (o.scout?.target) {
      const target = o.scout.target
      this.actionYaw = approach(this.actionYaw, Math.atan2(target.x - o.x, target.y - o.y), mix)
    } else if (this.speed > 0.05 || this.gather)
      this.actionYaw = approach(this.actionYaw, this.heading, 1 - Math.exp(-dt * 6))
    this.turret.rotation.y = this.actionYaw
    this.turret.position.y = bodyY
    this.gather?.(o, age, clock)
    this.slash?.(age)
    this.fire?.(distance, action ? height(action.x, action.y) + 20 - level - bodyY : 0, age)
    this.smoke.forEach((p, i) => {
      const f = (clock * 0.94 + i / 3) % 1
      p.visible = (o.hp ?? 1) < (o.max ?? 1) * 0.35
      p.position.set(-12 + f * 14, bodyY + f * 55, -18)
      p.scale.setScalar(5 + f * 11)
      p.material.opacity = 0.68 * (1 - f)
    })
  }
}

// Reuse the small fleet across purchases, upgrades and restarts.
export class MachineView {
  private rigs: Rig[] = []
  constructor(private scene: T.Scene) {}
  render(tank: Tank | null, helpers: Helper[], clock: number, time: number, dt: number) {
    for (const rig of this.rigs) rig.root.visible = false
    const show = (o: Entity, mode: number) => {
      let rig = this.rigs.find((r) => r.mode === mode && !r.root.visible)
      if (!rig) {
        rig = new Rig(this.scene, mode)
        this.rigs.push(rig)
      }
      rig.root.visible = true
      rig.pose(o, clock, time, dt)
    }
    if (tank) show(tank, tank.mode)
    for (const helper of helpers) {
      if (helper.type === '采' || helper.type === '战') show(helper, helper.type === '采' ? 4 : 5)
    }
  }
}
