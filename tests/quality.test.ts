import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { initialQuality, presets } from '../src/quality'
import { unpackTree, type BranchMesh } from '../src/views/treeMesh'

test('visual defaults are conservative on phones and honor a saved choice', () => {
  assert.equal(initialQuality(null, true, 4), 'low')
  assert.equal(initialQuality('bad', true, 8), 'mid')
  assert.equal(initialQuality(null, false, 8), 'high')
  assert.equal(initialQuality('low', false, 8), 'low')
  assert.equal(initialQuality('high', true, 2), 'high')
  assert.equal(presets.low.bursts + presets.low.trees + presets.low.reflections + presets.low.shadow, 0)
  assert.ok(presets.mid.bursts < presets.high.bursts)
})

test('both EZ-Tree exports have valid, bounded geometry and leaf texture coordinates', () => {
  const trees: BranchMesh[][] = JSON.parse(
    readFileSync(new URL('../art/trees.json', import.meta.url), 'utf8'),
  )
  assert.equal(trees.length, 2)
  for (const [i, t] of trees.entries()) {
    const { trunk, leaves } = unpackTree(t, i === 0)
    assert.ok(trunk.index!.count + leaves.index!.count <= 1200 * 3)
    assert.equal(leaves.attributes.uv.count, leaves.attributes.position.count)
    for (const g of [trunk, leaves]) {
      g.computeBoundingBox()
      assert.ok(g.boundingBox!.max.y <= 220 && g.boundingBox!.min.y >= -10)
      assert.ok(g.boundingBox!.max.x <= 83 && g.boundingBox!.min.x >= -83)
      assert.ok(Math.max(...g.index!.array) < g.attributes.position.count)
      assert.ok(g.attributes.normal.array.every(Number.isFinite))
    }
  }
})

test('burst atlas has transparent WebP frames over the 3D world', () => {
  const image = readFileSync(new URL('../art/bursts.webp', import.meta.url))
  assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X')
  assert.ok(image[20] & 0x10, 'Opaque backgrounds would cover the world')
  assert.equal(image.readUIntLE(24, 3) + 1, 8 * 128)
  assert.equal(image.readUIntLE(27, 3) + 1, 8 * 128)
})
