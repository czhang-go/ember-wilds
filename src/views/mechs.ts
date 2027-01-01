import * as T from 'three'
import type { Tank } from '../ecs'
import { clamp, tau } from '../math'
import { shiftTime, altitude } from '../mechs'
import { height, water } from '../terrain'
import { mount, sides, iron, steel, black, brass, ice } from './machinery'
import { Sculpt, v, span, hinge } from './sculpt'

const white = 0xf7f6e9,
  glass = 0x143951,
  edge = 0x49f7ff
const { sin, cos, PI } = Math
const mix = (a: number, b: number, f: number) => a + (b - a) * f
function smooth(f: number, start = 0, end = 1) {
  const t = clamp((f - start) / (end - start), 0, 1)
  return t * t * (3 - 2 * t)
}

function helmet(color: number, trim: number, mode: number) {
  const s = new Sculpt()
    .profile(
      black,
      [
        [-9, 6, 6, 2],
        [-3, 10, 10],
        [7, 10, 10],
        [11, 6, 7],
      ],
      8,
    )
    .profile(
      color,
      [
        [4, 12, 12],
        [10, 10, 10],
        [13, 5, 7],
      ],
      8,
    )
    .block(trim, 0, 10, 3, 4, 7, 19, 0, 0, 0.23)
    .block(white, 0, -4, 9, 9, 8, 5, 0, 0, -0.22)
    .block(iron, 0, -8, 8, 6, 4, 6)
  for (const k of sides) {
    s.block(edge, k * 4.6, 1.4, 10, 8, 3.8, 3, k * 0.22, k * 0.25)
      .block(color, k * 9.4, 0, 4, 5, 16, 11, k * -0.12)
      .rod(
        mode === 4 ? white : brass,
        v(k * 9, 5, 0),
        v(
          k * (mode === 3 ? 11 : mode === 4 ? 23 : 16),
          mode === 3 ? 11 : mode === 2 ? 16 : 21,
          mode === 2 ? -16 : -6,
        ),
        3,
        0.5,
      )
      .rod(steel, v(k * 10, 1, 0), v(k * 13, 1, 0), 4.2, 4.2, 10)
  }
  return s
}

function breastplate(color: number, trim: number) {
  const s = new Sculpt()
    .profile(
      iron,
      [
        [-19, 13, 10],
        [-7, 19, 12],
        [10, 25, 14],
        [15, 16, 12],
      ],
      8,
    )
    .block(black, 0, 1, 12, 19, 19, 7, PI / 4)
    .rod(brass, v(0, 1, 14), v(0, 1, 18), 8, 7, 6)
    .rod(edge, v(0, 1, 18), v(0, 1, 20), 5, 4, 6)
  for (const k of sides) {
    s.block(color, k * 15, 7, 9, 21, 14, 14, k * 0.29, k * 0.18)
      .block(trim, k * 15, 3, 16, 17, 4, 2, k * 0.4, k * 0.18)
      .block(glass, k * 14, 10, 16, 16, 7, 2, k * 0.26, k * 0.18, -0.35)
      .block(color, k * 14, -10, 9, 9, 15, 8, -k * 0.3)
    for (let i = 0; i < 3; i++) s.block(steel, k * 13, -6 - i * 3, 14, 7, 1.4, 2, k * 0.2)
  }
  return s
}

function wheelSet(k: number, heavy: boolean, armored: boolean) {
  const s = new Sculpt()
  if (heavy) {
    s.block(black, 0, 0, 0, 12, 19, 43)
    for (let i = -3; i <= 3; i++) for (const y of [-9, 9]) s.block(iron, 0, y, i * 6, 14, 4, 5)
  }
  for (const z of heavy ? [-14, 0, 14] : armored ? [-11, 11] : [0]) {
    const r = heavy ? 7 : armored ? 10 : 12
    s.rod(black, v(-k * 6, 0, z), v(k * 6, 0, z), r, r, 16)
      .rod(steel, v(k * 6, 0, z), v(k * 7, 0, z), r * 0.72, r * 0.72, 12)
      .rod(iron, v(k * 7, 0, z), v(k * 8, 0, z), r * 0.52, r * 0.52, 8)
      .rod(brass, v(k * 8, 0, z), v(k * 9, 0, z), 3, 3, 6)
  }
  return s
}

function canopy(color: number, flight: boolean, fast: boolean, heavy: boolean) {
  if (flight)
    return new Sculpt()
      .profile(
        color,
        [
          [-45, 9, 6],
          [-23, 18, 10],
          [9, 16, 12],
          [37, 9, 7],
          [79, 0.6, 0.7],
        ],
        8,
        true,
      )
      .profile(
        glass,
        [
          [-7, 8, 3, -10],
          [6, 10, 8, -11],
          [22, 8, 7, -9],
          [38, 2, 1, -6],
        ],
        10,
        true,
      )
      .block(ice, 0, 18, 11, 2, 1.6, 13, 0, 0, 0.08)
      .rod(black, v(0, 0, 64), v(0, 0, 81), 3.5, 0.4)
  const s = new Sculpt()
    .profile(
      color,
      [
        [-48, 25, 6],
        [-39, 32, 10],
        [24, 32, 10],
        [49, fast ? 25 : 30, fast ? 4 : 9, fast ? 3 : 0],
      ],
      8,
      true,
    )
    .block(black, 0, -6, 48, 48, 6, 4)
  if (heavy) {
    s.profile(
      color,
      [
        [6, 25, 23],
        [20, 23, 21],
        [24, 14, 16],
      ],
      8,
    )
      .rod(black, v(0, 23, -5), v(0, 26, -5), 9, 9, 12)
      .rod(steel, v(0, 26, -5), v(0, 28, -5), 7, 7, 12)
  } else if (fast) {
    s.profile(
      glass,
      [
        [-33, 16, 2, -9],
        [-12, 21, 8, -12],
        [3, 21, 9, -12],
        [24, 19, 1, -8],
      ],
      8,
      true,
    )
      .block(color, 0, 20, -6, 32, 3, 17)
      .block(black, 0, 15, -44, 69, 3, 9)
      .block(black, 0, 4, 32, 9, 4, 30, 0, 0, 0.24)
  } else {
    s.block(color, 0, 10, -7, 46, 16, 59)
      .block(glass, 0, 12, 23, 38, 10, 6, 0, 0, 0.49)
      .block(iron, 0, 21, -9, 20, 8, 24)
      .rod(black, v(0, 25, -9), v(0, 28, -9), 8)
  }
  for (const k of sides) {
    if (fast) s.block(white, k * 6, 6, 35, 3, 2, 24, 0, 0, 0.24)
    else
      s.block(iron, k * 23, 10, -21, 8, 3, 27)
        .block(brass, k * 23, 11, 30, 10, 3, 6)
        .block(steel, k * 23, 12, -20, 8, 2, 3)
        .block(steel, k * 23, 12, -27, 8, 2, 3)
    s.block(ice, k * 19, fast ? 0 : 4, 47, 11, 4, 4, 0, k * 0.1)
      .block(0xf23821, k * 19, 3, -47, 13, 3, 3)
      .block(iron, k * 19, 10, -43, 4, 10, 4)
  }
  return s
}

function wing(k: number, color: number, trim: number) {
  return new Sculpt()
    .panel(
      color,
      [
        [0, 28],
        [k * 75, -27],
        [k * 76, -39],
        [k * 24, -32],
        [0, -41],
      ],
      3,
    )
    .panel(
      trim,
      [
        [k * 22, 8],
        [k * 75, -29],
        [k * 75, -38],
        [k * 53, -35],
      ],
      4,
    )
    .block(ice, k * 75, 0, -32, 3, 6, 14)
    .block(iron, k * 41, -3, -19, 5, 5, 36)
    .rod(white, v(k * 41, -4, -7), v(k * 41, -4, 6), 3, 0.3)
    .block(trim, k * 12, 10, -34, 4, 27, 19, -k * 0.34, 0, -0.51)
}

function light(
  parent: T.Object3D,
  color: number,
  geometry: T.BufferGeometry = new T.OctahedronGeometry(),
) {
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  parent.add(mesh)
  return mesh
}

// Each half of the undercarriage rides on a limb. The same joints run in reverse on deployment.
export function mechRig(scene: T.Scene, mode: number) {
  const heavy = mode === 1,
    fast = mode === 2,
    armored = mode === 3,
    flight = mode === 4
  const color = [0, 0xe34321, 0x146dea, 0x039888, 0xe6eaff][mode]
  const trim = [0, 0xffbf43, white, 0xfccd56, 0x6441dc][mode]
  const root = new T.Group()
  root.name = 'mech-' + mode
  scene.add(root)
  const head = mount(root, helmet(flight ? trim : color, white, mode), 'helmet')
  const chest = mount(root, breastplate(color, trim), 'core')
  const hips = mount(
    root,
    new Sculpt()
      .block(black, 0, 0, 0, 31, 16, 20)
      .block(steel, 0, 0, 10, 22, 8, 4)
      .block(trim, 0, 1, 13, 9, 7, 4)
      .rod(iron, v(0, 0, 0), v(0, 17, 0), 10, 12, 8),
    'pelvis',
  )
  const cab = mount(root, canopy(color, flight, fast, heavy), 'cockpit')
  const limbs = sides.map((k) => {
    const thigh = mount(
      root,
      new Sculpt()
        .rod(iron, v(), v(0, 24, 0), 7, 9, 8)
        .block(white, 0, 13, 2, 14, 15, 13)
        .block(trim, 0, 15, 9, 9, 4, 2),
      'thigh',
    )
    const shin = mount(
      root,
      new Sculpt()
        .profile(
          color,
          [
            [0, 9, 10],
            [9, 11, 12],
            [21, 9, 10],
            [26, 8, 8],
          ],
          8,
        )
        .block(black, 0, 13, 10, 8, 18, 5)
        .block(ice, 0, 13, 13, 3, 14, 2)
        .block(trim, 0, 23, 8, 13, 9, 9, 0, 0, 0.28),
      'shin',
    )
    const foot = mount(
      root,
      new Sculpt()
        .block(black, 0, -3, 4, 19, 7, 30)
        .block(color, 0, 2, 6, 18, 9, 23, 0, 0, 0.18)
        .block(trim, 0, 1, 17, 14, 4, 4),
      'foot',
    )
    const armor = new Sculpt()
    if (armored)
      armor
        .block(iron, 0, 13, -4, 31, 16, 26, 0, 0, 0.32)
        .block(color, 0, 21, 0, 33, 5, 26, 0, 0, 0.32)
        .block(brass, k * 10, 24, 0, 4, 2, 24, 0, 0, 0.32)
    if (fast)
      armor
        .block(iron, k * 6, 11, -21, 6, 10, 30, 0, 0, 0.55)
        .block(white, k * 5, 19, -33, 16, 3, 11, 0, 0, 0.1)
    if (flight)
      armor
        .panel(
          white,
          [
            [k * 8, 12],
            [k * 26, -13],
            [k * 24, -22],
            [-k * 8, -4],
          ],
          6,
        )
        .block(trim, k * 14, 4, -5, 7, 10, 17, 0, -k * 0.41)
    const shoulder = mount(
      root,
      armor
        .block(iron, 0, -3, 0, 19, 21, 23)
        .block(color, 0, 6, 0, heavy ? 31 : 25, 15, 31, k * 0.16)
        .block(trim, k * 6, 14, 0, 6, 3, 29, k * 0.16)
        .block(iron, -k * 4, 14, -3, 10, 2, 15)
        .block(steel, -k * 4, 15, 0, 8, 2, 2)
        .block(steel, -k * 4, 15, -5, 8, 2, 2)
        .block(trim, k * 12, 4, 3, 3, 7, 12, 0, 0, 0.2)
        .block(black, 0, 3, 15, 16, 8, 3)
        .block(ice, 0, 4, 17, 11, 3, 2),
      'pauldron',
    )
    const arm = mount(
      root,
      new Sculpt()
        .rod(iron, v(), v(0, -25, 0), 7, 6)
        .block(steel, 0, -12, 0, 13, 11, 14)
        .rod(black, v(-8, -25, 0), v(8, -25, 0), 7),
      'arm',
    )
    const guard = new Sculpt()
    if (armored)
      guard
        .block(iron, k * 9, 0, 9, 8, 25, 34)
        .block(color, k * 14, 0, 10, 6, 26, 30)
        .block(brass, k * 17, 0, 19, 2, 27, 5)
    const fist = mount(
      root,
      guard
        .block(color, 0, 0, 10, 17, 18, 25)
        .block(trim, 0, 0, 18, 19, 19, 5)
        .block(iron, 0, 0, 27, 14, 14, 12)
        .block(black, -k * 6, 2, 27, 6, 7, 8),
      'gauntlet',
    )
    const front = flight
      ? mount(root, wing(k, color, trim), 'wing')
      : mount(root, wheelSet(k, heavy, armored), 'front axle')
    const rear = flight
      ? mount(
          root,
          new Sculpt()
            .rod(iron, v(0, 0, 14), v(0, 0, -15), 9, 11, 10)
            .rod(trim, v(0, 0, -16), v(0, 0, -21), 12, 10, 10)
            .rod(edge, v(0, 0, -21), v(0, 0, -23), 8, 7, 10),
          'turbine',
        )
      : mount(root, wheelSet(k, heavy, armored), 'rear axle')
    const plume = flight ? light(rear, edge) : null
    const weapon = mount(
      root,
      fast
        ? new Sculpt()
            .block(brass, 0, 0, 0, 6, 23, 6)
            .profile(
              ice,
              [
                [0, 3, 8],
                [46, 2, 6],
                [69, 0.3, 0.3, -4],
              ],
              4,
              true,
            )
            .block(steel, 0, 6, 20, 4, 4, 40)
        : new Sculpt()
            .rod(black, v(), v(0, 0, heavy ? 65 : 38), heavy ? 6 : 4, heavy ? 5 : 3, 10)
            .rod(steel, v(0, 0, 12), v(0, 0, heavy ? 55 : 31), heavy ? 5.5 : 3.5)
            .rod(trim, v(0, 0, heavy ? 56 : 32), v(0, 0, heavy ? 64 : 37), heavy ? 7 : 5)
            .rod(ice, v(0, 0, heavy ? 65 : 38), v(0, 0, heavy ? 66 : 39), heavy ? 4 : 3),
      'weapon',
    )
    const flare = light(weapon, heavy ? 0xffb238 : ice)
    const streak = light(root, heavy ? 0xffd456 : edge, new T.CylinderGeometry(1, 2, 1, 6))
    return { k, thigh, shin, foot, shoulder, arm, fist, front, rear, plume, weapon, flare, streak }
  })
  const ring = light(
    root,
    fast ? ice : heavy ? 0xffb036 : edge,
    new T.RingGeometry(0.86, 1, 48, 1, fast ? 0.32 : 0, fast ? PI - 0.64 : tau),
  )
  ring.rotation.x = -PI / 2
  const smoke = [0, 1, 2].map(() => light(root, 0x312e36, new T.IcosahedronGeometry(1)))
  let lastX = 0,
    lastY = 0,
    travel = 0,
    speed = 0,
    heading = 0,
    init = false
  function pose(o: Tank, clock: number, time: number, dt: number) {
    const d = Math.hypot(o.x - lastX, o.y - lastY)
    const yaw = o.facing ?? 0.55
    const age = o.action ? time - o.action.at : Infinity
    const snap = !init || d > 80
    const turn = Math.atan2(sin(yaw - heading), cos(yaw - heading))
    heading += turn * (snap || age < 0.15 ? 1 : 1 - Math.exp(-dt * 21))
    travel += snap ? 0 : d
    speed += ((!snap && d > 0.01 ? 1 : 0) - speed) * (1 - Math.exp(-dt * 15))
    lastX = o.x
    lastY = o.y
    init = true
    const phase = o.shiftAt === undefined ? 1 : clamp((time - o.shiftAt) / shiftTime, 0, 1)
    const fold = o.vehicle ? phase : 1 - phase
    const body = smooth(fold, 0.14, 0.9),
      tuck = smooth(fold, 0, 0.65),
      wheels = smooth(fold, 0.32, 1)
    const lift = smooth(o.lift ?? 0)
    const motion = speed * (1 - lift) * (1 - body)
    const walk = (travel * tau) / 108
    const bounce = motion * 3 * cos(walk * 2)
    const level = height(o.x, o.y)
    const flareUp = sin(PI * body)
    const elevation = altitude(o) + lift * 4 * sin(clock * 4) + flareUp * 11
    const gunKick = clamp(1 - age / 0.24, 0, 1) ** 2
    const rideY = fast ? 16 : flight ? 19 : 21
    root.position.set(
      o.x,
      level + elevation + (armored && water(o.x, o.y) ? 2 * sin(clock * 4) : 0),
      o.y,
    )
    root.rotation.set(-0.12 * lift * speed, heading, -lift * clamp(turn, -0.42, 0.42), 'YXZ')
    smoke.forEach((wisp, i) => {
      wisp.visible = o.hp < o.max * 0.35
      if (!wisp.visible) return
      const age = (clock * 1.1 + i / 3) % 1
      wisp.position.set(-10 + 6 * age, mix(91, 30, body) + age * 48, -19 - age * 30)
      wisp.scale.setScalar(4 + age * 10)
      wisp.material.opacity = 0.78 * (1 - age)
    })
    const waist = mix(56 - bounce, rideY - 3, body)
    const shoulderY = mix(89 - bounce, rideY, body)
    hips.position.set(0, waist, -body * 11)
    hips.rotation.x = -body * 1.45
    chest.position.set(0, shoulderY - 5, -gunKick * 4 + body * 6)
    chest.rotation.set(body * 1.54 + 0.15 * motion, 0.12 * motion * sin(walk), 0)
    chest.scale.set(1 - 0.18 * body, 1, 1 - 0.56 * body)
    head.position.set(0, shoulderY + mix(19, -3, tuck), mix(3, 0, tuck))
    head.rotation.x = -0.18 + 1.6 * tuck
    head.scale.setScalar(1 - 0.75 * tuck)
    cab.position.set(0, mix(82, rideY, body), mix(-19, 0, body))
    cab.rotation.x = (1 - body) * (flight ? 1.48 : 1.58)
    cab.scale.set(
      mix(flight ? 0.74 : 0.5, 1, body),
      mix(0.36, 1, body),
      mix(flight ? 0.52 : 0.39, 1, body),
    )
    for (const {
      k,
      thigh,
      shin,
      foot,
      shoulder,
      arm,
      fist,
      front,
      rear,
      plume,
      weapon,
      flare,
      streak,
    } of limbs) {
      const stride = k * motion * sin(walk)
      const hip = v(k * 11, waist, -body * 11)
      const toe = v(
        k * mix(17, flight ? 10 : 16, body),
        mix(7 + 17 * Math.max(0, k * cos(walk)) * motion + lift * 6, rideY, body),
        mix(k * 5 + 20 * stride - lift * 17, -39, body),
      )
      const knee = hinge(hip, toe, v(0.26 * k, 0, 1), 26)
      knee.lerp(v(hip.x, rideY - 4, -22), body)
      span(thigh, knee, hip, 24)
      span(shin, toe, knee, 26)
      foot.position.copy(toe)
      foot.rotation.set(body * 1.44 + lift * (1 - body) * 0.48, 0.14 * k * (1 - body), 0)
      foot.scale.setScalar(1 - 0.54 * body)
      shoulder.position.set(
        k * (mix(32, flight ? 14 : 23, body) + flareUp * 18),
        shoulderY,
        mix(-2, 21, body),
      )
      shoulder.rotation.set(0, 0, k * flareUp * 0.65)
      shoulder.scale.setScalar(1 - body * (flight ? 0.53 : 0.31))
      arm.position.copy(shoulder.position)
      arm.rotation.set(mix(stride * 0.52, -1.18, body), 0, k * (1 - body) * 0.21)
      const elbow = v(0, -25, 0).applyEuler(arm.rotation).add(arm.position)
      const slash = fast ? sin(PI * clamp(age / 0.29, 0, 1)) * (1 - body) : 0
      fist.position.copy(elbow).lerp(v(k * 19, rideY - 3, 21), body)
      fist.rotation.set(
        (1 - body) * (fast ? 0.25 : 0.52) + 0.3 * stride - 0.52 * slash,
        k * (0.14 - 1.2 * slash),
        0,
        'YXZ',
      )
      fist.scale.setScalar(1 - 0.46 * body)
      if (flight && plume) {
        front.position.set(k * mix(14, 9, body), mix(85, rideY, body), -13)
        front.rotation.set(0, -k * 0.26 * (1 - body), k * mix(0.74, 0.05, wheels), 'ZXY')
        rear.position.set(k * mix(19, 14, body), mix(73, rideY, body), mix(-17, -29, body))
        rear.rotation.x = -1.15 * (1 - body)
        plume.position.z = -27 - 9 * speed
        plume.scale.set(6, 6, 9 + 15 * speed + 3 * sin(clock * 28))
        plume.material.opacity = lift * 0.87
      } else {
        const axleY = fast ? 12 : heavy ? 11 : 10
        front.position
          .copy(shoulder.position)
          .add(v(k * 11, 1, -4))
          .lerp(v(k * 32, axleY, heavy ? 22 : 27), wheels)
        rear.position
          .copy(toe)
          .lerp(knee, 0.47)
          .add(v(k * 11, 0, 0))
          .lerp(v(k * 32, axleY, heavy ? -22 : -27), wheels)
        front.rotation.x = rear.rotation.x = fast ? travel / 12 : PI * 0.5 * (1 - wheels)
        front.scale.setScalar(mix(fast ? 0.78 : 0.57, 1, wheels))
        rear.scale.copy(front.scale)
      }
      if (fast) {
        weapon.position.copy(v(0, 0, 28).applyEuler(fist.rotation).add(fist.position))
        weapon.rotation.set(-0.32 + 0.24 * slash, k * (0.88 - 1.49 * slash), 0, 'YXZ')
        weapon.scale.setScalar(1 - tuck)
      } else {
        weapon.position.set(
          k * mix(heavy ? 31 : 36, heavy ? 10 : flight ? 34 : 8, body),
          mix(heavy ? 98 : 66, rideY + (heavy ? 20 : flight ? -3 : 23), body),
          mix(heavy ? 5 : 12, flight ? 0 : 9, body) - gunKick * 9,
        )
        weapon.rotation.x = -(1 - body) * 0.05
      }
      const tip = fast ? 0 : heavy ? 66 : 39
      flare.position.z = tip
      flare.visible = (!fast || !!o.vehicle) && age < 0.12
      flare.scale.setScalar(13 * clamp(1 - age / 0.12, 0, 1))
      streak.visible = age < 0.15 && (!fast || !!o.vehicle)
      if (streak.visible && o.action) {
        const from = fast ? v(k * 19, rideY, 46) : weapon.position.clone().add(v(0, 0, tip))
        const to = v(
          o.action.x - o.x,
          height(o.action.x, o.action.y) + 16 - level - elevation,
          o.action.y - o.y,
        ).applyQuaternion(root.quaternion.clone().invert())
        span(
          streak,
          from.clone().lerp(to, clamp(age / 0.15 - 0.47, 0, 1)),
          from.clone().lerp(to, Math.min(1, age / 0.15 + 0.16)),
          1,
        )
      }
    }
    ring.visible = !!o.action && age < 0.32 && !(fast && o.vehicle)
    if (ring.visible && o.action) {
      const u = age / 0.32
      ring.material.opacity = sin(PI * u) * 0.8
      if (fast) ring.position.set(0, 36, 0)
      else
        ring.position
          .set(
            o.action.x - o.x,
            height(o.action.x, o.action.y) + 6 - level - elevation,
            o.action.y - o.y,
          )
          .applyQuaternion(root.quaternion.clone().invert())
      ring.scale.setScalar(fast ? 90 + 42 * u : 10 + (heavy ? 138 : 33) * u)
    }
  }
  return { root, pose }
}
