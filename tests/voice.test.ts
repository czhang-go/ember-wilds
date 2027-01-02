import { voiceChat } from '../src/voice'
import test from 'node:test'
import assert from 'node:assert/strict'
import { voiceBus, type VoiceBus } from '../src/voiceBus'
const audio = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
function team() {
  const peers: VoiceBus[] = []
  const events: string[] = []
  const deliveries: string[] = []
  for (const id of [1, 2, 3, 4]) {
    peers[id] = voiceBus((to, text) => {
      deliveries.push(id + '-' + to)
      peers[to].receive(id, text, id !== 2)
    })
  }
  function join(id: number) {
    peers[id].start(id, (from, op, data, online) => events.push([id, from, op, online, data].join(' ')))
  }
  return { peers, events, deliveries, join }
}
test('guest voice connects through the host even if the host stays out of voice', () => {
  const { peers, events, deliveries, join } = team()
  join(2)
  join(3)
  assert.deepEqual(events, ['3 2 join false ', '2 3 join false '])
  peers[2].send(3, 'offer', audio)
  assert.equal(events.at(-1), '3 2 offer true ' + audio)
  assert.ok(deliveries.every((s) => !s.includes('4')))
  peers[2].stop()
  assert.equal(events.at(-1), '3 2 leave true ')
})
test('only opt-in seats can signal, and only one audio track is accepted', () => {
  const { peers, events, join } = team()
  join(1)
  join(2)
  events.length = 0
  peers[3].send(2, 'offer', audio)
  peers[2].send(4, 'offer', audio)
  peers[2].send(1, 'answer', audio + 'm=video 9 RTP/AVP 0')
  peers[2].send(1, 'answer', 'x'.repeat(16500) + audio)
  peers[1].receive(2, '["voice",', false)
  assert.deepEqual(events, [])
  peers[2].send(1, 'answer', audio)
  assert.equal(events[0], '1 2 answer true ' + audio)
})
test('four seats can join, leave, retry, and reuse a seat after loss', () => {
  const { peers, events, join } = team()
  for (const id of [1, 2, 3, 4]) join(id)
  assert.equal(events.length, 12)
  peers[4].send(2, 'retry')
  assert.equal(events.at(-1), '2 4 retry true ')
  peers[1].leave(2)
  assert.equal(events.filter((s) => s.includes('leave')).length, 3)
  peers[2].reset()
  join(2)
  assert.equal(events.filter((s) => s.includes('join')).length, 18)
})

test('listen mode does not request the mic, and a late permission grant cannot reopen it after exit', async () => {
  const original = ['AudioContext', 'window', 'navigator'].map(
    (k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const,
  )
  let calls = 0
  let finish!: (s: MediaStream) => void
  const track = {
    enabled: true,
    stopped: false,
    stop() {
      this.stopped = true
    },
  }
  try {
    const set = (name: string, value: unknown) =>
      Object.defineProperty(globalThis, name, { configurable: true, value })
    set('window', globalThis)
    set(
      'AudioContext',
      class {
        async resume() {}
        async close() {}
      },
    )
    set('navigator', {
      mediaDevices: {
        getUserMedia() {
          calls++
          return new Promise<MediaStream>((resolve) => {
            finish = resolve
          })
        },
      },
    })
    const v = voiceChat(
      voiceBus(() => {}),
      () => {},
    )
    await v.select('listen', 2)
    assert.equal(calls, 0)
    const pending = v.select('open', 2)
    assert.equal(calls, 1)
    v.stop()
    finish({ getAudioTracks: () => [track] } as unknown as MediaStream)
    await pending
    assert.equal(v.mode, 'off')
    assert.equal(track.stopped, true)
    assert.equal(track.enabled, false)
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})
