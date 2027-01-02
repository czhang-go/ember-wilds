import type { BufferAttribute, InstancedMesh } from 'three'

// Dynamic batches are packed from slot zero each frame. Capacity can be much
// larger than the visible population, especially just after a raid.
export function uploadInstances(mesh: InstancedMesh) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  upload(mesh.instanceMatrix, mesh.count)
  if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count)
  const fade = mesh.geometry.getAttribute('instanceFade')
  if (fade && 'addUpdateRange' in fade) upload(fade, mesh.count)
}

function upload(attribute: BufferAttribute, count: number) {
  // A culled batch may still have an unconsumed range from the last frame.
  attribute.clearUpdateRanges()
  if (count < attribute.count) attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}
