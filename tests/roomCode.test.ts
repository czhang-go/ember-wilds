import assert from 'node:assert/strict'
import test from 'node:test'
import { findRoom, normalizeCode, randomCode, roomAddress, roomLink } from '../src/roomCode'

test('four-character room codes can be read aloud and entered in either case', () => {
  for (let i = 0; i < 256; i++) {
    const code = randomCode()
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/)
    assert.equal(normalizeCode(' ' + code.toLowerCase() + ' '), code)
  }
  assert.equal(normalizeCode('k7mR'), 'K7MR')
})

test('bad room codes are rejected before registering a guest', async () => {
  for (const code of ['', 'AB', 'ABCDE', 'AB-C', '1234', 'A0BC', 'ABIO', 'ß89', '中文AB']) {
    assert.equal(normalizeCode(code), '')
    await assert.rejects(findRoom(code, 'mage', new AbortController().signal), /invalid/)
  }
})

test('the same site resolves a code consistently and distinct sites have separate rooms', () => {
  const site = 'https://my--game.pages.dev'
  const id = roomAddress('M4RT', site)
  assert.match(id, /^ember-v4-[a-z0-9]+-M4RT$/)
  assert.equal(roomAddress(normalizeCode('m4rt'), site), id)
  assert.notEqual(roomAddress('M4RT', 'https://other.pages.dev'), id)
  assert.notEqual(roomAddress('M4RT', site + ':4173'), id)
  assert.notEqual(roomAddress('M4RZ', site), id)
})

test('phone links use the host site without desktop settings or stale invites', () => {
  const link = roomLink('https://game.example/play/?touch=0#join=old', 'M4RT')
  assert.equal(link, 'https://game.example/play/#room=M4RT')
  assert.equal(normalizeCode(new URL(link).hash.slice(6)), 'M4RT')
})
