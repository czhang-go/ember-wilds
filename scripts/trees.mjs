// Export only our own branch geometry and UVs. No materials or textures are shipped.
import * as T from 'three'
import { writeFileSync } from 'node:fs'
T.TextureLoader.prototype.load = () => new T.Texture()
const { Tree, TreeType } = await import('@dgreenheck/ez-tree')

function grow(fir) {
  const tree = new Tree()
  const { options: o } = tree
  o.seed = fir ? 317 : 124
  o.bark.textured = false
  o.type = fir ? TreeType.Evergreen : TreeType.Deciduous
  const b = o.branch
  b.levels = 2
  b.sections = { 0: 9, 1: 3, 2: 1 }
  b.segments = { 0: 7, 1: 3, 2: 3 }
  b.children = { 0: fir ? 11 : 6, 1: fir ? 2 : 3 }
  b.length = { 0: fir ? 25 : 15, 1: fir ? 9 : 7, 2: fir ? 4 : 5 }
  b.gnarliness = { 0: fir ? 0.01 : 0.09, 1: 0.16, 2: 0.23 }
  b.radius = { 0: 1.15, 1: 0.45, 2: 0.45 }
  b.angle = { 1: fir ? 82 : 51, 2: 48 }
  b.start = { 1: fir ? 0.22 : 0.4, 2: 0.25 }
  b.taper = { 0: 0.9, 1: 0.83, 2: 0.86 }
  Object.assign(o.leaves, {
    count: fir ? 4 : 3,
    size: fir ? 5 : 5.2,
    sizeVariance: 0.34,
    angle: fir ? 38 : 24,
  })
  tree.generate()
  const box = new T.Box3().setFromObject(tree)
  const scale = (fir ? 218 : 201) / box.max.y
  const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)
  const width = Math.min(scale, (fir ? 70 : 82) / reach)
  function pack({ geometry: g }, leaves) {
    g.scale(width, scale, width)
    return {
      xyz: Array.from(g.attributes.position.array, (x) => Math.round(8 * x)),
      triangles: Array.from(g.index.array),
      uv: leaves ? Array.from(g.attributes.uv.array, (x) => Math.round(255 * x)) : undefined,
    }
  }
  const parts = [pack(tree.branchesMesh, false), pack(tree.leavesMesh, true)]
  console.log(
    fir ? 'Fir' : 'Oak',
    parts.map((g) => g.triangles.length / 3),
    'triangles',
  )
  return parts
}
writeFileSync('art/trees.json', JSON.stringify([grow(true), grow(false)]))
