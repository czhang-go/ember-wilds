import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanName, playerTag } from '../src/playerName'
import { createGame } from '../src/simulation'
import { command, guestController, encoder } from '../src/party'

test('names support Chinese and emoji, limit length and reset to the seat label', () => {
  assert.equal(cleanName('  小星   Luna  '), '小星 Luna')
  assert.equal(cleanName('12345678901🐻尾'), '12345678901🐻')
  assert.equal(cleanName('<a>\u202E\n'), 'a')
  assert.equal(cleanName({}), '')
  const g = createGame()
  g.rename('星辰')
  g.chooseHero('mage')
  assert.equal(g.read().p.nickname, '星辰')
  g.rename(' ')
  assert.equal(playerTag(g.read().p), 'P1')
})
test('a guest can rename only their own hero and sees both names in the next frame', () => {
  const host = createGame()
  host.rename('林风')
  host.join(2, 'mage')
  const client = guestController(createGame(), 2, (c) => command(host, 2, c))
  const frame = encoder(host)
  client.receive(frame())
  client.controls.rename!('Wind')
  client.receive(frame())
  assert.equal(client.controls.read!().p.nickname, 'Wind')
  assert.deepEqual(client.controls.read!().party.map(playerTag), ['P1 · 林风', 'P2 · Wind'])
  command(host, 2, ['rename', 'x'.repeat(100), 1])
  assert.equal(host.read().p.nickname, '林风')
  assert.equal(host.read().party[1].nickname, 'x'.repeat(12))
})
