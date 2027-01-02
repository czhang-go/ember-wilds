import type { Story } from './story'
import { quality } from './quality'
import { uploadInstances } from './views/instances'
import { center, arenaRadius, denRadius, denThemes } from './den'
import { dens, ranks, type Drop } from './hunts'
import { landmarks } from './views/landmarks'
import { mobile } from './device'
import { MachineView } from './views/machines'
import { CampView } from './views/camp'
import { RangerView } from './views/ranger'
import { WildlifeView } from './views/wildlife'
import { mapFringe, populate } from './views/landscape'
import { WaterView } from './views/water'
import { WoodlandView } from './views/woodland'
import { landWidth, landDepth, height } from './terrain'
import * as T from 'three'

import type { Point, Preview, Player, Mob, Fallen, Tank, Resource, Building, Helper } from './ecs'
const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos
const shapes = {
  box: new T.BoxGeometry(),
  gem: new T.DodecahedronGeometry(0.5),
  cone: new T.ConeGeometry(0.5, 1, 7),
  shard: new T.OctahedronGeometry(0.5),
}
type Shape = keyof typeof shapes
const dark = 0x243142,
  ice = 0xb0faff
export class World {
  private renderer = new T.WebGLRenderer({ antialias: !mobile })
  private scene = new T.Scene()
  private updateLandmarks = landmarks(this.scene)
  private woodland = new WoodlandView(this.scene)
  private ground: T.Group
  private water: WaterView
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 5000)
  private sun = new T.DirectionalLight(0xffebbc, 2.05)
  private batches = new Map<Shape, T.InstancedMesh>()
  private part = new T.Object3D()
  private color = new T.Color()
  private root = new T.Object3D()
  private machines = new MachineView(this.scene)
  private camp = new CampView(this.scene)
  private rangers: RangerView[] = []
  private wildlife = new WildlifeView(this.scene)
  private scenery: T.Object3D[]
  private last = -1
  constructor(
    land: HTMLCanvasElement,
    private pitch: number,
    depth: T.Texture,
  ) {
    const r = this.renderer
    document.body.prepend(r.domElement)
    r.shadowMap.type = T.PCFShadowMap
    this.scene.background = new T.Color(0x173639)
    const tex = new T.CanvasTexture(land)
    tex.colorSpace = T.SRGBColorSpace
    // Keep the terrain sampling step close to 14 units, culling tiles outside the camera.
    const ground = new T.Group()
    const material = new T.MeshLambertMaterial({ map: tex, color: 0xdad9d0, flatShading: true })
    const size = 900,
      segments = mobile ? 48 : 64
    for (let x = 0; x < landWidth; x += size)
      for (let y = 0; y < landDepth; y += size) {
        const geometry = new T.PlaneGeometry(size, size, segments, segments)
        geometry.translate(x + size / 2 - landWidth / 2, landDepth / 2 - y - size / 2, 0)
        const { position, uv } = geometry.attributes
        for (let i = 0; i < position.count; i++) {
          const u = position.getX(i),
            v = position.getY(i)
          position.setZ(i, height(u, -v))
          uv.setXY(i, 0.5 + u / landWidth, 0.5 + v / landDepth)
        }
        geometry.computeVertexNormals()
        const tile = new T.Mesh(geometry, material)
        tile.receiveShadow = true
        ground.add(tile)
      }
    this.scene.add(mapFringe(tex, landWidth, landDepth))
    this.ground = ground
    this.water = new WaterView(this.scene, tex, depth)
    const first = this.scene.children.length
    populate(this.scene, mobile)
    this.scenery = this.scene.children.slice(first)
    r.info.autoReset = false
    ground.rotation.x = -pi / 2
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, {
      left: -1060,
      right: 1060,
      top: 1060,
      bottom: -1060,
      near: 10,
      far: 3800,
    })
    this.sun.shadow.normalBias = 1.1
    this.sun.shadow.bias = -0.00025
    this.scene.add(ground, this.sun, this.sun.target, new T.HemisphereLight(0xe3faff, 0xffdbcb, 1.74))
    this.scene.children.forEach((object) => {
      if (object instanceof T.Light) object.layers.enable(1)
    })
    // One draw call per geometry, independent of tree count.
    for (const k of Object.keys(shapes) as Shape[]) {
      const mesh = new T.InstancedMesh(
        shapes[k],
        new T.MeshStandardMaterial({ flatShading: true, roughness: 0.94 }),
        k === 'box' ? 8192 : 4096,
      )
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.layers.enable(1)
      this.batches.set(k, mesh)
      this.scene.add(mesh)
    }
  }
  private place(o: Point, heading = 0, s = 1, h = 0) {
    const r = this.root
    r.position.set(o.x, h + height(o.x, o.y), o.y)
    r.rotation.set(0, heading, 0)
    r.scale.setScalar(s)
    r.updateMatrix()
  }
  private add(
    kind: Shape,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const m = this.batches.get(kind)!,
      f = this.part
    f.position.set(x, y, z)
    f.rotation.set(rx, ry, rz, 'YXZ')
    f.scale.set(w, h, d)
    f.updateMatrix()
    f.matrix.premultiply(this.root.matrix)
    m.setMatrixAt(m.count, f.matrix)
    m.setColorAt(m.count++, this.color.setHex(color))
  }
  private debris(p: Player) {
    const hit = p.chips
    if (!hit) return
    this.place(hit, pi / 2 - hit.angle)
    const u = hit.age / 0.32
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        r = (34 + 4 * i) * Math.sqrt(u),
        s = (1 - u) * 7
      this.add(
        hit.wood ? 'box' : 'shard',
        hit.wood ? (i % 2 ? 0xffcb78 : 0xc68041) : i % 2 ? ice : 0xffef89,
        r * sin(a),
        18 + u * (100 + i * 6) - 148 * u * u,
        -r * (0.55 + cos(a) * 0.6),
        s * 0.6,
        s,
        s * 0.6,
        a + u * 5,
        a,
        u * 6,
      )
    }
  }
  hitWorkshop(x: number, y: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x, y), this.camera)
    return this.camp.hitShop(ray)
  }
  render(
    w: number,
    h: number,
    p: Player,
    base: Point,
    workshop: Point,
    preview: Preview | null,
    nodes: Resource[],
    mobs: Mob[],
    builds: Building[],
    helpers: Helper[],
    tank: Tank | null,
    party: Player[],
    driver: Player | null,
    time: number,
    t: number,
    fallen: Fallen[],
    looted: ReadonlySet<string>,
    respawns: number[],
    drops: Drop[],
    cameraLift = 0,
    arenaFocus?: Point,
    layout?: number,
    story?: Story,
  ) {
    const dt = this.last < 0 ? 1 : t - this.last
    this.last = t
    const r = this.renderer,
      cam = this.camera
    const ratio = Math.min(quality.pixelRatio, devicePixelRatio)
    if (r.getPixelRatio() !== ratio) r.setPixelRatio(ratio)
    r.shadowMap.enabled = this.sun.castShadow = quality.shadow > 0
    if (quality.shadow !== this.sun.shadow.mapSize.x) {
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
      this.sun.shadow.mapSize.setScalar(quality.shadow)
    }
    if (
      r.domElement.width !== Math.floor(innerWidth * r.getPixelRatio()) ||
      r.domElement.height !== Math.floor(innerHeight * r.getPixelRatio())
    )
      r.setSize(innerWidth, innerHeight, false)
    Object.assign(cam, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    const arena = !!arenaFocus,
      focus = arenaFocus ?? p
    const outdoors = !arena && layout === undefined
    if (this.scenery[0]?.visible !== outdoors) for (const o of this.scenery) o.visible = outdoors
    const level = height(focus.x, focus.y) + cameraLift
    cam.position.set(focus.x, level + 2200 * this.pitch, focus.y + 2200 * Math.sqrt(1 - this.pitch ** 2))
    cam.lookAt(focus.x, level, focus.y)
    cam.updateProjectionMatrix()
    this.sun.position.set(p.x - 590, 1110, p.y - 420)
    this.sun.target.position.set(p.x, 0, p.y)
    for (const m of this.batches.values()) m.count = 0
    if (arena) {
      this.place(center)
      const tile = arenaRadius / 8
      for (let i = -8; i <= 8; i++)
        for (let j = -8; j <= 8; j++) {
          if (Math.hypot(i, j) > 8.5) continue
          this.add(
            'box',
            (i + j) % 2 ? 0x475263 : 0x414d5c,
            i * tile,
            0,
            j * tile,
            tile - 0.7,
            2,
            tile - 0.7,
          )
        }
      for (let i = 0; i < 80; i++) {
        const a = (i * pi) / 40
        this.place(
          { x: center.x + sin(a) * (arenaRadius + 8), y: center.y + cos(a) * (arenaRadius + 8) },
          a,
        )
        this.add('box', 0xb58952, 0, 1, 0, 37, 5, 16)
        this.add('box', 0xfacb76, 0, 2, -14, 36, 2, 2)
        if (i % 10 !== 0) continue
        this.place(
          { x: center.x + sin(a) * (arenaRadius + 31), y: center.y + cos(a) * (arenaRadius + 31) },
          a,
        )
        this.add('box', 0x303340, 0, 14, 10, 27, 28, 27)
        this.add('box', 0xe8b65a, 0, 28, 10, 28, 5, 28)
        this.add('shard', 0xff8b37, 0, 39, 10, 16, 28 + 6 * sin(8 * t + i), 16)
        this.add('shard', 0xffed85, 0, 39, 14, 9, 22 + 4 * sin(9 * t + i), 9)
        if (cos(a) < -0.1) {
          this.add('box', 0xbe9159, 0, 60, 16, 4, 115, 4)
          this.add('shard', 0xffd787, 0, 120, 16, 11, 15, 11)
          for (let k = 0; k < 7; k++)
            this.add(
              'box',
              k === 1 ? 0xffcd74 : 0xb23742,
              15,
              108 - 5 * k,
              16 + sin(5 * t + k * 0.6) * 2,
              29,
              5,
              3,
            )
        }
      }
    }
    if (layout !== undefined) {
      const theme = denThemes[layout % denThemes.length]
      this.place(center)
      for (let x = -5; x <= 5; x++)
        for (let y = -5; y <= 5; y++) {
          if (Math.hypot(x, y) > 5.55) continue
          this.add(
            'box',
            (x + y) % 2 ? theme.floor : theme.floor + 0x050707,
            48 * x,
            0,
            48 * y,
            47,
            2,
            47,
          )
        }
      // Concentric stonework and an inset compass mark the capture spot.
      for (let i = 0; i < 48; i++) {
        const angle = (i * pi) / 24
        this.place(center, angle)
        this.add('box', 0x28353d, 0, 2, denRadius, 32, 4, 14)
        this.add('box', theme.light, 0, 4, denRadius, 28, 1, 2)
        this.add('box', theme.light, 0, 1, 62, 8, 1, 1.5)
        if (i % 6) continue
        this.add('box', theme.light, 0, 1, 39, 13, 1, 13, 0, pi / 4)
        this.add('box', theme.light, 0, 1, 74, 3, 1, 34)
        this.add('box', theme.floor, 0, 6, denRadius, 22, 12, 22, 0, pi / 4)
        this.add('shard', theme.light, 0, 20 + 3 * sin(2 * t + i), denRadius, 11, 20, 11)
      }
    }
    this.updateLandmarks(t, looted, outdoors)
    for (const [id, d] of dens.entries()) {
      if (Math.abs(d.x - p.x) > w * 0.5 + 170 || Math.abs(d.y - p.y) > (h / this.pitch) * 0.5 + 230)
        continue
      if (!respawns[id] && !mobs.some((m) => m.den === id)) continue
      const color = respawns[id] ? 0x786e64 : parseInt(ranks[d.tier].color.slice(1), 16)
      this.place({ x: d.x + 38, y: d.y - 62 })
      // A tall pennant and bone tips stand above the low stone ring.
      this.add('box', 0x653c26, 0, 42, 0, 6, 92, 6)
      this.add('shard', 0xffe6b1, 0, 95, 0, 11, 22, 11)
      this.add('box', 0xb38455, 0, 80, 0, 46, 4, 5)
      for (let i = 0; i < 6; i++) {
        const offset = sin(4 * t + 0.7 * i) * 3
        this.add('box', color, offset, 75 - 6 * i, 1, i < 4 ? 32 : 32 - 10 * (i - 3), 7, 3)
      }
      for (const side of [-1, 1])
        this.add('box', 0x372938, side * 6, 65, 6, 5, 15, 2, 0, 0, -side * 0.53)
      for (let i = 0; i < 10; i++) {
        const angle = (i * pi) / 5
        const o = { x: d.x + 88 * cos(angle), y: d.y + 88 * sin(angle) }
        this.place(o, angle)
        this.add('gem', i % 2 ? 0x75695d : 0x998b73, 0, 3, 0, 18, 10, 13)
      }
    }
    for (const drop of drops) {
      const age = time - drop.born
      const color = drop.item === 'gem' ? 0xcb7aff : drop.item === 'ore' ? 0x78ebff : 0xffc341
      this.place(drop, age * 2, 1, 21 + 5 * sin(age * 4) + Math.max(0, 1 - age * 1.5) * 24)
      this.add('shard', color, 0, 0, 0, 26, 34, 26)
      this.add('box', 0xfff9df, 0, 0, 0, 22, 4, 22)
      for (let i = 0; i < 4; i++)
        this.add(
          'gem',
          color,
          14 * cos((i * pi) / 2),
          ((age * 38 + 15 * i) % 60) - 12,
          14 * sin((i * pi) / 2),
          4,
          6,
          4,
        )
    }
    this.woodland.render(nodes, p, w, h, this.pitch, focus)
    this.camp.render(base, workshop, builds, preview, t)
    const quest = story?.active
    const npc = story?.engineer ?? quest?.npc
    const builder = npc ?? (quest?.kind === 'rescue' ? quest.points[0] : undefined)
    if (quest && quest.kind !== 'hunt' && quest.kind !== 'rescue' && quest.carrier === undefined) {
      for (const o of quest.points) {
        this.place(o, t)
        const lamp = quest.kind === 'beacon'
        this.add('gem', 0x395761, 0, 6, 0, 43, 15, 43)
        this.add('box', 0xffcc64, 0, 12, 0, 25, 4, 25)
        if (lamp) {
          this.add('box', 0x1c424f, 0, 28, 0, 19, 33, 19)
          this.add('box', 0xf2af53, 0, 42, 0, 28, 5, 28)
          this.add('cone', 0x287e83, 0, 75, 0, 43, 18, 43)
          for (const k of [-1, 1]) this.add('box', 0xb67838, 13 * k, 54, 0, 4, 25, 4)
        }
        const hue = quest.kind === 'ember' ? 0xff822c : lamp ? 0xffdb73 : 0x58fff1
        this.add(
          'shard',
          hue,
          0,
          lamp ? 56 : 34 + sin(t * 3) * 4,
          0,
          19,
          lamp ? 12 + quest.held : 27,
          19,
        )
      }
    }
    if (builder) {
      this.place(builder, npc?.facing, 0.92)
      const step = npc?.glide ? sin(t * 12) * 7 : 0
      for (const k of [-1, 1]) {
        this.add('box', 0x463534, k * 6, 7, k * step, 10, 15, 13)
        this.add('box', 0xed9132, k * 13, 23, -k * step, 7, 18, 10)
        this.add('box', 0x443238, k * 13, 16, -k * step, 8, 7, 10)
      }
      this.add('box', 0x17697a, 0, 23, 0, 21, 22, 15)
      this.add('box', 0x854926, 0, 24, -10, 20, 19, 9)
      this.add('box', 0xffc696, 0, 39, 0, 18, 16, 16)
      this.add('box', 0x442d28, 0, 40, 8, 19, 6, 3)
      for (const k of [-1, 1]) this.add('box', 0x81ffee, k * 5, 40, 10, 6, 4, 2)
      this.add('gem', 0xffb121, 0, 47, 0, 25, 16, 24)
      this.add('box', 0xffcc44, 0, 45, 3, 25, 3, 25)
      this.add('box', 0xa9c3c9, 15, 26, -step + 10, 14, 8, 8)
      this.add('box', 0x734927, 15, 18, -step + 10, 4, 18, 4)
    }
    const visibleMobs = mobs.filter(
      (m) => Math.abs(m.x - focus.x) < w / 2 + 180 && Math.abs(m.y - focus.y) * this.pitch < h / 2 + 360,
    )
    for (const m of visibleMobs)
      if (m.dummy && !(m.frogUntil && m.frogUntil > time)) {
        this.place(m, Math.atan2(p.x - m.x, p.y - m.y))
        this.add('box', 0x61372b, 0, 28, 0, 10, 56, 9)
        this.add('box', 0xcca867, 0, 5, 0, 35, 9, 26)
        for (const [r, z, color] of [
          [58, 0, 0xb27745],
          [51, 4, 0xffdfaa],
          [39, 7, 0xb53533],
          [26, 10, 0xffdfaa],
          [14, 13, 0xdc4029],
        ]) {
          this.add('gem', m.flash && m.flash > 0 ? 0xfff0b5 : color, 0, 49, z, r, r, 10)
        }
      }
    const frogs = visibleMobs.filter((m) => (m.frogUntil ?? 0) > time)
    this.wildlife.render(
      frogs.length || arena
        ? visibleMobs.filter((m) => !m.dummy && (m.frogUntil ?? 0) <= time)
        : visibleMobs,
      p,
      t,
      dt,
      fallen,
      time,
    )
    for (const m of frogs) {
      const hop = Math.max(0, sin(time * 8)) * 10
      this.place(m, Math.atan2(p.x - m.x, p.y - m.y), 1, hop)
      this.add('gem', 0x64bf39, 0, 9, 0, 31, 21, 31)
      this.add('gem', 0xaff45c, 0, 15, 8, 35, 21, 23)
      this.add('gem', 0xffefac, 0, 10, 15, 25, 10, 11)
      for (const k of [-1, 1]) {
        this.add('gem', 0x51ae3b, k * 15, 5, -6, 12, 11, 19)
        this.add('gem', 0xffffff, k * 10, 24, 12, 12, 12, 12)
        this.add('gem', 0x21303b, k * 10, 25, 16, 7, 8, 6)
        this.add('gem', 0x78d744, k * 9, 2, 13, 10, 5, 12)
      }
    }
    this.machines.render(tank, helpers, t, time, dt)
    for (const o of helpers) {
      if (o.type === '采' || o.type === '战') continue
      const flight = o.glide ?? 0
      const strike = o.petCast ? Math.max(0, 1 - (time - o.petCast.at) / 0.42) : 0
      this.place(
        o,
        o.facing ?? 0,
        o.follow === undefined ? 1.55 : 1,
        o.reviveAt
          ? 12
          : 28 +
              sin(t * 5 + o.x * 0.01) * 4 +
              (o.follow === undefined ? 67 : 5) * flight +
              8 * Math.sin(Math.PI * strike),
      )
      this.root.rotation.x = 0.28 * flight - 0.45 * Math.sin(Math.PI * strike)
      this.root.rotation.z = 0.08 * sin(t * 4)
      this.root.updateMatrix()
      const color: Record<string, number> = {
        焰尾狐: 0xff642c,
        紫角兽: 0xc47cff,
        青羽灵: ice,
      }
      this.add('gem', color[o.type], 0, 0, 0, 33, 27, 29)
      const wave = o.reviveAt ? 0 : sin(t * 9)
      if (o.type === '焰尾狐') {
        for (const k of [-1, 0, 1]) {
          this.add('gem', 0xff8a31, k * 12, 7 + wave * 3, -17, 13, 16, 32, 0.64, -k * 0.42)
          this.add('gem', 0xffecc5, k * 17, 16 + wave * 4, -28, 9, 10, 15, 0.64, -k * 0.42)
        }
      } else if (o.type === '青羽灵') {
        for (const k of [-1, 1])
          for (let i = 0; i < 3; i++)
            this.add(
              'gem',
              i === 0 ? 0xeaffff : 0x40ddc9,
              k * (17 + i * 4),
              6 + wave * (7 + i * 2),
              6 - i * 7,
              24,
              6,
              11,
              0,
              k * 0.3,
              k * (wave * 0.72 + 0.28),
            )
      } else {
        this.add('cone', 0xffdc84, 0, 18, 7, 11, 34, 10, 0.36)
        for (const k of [-1, 1]) this.add('shard', 0xf6b5ff, k * 17, 5, 0, 10, 24, 11, 0, 0, -k * 0.48)
      }
      this.add('box', dark, 0, 0, 12, 23, 13, 7)
      for (const k of [-1, 1]) {
        this.add('box', ice, k * 6, 0, 16, 4, 5, 2)
        this.add('cone', color[o.type], k * 9, 14, 0, 11, 18, 10)
      }
    }
    for (const actor of party) {
      const rig = (this.rangers[actor.seat] ??= new RangerView(this.scene))
      if (actor.hp <= 0) {
        rig.hide()
        continue
      }
      rig.render(actor, t, dt, actor === driver)
      this.debris(actor)
    }
    this.rangers.forEach((rig, id) => {
      if (!party.some((o) => o.seat === id)) rig.hide()
    })
    for (const shot of party[0].spines) {
      this.place(shot, pi / 2 - shot.angle, 1, shot.z - 24 - height(shot.x, shot.y))
      this.add('shard', shot.color ?? 0xff2821, 0, 24, 0, 12, 12, 36)
      this.add('shard', shot.color ? 0xfff6c1 : 0xffac32, 0, 24, -10, 8, 8, 25)
    }
    for (const m of this.batches.values()) uploadInstances(m)
    r.info.reset()
    this.water.reflect(r, this.scene, cam, this.ground, t)
    r.render(this.scene, cam)
    return { calls: r.info.render.calls, triangles: r.info.render.triangles }
  }
}
