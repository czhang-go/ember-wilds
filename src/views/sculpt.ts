import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const up = v(0, 1, 0),
  direction = v()
type Ring = [y: number, width: number, depth: number, offset?: number]
// Elliptical sections let the silhouette narrow at a joint or sweep along the spine.
export class Sculpt {
  private parts: T.BufferGeometry[] = []
  private part(g: T.BufferGeometry, color: number) {
    const colors = [],
      c = new T.Color(color)
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
    this.parts.push(g)
    return this
  }
  block(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
  ) {
    const g = new T.BoxGeometry(w, h, d)
    g.rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(x, y, z)
    return this.part(g, color)
  }
  // The wing panels are small triangle fans, with a hard edge between the skin and rim.
  panel(color: number, outline: [number, number][], thickness: number) {
    const points: number[] = []
    const indices: number[] = []
    const n = outline.length
    const half = thickness / 2 + 0.6
    for (const y of [half, -half]) for (const [x, z] of outline) points.push(x, y, z)
    for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, n, n + i + 1, n + i)
    for (let i = 0; i < n; i++) {
      const [x, z] = outline[i],
        [u, w] = outline[(i + 1) % n]
      const a = points.length / 3
      points.push(x, half, z, x, -half, z, u, -half, w, u, half, w)
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
    // Mirrored wings use the opposite winding.
    const [[x, z], [u, w], [a, b]] = outline
    const cross = (w - z) * (a - x) - (u - x) * (b - z)
    if (cross < 0) indices.reverse()
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return this.part(g, color)
  }
  hipRoof(color: number, y: number, base: number, top: number, h: number) {
    const g = new T.CylinderGeometry(top * Math.SQRT2, base * Math.SQRT2, h, 4)
    g.rotateY(Math.PI / 4).translate(0, y + h / 2, 0)
    return this.part(g, color)
  }
  profile(color: number, rings: Ring[], sides = 10, alongZ = false) {
    const pts: number[] = [],
      indices: number[] = []
    for (const [y, w, d, shift = 0] of rings) {
      const start = pts.length / 3
      for (let i = 0; i < sides; i++) {
        const angle = (i * Math.PI * 2) / sides
        const x = w * Math.sin(angle),
          z = shift + d * Math.cos(angle)
        if (alongZ) pts.push(x, -z, y)
        else pts.push(x, y, z)
        if (start) {
          const a = start + i,
            b = start + ((i + 1) % sides)
          indices.push(a - sides, b - sides, a, a, b - sides, b)
        }
      }
    }
    const top = pts.length / 3 - sides
    for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, top, top + i, top + i + 1)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return this.part(g, color)
  }
  oval(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    roll = 0,
    detail = 6,
  ) {
    const g = new T.SphereGeometry(1, detail, Math.max(3, detail / 2))
    g.scale(w, h, d).rotateX(tilt).rotateZ(roll).translate(x, y, z)
    return this.part(g, color)
  }
  rod(color: number, a: T.Vector3, b: T.Vector3, r: number, end = r, sides = 6) {
    const mid = a.clone().lerp(b, 0.5),
      dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(end, r, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
    g.translate(mid.x, mid.y, mid.z)
    return this.part(g, color)
  }
  geometry() {
    const g = mergeGeometries(this.parts)
    this.parts = []
    return g
  }
}

// A segment is authored along +Y. Place both ends exactly on the posed joint positions.
export function span(part: T.Object3D, a: T.Vector3, b: T.Vector3, length: number) {
  part.position.copy(a)
  const dir = direction.subVectors(b, a)
  part.scale.y = dir.length() / length
  part.quaternion.setFromUnitVectors(up, dir.normalize())
}
export function hinge(a: T.Vector3, b: T.Vector3, bend: T.Vector3, length: number) {
  const axis = v().subVectors(b, a),
    half = axis.length() * 0.5
  axis.normalize()
  bend.addScaledVector(axis, -bend.dot(axis)).normalize()
  return a
    .clone()
    .lerp(b, 0.5)
    .addScaledVector(bend, Math.sqrt(Math.max(0, length * length - half * half)))
}
