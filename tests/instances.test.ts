import test from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, InstancedBufferAttribute, Color } from 'three'
import { uploadInstances } from '../src/views/instances'

test('instance uploads cover only active poses, colors and fades after shrinking or hiding', () => {
  const mesh = new InstancedMesh(undefined, undefined, 128)
  mesh.setColorAt(0, new Color())
  const fade = new InstancedBufferAttribute(new Float32Array(128), 1)
  mesh.geometry.setAttribute('instanceFade', fade)
  mesh.count = 50
  uploadInstances(mesh)
  const version = mesh.instanceMatrix.version
  mesh.count = 0
  uploadInstances(mesh)
  assert.equal(mesh.visible, false)
  assert.equal(mesh.instanceMatrix.version, version)
  mesh.count = 3
  uploadInstances(mesh)
  assert.equal(mesh.visible, true)
  assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 48 }])
  assert.deepEqual(mesh.instanceColor?.updateRanges, [{ start: 0, count: 9 }])
  assert.deepEqual(fade.updateRanges, [{ start: 0, count: 3 }])
  mesh.count = 128
  uploadInstances(mesh)
  assert.deepEqual(mesh.instanceMatrix.updateRanges, [])
})
