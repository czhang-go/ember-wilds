import { guestMotion } from '../src/guestMotion'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame } from '../src/simulation'
import { command, movement, guestController, encoder, decoder } from '../src/party'
import { pos } from '../src/math'

test('four players have independent inputs, equipment, clocks and one camp', () => {
  const g = createGame()
  assert.ok(g.join(2, 'mage'))
  assert.ok(g.join(3, 'sage'))
  assert.ok(g.join(4, 'guard'))
  assert.equal(g.join(2, 'guard'), false)
  assert.equal(g.join(5, 'guard'), false)
  const { party, p, bag } = g.read()
  const x = party[1].x
  command(g, 2, movement({ keys: { d: true }, held: false, aim: pos(0, 0) }))
  command(g, 3, ['skill', 0, pos(85, 55)])
  p.hp -= 25
  g.update(1 / 60)
  assert.equal(p.hp, p.max - 19)
  assert.ok(party[1].x > x)
  assert.equal(p.x, 85)
  assert.equal(g.read().time, 1 / 60)
  assert.equal(g.read().p, p)
  assert.equal(g.input.keys.d, undefined)
  party[3].bag[2] = 100
  const offer = g.recipes().find((o) => o.name === '购买武器')!
  command(g, 4, ['buy', offer.name, offer.cost])
  command(g, 4, ['buy', offer.name, offer.cost])
  assert.equal(party[3].gun, 2)
  assert.equal(p.gun, 1)
  assert.equal(party[3].bag[2], 100 - offer.cost[2])
  assert.equal(bag[2], 12)
  g.leave(2)
  assert.deepEqual(
    party.map((o) => o.seat),
    [1, 3, 4],
  )
  assert.equal(g.controls(2), undefined)
  assert.ok(g.join(2, 'guard'))
  g.start()
  assert.equal(g.read().party.length, 1)
  assert.equal(g.controls(4), undefined)
})

test('the host checks distance, cost and independent building costs', () => {
  const g = createGame()
  g.join(2, 'ranger')
  g.join(3, 'guard')
  const { builds, bag, party } = g.read()
  party[1].bag[0] = 3
  party[2].bag[0] = 2
  command(g, 2, ['build', '墙', pos(600, 100)])
  command(g, 2, ['build', '塔', pos(-145, 112)])
  command(g, 2, ['build', '墙', { x: '0', y: NaN }])
  command(g, 2, ['input', 's', { x: Infinity, y: 0 }, true, pos(0, 0)])
  command(g, 2, ['buy', '制造坦克', []])
  command(g, 2, ['hero', 'unknown'])
  command(g, 2, ['skill', 0, pos(2000, 200)])
  assert.equal(g.controls(2)?.stick, undefined)
  assert.equal(g.read().tank, null)
  assert.equal(party[1].hero, 'ranger')
  assert.equal(party[1].cooldowns[0], 0)
  assert.equal(party[1].bag[0], 3)
  command(g, 2, ['build', '墙', pos(-145, 112)])
  command(g, 3, ['build', '墙', pos(140, 70)])
  assert.equal(builds.length, 1)
  assert.equal(party[1].bag[0], 0)
  assert.equal(party[2].bag[0], 2)
  assert.equal(bag[0], 12)
  assert.equal(g.read().placing, null)
})

test('enemies attack guests, guests can hit back, camp loss ends the match', () => {
  const g = createGame()
  g.join(2, 'guard')
  const { p, party, base, mobs } = g.read()
  const player = party[1]
  g.enemy(player.x + 30, player.y)
  const wolf = mobs.at(-1)!
  wolf.hp = 10
  command(g, 2, ['key', ' '])
  g.update(0.01)
  assert.ok(player.hp < player.max)
  assert.equal(p.hp, p.max)
  for (let i = 0; i < 25; i++) g.update(0.01)
  assert.equal(g.read().kills, 1)
  assert.equal(player.xp, 25)
  assert.equal(p.xp, 0)
  player.hp = 0
  g.update(0.01)
  assert.equal(player.hp, 0)
  assert.equal(player.bag[2], 0)
  assert.equal(p.bag[2], 12)
  assert.equal(g.read().over, false)
  base.hp = 0
  g.update(0.01)
  assert.equal(g.read().over, true)
})

test('late join mirrors static resources, dead mobs, driver and local build preview', () => {
  const host = createGame(),
    local = createGame()
  host.join(2, 'mage')
  const { nodes, mobs, bag, party } = host.read()
  const frame = encoder(host)
  const client = guestController(local, 2, (c) => command(host, 2, c))
  const g = { ...local, ...client.controls }
  const decode = decoder(local.ecs.nodes, 2)
  const before = decode(frame())
  nodes[0].hp = 0
  host.read().looted.add('月湾遗迹')
  party[1].bag.fill(100)
  assert.equal(bag[2], 12)
  command(host, 2, ['buy', '制造坦克', host.recipes().find((o) => o.name === '制造坦克')!.cost])
  command(host, 2, ['key', 'f'])
  assert.equal(host.read().driver, party[1])
  host.press('f')
  assert.equal(host.read().riding, false)
  const after = decode(frame())
  assert.equal(after.mobs[0], before.mobs[0])
  assert.equal(after.nodes[0].hp, 0)
  assert.ok(after.looted.has('月湾遗迹'))
  assert.equal(after.riding, true)
  assert.equal(after.driver, after.p)
  command(host, 2, ['key', 'f'])
  client.receive(frame())
  g.press('2')
  const spot = pos(-145, 112)
  assert.ok(g.preview(spot)?.valid)
  g.click(spot)
  assert.equal(g.read().builds.length, 0)
  client.receive(frame())
  assert.equal(g.read().builds.length, 1)
  g.press('z')
  client.receive(frame())
  assert.equal(g.read().p.targeting, 0)
  g.click(pos(0, 0))
  assert.equal(party[1].fields[0].kind, 'ice')
  mobs[0].cast = { kind: '回春', ally: mobs[0], aim: pos(0, 0), duration: 1, remaining: 1 }
  assert.doesNotThrow(() => client.receive(frame()))
  host.leave(2)
  assert.equal(host.read().driver, null)
})

test('two gatherers finish one tree once and bots stay with their maker', () => {
  const g = createGame()
  g.join(2, 'ranger')
  const { p, party, nodes, bag, helpers } = g.read()
  const tree = nodes.find((n) => n.type === '木')!
  tree.hp = 1
  Object.assign(tree, pos(0, 0))
  Object.assign(p, pos(68, 0))
  Object.assign(party[1], pos(-68, 0))
  g.collect(tree)
  command(g, 2, ['collect', nodes.indexOf(tree)])
  for (let i = 0; i < 130; i++) g.update(0.01)
  assert.equal(tree.hp, 0)
  assert.equal(bag[0], 16)
  assert.equal(party[1].bag[0], 12)
  party[1].bag.fill(100)
  const bot = g.recipes().find((r) => r.name === '战斗机器人')!
  command(g, 2, ['buy', bot.name, bot.cost])
  assert.equal(helpers[0].owner, 2)
  g.leave(2)
  assert.equal(helpers[0].owner, 1)
})

test('the frame carries a complete late join during a boss wave', () => {
  const g = createGame()
  g.challenge()
  g.join(2, 'ranger')
  const local = createGame()
  const client = guestController(local, 2, (c) => command(g, 2, c))
  client.receive(encoder(g)())
  const guest = { ...local, ...client.controls }
  assert.equal(guest.read().nextRaid, Infinity)
  assert.equal(guest.read().round, 4)
  assert.equal(guest.read().mobs.filter((o) => o.type === '王').length, 1)
  g.read().base.hp = 0
  g.update(0.01)
  client.receive(encoder(g)())
  assert.ok(guest.read().over)
})

test('the host uses the casting guest level and shares the actual radius and cooldown', () => {
  const host = createGame()
  host.start('mage')
  host.join(2, 'mage')
  const { p, party } = host.read()
  const guest = party[1]
  guest.lv = 6
  command(host, 2, ['skill', 0, pos(guest.x + 445, guest.y)])
  assert.equal(guest.fields[0].damage, 13)
  assert.ok(!host.cast(0, pos(p.x + 445, p.y)))
  const frame = encoder(host)
  const state = decoder(createGame().read().nodes, 2)(frame())
  assert.equal(state.p.lv, 6)
  assert.equal(state.p.fields[0].radius, 170)
  assert.equal(state.p.cooldowns[0], 11.1)
  assert.equal(state.party[0].cooldowns[0], 0)
})

test('guest input is visible between packets without moving the confirmed player or granting loot', () => {
  const host = createGame(),
    local = createGame()
  host.join(2, 'mage')
  const send = encoder(host),
    decode = decoder(local.ecs.nodes, 2)
  command(host, 2, ['input', '', null, false, pos(0, 0), 1000])
  const frame = decode(send())
  const motion = guestMotion(local)
  motion.receive(frame, 1100, frame.ack)
  const before = structuredClone(frame.p)
  local.input.stick = pos(1, 0)
  const first = motion.present(frame, 1116)
  const next = motion.present(frame, 1132)
  assert.ok(first.p.x > frame.p.x && next.p.x > first.p.x)
  assert.equal(first.p, first.party[1])
  assert.deepEqual(frame.p, before)
  assert.deepEqual(frame.bag, host.read().bag)
  for (let i = 0; i < 5; i++) host.update(0.01)
  const update = decode(send())
  assert.equal(update.ack, 1050)
  motion.receive(update, 1150, update.ack)
  assert.ok(motion.present(update, 1151).p.x >= next.p.x)
  assert.equal(motion.present(update, 1500).p.x, update.p.x)
  host.read().party[1].x = 900
  const warp = decode(send())
  motion.receive(warp, 1510, warp.ack)
  assert.equal(motion.present(warp, 1510).p.x, 900)
})

test('guest blends remote players and mobs but preserves authoritative positions and pose identity', () => {
  const host = createGame(),
    local = createGame()
  host.join(2, 'guard')
  const motion = guestMotion(local),
    send = encoder(host),
    decode = decoder(local.ecs.nodes, 2)
  const first = decode(send())
  motion.receive(first, 1000)
  const shown = motion.present(first, 1000)
  const x = shown.mobs[0].x
  host.read().mobs[0].x += 20
  host.read().p.x += 10
  const second = decode(send())
  motion.receive(second, 1050)
  const mid = motion.present(second, 1075)
  assert.equal(mid.mobs[0], shown.mobs[0])
  assert.ok(Math.abs(mid.mobs[0].x - x - 10) < 0.001)
  assert.equal(mid.party[0].x, 90)
  assert.equal(second.party[0].x, 95)
  assert.equal(motion.present(second, 1100).mobs[0].x, second.mobs[0].x)
})

test('packed raid frames survive skipped updates and reject malformed compact rows', () => {
  const host = createGame()
  host.join(2, 'mage')
  const mob = host.enemy(110, 100, '棘兽', true)
  mob.chillUntil = 10
  mob.valley = true
  const encode = encoder(host),
    decode = decoder(createGame().ecs.nodes, 2)
  const first = decode(encode()).mobs.at(-1)!
  assert.equal(first.chillUntil, 10)
  assert.equal(first.valley, true)
  host.update(0.02)
  encode()
  mob.chillUntil = undefined
  mob.x = 128.125
  const text = encode()
  const second = decode(text).mobs.at(-1)!
  assert.equal(first, second)
  assert.equal(second.chillUntil, undefined)
  assert.equal(second.x, 128.1)
  const bad = JSON.parse(text)
  bad.mobs.push([1, 2])
  assert.throws(() => decode(JSON.stringify(bad)))
  assert.throws(() => decode('{"__proto__":{}}'))
  assert.throws(() => decode('{"name":"<script>"}'))
})
