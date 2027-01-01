import { createGame } from '../src/simulation'
import { loadScenario } from '../src/scenario'
import { strict as assert } from 'node:assert'
const counts = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [50, 200, 500]
const results = []
for (const count of counts) {
  assert(Number.isInteger(count) && count >= 1 && count <= 2000, '敌人数应为 1 到 2000 之间的整数')
  const game = createGame()
  loadScenario(game, count)
  assert.equal(game.read().mobs.length, count)
  assert.equal(game.read().builds.length, 8)
  const frames: number[] = []
  // Same two simulation steps as a 60 Hz browser frame at normal speed.
  for (let i = 0; i < 360; i++) {
    const before = performance.now()
    game.update(1 / 120)
    game.update(1 / 120)
    if (i >= 60) frames.push(performance.now() - before)
    assert(!game.read().over)
  }
  const s = game.read()
  assert.equal(s.kills + s.mobs.length, count)
  for (const entity of game.ecs.world) assert(Number.isFinite(entity.x + entity.y))
  frames.sort((a, b) => a - b)
  const percentile = (q: number) => +frames[Math.ceil(q * frames.length) - 1].toFixed(2)
  results.push({
    enemies: count,
    survivors: s.mobs.length,
    entities: s.entities,
    meanMs: +(frames.reduce((a, b) => a + b) / frames.length).toFixed(2),
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    maxMs: percentile(1),
    above16ms: frames.filter((v) => v > 1000 / 60).length,
  })
}
console.log('模拟耗时（毫秒），预热 60 帧，采样 300 帧，每帧两次 1/120 秒更新，不含绘制')
console.table(results)
