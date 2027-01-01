// One input per 50 ms tick. The host replays a bounded trail before granting loot.
export const ends = [200, 320, 1200, 900]
export const gateNames = ['星兽巢', '萤火穿林', '晶石工坊', '深井百层']
export function trial(id: number, seed: number) {
  let t = 0,
    life = 3,
    lane = 1,
    y = 112,
    vy = 0,
    won = false,
    shot = 0,
    log = ''
  const stacks: number[][] = Array.from({ length: 6 }, () => [])
  let col = 2,
    flip = false
  function roll(n: number) {
    return Math.floor((Math.sin(n * 73 + seed) * 0.5 + 0.5) * 997) % 3
  }
  const danger = () => roll(Math.floor(t / (id === 0 ? 20 : 9)))
  const gap = (i: number) => 94 + roll(i) * 23
  const pair = () => {
    const n = Math.floor(t / 20)
    const a = [roll(n), roll(n + 410)]
    return flip ? a.reverse() : a
  }
  const aim = () => Math.sin((t - 200 - shot) * 0.105) * 116
  function step(key = 0) {
    if (won || !life || t >= 1200) return
    if (key) log += key
    else log += '0'
    const dir = key === 1 ? -1 : key === 2 ? 1 : 0
    if (id === 0 && t >= 200) {
      if (shot) {
        if (shot === 7) {
          if (Math.abs(aim()) < 38) won = true
          else {
            life--
            shot = 0
          }
        } else shot++
      } else if (key === 3) shot = 1
      if (t === 1199 && !won) life = 0
    } else if (id === 0 || id === 3) {
      lane = Math.max(0, Math.min(2, lane + dir))
      if ((t + 1) % (id === 0 ? 20 : 9) === 0 && lane === danger()) life--
    } else if (id === 1) {
      if (key === 3) vy = -5
      y += vy += 0.52
      if (y < 31 || y > 208) life = 0
      for (let i = 0; i < 10; i++)
        if (Math.abs(330 + i * 150 - t * 5 - 64) < 19 && Math.abs(y - gap(i)) > 43) life = 0
    } else {
      col = Math.max(0, Math.min(5, col + dir))
      if (key === 3) flip = !flip
      if (t % 20 === 19) {
        for (const color of pair()) {
          const s = stacks[col]
          s.push(color)
          if (s.length >= 3 && s.at(-2) === color && s.at(-3) === color) s.length -= 3
          if (stacks.every((a) => a.length)) for (const a of stacks) a.shift()
          if (stacks.some((a) => a.length > 8)) {
            life = 0
            break
          }
        }
        flip = false
      }
    }
    t++
    if (life && id !== 0 && t === ends[id]) won = true
  }
  return {
    step,
    danger,
    gap,
    pair,
    aim,
    stacks,
    read: () => ({ t, life, lane, y, won, shot, log, col }),
  }
}
export function verifyTrial(id: number, seed: number, log: string) {
  if (
    !Number.isInteger(id) ||
    !ends[id] ||
    typeof log !== 'string' ||
    log.length < ends[id] ||
    log.length > 1200 ||
    /[^0123]/.test(log)
  )
    return false
  const g = trial(id, seed)
  for (const k of log) g.step(+k)
  const s = g.read()
  return s.won && s.t === log.length
}
