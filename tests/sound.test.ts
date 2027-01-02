import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../src/simulation'
import { soundEvents } from '../src/sound'

test('only local action edges play, even with reused or repeated network snapshots', () => {
  const game = createGame()
  game.join(2, 'mage')
  const s = game.read()
  const heard: string[] = []
  const sample = soundEvents((cue) => heard.push(cue))
  sample(s)
  s.party[1].cd = 1
  s.p.bow = false
  s.p.cd = 0.4
  s.time = 0.05
  sample(s)
  sample(s)
  s.p.cd = 0.3
  s.p.cooldowns[1] = 4
  s.p.hp--
  sample(s)
  s.p.bow = true
  s.p.cd = 0.7
  sample(s)
  s.riding = true
  s.p.cd = 1
  sample(s)
  assert.deepEqual(heard, ['blade', 'spell', 'hurt', 'bow', 'cannon'])
})

test('gathering plays on strikes, with no catch-up burst on restart or a delayed snapshot', () => {
  const s = createGame().read()
  const heard: string[] = []
  const sample = soundEvents((cue) => heard.push(cue))
  sample(s)
  s.p.chips = { x: 1, y: 2, age: 0, wood: true, angle: 0 }
  sample(s)
  s.p.chips.age = 0.1
  sample(s)
  s.p.chips.wood = false
  s.p.chips.age = 0
  sample(s)
  s.time += 5
  s.p.cd = 1
  sample(s)
  s.time = 0
  s.p.hp--
  sample(s)
  assert.deepEqual(heard, ['wood', 'stone'])
})
