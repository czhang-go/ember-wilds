import { uploadInstances } from './instances'
import * as T from 'three'
import { quality } from '../quality'
import { unpackTree, type BranchMesh } from './treeMesh'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { randomStream, tau } from '../math'
import type { Resource, Player, Point } from '../ecs'
import { biome, height } from '../terrain'

const V = T.Vector3
type Vec = T.Vector3
type Geometry = T.BufferGeometry

// A branch is a small cluster of leaves. The whole tree is assembled in 3D.
function foliageMap(needle: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!,
    rng = randomStream(982)
  const segment = (x: number, y: number, u: number, v: number, w: number, light: number) => {
    c.strokeStyle = 'rgb(' + light + ' ' + light + ' ' + light + ')'
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
  }
  segment(128, 260, 128, 9, 6, 126)
  for (let i = 0; i < 32; i++) {
    const side = i % 2 ? 1 : -1,
      f = i / 32,
      y = 239 - 212 * f
    const x2 =
      128 +
      side *
        (0.7 + rng() * 0.3) *
        (needle ? 110 * (1 - f) + 15 : 112 * Math.sin(Math.PI * (0.14 + f * 0.8)))
    const y2 = y - 16 - rng() * (needle ? 60 : 38)
    segment(128, y, x2, y2, 4, 128)
    for (let j = 0; j < (needle ? 26 : 12); j++) {
      const t = j / (needle ? 26 : 12),
        x = 128 + (x2 - 128) * t,
        v = y + (y2 - y) * t
      const light = 135 + Math.floor(rng() * 95 + 22 * f)
      if (needle)
        segment(
          x,
          v,
          x + side * (6 + rng() * 16),
          v + (j % 2 ? -1 : 1) * rng() * 21 - 6,
          2.7 + rng() * 3,
          light,
        )
      else {
        c.fillStyle = 'rgb(' + light + ' ' + light + ' ' + light + ')'
        c.beginPath()
        c.ellipse(
          x + rng() * 22 - 11,
          v + rng() * 30 - 15,
          2.7 + rng() * 4,
          4 + rng() * 6,
          rng() * tau,
          0,
          tau,
        )
        c.fill()
      }
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

function tint(g: Geometry, col: T.Color) {
  const colors = []
  for (let i = 0; i < g.attributes.position.count; i++) colors.push(col.r, col.g, col.b)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}
function branch(a: Vec, b: Vec, width: number, tip: number, col: number) {
  const axis = b.clone().sub(a),
    center = a.clone().lerp(b, 0.5)
  const g = new T.CylinderGeometry(tip, width, axis.length(), 7, 1, true)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis.normalize()))
  g.translate(center.x, center.y, center.z)
  return tint(g, new T.Color(col))
}

function tree(needle: boolean) {
  const rng = randomStream(needle ? 32 : 93)
  const timber: Geometry[] = [],
    foliage: Geometry[] = []
  const bark = needle ? 0x805337 : 0xc7b499
  timber.push(branch(new V(0, -4, 0), new V(0, needle ? 207 : 132, 0), 9, 1.5, bark))
  for (let i = 0; i < 6; i++)
    timber.push(branch(new V(0, 15, 0), new V(15 * Math.sin(i), 0, 15 * Math.cos(i)), 4, 1, bark))
  // Tilt the individual sprays along each bough, preserving a readable trunk.
  function spray(origin: Vec, a: number, r: number, lift: number, width: number, value: number) {
    const side = new V(Math.cos(a), rng() * 0.45 - 0.2, -Math.sin(a))
      .normalize()
      .multiplyScalar(width / 2)
    const tip = origin.clone().add(new V(r * Math.sin(a), lift, r * Math.cos(a)))
    const corners = [
      origin.clone().sub(side),
      origin.clone().add(side),
      tip.clone().sub(side),
      tip.clone().add(side),
    ]
    const g = new T.BufferGeometry().setFromPoints(corners)
    g.setIndex([0, 2, 1, 2, 3, 1])
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2))
    g.computeVertexNormals()
    const light = new T.Color().setScalar(value)
    foliage.push(tint(g, light))
  }
  if (needle) {
    for (let i = 0; i < 86; i++) {
      const f = i / 86,
        a = i * 2.4 + rng() * 0.18,
        y = 69 + f * 133
      const reach = (61 - 49 * f) * (0.78 + 0.35 * rng())
      const origin = new V(0, y, 0)
      const drop = -16 + rng() * 20 + f * 26
      if (i < 36)
        timber.push(
          branch(
            origin,
            new V(reach * 0.76 * Math.sin(a), y + drop * 0.76, reach * 0.76 * Math.cos(a)),
            2.3,
            0.42,
            bark,
          ),
        )
      spray(origin, a, reach, drop, reach * 0.94, 0.57 + f * 0.92 + rng() * 0.41)
      spray(origin, a + 0.18, reach * 0.76, drop + 14, reach * 0.64, 0.7 + f * 0.93 + rng() * 0.3)
    }
  } else {
    for (let i = 0; i < 20; i++) {
      const f = i / 20,
        a = i * 2.4,
        r = (20 + Math.sin(f * Math.PI) * 27) * (0.72 + rng() * 0.46)
      const tip = new V(Math.sin(a) * r, 91 + f * 90, Math.cos(a) * r)
      timber.push(branch(new V(0, 37 + f * 76, 0), tip, 3.4, 1, bark))
      for (let j = 0; j < 8; j++)
        spray(
          tip,
          a + (tau * j) / 8,
          15 + rng() * 17,
          rng() * 54 - 16,
          27 + rng() * 15,
          0.57 + f * 0.85 + rng() * 0.45,
        )
    }
  }
  return { trunk: mergeGeometries(timber), leaves: mergeGeometries(foliage) }
}

function outcrop(crystal = false) {
  const rng = randomStream(65),
    pieces: Geometry[] = []
  function stone(x: number, y: number, z: number, r: number, h: number, ore = false) {
    const g = new T.IcosahedronGeometry(1, r > 15 ? 1 : 0)
    const p = g.attributes.position,
      colors = []
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i)
      const variation = 1 + 0.15 * Math.sin(a * 21 + b * 6 + c * 15)
      p.setXYZ(
        i,
        x + r * (a * variation + b * 0.18),
        y + h * Math.min(0.82, b * variation),
        z + r * 0.85 * c * variation,
      )
      const color = new T.Color(
        ore
          ? crystal
            ? 0xda87ff
            : 0x7de6da
          : b > 0.55 && a < 0
            ? 0x99a067
            : b > 0.38
              ? 0xc1b9a6
              : 0x81838a,
      )
      color.multiplyScalar(variation * (0.84 + 0.23 * b))
      colors.push(color.r, color.g, color.b)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    pieces.push(g)
  }
  stone(0, 10, 0, 28, 28)
  stone(19, 6, 7, 15, 15)
  stone(-14, 8, -16, 17, 21)
  for (let i = 0; i < 14; i++)
    stone(33 * Math.sin(i * 2.4), 1, 29 * Math.cos(i * 2.4), 2 + rng() * 6, 3 + rng() * 5)
  if (crystal) {
    stone(-10, 30, 2, 9, 33, true)
    stone(6, 36, -4, 11, 42, true)
    stone(17, 23, 8, 7, 24, true)
  } else
    for (let i = 0; i < 6; i++)
      stone(-14 + i * 5, 27, 6 * Math.sin(i) + 5, 3 + rng() * 3, 7 + rng() * 8, true)
  return mergeGeometries(pieces)
}

class Batch {
  private mesh: T.InstancedMesh
  constructor(scene: T.Scene, geometry: Geometry, map?: T.Texture) {
    this.mesh = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({
        vertexColors: true,
        map: map ?? null,
        side: map ? T.DoubleSide : T.FrontSide,
        alphaTest: map ? 0.34 : 0,
      }),
      512,
    )
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.layers.enable(1)
    scene.add(this.mesh)
  }
  begin() {
    this.mesh.count = 0
  }
  put(matrix: T.Matrix4, color: T.Color) {
    const i = this.mesh.count++
    this.mesh.setMatrixAt(i, matrix)
    this.mesh.setColorAt(i, color)
  }
  end() {
    uploadInstances(this.mesh)
  }
}

export class WoodlandView {
  private pine: Batch
  private birch: Batch
  private needles: Batch
  private leaves: Batch
  private rocks: Batch
  private crystals: Batch
  private batches: Batch[]
  private varieties?: { trunk: Batch; leaves: Batch }[]
  private loading = false
  private foliage = [foliageMap(true), foliageMap(false)]
  private async loadTrees() {
    this.loading = true
    try {
      const res = await fetch(new URL('../../art/trees.json', import.meta.url))
      if (!res.ok) return
      const trees: BranchMesh[][] = await res.json()
      this.varieties = trees.map((data, i) => {
        const mesh = unpackTree(data, i === 0)
        const trunk = new Batch(this.scene, mesh.trunk)
        const leaves = new Batch(this.scene, mesh.leaves, this.foliage[i])
        this.batches.push(trunk, leaves)
        return { trunk, leaves }
      })
    } catch {
      // Offline or interrupted request: keep the original local meshes.
    }
  }
  private transform = new T.Object3D()
  private color = new T.Color()
  constructor(private scene: T.Scene) {
    const pine = tree(true),
      birch = tree(false)
    this.pine = new Batch(scene, pine.trunk)
    this.birch = new Batch(scene, birch.trunk)
    this.needles = new Batch(scene, pine.leaves, this.foliage[0])
    this.leaves = new Batch(scene, birch.leaves, this.foliage[1])
    this.rocks = new Batch(scene, outcrop())
    this.crystals = new Batch(scene, outcrop(true))
    this.batches = [this.crystals, this.pine, this.birch, this.needles, this.leaves, this.rocks]
  }
  render(nodes: Resource[], p: Player, w: number, h: number, pitch: number, focus: Point = p) {
    if (quality.trees && !this.loading) void this.loadTrees()
    for (const batch of this.batches) batch.begin()
    const root = this.transform
    for (const o of nodes) {
      if (
        o.hp <= 0 ||
        Math.abs(o.x - focus.x) > w / 2 + 100 ||
        Math.abs(o.y - focus.y) * pitch > h / 2 + 350
      )
        continue
      const shake =
        p.work?.target === o && p.chips ? Math.sin(p.chips.age * 40) * Math.exp(-p.chips.age * 10) : 0
      root.position.set(o.x, height(o.x, o.y), o.y)
      root.rotation.set(0, o.x, 0.09 * shake)
      root.scale.setScalar(o.size)
      root.updateMatrix()
      const col = this.color.setScalar(1)
      if (o.type === '矿') {
        const rocks = o.crystal ? this.crystals : this.rocks
        rocks.put(root.matrix, col)
        continue
      }
      const zone = biome(o.x, o.y)
      const variety =
        this.varieties && Math.abs(Math.sin(o.x * 0.82 + o.y * 1.6) * 731) % 1 < quality.trees
          ? this.varieties
          : undefined
      const v = Math.abs(Math.sin(o.x * 12.3 + o.y * 7.6) * 4132) % 1
      if (
        zone === 'snow'
          ? true
          : zone === 'bloom'
            ? false
            : o.grove === 'pine'
              ? v < 0.9
              : o.grove === 'birch'
                ? v < 0.18
                : o.grove === 'maple'
                  ? v < 0.12
                  : v < 0.66
      ) {
        const fir = variety?.[0]
        const trunk = fir?.trunk ?? this.pine,
          leaves = fir?.leaves ?? this.needles
        trunk.put(root.matrix, col)
        leaves.put(
          root.matrix,
          zone === 'snow'
            ? col.setHex(v < 0.34 ? 0x80b9bb : 0xd0f5ff).multiplyScalar(2.15)
            : col.setHex(v < 0.3 ? 0x5e885e : 0x899d4c),
        )
      } else {
        const oak = variety?.[1]
        const trunk = oak?.trunk ?? this.birch,
          leaves = oak?.leaves ?? this.leaves
        trunk.put(root.matrix, col)
        leaves.put(
          root.matrix,
          col.setHex(
            zone === 'bloom'
              ? v < 0.4
                ? 0xe9a2ff
                : v < 0.7
                  ? 0xfa9bcc
                  : 0xb98aee
              : zone === 'bay'
                ? v < 0.5
                  ? 0x61bd78
                  : 0xafe760
                : o.grove === 'maple'
                  ? v < 0.54
                    ? 0xff9b32
                    : 0xe86029
                  : v < 0.38
                    ? 0xf3c749
                    : v < 0.7
                      ? 0x9fb955
                      : 0xccce6a,
          ),
        )
      }
    }
    for (const batch of this.batches) batch.end()
  }
}
