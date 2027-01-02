import * as T from 'three'

// EZ-Tree is an offline tool. The shipped geometry contains only quantized
// positions, triangle indices and leaf UVs for our existing cutout materials.
export type BranchMesh = { xyz: number[]; triangles: number[]; uv?: number[] }
export function unpackTree([wood, leaves]: BranchMesh[], fir: boolean) {
  function geometry(data: BranchMesh, bark?: number) {
    const mesh = new T.BufferGeometry()
    const positions = new T.Float32BufferAttribute(data.xyz, 3)
    mesh.setAttribute('position', positions)
    mesh.scale(1 / 8, 1 / 8, 1 / 8)
    mesh.setIndex(data.triangles)
    if (data.uv) mesh.setAttribute('uv', new T.Uint8BufferAttribute(data.uv, 2, true))
    mesh.computeVertexNormals()
    const colors = new T.Float32BufferAttribute(new Float32Array(data.xyz.length), 3)
    const tone = new T.Color(bark ?? 0xffffff)
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i)
      const light = bark ? 0.79 + y / 550 : 0.46 + y / 172 + 0.22 * Math.sin(Math.floor(i / 4) * 31)
      colors.setXYZ(i, tone.r * light, tone.g * light, tone.b * light)
    }
    mesh.setAttribute('color', colors)
    return mesh
  }
  return { trunk: geometry(wood, fir ? 0x754830 : 0x967251), leaves: geometry(leaves) }
}
