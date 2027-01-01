import { bossType } from './bosses'
import type { Point, Mob, Player, Helper } from './ecs'
import { contact, obstruction, type Cover } from './cover'
import { pos, along, alive, dist, nearest, tau } from './math'
import { blocked, height, inBounds } from './terrain'

export const skills = {
  hook: {
    name: '星链',
    color: '#ffcb64',
    cd: 10,
    range: 480,
    radius: 55,
    desc: '勾回队友或非首领敌人，命中敌人使其眩晕',
  },
  blink: {
    name: '闪烁',
    color: '#66edff',
    cd: 9,
    range: 185,
    radius: 35,
    desc: '闪到指定空地，短暂提速',
  },
  bridge: {
    name: '同辉',
    color: '#ff94ee',
    cd: 20,
    range: 300,
    radius: 70,
    desc: '连接队友并放大强化，跟随队友，距离过远断开',
  },
  wheel: {
    name: '飞轮',
    color: '#ffbc53',
    cd: 10,
    range: 350,
    radius: 93,
    desc: '投出旋刃，在落点持续切割 3 秒',
  },
  rain: {
    name: '箭雨',
    color: '#ffe596',
    cd: 14,
    range: 395,
    radius: 130,
    desc: '指定区域落下三轮箭雨',
  },
  haste: {
    name: '疾风',
    color: '#74ebce',
    cd: 16,
    range: 0,
    radius: 50,
    desc: '{time} 秒内移速 +45%，攻击间隔缩短 30%',
  },
  ice: {
    name: '暴雪',
    color: '#82eaff',
    cd: 13,
    range: 380,
    radius: 142,
    desc: '圈内持续降雪 4 秒，伤害并减速 50%',
  },
  fire: {
    name: '火环',
    color: '#ff9154',
    cd: 8,
    range: 0,
    radius: 320,
    desc: '向八个方向射出火球，命中后爆炸',
  },
  frog: {
    name: '变蛙',
    color: '#b8ef72',
    cd: 15,
    range: 320,
    radius: 68,
    desc: '将一只非首领敌人变成青蛙，打断并禁攻 {time} 秒',
  },
  quake: {
    name: '震地',
    color: '#ffbf67',
    cd: 9,
    range: 0,
    radius: 142,
    desc: '震击周围，眩晕普通敌人 {time} 秒',
  },
  ward: {
    name: '铁壁',
    color: '#84dafa',
    cd: 18,
    range: 0,
    radius: 56,
    desc: '{time} 秒内受到的伤害降低 65%',
  },
  spin: {
    name: '旋斩',
    color: '#ff8464',
    cd: 14,
    range: 0,
    radius: 106,
    desc: '随身挥出六轮旋斩，可边走边打',
  },
  heal: {
    name: '春泉',
    color: '#7cf6b0',
    cd: 16,
    range: 320,
    radius: 152,
    desc: '治疗圈内自己与同伴，4 秒恢复 {heal} 点生命',
  },
  roots: {
    name: '藤牢',
    color: '#c1ed77',
    cd: 12,
    range: 340,
    radius: 123,
    desc: '藤蔓缠绕 3 秒，定住普通敌人并造成伤害',
  },
  volley: {
    name: '星矢',
    color: '#f9e294',
    cd: 8,
    range: 0,
    radius: 350,
    desc: '向附近至多五个敌人各射出一支追踪箭',
  },
} as const
export type Skill = keyof typeof skills
// Damage is per hit, so repeated hits grow more slowly. Keep weapon upgrades additive.
const hits: Partial<Record<Skill, { base: number; perLevel: number; weaponDivisor: number }>> = {
  wheel: { base: 9, perLevel: 1, weaponDivisor: 3 },
  rain: { base: 20, perLevel: 2, weaponDivisor: 2 },
  ice: { base: 8, perLevel: 1, weaponDivisor: 4 },
  fire: { base: 35, perLevel: 3, weaponDivisor: 1 },
  quake: { base: 38, perLevel: 3, weaponDivisor: 1 },
  spin: { base: 16, perLevel: 1, weaponDivisor: 3 },
  roots: { base: 6, perLevel: 1, weaponDivisor: 3 },
  volley: { base: 36, perLevel: 3, weaponDivisor: 1 },
}
export const healPulses = 8

// A zero range always means cast from the player, including fire and volley.
export function skillStats(kind: Skill, p: Pick<Player, 'lv' | 'gun'>) {
  const base = skills[kind],
    levels = p.lv - 1,
    hit = hits[kind]
  const scale = (r: number) => Math.round((r * (100 + Math.min(50, 4 * levels))) / 100)
  const extraTime = Math.min(10, levels)
  return {
    ...base,
    range: scale(base.range),
    radius: scale(base.radius),
    cd: Math.round((base.cd * (100 - Math.min(40, 3 * levels))) / 10) / 10,
    damage: hit
      ? hit.base + levels * hit.perLevel + Math.floor((2 * (p.gun - 1)) / hit.weaponDivisor)
      : 0,
    blast: kind === 'fire' ? scale(54) : 0,
    healing: kind === 'heal' ? 6 + levels : 0,
    // For buffs and control, grow duration instead of stacking speed or damage reduction.
    seconds:
      kind === 'hook'
        ? 0.6 + extraTime * 0.05
        : kind === 'blink'
          ? 0.5 + extraTime * 0.05
          : kind === 'bridge'
            ? 8 + extraTime * 0.3
            : kind === 'quake'
              ? (16 + extraTime) / 10
              : kind === 'frog'
                ? (20 + extraTime) / 5
                : kind === 'haste' || kind === 'ward'
                  ? (25 + extraTime) / 5
                  : 0,
  }
}
export const heroes = {
  ranger: {
    name: '烬羽',
    role: '游侠',
    trait: '快剑连弩，灵活游走',
    hp: 100,
    speed: 180,
    armor: 0,
    sword: 31,
    bow: 17,
    reach: 295,
    delay: 0.32,
    melee: 0.42,
    weapon: '连弩',
    color: '#ffc064',
    skills: ['wheel', 'rain', 'haste'],
  },
  mage: {
    name: '霜璃',
    role: '元素使',
    trait: '法杖飞弹，冰火控场',
    hp: 82,
    speed: 173,
    armor: 0,
    sword: 19,
    bow: 29,
    reach: 350,
    delay: 0.49,
    melee: 0.52,
    weapon: '飞弹',
    color: '#8de3ff',
    skills: ['ice', 'fire', 'frog'],
  },
  guard: {
    name: '磐岳',
    role: '重甲卫士',
    trait: '巨剑重甲，近身扛伤',
    hp: 165,
    speed: 142,
    armor: 3,
    sword: 48,
    bow: 13,
    reach: 235,
    delay: 0.58,
    melee: 0.56,
    weapon: '短弩',
    color: '#f3a18a',
    skills: ['quake', 'ward', 'spin'],
  },
  sage: {
    name: '青葵',
    role: '森语者',
    trait: '长弓远射，治疗同伴',
    hp: 93,
    speed: 186,
    armor: 0,
    sword: 22,
    bow: 24,
    reach: 385,
    delay: 0.44,
    melee: 0.48,
    weapon: '长弓',
    color: '#9af1b6',
    skills: ['heal', 'roots', 'volley'],
  },
  link: {
    name: '织星',
    role: '引星师',
    trait: '脆弱灵巧，牵引与增幅',
    hp: 72,
    speed: 198,
    armor: 0,
    sword: 16,
    bow: 14,
    reach: 310,
    delay: 0.45,
    melee: 0.5,
    weapon: '星杖',
    color: '#ff98ec',
    skills: ['hook', 'blink', 'bridge'],
  },
} as const
export type Hero = keyof typeof heroes
export const roster = Object.keys(heroes) as Hero[]
export const manaCosts = [18, 26, 36]
export const skillKeys = ['z', 'x', 'c']
export const swordName = (hero: Hero) => (hero === 'guard' ? '巨剑' : '长剑')
export function equipHero(p: Player, id: Hero) {
  const ratio = p.hp / p.max
  p.max += heroes[id].hp - heroes[p.hero].hp
  p.hp = Math.max(1, Math.round(p.max * ratio))
  p.hero = id
  p.bow = id === 'mage' || id === 'sage' || id === 'link'
  p.aim = p.queue = 0
  p.swing = p.work = null
  p.targeting = null
}
export type Field = Point & {
  kind: Skill
  age: number
  duration: number
  pulse: number
  damage: number
  radius: number
  healing?: number
  stun?: number
  from: Point
}
export type Fireball = Point & {
  angle: number
  travel: number
  damage: number
  reach: number
  blast: number
}
export const hookFlight = 0.2,
  hookReel = 0.62
export function reelProgress(age: number) {
  const u = Math.max(0, Math.min(1, (age - hookFlight) / hookReel))
  return u * u * (3 - 2 * u)
}
export function abilities(
  p: Player,
  mobs: Mob[],
  helpers: Helper[],
  cover: Cover[],
  hit: (m: Mob, n: number) => void,
  say: (s: string) => void,
  party: Player[] = [p],
  riding: (o: Player) => boolean = () => false,
) {
  let pull: { target: Mob | Player; from: Point; end: Point; start: number } | undefined
  const enemy = (m: Mob) => alive(m) && m.type !== '鹿'
  function cast(slot: number, time: number, target?: Point) {
    const kind = heroes[p.hero].skills[slot]
    if (!kind || p.mana < manaCosts[slot] || p.cooldowns[slot] > 0) return false
    const spec = skillStats(kind, p)
    if (spec.range && !target) {
      p.targeting = p.targeting === slot ? null : slot
      return false
    }
    const point = spec.range && target ? target : p
    if (dist(p, point) > spec.range || !inBounds(point.x, point.y)) {
      say('超出施法范围')
      return false
    }
    // Snapshot each effect so a level earned mid-cast only changes the next cast.
    function field(at: Point, duration: number, damage = spec.damage) {
      p.fields.push({
        ...pos(at.x, at.y),
        kind,
        duration,
        from: pos(p.x, p.y),
        age: 0,
        pulse: 0,
        radius: spec.radius,
        damage,
        healing: spec.healing || undefined,
        stun: kind === 'quake' ? spec.seconds : undefined,
      })
    }
    const clear = (m: Point) => obstruction(p, m, cover) === Infinity
    switch (kind) {
      case 'blink':
        if (blocked(point.x, point.y) || obstruction(point, point, cover, 14) !== Infinity) return false
        field(point, spec.seconds)
        Object.assign(p, pos(point.x, point.y), { vx: 0, vy: 0 })
        break
      case 'hook':
      case 'bridge': {
        const allies = party.filter((a) => a !== p && alive(a) && !a.visit && !riding(a))
        const targets: (Player | Mob)[] =
          kind === 'bridge' ? allies : [...allies, ...mobs.filter((m) => enemy(m) && !bossType(m.type))]
        const target = nearest(
          point,
          targets.filter((o) => dist(o, p) <= spec.range && clear(o)),
          spec.radius,
        )
        if (!target) {
          say('没有可选目标')
          return false
        }
        if (kind === 'bridge') {
          p.link = { seat: (target as Player).seat, until: time + spec.seconds, range: spec.range }
        } else {
          const end = along(p, target, Math.min(1, 46 / Math.max(1, dist(p, target))))
          if (blocked(end.x, end.y) || obstruction(end, end, cover, 14) !== Infinity) return false
          field(target, hookFlight + hookReel)
          pull = { target, from: pos(target.x, target.y), end, start: time }
          if ('raid' in target) {
            target.stunUntil = time + hookFlight + hookReel + spec.seconds * 0.5
            target.cast = undefined
            target.path = target.route = undefined
          } else {
            target.vx = target.vy = 0
            target.work = null
          }
        }
        break
      }
      case 'frog': {
        const m = nearest(
          point,
          mobs.filter((m) => enemy(m) && !bossType(m.type) && dist(m, p) <= spec.range && clear(m)),
          spec.radius,
        )
        if (!m) {
          say('请选择射程内无遮挡的普通敌人')
          return false
        }
        m.cast = undefined
        m.action = undefined
        m.frogUntil = time + spec.seconds
        field(m, 0.55)
        break
      }
      case 'fire':
        for (let i = 0; i < 8; i++)
          p.fireballs.push({
            ...pos(p.x, p.y),
            angle: p.angle + (i * tau) / 8,
            travel: 0,
            damage: spec.damage,
            reach: spec.radius,
            blast: spec.blast,
          })
        break
      case 'volley': {
        const targets = mobs
          .filter((m) => enemy(m) && dist(p, m) <= spec.radius && clear(m))
          .sort((a, b) => dist(a, p) - dist(b, p))
          .slice(0, 5)
        if (!targets.length) {
          say('射程内没有可见敌人')
          return false
        }
        for (const target of targets)
          p.bolts.push({
            ...pos(p.x, p.y),
            z: height(p.x, p.y) + 28,
            target,
            damage: spec.damage,
            star: true,
          })
        // Only the arrows deal damage. The flash shows the search radius.
        field(p, 0.48, 0)
        break
      }
      case 'wheel':
        if (!clear(point)) {
          say('飞轮路线被挡住了')
          return false
        }
        field(point, 3.35)
        break
      case 'rain':
        field(point, 1.6)
        break
      case 'ice':
        field(point, 4)
        break
      case 'roots':
        field(point, 3)
        break
      case 'heal':
        field(point, healPulses * 0.5)
        break
      case 'spin':
        field(p, 2.4)
        break
      case 'quake':
        field(p, 0.65)
        break
      case 'ward':
      case 'haste':
        field(p, spec.seconds)
        break
    }
    p.mana -= manaCosts[slot]
    p.cooldowns[slot] = spec.cd
    p.targeting = null
    p.work = null
    p.aim = 0.35
    if (point !== p) p.angle = Math.atan2(point.y - p.y, point.x - p.x)
    return true
  }
  function update(dt: number, time: number) {
    if (pull) {
      const { target, from, end, start } = pull
      const u = reelProgress(time - start)
      if (
        !alive(p) ||
        !alive(target) ||
        ('seat' in target && (!party.includes(target) || target.visit || riding(target)))
      )
        pull = undefined
      else if (u > 0) {
        Object.assign(target, along(from, end, u))
        if (u === 1) pull = undefined
      }
    }
    for (let i = 0; i < 3; i++) p.cooldowns[i] = Math.max(0, p.cooldowns[i] - dt)
    for (const f of p.fields) {
      const { kind } = f
      if (kind === 'spin' || kind === 'haste' || kind === 'ward') Object.assign(f, pos(p.x, p.y))
      f.age += dt
      const delay = kind === 'wheel' ? 0.35 : kind === 'rain' ? 0.3 : 0
      if (f.age < delay + f.pulse || f.age >= f.duration || (!f.damage && kind !== 'heal')) continue
      const r = f.radius
      f.pulse += kind === 'quake' ? 1 : kind === 'spin' ? 0.4 : kind === 'wheel' ? 0.3 : 0.5
      if (f.healing) {
        for (const o of [...party, ...helpers]) {
          if ((o.type === '游侠' && !alive(o)) || dist(o, f) > r) continue
          o.hp = Math.min(o.max, o.hp + f.healing)
          o.reviveAt = undefined
        }
        continue
      }
      for (const m of mobs) {
        if (!enemy(m) || dist(m, f) > r) continue
        if (
          (kind === 'spin' || kind === 'wheel' || kind === 'quake') &&
          (obstruction(f, m, cover) !== Infinity || Math.abs(height(f.x, f.y) - height(m.x, m.y)) > 30)
        )
          continue
        if (kind === 'ice') m.chillUntil = time + 0.56
        if (!bossType(m.type)) {
          if (kind === 'roots') m.rootUntil = time + 0.52
          if (f.stun) {
            m.cast = undefined
            m.stunUntil = time + f.stun
          }
        }
        hit(m, f.damage)
      }
    }
    if (p.fields.length) p.fields = p.fields.filter((f) => f.age < f.duration)
    if (p.fireballs.length)
      p.fireballs = p.fireballs.filter((b) => {
        const step = Math.min(dt * 415, b.reach - b.travel)
        const end = pos(b.x + step * Math.cos(b.angle), b.y + step * Math.sin(b.angle))
        const wall = obstruction(b, end, cover, 5)
        let t = Infinity
        for (const m of mobs) if (enemy(m)) t = Math.min(t, contact(b, end, m, 23))
        const at = along(b, end, Math.min(1, t, wall))
        b.travel += step
        Object.assign(b, at)
        if ((wall <= 1 && wall <= t) || !inBounds(b.x, b.y)) return false
        if (t > 1) return b.travel < b.reach
        for (const m of mobs)
          if (enemy(m) && dist(m, b) <= b.blast && obstruction(b, m, cover) === Infinity)
            hit(m, b.damage)
        p.fields.push({
          ...pos(b.x, b.y),
          kind: 'fire',
          duration: 0.35,
          from: pos(p.x, p.y),
          age: 0,
          pulse: 0,
          damage: 0,
          radius: b.blast,
        })
        return false
      })
  }
  return { cast, update }
}
