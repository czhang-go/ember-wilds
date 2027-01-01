import { garagePad } from '../mechs'
import { trail } from '../region'
import * as T from 'three'
import {
  biome,
  landWidth,
  landDepth,
  cliff,
  height,
  river,
  bridges,
  shore,
  workshopSite,
} from '../terrain'
import { clamp, randomStream, tau } from '../math'

const random = randomStream(739)
const samples = Float32Array.from({ length: 65536 }, () => random())
function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j
  const k = (i & 255) + ((j & 255) << 8)
  return (
    (samples[k] * (1 - a) + samples[(k + 1) & 65535] * a) * (1 - b) +
    (samples[(k + 256) & 65535] * (1 - a) + samples[(k + 257) & 65535] * a) * b
  )
}
function road(x: number, y: number) {
  return Math.min(
    trail(x, y),
    Math.sqrt(x * x + y * y) - 118,
    Math.hypot(x - workshopSite.x, y - workshopSite.y) - 78,
    Math.hypot(x - 21, y + 123) - 45,
  )
}
function bank(x: number, y: number) {
  return Math.min(shore(x, y), Math.abs(x - river(y)) - 94)
}
function bridge(x: number, y: number) {
  return bridges.some((b) => Math.abs(b - y) < 67 && Math.abs(x - river(b)) < 136)
}

// Bake the navigable map once. Colour and depth share the same shoreline samples.
export async function bakeLand(g: CanvasRenderingContext2D, progress: (fraction: number) => void) {
  const w = g.canvas.width,
    h = g.canvas.height,
    data = g.createImageData(w, h),
    depth = new Uint8Array(w * h)
  const rng = randomStream(18)
  let last = performance.now()
  for (let row = 0; row < h; row++) {
    if (row % 16 === 0 && performance.now() - last >= 44) {
      progress(row / h)
      await new Promise((resolve) => setTimeout(resolve, 0))
      last = performance.now()
    }
    const y = (row / h - 0.5) * landDepth,
      rx = river(y)
    for (let col = 0; col < w; col++) {
      const x = (col / w - 0.5) * landWidth,
        i = row * w + col
      const coarse = noise(x * 0.009, y * 0.009),
        middle = noise(x * 0.037, y * 0.037),
        fine = noise(x * 0.18, y * 0.18)
      const grain = (fine - 0.5) * 31 + (rng() - 0.5) * 39
      const patches = coarse * 0.48 + middle * 0.36 + fine * 0.16
      const trail = road(x, y) + (patches - 0.5) * 65
      const edge = Math.min(shore(x, y), Math.abs(x - rx) - 94)
      const sand = clamp(1 - (edge + 11 * (middle - 0.5)) / 28, 0, 1)
      const dirt = Math.max(sand, clamp(0.5 - trail / 36, 0, 1))
      const meadow = (1 - dirt) * noise(x * 0.0021, y * 0.0021)
      const gold = clamp((meadow - 0.49) * 2.75, 0, 1)
      const tint = (patches - 0.5) * 65 + grain
      let r = (59 + patches * 107 + gold * 49) * (1 - dirt) + (183 + 38 * sand) * dirt + tint
      let green = (106 + patches * 61 + gold * 7) * (1 - dirt) + (144 + 49 * sand) * dirt + tint
      let blue = (57 + patches * 19 - gold * 23) * (1 - dirt) + (95 + 37 * sand) * dirt + tint * 0.63
      // Blend snow, red sandstone, flower fields and salt grass into the old forest.
      if (edge >= 0 && (Math.abs(y) > 1690 || Math.abs(x) > 2220)) {
        const wobble = (coarse - 0.5) * 174 + (middle - 0.5) * 71
        const coast = clamp((y - 1750 - 64 * Math.sin(x / 155) + wobble) / 390, 0, 1)
        const frost = clamp((-y - 1760 + 58 * Math.sin(x / 154) + wobble) / 390, 0, 1)
        const desert =
          clamp((-x - 2320 + 59 * Math.sin(y / 143) + wobble) / 390, 0, 1) * (1 - frost) * (1 - coast)
        const flowers =
          clamp((x - 2320 - 60 * Math.sin(y / 160) + wobble) / 390, 0, 1) * (1 - frost) * (1 - coast)
        const violet = clamp((coarse * 0.62 + middle * 0.38 - 0.49) * 7, 0, 1)
        const base = 1 - desert - frost - coast - flowers
        const soil = 1 - dirt
        r =
          r * base +
          frost * (196 - 75 * dirt + tint * 0.64) +
          desert * (198 + 33 * dirt + tint) +
          coast * (86 + 129 * dirt + tint) +
          flowers * (109 + 75 * dirt + violet * 72 * soil + tint)
        green =
          green * base +
          frost * (222 - 82 * dirt + tint * 0.6) +
          desert * (103 + 68 * dirt + tint) +
          coast * (155 + 30 * dirt + tint) +
          flowers * (159 - 19 * dirt - violet * 49 * soil + tint)
        blue =
          blue * base +
          frost * (236 - 84 * dirt + tint * 0.45) +
          desert * (46 + 53 * dirt + tint * 0.7) +
          coast * (111 + 10 * dirt + tint * 0.6) +
          flowers * (92 + violet * 107 * soil + tint * 0.8)
      }
      if (edge < 0 && !bridge(x, y)) {
        const d = clamp((-edge + 4 * (middle - 0.5)) / 85, 0, 1)
        r = 87 - d * 64 + tint * 0.34
        green = 187 - d * 83 + tint * 0.4
        blue = 168 - d * 42 + tint * 0.35
        depth[i] = Math.min(255, 1 + Math.floor(-edge * 2))
      }
      data.data[4 * i] = r
      data.data[4 * i + 1] = green
      data.data[4 * i + 2] = blue
      data.data[4 * i + 3] = 255
    }
  }
  g.putImageData(data, 0, 0)
  const mask = new T.DataTexture(depth, w, h, T.RedFormat)
  mask.flipY = true
  mask.magFilter = mask.minFilter = T.LinearFilter
  mask.needsUpdate = true
  return mask
}

// Scenery shares geometry across the whole map and never participates in collision.
class Scatter {
  private matrices: T.Matrix4[] = []
  private colors: T.Color[] = []
  private temp = new T.Object3D()
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    tilt = 0,
  ) {
    if ((x - workshopSite.x) ** 2 + (z - workshopSite.y) ** 2 < 87 ** 2) return
    if ((x - garagePad.x) ** 2 + (z - garagePad.y) ** 2 < 68 ** 2) return
    const t = this.temp
    t.position.set(x, y, z)
    t.scale.set(w, h, d)
    t.rotation.set(0, yaw, tilt, 'YXZ')
    t.updateMatrix()
    this.matrices.push(t.matrix.clone())
    this.colors.push(new T.Color(color))
  }
  attach(scene: T.Scene, shape: T.BufferGeometry, material: T.Material, shadow = false) {
    // Cull small scenery by sector instead of drawing every distant blade of grass.
    const tiles = new Map<number, number[]>()
    this.matrices.forEach((matrix, i) => {
      const e = matrix.elements
      const key =
        this.matrices.length < 500
          ? 0
          : Math.floor((e[12] + landWidth / 2) / 1350) * 100 + Math.floor((e[14] + landDepth / 2) / 1400)
      if (!tiles.has(key)) tiles.set(key, [])
      tiles.get(key)!.push(i)
    })
    for (const indices of tiles.values()) {
      const mesh = new T.InstancedMesh(shape, material, indices.length)
      indices.forEach((id, i) => {
        mesh.setMatrixAt(i, this.matrices[id])
        mesh.setColorAt(i, this.colors[id])
      })
      mesh.receiveShadow = true
      mesh.castShadow = shadow
      if (shadow) mesh.layers.enable(1)
      scene.add(mesh)
    }
  }
}

function tuft() {
  const g = new T.BufferGeometry(),
    points: number[] = [],
    colors: number[] = []
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      x = Math.sin(a) * random() * 0.44,
      z = Math.cos(a) * random() * 0.44
    const w = Math.sin(a) * 0.096,
      d = Math.cos(a) * 0.096
    points.push(x - w, 0, z - d, x + w, 0, z + d, x * 1.65, 0.42 + random() * 0.66, z * 1.65)
    colors.push(0.36, 0.42, 0.24, 0.48, 0.5, 0.3, 1, 0.96, 0.76)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function populate(scene: T.Scene, mobile = false) {
  const grass = new Scatter(),
    rock = new Scatter(),
    flowers = new Scatter(),
    wood = new Scatter(),
    shrubs = new Scatter()
  const rng = randomStream(7341)
  const earth = new T.MeshLambertMaterial({ flatShading: true })
  for (let i = 0; i < (mobile ? 15500 : 29500); i++) {
    const x = (rng() - 0.5) * landWidth,
      z = (rng() - 0.5) * landDepth
    const d = bank(x, z)
    if (d < 18 || bridge(x, z) || road(x, z) < 17 || cliff(x, z)) continue
    const f = noise(x * 0.013, z * 0.013)
    if (f < 0.44) continue
    const zone = biome(x, z)
    const flowering =
      zone === 'bloom' ? i % 2 === 0 : zone === 'snow' || zone === 'dune' ? false : i % 7 === 0
    const color =
      zone === 'bloom'
        ? [0xf9b0ed, 0xf9e3ff, 0xcf94ff][i % 3]
        : [0xffefbc, 0xffbd31, 0xf6f3dc, 0xe47748][i % 4]
    for (let n = 0; n < 5; n++) {
      const u = x + rng() * 45 - 22,
        v = z + rng() * 45 - 22
      if (cliff(u, v) || road(u, v) < 4 || bank(u, v) < 6) continue
      const y = height(u, v)
      grass.add(
        u,
        y - 1,
        v,
        12 + rng() * 8,
        8 + rng() * 12,
        16,
        zone === 'snow'
          ? 0xc6edff
          : zone === 'dune'
            ? 0xe0ad55
            : zone === 'bay'
              ? 0x66b771
              : i % 2
                ? 0xb0ba55
                : 0x7f9e41,
        rng() * tau,
      )
      if (flowering)
        for (let j = 0; j < 3; j++)
          flowers.add(u + rng() * 11 - 5, y + 9 + rng() * 6, v + rng() * 11 - 5, 4.8, 3.5, 4.8, color)
    }
    if (f > 0.57 && i % 6 === 0)
      for (let k = 0; k < 12; k++) {
        const u = x + Math.sin(k * 2.4) * 13,
          v = z + Math.cos(k * 2.4) * 11
        shrubs.add(
          u,
          height(u, v) + 5,
          v,
          17,
          9 + rng() * 14,
          17,
          zone === 'snow'
            ? 0xdaf0ff
            : zone === 'dune'
              ? 0xa58a43
              : zone === 'bloom'
                ? 0xd087bd
                : [0x819534, 0x537632, 0x95ab42, 0x738435][(k + i) % 4],
          rng() * tau,
        )
      }
  }
  for (let i = 0; i < (mobile ? 84000 : 127000); i++) {
    const x = (rng() - 0.5) * landWidth,
      z = (rng() - 0.5) * landDepth,
      d = bank(x, z)
    if (bridge(x, z)) continue
    const zone = biome(x, z)
    if (d > -6 && d < 24) {
      if (noise(x * 0.02, z * 0.02) > 0.61) {
        for (let n = 0; n < 3; n++)
          grass.add(x + 4 * n, 0, z + 5 * n, 17, 18 + rng() * 26, 15, 0xbca34f, rng() * tau)
      } else {
        const w = 5 + 22 * rng() ** 2
        rock.add(x, 0, z, w * 1.4, w * 0.92, w, i % 2 ? 0x958979 : 0x777974, rng() * tau)
      }
    } else if (cliff(x, z)) {
      rock.add(
        x,
        height(x, z) - 3,
        z,
        27 + rng() * 41,
        20 + rng() * 24,
        21 + rng() * 19,
        zone === 'dune'
          ? [0x9c462f, 0x713128, 0xba5a35][i % 3]
          : zone === 'snow'
            ? [0x7695a6, 0x8497b5, 0xcdebf5][i % 3]
            : [0x827364, 0x978778, 0x817c6b][i % 3],
        rng() * tau,
        0.22,
      )
    }
  }
  for (const z of bridges) {
    const x = river(z)
    for (let n = -7; n <= 7; n++) {
      wood.add(x + n * 18, 1, z, 16, 4, 130, [0xbe8952, 0xa97540, 0xc79356][Math.abs(n) % 3])
      for (const k of [-1, 1]) wood.add(x + n * 18, 3.2, z + k * 52, 3, 1, 3, 0x53331e)
    }
    for (const k of [-1, 1]) {
      for (let n = -3; n <= 3; n++) {
        wood.add(x + n * 42, 13, z + k * 62, 9, 33, 10, 0x805439)
        wood.add(x + n * 42, 27, z + k * 62, 11, 4, 12, 0xca985b)
      }
      for (const h of [9, 21]) wood.add(x, h, z + k * 62, 260, 5, 6, 0x99613a)
    }
  }
  wood.attach(scene, new T.BoxGeometry(), earth, true)
  rock.attach(scene, new T.IcosahedronGeometry(0.5, 0), earth, true)
  shrubs.attach(scene, new T.IcosahedronGeometry(0.5, 0), earth, false)
  flowers.attach(scene, new T.OctahedronGeometry(0.5), new T.MeshBasicMaterial())
  grass.attach(scene, tuft(), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
}

// Fade a reflected strip of the ground texture into mist beyond the playable map.
// This keeps wide and portrait cameras continuous without moving the aiming point.
export function mapFringe(tex: T.Texture, width: number, depth: number) {
  const margin = 720
  const geo = new T.PlaneGeometry(width + 2 * margin, depth + 2 * margin, 3, 3)
  const positions = geo.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = i % 4,
      y = Math.floor(i / 4)
    positions.setXY(
      i,
      (x < 2 ? -1 : 1) * (width / 2 + (x === 0 || x === 3 ? margin : 0)),
      (y < 2 ? 1 : -1) * (depth / 2 + (y === 0 || y === 3 ? margin : 0)),
    )
  }
  // The central quad belongs to the actual terrain.
  geo.setIndex(Array.from(geo.index!.array).filter((_, i) => i < 24 || i >= 30))
  const mat = new T.ShaderMaterial({
    uniforms: {
      land: { value: tex },
      size: { value: new T.Vector2(width, depth) },
      fogTint: { value: new T.Color(0x173639) },
    },
    vertexShader: `
     varying vec2 point;
     void main(){
       point=position.xy;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `
     varying vec2 point;
     uniform vec2 size;
     uniform sampler2D land;
     uniform vec3 fogTint;
     void main(){
       vec2 outside=max(abs(point)-size*.5,vec2(0.));
       vec2 uv=.5+(point-2.*sign(point)*outside)/size;
       float fade=smoothstep(0.,640.,length(outside));
       vec3 soil=texture2D(land,uv).rgb*vec3(.82,.79,.71);
       gl_FragColor=vec4(mix(soil,fogTint,sqrt(fade)),1.);
       #include <colorspace_fragment>
     }`,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
