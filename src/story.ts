import type { Building, Entity, Health, Mob, MobType, Player, Point } from './ecs'
import { bossTypes } from './bosses'
import { alive, dist, nearest, pos, tau } from './math'
import type { Navigator } from './navigation'
import { chest, sites } from './region'

export const DAY_SECONDS = 120
export const valleyStart = 10 * DAY_SECONDS
const tales = {
  rescue: ['营火快熄了，只有失踪的工程师能修好炉芯。', 'Our fire is weak. Find the lost builder!'],
  relic: ['星镜碎了，分头找回散落的镜片吧。', 'The star mirror broke. Split up and find its pieces.'],
  hunt: [
    '一头巨兽吞下了晨星。打败它，让天重新亮起来。',
    'A beast ate the morning star. Beat it to bring back the light!',
  ],
  beacon: [
    '迷路的旅人看不见回家的路。守住灯塔，直到它亮起。',
    'Stay by the lamp to light the way home.',
  ],
  ember: [
    '古树只在黎明吐出火种。带它回营火，别让它熄灭。',
    'Bring the spark from the old tree back to our fire.',
  ],
}
type Kind = keyof typeof tales
type Quest = {
  kind: Kind
  points: Point[]
  until: number
  total: number
  held: number
  ambush: number
  npc?: Entity
  carrier?: number
  slain?: boolean
}
export type Story = {
  next: number
  remaining?: Kind[]
  upcoming: Kind
  active?: Quest
  engineer?: Entity
  repairAt: number
  safeUntil: number
}
export const newStory = (time = 0): Story => ({
  next: (Math.floor(time / DAY_SECONDS) + 1) * DAY_SECONDS + 5,
  upcoming: 'rescue',
  repairAt: 0,
  safeUntil: 0,
})
export const protectedCamp = (s: Story, time: number) => !!s.active || s.safeUntil > time
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const gold = 5
export function storyText(s: Story, time: number, en: boolean, full = false, seat = 1) {
  const q = s.active
  if (!q) {
    if (s.safeUntil > time)
      return (en ? 'Return to camp ' : '赶回营地 ') + Math.ceil(s.safeUntil - time) + 's'
    return full
      ? [
          time < valleyStart ? (en ? 'Beast Valley opens on day 11.' : '妖兽山谷第 11 天开启。') : '',
          s.engineer ? (en ? 'The builder repairs camp.' : '工程师正在维护营地。') : '',
        ]
          .join(' ')
          .trim()
      : ''
  }
  const goals = {
    rescue: q.npc ? (en ? 'Lead builder home' : '护送工程师回营') : en ? 'Find builder' : '寻找工程师',
    relic: (en ? 'Find bits ' : '寻找星镜 ') + (q.total - q.points.length) + '/' + q.total,
    hunt: en ? 'Beat the beast' : '讨伐吞星巨兽',
    beacon: (en ? 'Stay by lamp ' : '守护灯塔 ') + Math.floor(q.held) + '/12',
    ember:
      q.carrier === undefined
        ? en
          ? 'Find spark'
          : '寻找火种'
        : q.carrier === seat
          ? en
            ? 'Bring spark home'
            : '送火种回营'
          : en
            ? 'Guard friend'
            : '保护火种队友',
  }
  const goal = goals[q.kind] + ' · ' + Math.ceil(q.until - time) + 's'
  if (!full) return goal
  return (
    (en ? 'Light Elder · ' : '光之老人「') +
    tales[q.kind][+en] +
    (en ? ' I will hide camp. Watch for wolves! ' : '我会藏起营地，小心追兵！」') +
    goal +
    (en ? ` · +${gold} gold each` : ` · 每人 +${gold} 金`) +
    (q.kind === 'rescue' ? (en ? ' + camp repair' : '，解锁自动维修') : '')
  )
}
export function objectives(q: Quest, p: Player, base: Point) {
  if (q.npc) return [dist(p, q.npc) < 230 ? base : q.npc]
  if (q.carrier === p.seat) return [base]
  return q.points
}
type Context = {
  party: Player[]
  base: Entity & Health
  builds: Building[]
  mobs: Mob[]
  nav: Navigator
  enemy: (x: number, y: number, type: MobType, raid?: boolean) => Mob
  remove: (m: Mob) => void
  say: (zh: string, en: string) => void
  beam: (a: Point, b: Point, color: string) => void
}
export function tickStory(s: Story, time: number, dt: number, nextRaid: number, ctx: Context) {
  const { party, base, builds, mobs, nav, enemy, say, beam } = ctx
  if (s.engineer && time >= s.repairAt) {
    s.repairAt = time + 4
    let target: Entity & Health = base
    for (const b of builds)
      if (alive(b) && dist(b, base) < 460 && b.hp / b.max < target.hp / target.max) target = b
    if (alive(target) && target.hp < target.max) {
      target.hp = Math.min(target.max, target.hp + 5)
      s.engineer.facing = Math.atan2(target.x - s.engineer.x, target.y - s.engineer.y)
      beam(s.engineer, target, '#64ffcf')
    }
  }
  if (!s.active && time >= s.next) {
    const dawn = Math.floor(time / DAY_SECONDS) * DAY_SECONDS
    s.next = dawn + DAY_SECONDS + 5
    if (!Number.isFinite(nextRaid) || time - dawn > 12 || nextRaid - time < 110) return
    const kind = s.upcoming
    const pool = sites.slice(
      0,
      kind === 'rescue' ? 3 : Math.min(sites.length, 5 + Math.floor(time / 180)),
    )
    const total = kind === 'relic' ? (party.length > 1 ? 3 : 2) : 1
    const points = Array.from({ length: total }, () => {
      const site = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]
      const o = chest(site)
      return nav.spawnPoint(o.x - 90, o.y, kind === 'hunt' ? 46 : 20)
    })
    s.active = { kind, points, total, until: time + 103, held: 0, ambush: time + 12 }
    if (kind === 'hunt') {
      const m = enemy(points[0].x, points[0].y, pick(bossTypes))
      m.eventBoss = true
      m.hp = m.max = Math.round(m.max * (0.75 + 0.35 * (party.length - 1)))
    }
    s.next = dawn + pick([2, 3]) * DAY_SECONDS + 5
    say(
      '光之老人「' + tales[kind][0] + '我会藏起营地。」',
      'Light Elder · ' + tales[kind][1] + ' I will hide camp.',
    )
  }
  const q = s.active
  if (!q) return
  const heroes = party.filter((a) => alive(a) && !a.visit)
  const point = q.points[0]
  const boss = q.kind === 'hunt' ? mobs.find((m) => m.eventBoss) : undefined
  let done = false
  if (time < q.until) {
    if (q.kind === 'rescue') {
      if (!q.npc && nearest(point, heroes, 90)) {
        q.npc = { ...point, type: '游侠', home: { ...point } }
        say('工程师「带我回营，我来帮你们修理！」', 'Builder · Take me home. I can fix your camp!')
      }
      const npc = q.npc
      if (npc) {
        const guide = nearest(npc, heroes, 350)
        npc.glide = 0
        if (guide && dist(npc, guide) > 38) {
          npc.facing = Math.atan2(guide.x - npc.x, guide.y - npc.y)
          npc.glide = 1
          nav.travel(npc, guide, dt * (dist(npc, guide) > 125 ? 285 : 200), time)
        }
        if (dist(npc, base) < 165) {
          done = true
          s.engineer = { ...nav.spawnPoint(-70, 56, 16), type: '游侠' }
          s.repairAt = time + 2
        }
      }
    } else if (q.kind === 'relic') {
      q.points = q.points.filter((o) => !nearest(o, heroes, 85))
      done = !q.points.length
    } else if (q.kind === 'beacon') {
      if (nearest(point, heroes, 110)) q.held += dt
      done = q.held >= 12
    } else if (q.kind === 'ember') {
      const carrier =
        q.carrier === undefined ? nearest(point, heroes, 85) : heroes.find((p) => p.seat === q.carrier)
      q.carrier = carrier?.seat
      if (carrier) {
        Object.assign(point, pos(carrier.x, carrier.y))
        done = dist(point, base) < 140
      }
    } else {
      if (boss) Object.assign(point, pos(boss.x, boss.y))
      done = !!q.slain
    }
  }
  if (done || time >= q.until || (q.kind === 'hunt' && !boss)) {
    if (boss && alive(boss)) ctx.remove(boss)
    delete s.active
    // Shuffle a new set only after the team has seen every available story.
    if (!s.remaining?.length)
      s.remaining = (Object.keys(tales) as Kind[]).filter((k) => k !== 'rescue' || !s.engineer)
    s.upcoming = pick(s.remaining.filter((k) => k !== q.kind)) ?? q.kind
    s.remaining = s.remaining.filter((k) => k !== s.upcoming)
    s.safeUntil = Math.min(time + 15, nextRaid - 1)
    if (done) {
      for (const a of party) a.bag[2] += gold
      say(
        q.kind === 'rescue'
          ? '工程师已驻营，自动维修开启！每人 +5 金'
          : '光之老人「谢谢你们！」每人 +5 金',
        q.kind === 'rescue'
          ? 'Builder home! Camp repair is on. +5 gold each'
          : 'Light Elder · Thank you! +5 gold each',
      )
    } else say('光之老人「法力快耗尽了，快回营地！」', 'Light Elder · My spell is fading. Head home!')
    return
  }
  if (time >= q.ambush) {
    q.ambush = time + 16
    const victim = pick(heroes.filter((p) => dist(p, base) > 320))
    if (victim) {
      const angle = Math.random() * tau
      for (let i = 0; i < Math.min(3, Math.ceil(heroes.length / 2)); i++) {
        const a = angle + i * 2
        const spot = nav.spawnPoint(victim.x + 245 * Math.cos(a), victim.y + 245 * Math.sin(a), 16)
        if (dist(spot, base) > 170) enemy(spot.x, spot.y, i === 1 ? '棘兽' : '兽', true)
      }
    }
  }
}
