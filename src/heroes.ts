import type { Point, Mob, Player, Helper } from './ecs'
import { contact, obstruction, type Cover } from './cover'
import { pos, along, alive, dist, nearest, tau } from './math'
import { height, inBounds } from './terrain'

export const skills = {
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
    desc: '5 秒内移速 +45%，攻击间隔缩短 30%',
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
    desc: '将一只非首领敌人变成青蛙，打断并禁攻 4 秒',
  },
  quake: {
    name: '震地',
    color: '#ffbf67',
    cd: 9,
    range: 0,
    radius: 142,
    desc: '震击周围，眩晕普通敌人 1.6 秒',
  },
  ward: {
    name: '铁壁',
    color: '#84dafa',
    cd: 18,
    range: 0,
    radius: 56,
    desc: '5 秒内受到的伤害降低 65%',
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
    desc: '治疗圈内自己与同伴，4 秒恢复 48 点生命',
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
} as const
export type Hero = keyof typeof heroes
export const roster = Object.keys(heroes) as Hero[]
export const skillKeys = ['z', 'x', 'c']
export const swordName = (hero: Hero) => (hero === 'guard' ? '巨剑' : '长剑')
export function equipHero(p: Player, id: Hero) {
  const ratio = p.hp / p.max
  p.max += heroes[id].hp - heroes[p.hero].hp
  p.hp = Math.max(1, Math.round(p.max * ratio))
  p.hero = id
  p.bow = id === 'mage' || id === 'sage'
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
  from: Point
}
export type Fireball = Point & { angle: number; travel: number; damage: number }
export function abilities(
  p: Player,
  mobs: Mob[],
  helpers: Helper[],
  cover: Cover[],
  hit: (m: Mob, n: number) => void,
  say: (s: string) => void,
  party: Player[] = [p],
) {
  const enemy = (m: Mob) => alive(m) && m.type !== '鹿'
  function field(kind: Skill, at: Point, duration: number, damage = 0) {
    p.fields.push({ ...pos(at.x, at.y), kind, duration, from: pos(p.x, p.y), age: 0, pulse: 0, damage })
  }
  function cast(slot: number, time: number, target?: Point) {
    const kind = heroes[p.hero].skills[slot]
    if (!kind || p.cooldowns[slot] > 0) return false
    const spec = skills[kind]
    if (spec.range && !target) {
      p.targeting = p.targeting === slot ? null : slot
      return false
    }
    const point = spec.range && target ? target : p
    if (dist(p, point) > spec.range || !inBounds(point.x, point.y)) {
      say('超出施法范围')
      return false
    }
    const bonus = (p.lv - 1) * 2 + (p.gun - 1) * 2
    const clear = (m: Point) => obstruction(p, m, cover) === Infinity
    switch (kind) {
      case 'frog': {
        const m = nearest(
          point,
          mobs.filter((m) => enemy(m) && m.type !== '王' && dist(m, p) <= spec.range && clear(m)),
          spec.radius,
        )
        if (!m) {
          say('请选择射程内无遮挡的普通敌人')
          return false
        }
        m.cast = undefined
        m.action = undefined
        m.frogUntil = time + 4
        field(kind, m, 0.55)
        break
      }
      case 'fire':
        for (let i = 0; i < 8; i++)
          p.fireballs.push({
            ...pos(p.x, p.y),
            angle: p.angle + (i * tau) / 8,
            travel: 0,
            damage: 35 + bonus,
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
            damage: 36 + bonus,
            star: true,
          })
        field(kind, p, 0.48)
        break
      }
      case 'wheel':
        if (!clear(point)) {
          say('飞轮路线被挡住了')
          return false
        }
        field(kind, point, 3.35, 9 + Math.floor(bonus / 3))
        break
      case 'rain':
        field(kind, point, 1.6, 20 + Math.floor(bonus / 2))
        break
      case 'ice':
        field(kind, point, 4, 8 + Math.floor(bonus / 4))
        break
      case 'roots':
        field(kind, point, 3, 6 + Math.floor(bonus / 3))
        break
      case 'heal':
        field(kind, point, 4)
        break
      case 'spin':
        field(kind, p, 2.4, 16 + Math.floor(bonus / 3))
        break
      case 'quake':
        field(kind, p, 0.65, 38 + bonus)
        break
      case 'ward':
      case 'haste':
        field(kind, p, 5)
        break
    }
    p.cooldowns[slot] = spec.cd
    p.targeting = null
    p.work = null
    p.aim = 0.35
    if (point !== p) p.angle = Math.atan2(point.y - p.y, point.x - p.x)
    return true
  }
  function update(dt: number, time: number) {
    for (let i = 0; i < 3; i++) p.cooldowns[i] = Math.max(0, p.cooldowns[i] - dt)
    for (const f of p.fields) {
      const { kind } = f
      if (kind === 'spin' || kind === 'haste' || kind === 'ward') Object.assign(f, pos(p.x, p.y))
      f.age += dt
      const delay = kind === 'wheel' ? 0.35 : kind === 'rain' ? 0.3 : 0
      if (f.age < delay + f.pulse || f.age >= f.duration || (!f.damage && kind !== 'heal')) continue
      const r = skills[kind].radius
      f.pulse += kind === 'quake' ? 1 : kind === 'spin' ? 0.4 : kind === 'wheel' ? 0.3 : 0.5
      if (kind === 'heal') {
        for (const o of [...party, ...helpers]) {
          if (dist(o, f) > r) continue
          o.hp = Math.min(o.max, o.hp + 6)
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
        if (m.type !== '王') {
          if (kind === 'roots') m.rootUntil = time + 0.52
          if (kind === 'quake') {
            m.cast = undefined
            m.stunUntil = time + 1.6
          }
        }
        hit(m, f.damage)
      }
    }
    if (p.fields.length) p.fields = p.fields.filter((f) => f.age < f.duration)
    if (p.fireballs.length)
      p.fireballs = p.fireballs.filter((b) => {
        const step = dt * 415
        const end = pos(b.x + step * Math.cos(b.angle), b.y + step * Math.sin(b.angle))
        const wall = obstruction(b, end, cover, 5)
        let t = Infinity
        for (const m of mobs) if (enemy(m)) t = Math.min(t, contact(b, end, m, 23))
        const at = along(b, end, Math.min(1, t, wall))
        b.travel += step
        Object.assign(b, at)
        if ((wall <= 1 && wall <= t) || !inBounds(b.x, b.y)) return false
        if (t > 1) return b.travel < skills.fire.radius
        for (const m of mobs)
          if (enemy(m) && dist(m, b) <= 54 && obstruction(b, m, cover) === Infinity) hit(m, b.damage)
        field('fire', b, 0.35)
        return false
      })
  }
  return { cast, update }
}
