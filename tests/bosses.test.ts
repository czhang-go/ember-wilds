import test from 'node:test'
import assert from 'node:assert/strict'
import { bossTypes, bosses, inside, wildBoss, zonesFor } from '../src/bosses'
import { createGame, type Game } from '../src/simulation'
import { loadTrial } from '../src/scenario'
import { command, encoder, decoder } from '../src/party'
import { dens } from '../src/hunts'
import { english } from '../src/i18n'
function run(g: Game, t: number) {
  for (let i = 0; i < Math.ceil(t * 120); i++) g.update(1 / 120)
}
test('each purple camp has its own named boss, independent of the day 30 victory', () => {
  const g = createGame(),
    s = g.read()
  const leaders = s.mobs.filter((m) => wildBoss(m.type))
  assert.deepEqual(new Set(leaders.map((m) => m.type)), new Set(bossTypes))
  for (const m of leaders) {
    assert.ok(m.leader && dens[m.den!].tier === 2 && !m.raid)
    const spec = bosses[m.type as keyof typeof bosses]
    assert.equal(m.max, spec.hp)
    for (const text of [m.type, spec.skill, spec.tip])
      assert.doesNotMatch(english(text), /\p{Script=Han}/u)
  }
  assert.ok(!s.won)
})
for (const type of bossTypes)
  test(type + ' locks its warnings, respects the wind-up and allows dodging', () => {
    const spec = bosses[type]
    for (const dodge of [false, true]) {
      const g = createGame()
      assert.ok(loadTrial(g, spec.trial))
      const { p, mobs } = g.read(),
        m = mobs[0]
      assert.equal(m.type, type)
      assert.ok(m.barrage)
      assert.ok(!g.cast(2, m))
      assert.ok(m.barrage.zones.some((z) => inside(z, p)))
      const zones = structuredClone(m.barrage.zones)
      m.hp -= 100
      if (dodge) Object.assign(p, { x: m.x + 355, y: m.y })
      run(g, spec.windup - 0.02)
      assert.equal(p.hp, p.max)
      assert.deepEqual(m.barrage?.zones, zones)
      run(g, 1.02)
      assert.equal(p.hp, p.max - (dodge ? 0 : spec.damage))
      if (type === '神木精') assert.equal(m.hp, m.max - (dodge ? 100 : 66))
      if (type === '神木精' || type === '九头魔龙') assert.equal(!!p.slowedUntil, !dodge)
      run(g, 0.8)
      assert.equal(m.barrage, undefined)
      assert.ok(m.recovery! > 0)
    }
  })
test('the ring has a safe center and a safe exterior, the hydra uses all nine heads', () => {
  const o = { x: 0, y: 0 }
  const [ring] = zonesFor('黑炎魔', o, o)
  assert.ok(!inside(ring, o) && inside(ring, { x: 110, y: 0 }) && !inside(ring, { x: 327, y: 0 }))
  assert.equal(zonesFor('九头魔龙', o, o).length, 9)
})
test('guest sees the locked strike and takes damage at the same location as the host', () => {
  const g = createGame()
  loadTrial(g, 'hydra')
  const { party, p } = g.read()
  g.join(2, 'guard')
  Object.assign(party[1], { x: p.x, y: p.y })
  const frame = encoder(g),
    decode = decoder(g.read().nodes, 2)
  const s = decode(frame())
  assert.equal(s.mobs[0].barrage?.zones.length, 9)
  assert.equal(s.mobs[0].barrage?.next, 0)
  command(g, 2, ['skill', 1])
  run(g, 1.65)
  assert.equal(decode(frame()).mobs[0].barrage?.next, 1)
  assert.equal(p.hp, p.max - 21)
  assert.equal(party[1].hp, party[1].max - 7)
})

test('a distant shot breaks the missile rack and cancels the barrage', () => {
  const g = createGame()
  g.start('sage')
  const { p, nodes, mobs } = g.read()
  for (const e of [...nodes, ...mobs]) g.ecs.world.remove(e)
  Object.assign(p, { x: 0, y: 0 })
  g.enemy(205, 0, '机械皇帝')
  const boss = mobs[0]
  boss.launcher = 1
  boss.recovery = 0
  boss.rageUntil = 10
  run(g, 0.05)
  assert.ok(boss.barrage)
  g.press(' ')
  run(g, 0.52)
  assert.equal(boss.launcher, 0)
  assert.ok(!boss.barrage)
  run(g, 1)
  assert.ok(!boss.barrage)
})
