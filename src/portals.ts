import { crystals } from './crystals'
import { deepWell } from './deepWell'

// One input per 50 ms tick. The host replays a bounded trail before granting loot.
export const ends = [0, 320, 1200, 2400]
export const gateNames = ['星兽巢', '萤火穿林', '晶石工坊', '深井百层']
export const branch = (i: number, t: number) => 330 + i * 150 - t * 3.4
// Two directions per digit keep even a long descent inside the 1536-byte command limit.
// A final a/b/c represents one unpaired input.
function pack(log: string) {
  let packed = ''
  for (let i = 0; i < log.length; i += 2)
    packed +=
      i + 1 < log.length ? String(3 * Number(log[i]) + Number(log[i + 1])) : 'abc'[Number(log[i])]
  return packed
}
export function trial(id: number, seed: number) {
  let t = 0,
    life = 3,
    y = 112,
    vy = 0,
    won = false,
    grace = 0,
    log = ''
  const well = id === 3 ? deepWell(seed) : null,
    shop = id === 2 ? crystals(seed) : null
  function roll(n: number) {
    return Math.floor((Math.sin(n * 73 + seed) * 0.5 + 0.5) * 997) % 3
  }
  const gap = (i: number) => 94 + roll(i) * 23
  function step(key = 0) {
    if (won || !life || t >= ends[id]) return
    log += key
    const dir = key === 1 ? -1 : key === 2 ? 1 : 0
    if (well) {
      well.step(dir)
      life = well.state.life
      won = well.state.level === 100
      if (won) log = pack(log)
    } else if (id === 1) {
      if (key === 3) vy = -3.8
      vy += 0.32
      y += vy
      let hit = y < 31 || y > 208
      for (let i = 0; i < 7; i++)
        if (Math.abs(branch(i, t) - 64) < 19 && Math.abs(y - gap(i)) > 52) hit = true
      if (hit && t >= grace) {
        life--
        grace = t + 24
        y = 114
        vy = 0
      }
      y = Math.min(208, Math.max(31, y))
    } else if (shop) {
      shop.step(key, dir)
      if (shop.state.over) life = 0
    }
    t++
    if (t === ends[id]) {
      if (well && !won) life = 0
      else if (life) won = true
    }
  }
  return {
    step,
    gap,
    well: well?.state,
    shop: shop?.state,
    read: () => ({ t, life, y, won, grace, log }),
  }
}
export function verifyTrial(id: number, seed: number, log: string) {
  if (!Number.isInteger(id) || !ends[id] || typeof log !== 'string' || !log.length || log.length > 1200)
    return false
  const g = trial(id, seed)
  if (id === 3) {
    if (!/^[0-8]*[abc]?$/.test(log)) return false
    for (const k of log) {
      if (k >= 'a') g.step('abc'.indexOf(k))
      else {
        g.step(Math.floor(+k / 3))
        g.step(+k % 3)
      }
    }
  } else {
    if (log.length !== ends[id] || (id === 2 ? /[^01234]/ : /[^03]/).test(log)) return false
    for (const k of log) g.step(+k)
  }
  const s = g.read()
  return s.won && s.log === log
}
