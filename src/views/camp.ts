import * as T from 'three'
import type { Building, Point, Preview } from '../ecs'
import { height } from '../terrain'
import { dist, tau } from '../math'
import { factoryModel, hearthModel, towerModel, wallModel, workshopModel } from './architecture'
import { garagePad } from '../mechs'
import { Sculpt } from './sculpt'

type Site = Point & { type: string; tower?: number }
const level = (o: Point) => height(o.x, o.y)

export function wallSpans(o: Point, sites: Site[]) {
  const parts: { yaw: number; scale: number }[] = []
  for (const b of sites) {
    if (o === b || b.type !== '墙') continue
    const d = dist(o, b)
    if (d < 54 || d > 72 || Math.abs(level(o) - level(b)) > 6) continue
    parts.push({ yaw: Math.atan2(o.y - b.y, b.x - o.x), scale: d / 56 })
  }
  if (!parts.length) parts.push({ yaw: 0, scale: 1 })
  if (parts.length === 1) parts.push({ yaw: parts[0].yaw + Math.PI, scale: 1 })
  return parts
}

function lit(geometry: T.BufferGeometry) {
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }))
  mesh.layers.enable(1)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
// Thin translucent smoke from the flue, drifting up and to the east.
function chimneySmoke() {
  const geo = new T.PlaneGeometry(1, 1)
  const group = new T.Group()
  for (let i = 0; i < 7; i++) {
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { alpha: { value: 0 } },
      vertexShader: `varying vec2 st;
   void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec2 st;
   uniform float alpha;
   void main(){float r=length(st-.5);gl_FragColor=vec4(.85,.82,.72,alpha*(1.-smoothstep(.02,.5,r)));}`,
    })
    const puff = new T.Mesh(geo, material)
    puff.rotation.x = -0.68
    group.add(puff)
  }
  return group
}
function fire() {
  const shape = new Sculpt()
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      r = i < 4 ? 5 : 15,
      h = i < 4 ? 47 + i * 3 : 24 + (i % 4) * 5
    const x = r * Math.sin(a),
      z = r * Math.cos(a)
    shape.rod(
      0xff9d0e,
      new T.Vector3(x, 13, z),
      new T.Vector3(x + 5 * Math.sin(i), 13 + h, z - 3),
      10,
      0.25,
      9,
    )
  }
  const geometry = shape.geometry(),
    points = geometry.getAttribute('position'),
    color = geometry.getAttribute('color')
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i)
    color.setXYZ(i, 1, Math.max(0.045, 1.3 - y / 36), Math.max(0.008, 0.46 - y / 38))
  }
  const material = new T.MeshBasicMaterial({ vertexColors: true })
  const time = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = time
    shader.vertexShader =
      'uniform float clock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   vec3 transformed = position;
   float k=smoothstep(10.,60.,position.y);
   transformed.x+=k*(6.+6.*sin(position.y*.14-clock*6.));
   transformed.y+=k*10.*sin(position.x*.19+clock*8.+position.z*.3);
  `,
      )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.layers.enable(1)
  return { mesh, time }
}
function sparks() {
  const particle = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: 0xffd75c }),
    18,
  )
  particle.frustumCulled = false
  return particle
}

// Share one draw call per model and update static transforms only when construction changes.
class Batch {
  mesh: T.InstancedMesh
  private matrix = new T.Matrix4()
  constructor(
    private scene: T.Scene,
    readonly model: T.BufferGeometry,
    private ghost = false,
  ) {
    this.mesh = this.create(ghost ? 4 : 32)
  }
  private create(count: number) {
    const material = this.ghost
      ? new T.MeshStandardMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.77,
          roughness: 0.94,
        })
      : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 })
    const mesh = new T.InstancedMesh(this.model, material, count)
    mesh.count = 0
    mesh.frustumCulled = false
    if (!this.ghost) {
      mesh.castShadow = mesh.receiveShadow = true
      mesh.layers.enable(1)
    }
    this.scene.add(mesh)
    return mesh
  }
  begin(size: number) {
    if (size > this.mesh.instanceMatrix.count) {
      this.scene.remove(this.mesh)
      this.mesh.dispose()
      ;(this.mesh.material as T.Material).dispose()
      this.mesh = this.create(size * 2)
    }
    this.mesh.count = 0
    this.mesh.visible = false
  }
  add(o: Point, yaw: number, scale = 1) {
    this.matrix.makeRotationY(yaw)
    if (scale !== 1) this.matrix.scale(new T.Vector3(scale, 1, 1))
    this.matrix.setPosition(o.x, level(o), o.y)
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix)
    this.mesh.visible = true
    this.mesh.instanceMatrix.needsUpdate = true
  }
  tint(valid: boolean) {
    ;(this.mesh.material as T.MeshStandardMaterial).emissive.setHex(valid ? 0x209962 : 0xb20e19)
  }
}

export class CampView {
  private shop = lit(workshopModel())
  private smoke = chimneySmoke()
  private hearth = lit(hearthModel())
  private flame = fire()
  private sparks = sparks()
  private light = new T.PointLight(0xff912d, 18000, 190)
  private factories: Batch
  private previewFactory: Batch
  private variants = new Map<number, Batch>()
  private towers: Batch
  private walls: Batch
  private previewTower: Batch
  private previewWall: Batch
  private previous: Site[] = []
  private transform = new T.Matrix4()
  constructor(private scene: T.Scene) {
    this.shop.rotation.y = -0.39
    this.shop.add(this.smoke)
    this.hearth.add(this.flame.mesh, this.sparks, this.light)
    this.light.position.y = 44
    const deck = new Sculpt()
      .profile(
        0x27373d,
        [
          [-1, 63, 63],
          [1, 61, 61],
        ],
        8,
      )
      .profile(
        0x7a8786,
        [
          [1, 57, 57],
          [1.4, 56, 56],
        ],
        8,
      )
      .profile(
        0x485960,
        [
          [1.4, 52, 52],
          [1.8, 50, 50],
        ],
        8,
      )
      .block(0xe5d6ab, 0, 2, 0, 28, 0.5, 6)
    for (const k of [-1, 1]) {
      deck.block(0xe5d6ab, k * 15, 2, 0, 6, 0.5, 42)
      for (const j of [-1, 1])
        deck.block(0x80efde, k * 40, 2, j * 40, 16, 1, 4, 0, (k * j * Math.PI) / 4)
      for (let i = -2; i <= 2; i++) deck.block(0xf9b64b, k * 42, 2, i * 7, 9, 1, 4, 0, k * 0.46)
    }
    const pad = lit(deck.geometry())
    pad.position.set(garagePad.x, level(garagePad), garagePad.y)
    scene.add(this.shop, this.hearth, pad)
    this.factories = new Batch(scene, factoryModel())
    this.previewFactory = new Batch(scene, this.factories.model, true)
    this.towers = new Batch(scene, towerModel())
    this.walls = new Batch(scene, wallModel())
    this.previewTower = new Batch(scene, this.towers.model, true)
    this.previewWall = new Batch(scene, this.walls.model, true)
  }
  hitShop(ray: T.Raycaster) {
    return ray.intersectObject(this.shop, false).length > 0
  }
  private construction(builds: Building[], preview: Preview | null) {
    // A valid preview also turns the adjoining end of an existing palisade.
    const join = preview?.valid && preview.type === '墙'
    const sites = join ? [...builds, preview] : builds
    if (
      this.previous.length !== sites.length ||
      sites.some((b, i) => {
        const old = this.previous[i]
        return (
          old.x !== b.x ||
          old.y !== b.y ||
          old.type !== b.type ||
          old.tower !== ('tower' in b ? b.tower : undefined)
        )
      })
    ) {
      // Guest snapshots replace building objects even when only HP changed.
      this.previous = sites.map((b: Site) => ({ type: b.type, x: b.x, y: b.y, tower: b.tower }))
      for (const batch of this.variants.values()) batch.begin(builds.length)
      this.factories.begin(builds.length)
      this.towers.begin(builds.length)
      this.walls.begin(builds.length * 8)
      for (const b of builds) {
        if (b.type === '工厂') this.factories.add(b, -0.25)
        else if (b.type === '塔') {
          if (b.tower === undefined) this.towers.add(b, -0.28)
          else {
            let batch = this.variants.get(b.tower)
            if (!batch) {
              batch = new Batch(this.scene, towerModel(b.tower))
              batch.begin(builds.length)
              this.variants.set(b.tower, batch)
            }
            batch.add(b, -0.28)
          }
        } else for (const span of wallSpans(b, sites)) this.walls.add(b, span.yaw, span.scale)
      }
    }
    this.previewFactory.begin(1)
    this.previewTower.begin(1)
    this.previewWall.begin(8 * (preview?.row?.length ?? 1))
    if (preview) {
      const ghost =
        preview.type === '工厂'
          ? this.previewFactory
          : preview.type === '塔'
            ? this.previewTower
            : this.previewWall
      ghost.tint(preview.valid)
      if (preview.type !== '墙') ghost.add(preview, -0.28)
      else {
        const row = (preview.row ?? [preview]).map((o) => ({ ...o, type: '墙' }))
        const sites = [...builds, ...row]
        for (const wall of row)
          for (const span of wallSpans(wall, sites)) ghost.add(wall, span.yaw, span.scale)
      }
    }
  }
  render(base: Point, shop: Point, builds: Building[], preview: Preview | null, t: number) {
    this.construction(builds, preview)
    this.shop.position.set(shop.x, level(shop), shop.y)
    this.hearth.position.set(base.x, level(base), base.y)
    this.flame.time.value = t
    this.light.intensity = 17000 + 2400 * Math.sin(t * 8) + 1500 * Math.sin(t * 17)
    for (const [i, puff] of this.smoke.children.entries()) {
      const u = (t * 0.32 + i / 7) % 1
      puff.position.set(28 + u * u * 43 + 5 * Math.sin(u * tau + t), 124 + u * 75, -16)
      puff.scale.setScalar(15 + u * 54)
      ;(puff as T.Mesh<T.PlaneGeometry, T.ShaderMaterial>).material.uniforms.alpha.value = 0.46 * (1 - u)
    }
    for (let i = 0; i < this.sparks.count; i++) {
      const u = (t * (0.47 + (i % 3) * 0.12) + i * 0.618) % 1,
        r = (1 - u) * 2
      this.transform.makeScale(r, 2 * r, r)
      this.transform.setPosition(
        17 * Math.cos(i * 3.6) + u * (16 + 10 * Math.sin(i + t * 4)),
        18 + u * (60 + (i % 4) * 10),
        16 * Math.sin(i),
      )
      this.sparks.setMatrixAt(i, this.transform)
    }
    this.sparks.instanceMatrix.needsUpdate = true
  }
}
