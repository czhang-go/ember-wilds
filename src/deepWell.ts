import { randomStream } from './math'

export const spacing = 40,
  ceiling = 36
export function deepWell(seed: number) {
  const rand = randomStream(seed * 137 + 7919)
  let center = 180
  // The next safe ledge always starts within walking distance of the previous edge.
  const ledges = Array.from({ length: 101 }, (_, i) => {
    if (i) {
      const dx = 66 + Math.floor(rand() * 14)
      center += center - dx < 68 ? dx : center + dx > 292 ? -dx : rand() < 0.5 ? -dx : dx
    }
    const gold = i > 0 && i % 10 === 0
    const spikes = !gold && i > 3 && rand() < 0.45 ? (center > 180 ? 62 : 298) : 0
    return {
      x: center,
      y: i * spacing,
      half: gold ? 48 : 38,
      spikes,
      gold,
    }
  })
  const s = {
    prevX: 180,
    prevFeet: 0,
    prevScroll: -108,
    walk: 0,
    walkDir: 1,
    ledges,
    level: 0,
    x: 180,
    y: 0,
    scroll: -108,
    vy: 0,
    life: 3,
    grace: 0,
    grounded: true,
  }
  function rescue() {
    s.life--
    s.x = ledges[s.level].x
    s.y = s.level * spacing
    s.vy = 0
    s.grounded = true
    s.scroll = s.y - 100
    s.grace = 14
    remember()
  }
  function remember() {
    s.prevX = s.x
    s.prevFeet = s.y
    s.prevScroll = s.scroll
  }
  function step(dir: number) {
    remember()
    if (dir) {
      s.walkDir = dir
      s.walk += 0.85
    } else s.walk = 0
    if (s.grace) s.grace--
    else s.scroll += 2
    s.x = Math.max(36, Math.min(324, s.x + dir * 7))
    s.vy = Math.min(9, s.vy + 1.4)
    const i = Math.ceil(s.y / spacing),
      ledge = ledges[i]
    s.grounded = false
    if (ledge && s.y + s.vy >= ledge.y) {
      if (ledge.spikes && Math.abs(s.x - ledge.spikes) <= 29) {
        rescue()
        return
      }
      if (Math.abs(s.x - ledge.x) <= ledge.half + 2) {
        s.y = ledge.y
        s.vy = 0
        s.grounded = true
        if (i > s.level && ledge.gold) s.life = Math.min(3, s.life + 1)
        s.level = i
      }
    }
    s.y += s.vy
    // Follow a fast descent, but leave enough room to see the next landing.
    s.scroll = Math.max(s.scroll, s.y - 119)
    if (s.y - s.scroll < ceiling + 23 || s.y > spacing * (s.level + 3) || s.y > spacing * 100 + 12)
      rescue()
  }
  return { state: s, step }
}
