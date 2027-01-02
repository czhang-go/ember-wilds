import { DAY_SECONDS, newStory, protectedCamp, tickStory, valleyStart } from './story'
import {
  scene,
  center,
  denRadius,
  denCount,
  denLayout,
  arenaRadius,
  arenaNodes,
  pullTime,
  perfectZone,
  meter,
  captureChance,
  type GateAction,
} from './den'
import { cleanName, playerTag } from './playerName'
import { verifyTrial } from './portals'
import { towers } from './towers'
import { weaponName, weaponHit, forge, forged, type Weapon } from './weapons'
import {
  dens,
  ranks,
  offsets,
  treasure,
  guardReward,
  dropLife,
  relics,
  armorBonus,
  type Drop,
} from './hunts'
import { bosses, wildBoss, bossType, type Boss } from './bosses'
import { english, en, tr } from './i18n'
import { manaCosts, abilities, heroes, equipHero, skillKeys, type Hero } from './heroes'
import {
  costs,
  crystalSlot,
  price,
  maxWeaponLevel,
  weaponCosts,
  robotCost,
  vehicleCosts,
  shortfall,
} from './economy'
import { resources, sites, supplies, chest } from './region'
import { attacks, drone, growth, vehiclePower, xpRequired } from './combat'
import { book, isSpecialist, incomingDamage, waves } from './enemies'
import { navigation } from './navigation'
import { unitSystems } from './systems'
import { nearestBridge, height, water, blocked, flat, inBounds, workshopSite } from './terrain'
import { clear, radius, contact, obstruction, overlaps } from './cover'
import {
  registry,
  type Player,
  type Preview,
  type Point,
  type Entity,
  type Resource,
  type Health,
  type Helper,
  type Structure,
  type Tank,
  type Mob,
  type MobType,
  type Effect,
  type Fallen,
  type DamageSource,
  type DamageNotice,
  type Controls,
  type Ally,
  type Species,
} from './ecs'
import { pos, dist, nearest, tau, along, alive, randomStream } from './math'
import {
  approachLedge,
  crossLedge,
  altitude,
  atGarage,
  garagePad,
  forms,
  formName,
  driveSpeed,
  machineRange,
  shoot,
  shifting,
  changingAltitude,
  weaponDelay,
  vehicles,
} from './mechs'
export { forms, weaponDelay }
export const RESPAWN_SECONDS = 60
export { DAY_SECONDS }
const RAID_TIMES = [3, 11, 21, 30].map((day) => (day - 1) * DAY_SECONDS)
export const BOSS_TIME = RAID_TIMES[3]
export const towerRange = (o: Point) => (height(o.x, o.y) > 55 ? 360 : 280)
export { costs }
export type Recipe = {
  name: string
  cost: number[]
  desc: string
  disabled: boolean
  buy: () => boolean
}

export type ArenaSetup = {
  hero: Hero
  mode: 0 | 1 | 2 | 3 | 4
  enemy: 'target' | 'pack' | '王' | Boss
  level: 1 | 5 | 10
}
export function createArena(config: ArenaSetup, controls?: Controls) {
  return createGame(Math.random, undefined, { ...config, controls })
}
export function createGame(
  rollLoot: () => number = Math.random,
  visitor?: Player,
  practice?: ArenaSetup & { controls?: Controls },
) {
  const roomRadius = practice ? arenaRadius : denRadius
  const isolated = !!visitor || !!practice
  const arena = practice
    ? { enemy: practice.enemy, health: 0, damage: 0, result: null as 'won' | 'lost' | null }
    : undefined

  const visits = new WeakMap<Player, number>()
  const rooms = new WeakMap<Player, Game>()
  const ecs = registry()
  const { world, nodes, cover, mobs } = ecs
  let { builds, helpers } = ecs
  const nav = navigation(ecs)
  const { spawnPoint, move } = nav
  const workshop = { type: '工坊', ...workshopSite, hp: 1, size: 1 } as const
  const looted = new Set<string>()
  let spells: ReturnType<typeof abilities>
  let runUnits: ReturnType<typeof unitSystems>
  let input: Controls = practice?.controls ?? { keys: {}, held: false, aim: pos(0, 0) }
  const respawns: number[] = []
  const drops: Drop[] = []
  let rand = randomStream(57)
  let p: Player, base: Entity & Health, tank: Tank | null
  const species: Species[] = ['焰尾狐', '青羽灵', '紫角兽']
  let gates: (Point & { seed: number })[] = []
  let driver: Player | null,
    won: boolean,
    time: number,
    round: number,
    nextRaid: number,
    fx: Effect[],
    fallen: Fallen[],
    notice = '',
    noticeEn = '',
    ttl: number,
    over: boolean,
    placing: Structure | null,
    kills: number
  function countdown(deadline: number) {
    const left = Math.max(0, Math.ceil(deadline - time))
    return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  }
  const day = () => Math.min(30, 1 + Math.floor(time / DAY_SECONDS))
  function say(s: string, translation = english(s)) {
    noticeEn = translation
    notice = s
    ttl = 3.5
  }
  function enemy(x: number, y: number, type: MobType = '兽', raid = false) {
    const spawn = spawnPoint(x, y, 16)
    x = spawn.x
    y = spawn.y
    const bonus = raid ? round * 9 : 0
    const hp = wildBoss(type)
      ? bosses[type].hp
      : isSpecialist(type)
        ? book[type].hp + bonus
        : type === '王'
          ? Math.round(attacks.王.hp * (1 + 0.75 * (party.length - 1)))
          : type === '鹿'
            ? 36
            : raid
              ? 42 + round * 9
              : 52
    const m: Mob = {
      ...(type === '机械皇帝' ? { launcher: 240 } : {}),
      flash: 0,
      x,
      y,
      type,
      packAttack: (raid && round >= 2 && (type === '棘兽' || type === '兽')) || undefined,
      raid,
      hp,
      max: hp,
      cd: 0,
      home: pos(x, y),
      side: nearestBridge(y),
    }
    world.add(m)
    return m
  }
  function spawnDen(id: number) {
    const den = dens[id]
    respawns[id] = 0
    den.pack.forEach((type, i) => {
      const [dx, dy] = offsets[i]
      const m = enemy(den.x + dx, den.y + dy, type)
      m.den = id
      m.leader = i === 0
      if (m.leader && !wildBoss(type)) m.max = m.hp = Math.round(m.hp * ranks[den.tier].hp)
    })
  }
  let story = newStory()
  let nextValley = 0,
    nextNight = 0
  let serial = 0
  const party: Player[] = []
  const guests = new Map<number, ReturnType<typeof guestSeat>>()
  function makePlayer(hero: Hero, seat: number) {
    const p: Player = {
      seat,
      mana: 100,
      durability: 100,
      pets: [],
      wins: [0, 0, 0, 0],
      bag: [12, 8, 12, 1, 0],
      arsenal: [],
      meleeWeapon: 'blade',
      rangedWeapon: 'shot',
      relics: [],
      type: '游侠',
      hero: 'ranger',
      fields: [],
      fireballs: [],
      cooldowns: [0, 0, 0],
      targeting: null,
      bow: false,
      swing: null,
      clicked: false,
      x: 85,
      y: 55,
      hp: 100,
      max: 100,
      lv: 1,
      xp: 0,
      gun: 1,
      armor: 0,
      cd: 0,
      work: null,
      chips: null,
      face: 1,
      angle: 1.02,
      stride: 0,
      walk: 0,
      vx: 0,
      vy: 0,
      aim: 0,
      combo: 1,
      queue: 0,
      bolts: [],
      spines: [],
    }
    equipHero(p, hero)
    return p
  }
  function guestSeat(id: number, hero: Hero) {
    const actor = makePlayer(hero, id)
    Object.assign(
      actor,
      spawnPoint(
        [0, 0, -85, 80, -80, 85, 0, 0, 135, -135][id],
        [0, 0, 55, -65, -65, 55, 115, -115, 0, 0][id],
        14,
      ),
    )
    const controls: Controls = { keys: {}, held: false, aim: pos(0, 0) }
    return {
      p: actor,
      input: controls,
      spells: abilities(actor, mobs, helpers, cover, hit, say, party, (o) => driver === o),
      placing: null as Structure | null,
      notice: '',
      noticeEn: '',
      ttl: 0,
    }
  }
  let dedicated = false,
    capacity = 4
  // Public keys stay on the server. Negative owner IDs keep offline buildings
  // distinct even when a new guest takes over the same network seat.
  type Profile = { owner: number; actor: Player; units: Helper[] }
  const offline = new Map<string, Profile>()
  const online = new Map<number, { key: string; owner: number }>()
  let nextOwner = 0
  function dedicate(limit = 4) {
    if (![4, 6, 8].includes(limit)) throw Error('capacity')
    start()
    dedicated = true
    capacity = limit
    party.length = 0
    world.remove(p)
  }
  function join(id: number, hero: Hero) {
    if (
      over ||
      !Object.hasOwn(heroes, hero) ||
      !Number.isInteger(id) ||
      id < 2 ||
      id > (dedicated ? capacity + 1 : 4) ||
      guests.has(id)
    )
      return false
    const seat = guestSeat(id, hero)
    guests.set(id, seat)
    party.push(seat.p)
    world.add(seat.p)
    say('P' + id + ' 加入了队伍', 'P' + id + ' joined')
    return true
  }
  function resume(key: string, hero: Hero) {
    if (!dedicated || !key || [...online.values()].some((a) => a.key === key)) return
    const saved = offline.get(key)
    const id = Array.from({ length: capacity }, (_, i) => i + 2).find((i) => !guests.has(i))
    if (!id || !join(id, saved?.actor.hero ?? hero)) return
    const owner = saved?.owner ?? --nextOwner
    online.set(id, { key, owner })
    if (saved) {
      const actor = guests.get(id)!.p
      Object.assign(actor, saved.actor, { seat: id })
      for (const unit of saved.units) world.add({ ...unit, owner: id })
      for (const wall of builds) if (wall.owner === owner) wall.owner = id
      offline.delete(key)
    }
    return id
  }
  function profile(actor: Player, owner: number): Profile {
    // A checkpoint ends transient actions and any private portal encounter.
    const safe = actor === driver ? spawnPoint(85, 55, 14) : pos(actor.x, actor.y)
    return {
      owner,
      actor: {
        ...actor,
        ...safe,
        visit: undefined,
        work: null,
        swing: null,
        bolts: [],
        spines: [],
        fields: [],
        fireballs: [],
        link: undefined,
        boosted: false,
        targeting: null,
        clicked: false,
        queue: 0,
        vx: 0,
        vy: 0,
      },
      units: helpers
        .filter((h) => h.owner === actor.seat)
        .map((h) => ({ ...h, scout: h.scout && { ...h.scout, target: undefined } })),
    }
  }
  function leave(id: number) {
    const seat = guests.get(id)
    if (!seat) return
    const member = online.get(id)
    if (member) {
      offline.set(member.key, profile(seat.p, member.owner))
      online.delete(id)
      for (const unit of [...helpers]) if (unit.owner === id) world.remove(unit)
      for (const wall of builds) if (wall.owner === id) wall.owner = member.owner
    }
    if (driver === seat.p) {
      if (tank && (tank.crossing || tank.flying || tank.lift || water(tank.x, tank.y))) park(tank)
      driver = null
    }
    for (const unit of [...helpers, ...builds])
      if (unit.owner === id) {
        if (unit.follow !== undefined) world.remove(unit)
        else unit.owner = 1
      }
    for (const actor of party) if (actor.link?.seat === id) delete actor.link
    if (story.active?.carrier === id) delete story.active.carrier
    world.remove(seat.p)
    party.splice(party.indexOf(seat.p), 1)
    guests.delete(id)
    say('P' + id + ' 离开了队伍', 'P' + id + ' left')
  }
  // Only player-specific bindings change. The ECS, clock and camp inventory stay shared.
  function asGuest(id: number, run: () => void) {
    const seat = guests.get(id)
    if (!seat) return
    const host = { p, input, spells, placing, notice, noticeEn, ttl }
    try {
      ;({ p, input, spells, placing, notice, noticeEn, ttl } = seat)
      run()
    } finally {
      Object.assign(seat, { placing, notice, noticeEn, ttl })
      ;({ p, input, spells, placing, notice, noticeEn, ttl } = host)
    }
  }
  function start(hero: Hero = 'ranger') {
    dedicated = false
    capacity = 4
    offline.clear()
    online.clear()
    serial = nextOwner = 0
    world.clear()
    input.keys = {}
    input.held = false
    input.aim = pos(0, 0)
    input.stick = input.harvest = undefined
    rand = randomStream(57)
    party.length = 0
    guests.clear()
    builds = ecs.builds
    helpers = ecs.helpers
    p = makePlayer(practice?.hero ?? visitor?.hero ?? hero, visitor?.seat ?? 1)
    party.push(p)
    spells = abilities(p, mobs, helpers, cover, hit, say, party, (o) => driver === o)
    base = { type: '营火', x: 0, y: 0, hp: 400, max: 400 }
    world.add(p)
    world.add(base)
    world.add(workshop)
    runUnits = unitSystems(
      ecs,
      nav,
      p,
      base,
      {
        harvest: (node, worker) => {
          const owner = worker.owner
          if (owner && owner !== 1) asGuest(owner, () => harvest(node, worker))
          else harvest(node, worker)
        },
        hit: (m, n, source, owner) => {
          if (owner && owner !== 1) asGuest(owner, () => hit(m, n, source))
          else hit(m, n, source)
        },
        damage,
        beam,
        fireSpine,
      },
      party,
    )
    fx = []
    fallen = []
    tank = placing = null
    won = over = false
    driver = null
    time = round = kills = 0
    story = newStory()
    nextValley = valleyStart
    nextNight = DAY_SECONDS / 2
    nextRaid = RAID_TIMES[0]
    ttl = 0
    looted.clear()
    drops.length = respawns.length = 0
    if (practice && arena) {
      arena.damage = 0
      arena.result = null
      p.lv = practice.level
      p.max += growth.hp * (p.lv - 1)
      p.hp = p.max
      p.bag = [0, 0, 0, 3, 0]
      Object.assign(p, pos(center.x, center.y + 115), { angle: -Math.PI / 2 })
      if (practice.mode) {
        tank = {
          ...pos(p.x, p.y),
          type: '战车',
          mode: practice.mode,
          hp: 240,
          max: 240,
          facing: Math.PI,
          vehicle: false,
        }
        world.add(tank)
        driver = p
      }
      if (practice.enemy === 'pack') {
        for (const dx of [-108, 0, 108]) {
          const m = enemy(center.x + dx, center.y - (dx ? 60 : 144), dx ? '兽' : '棘兽')
          m.hp = m.max = 90 + 10 * p.lv
          m.alertedUntil = Infinity
        }
      } else if (practice.enemy === 'target') {
        const m = enemy(center.x, center.y - 44, '兽')
        m.dummy = true
        m.hp = m.max = 1000
        if (p.hero === 'link' || p.hero === 'sage') {
          const mate = makePlayer('guard', 2)
          Object.assign(mate, pos(center.x - 128, center.y + 10), { hp: 60 })
          party.push(mate)
          world.add(mate)
        }
      } else {
        const m = enemy(center.x, center.y - 168, practice.enemy)
        m.alertedUntil = Infinity
      }
      for (const foe of mobs) foe.training = true
      arena.health = mobs.reduce((n, m) => n + m.max, 0)
      return
    }
    if (visitor) {
      for (const key of [
        'nickname',
        'lv',
        'gun',
        'max',
        'hp',
        'armor',
        'mana',
        'bow',
        'meleeWeapon',
        'rangedWeapon',
        'durability',
        'relics',
        'arsenal',
        'xp',
        'bag',
      ] as const)
        Object.assign(p, { [key]: visitor[key] })
      for (const node of denLayout(visitor.visit?.layout)) world.add({ ...node })
      p.bag = visitor.bag.slice()
      p.cooldowns = visitor.cooldowns.slice()
      Object.assign(p, pos(center.x, center.y + 115))
      const guardian = enemy(center.x, center.y - 80, '牛头人')
      guardian.max = guardian.hp = 150 + 20 * p.lv
      guardian.alertedUntil = 310
      return
    }
    for (const s of sites)
      world.add({ x: s.x, y: s.y, hp: 1, size: s.kind === 'camp' ? 1.42 : 1.75, type: '地标' })
    for (const n of resources()) world.add(n)
    for (let [x, y] of [
      [320, -172],
      [-208, 295],
      [580, 240],
      [-750, 300],
      [200, -660],
      [1060, 170],
      [-2350, 220],
      [-1720, -1100],
      [-1100, 1600],
      [281, -1470],
      [1610, 507],
      [1860, 1445],
      [2230, -1080],
      [-130, 1680],
      [-2450, -2380],
      [430, -2130],
      [2830, -1950],
      [-3550, 150],
      [-2820, 1270],
      [3530, -1120],
      [3070, 1480],
      [-1150, 2140],
      [690, 2350],
      [1790, 2820],
    ])
      enemy(x, y, '鹿')
    for (let [x, y] of [
      [390, -470],
      [800, 600],
      [-950, 650],
      [1210, -300],
    ])
      enemy(x, y, x === 800 ? '棘兽' : '兽')
    for (const [x, y, kind] of [
      [620, -428, '岩炉巨像'],
      [118, 492, '潮钳蟹'],
      [-565, 478, '潮钳蟹'],
      [975, 40, '赤鬃犀'],
      [-1035, 748, '霜网蛛'],
      [1040, 95, '苔灯蛾'],
      [-2310, 472, '兽'],
      [-1380, 1310, '潮钳蟹'],
      [-1030, -1370, '霜网蛛'],
      [680, -1570, '棘兽'],
      [980, -1350, '潮钳蟹'],
      [1910, -1180, '兽'],
      [1940, -468, '赤鬃犀'],
      [2220, 1200, '潮钳蟹'],
      [1290, 1455, '岩炉巨像'],
      [1260, 1590, '苔灯蛾'],
      [360, 1660, '兽'],
    ] as const)
      enemy(x, y, kind)
    dens.forEach((_, id) => spawnDen(id))
    const rotation = Math.random() * tau
    gates = [0, 1, 2, 3].map((i) => {
      const angle = rotation + (i * tau) / 4 + Math.random() * 0.65
      const radius = 500 + Math.random() * 1600
      let at = spawnPoint(radius * Math.cos(angle), radius * Math.sin(angle), 32)
      if (!at.x && !at.y) at = spawnPoint(600 * Math.cos(angle), 600 * Math.sin(angle), 24)
      return { ...at, seed: Math.floor(Math.random() * 10000) }
    })
  }
  function beam(a: Point, b: Point, color = '#ffdf83') {
    fx.push({ ...pos(a.x, a.y), end: pos(b.x, b.y), color, life: 0.14, tower: 'building' in a })
  }
  // Coalesce simultaneous identical hits on the same actor, e.g. a volley of three drones.
  const recent = new WeakMap<Point, DamageNotice>()
  function showDamage(o: Entity, amount: number, source: DamageSource) {
    const last = recent.get(o)
    if (last && last.life > 0.56 && last.source === source && last.amount === amount) {
      last.hits++
      return
    }
    const note = { ...pos(o.x, o.y), subject: o.type, life: 0.68, amount, source, hits: 1 }
    recent.set(o, note)
    fx.push(note)
  }
  function grant(hero: Player, xp: number) {
    hero.xp += xp
    const level = hero.lv
    while (hero.xp >= xpRequired(hero.lv)) {
      hero.xp -= xpRequired(hero.lv)
      hero.lv++
      hero.max += growth.hp
      if (alive(hero)) hero.hp = hero.max
    }
    return level !== hero.lv
  }
  function hit(m: Mob, n: number, source: DamageSource = 'player') {
    if (m.hp <= 0) return
    const dealt = incomingDamage(m, n)
    if (m.launcher && source === 'player' && dist(p, m) > 120) {
      m.launcher = Math.max(0, m.launcher - dealt)
      if (!m.launcher) {
        m.barrage = undefined
        say('肩炮已击破！', 'Missiles down!')
      }
    }
    if (arena) arena.damage += Math.min(m.hp, dealt)
    m.hp -= dealt
    if (wildBoss(m.type) && !m.raid) m.rageUntil = time + 8
    if (!m.raid && m.type !== '鹿' && (source === 'player' || source === 'drone'))
      m.alertedUntil = time + 4
    showDamage(m, dealt, source)
    m.flash = 0.13
    if (m.hp > 0) return
    if (m.eventBoss && story.active && source !== 'enemy') story.active.slain = true
    fallen.push({
      mob: m,
      age: 0,
      duration: bossType(m.type) ? 3.2 : m.type === '岩炉巨像' || m.type === '赤鬃犀' ? 2.2 : 1.8,
    })
    if (isolated) return
    const den = m.den === undefined ? null : dens[m.den]
    if (source === 'enemy') {
      // A faction kill leaves a corpse and still starts the camp clock, but has no player credit.
      if (den && m.den !== undefined && !mobs.some((other) => other.den === m.den && alive(other)))
        respawns[m.den] = time + ranks[den.tier].seconds
      return
    }
    const reward = den
      ? m.leader
        ? ranks[den.tier]
        : guardReward
      : m.raid && (m.type === '兽' || m.type === '棘兽')
        ? source === 'player'
          ? { gold: 2, xp: 10 }
          : { gold: 1, xp: 4 }
        : { gold: m.type === '王' ? 60 : 6, xp: 25 }
    if (m.type === '鹿') {
      p.bag[3] += 2
      say('狩猎成功　鲜肉 +2')
    } else {
      p.bag[2] += reward.gold
      kills++
    }
    const levelUp = grant(p, m.type === '鹿' ? 10 : reward.xp)
    if (den && m.den !== undefined) {
      for (const ally of party)
        if (ally !== p && alive(ally) && dist(ally, m) <= 420) grant(ally, reward.xp)
      const cleared = !mobs.some((other) => other.den === m.den && alive(other))
      if (cleared) respawns[m.den] = time + ranks[den.tier].seconds
      if (m.leader && den.tier !== 0) {
        const at = spawnPoint(m.x, m.y, 12)
        drops.push({ ...at, born: time, ...treasure(den.tier, rollLoot()) })
      }
      const lv = levelUp ? ' · Lv.' + p.lv : ''
      say(
        den.name +
          (cleared ? ' 清剿完成' : '') +
          ' · 金币 +' +
          reward.gold +
          ' · 经验 +' +
          reward.xp +
          lv,
        english(den.name) +
          (cleared ? ' clear!' : '') +
          ' · +' +
          reward.gold +
          ' gold · +' +
          reward.xp +
          ' XP' +
          lv,
      )
      return
    }
    if (levelUp) {
      say(
        `${heroes[p.hero].name} Lv.${p.lv} · ${weaponName(p, p.meleeWeapon)} ${weaponHit(p, p.meleeWeapon)} · ${weaponName(p, p.rangedWeapon)} ${weaponHit(p, p.rangedWeapon)} · 生命 ${p.max}`,
        `${english(heroes[p.hero].name)} Lv. ${p.lv} · ${english(weaponName(p, p.meleeWeapon))} ${weaponHit(p, p.meleeWeapon)} · ${english(weaponName(p, p.rangedWeapon))} ${weaponHit(p, p.rangedWeapon)} · Life ${p.max}`,
      )
    }
    const crystals = m.type === '岩炉巨像' ? 2 : m.type === '赤鬃犀' ? 1 : 0
    if (crystals) {
      p.bag[crystalSlot] += crystals
      say(
        m.type + ' · 星晶 +' + crystals + '　金币 +6' + (levelUp ? '　Lv.' + p.lv : ''),
        english(m.type) +
          ' · +' +
          crystals +
          (crystals === 1 ? ' gem' : ' gems') +
          ' · +6 gold' +
          (levelUp ? ' · Lv. ' + p.lv : ''),
      )
    }
    if (m.type === '王') {
      won = true
      say('首领已倒下！自由探索', 'You won! Keep exploring.')
    }
  }
  function harvest(o: Resource, a: Entity) {
    if (a !== p) a.action = { x: o.x, y: o.y, at: time, wood: o.type === '木' }
    if (--o.hp === 0) {
      if (a.harvester) a.cargo = o.type === '木' ? '木' : '矿'
      else p.bag[o.type === '木' ? 0 : 1] += o.crystal ? 4 : 3
      o.regrow = o.crystal ? 3 * DAY_SECONDS : 105
      if (o.crystal) {
        p.bag[crystalSlot]++
        say('星晶 +1　矿石 +4')
      } else if (a === p)
        say((o.type === '木' ? '木材' : '矿石') + ' +3', o.type === '木' ? '+3 wood' : '+3 ore')
    }
  }
  // Align the tool head with the near face of the resource before the first swing.
  function gather(dt: number, moving: number) {
    const { keys, held } = input
    if (p.chips && (p.chips.age += dt) > 0.32) p.chips = null
    if (
      (!keys.e && !input.harvest) ||
      moving ||
      driver === p ||
      placing ||
      p.swing ||
      keys[' '] ||
      held ||
      p.queue > 0
    ) {
      input.harvest = undefined
      p.work = null
      return
    }
    if (!p.work) {
      const target = input.harvest ?? nearest(p, nodes.filter(alive), 116)
      if (!target) return
      p.work = { target, phase: 0, hit: false, ready: false }
    }
    const job = p.work,
      o = job.target
    if (Math.abs(height(p.x, p.y) - height(o.x, o.y)) > 32) {
      input.harvest = undefined
      p.work = null
      say('换个方向靠近资源')
      return
    }
    if (!alive(o) && !job.hit) {
      input.harvest = undefined
      p.work = null
      return
    }
    const angle = Math.atan2(o.y - p.y, o.x - p.x)
    turn(angle)
    p.vx = p.vy = 0
    const gap = o.type === '木' ? 68 : 77
    if (!job.ready) {
      const offset = dist(p, o) - gap
      if (Math.abs(offset) > 1) {
        const prev = pos(p.x, p.y)
        move(p, pos(o.x - gap * Math.cos(angle), o.y - gap * Math.sin(angle)), dt * 160, false, 14)
        if (dist(prev, p) < 0.01) {
          p.work = null
          input.harvest = undefined
          say('换个方向靠近资源')
        }
        return
      }
      job.ready = true
    }
    job.phase += dt / (o.type === '木' ? 0.78 : 0.82)
    if (job.phase >= 0.62 && !job.hit) {
      job.hit = true
      p.chips = {
        x: p.x + 60 * Math.cos(angle),
        y: p.y + 60 * Math.sin(angle),
        wood: o.type === '木',
        age: 0,
        angle,
      }
      harvest(o, p)
    }
    if (job.phase >= 1) {
      if (alive(o)) {
        job.phase -= 1
        job.hit = false
      } else {
        p.work = null
        input.harvest = undefined
      }
    }
  }
  function raid() {
    round++
    let boss = round === 4
    nextRaid = RAID_TIMES[round] ?? Infinity
    if (boss) enemy(-910, 0, '王', true)
    const wave = waves[round - 1]
    for (let i = 0; i < wave.length + (dedicated ? Math.max(0, party.length - 4) * 2 : 0); i++)
      enemy(i % 3 === 2 ? 900 : -780 - i * 48, i % 3 === 1 ? 590 : i * 15, wave[i % wave.length], true)
    if (boss) say('裂角兽王从西岸来袭！')
    else say('第 ' + round + ' 关　兽群正在逼近营火', `Wave ${round} · Protect the fire!`)
  }
  function turn(angle: number) {
    p.angle = angle
    if (Math.abs(Math.cos(angle)) > 0.1) p.face = Math.sign(Math.cos(angle))
  }
  function sparks(o: Point) {
    fx.push({ ...pos(o.x, o.y), spark: true, life: 0.18 })
  }
  function fight(dt: number) {
    const { keys, held } = input
    p.aim -= dt
    p.queue -= dt
    if (p.queue <= 0) p.clicked = false
    for (let bolt of p.bolts) {
      let m = bolt.target
      if (!alive(m)) continue
      const from = pos(bolt.x, bolt.y)
      move(bolt, m, dt * 780, true)
      const block = obstruction(from, bolt, cover)
      bolt.z += (height(m.x, m.y) + 24 - bolt.z) * Math.min(1, (780 * dt) / Math.max(1, dist(from, m)))
      if (bolt.z <= height(bolt.x, bolt.y)) {
        sparks(bolt)
        bolt.done = true
        continue
      }
      if (block !== Infinity) {
        sparks(along(from, bolt, block))
        bolt.done = true
        continue
      }
      if (dist(bolt, m) < 8) {
        hit(m, bolt.damage)
        sparks(m)
        bolt.done = true
      }
    }
    p.bolts = p.bolts.filter((b) => !b.done && alive(b.target))
    if (driver === p) {
      p.swing = null
      return
    }
    const hero = heroes[p.hero]
    const spear = p.meleeWeapon === 'spear',
      axe = p.meleeWeapon === 'axe'
    const reach = spear ? 150 : axe ? 116 : p.hero === 'guard' ? 111 : 92
    const speed = p.fields.some((f) => f.kind === 'haste') ? 0.7 : 1
    let sw = p.swing
    if (sw) {
      sw.t += dt
      if (sw.t >= 0.155 && !sw.hit) {
        sw.hit = true
        for (let m of mobs) {
          let d = dist(p, m)
          if (!alive(m) || d > reach) continue
          const dx = m.x - p.x,
            dy = m.y - p.y
          const forward = dx * Math.cos(sw.angle) + dy * Math.sin(sw.angle)
          if (
            spear
              ? forward < 0 || Math.abs(dy * Math.cos(sw.angle) - dx * Math.sin(sw.angle)) > 19
              : forward < d * (axe ? -0.42 : 0.22) && d > 20
          )
            continue
          if (
            Math.abs(height(p.x, p.y) - height(m.x, m.y)) > 25 ||
            obstruction(p, m, cover) !== Infinity
          )
            continue
          hit(m, sw.damage)
          sparks(m)
          if (alive(m) && !bossType(m.type) && m.type !== '岩炉巨像' && !m.cast)
            move(m, pos(2 * m.x - p.x, 2 * m.y - p.y), 16)
        }
      }
      if (sw.t >= 0.39) p.swing = null
    }
    if (p.swing || p.cd > 0 || !(keys[' '] || held || p.queue > 0)) return
    p.queue = 0
    let list = mobs.filter((m) => alive(m) && dist(m, p) < (p.bow ? hero.reach : reach + 1))
    let cursor = held || p.clicked ? input.aim : null
    p.clicked = false
    let target = cursor
      ? nearest(cursor, list, 84)
      : nearest(
          p,
          list.filter((m) => m.type !== '鹿'),
        ) || nearest(p, list)
    let aim = target || cursor
    if (aim) turn(Math.atan2(aim.y - p.y, aim.x - p.x))
    if (p.bow) {
      if (!target) return
      p.aim = 0.26
      const triple = p.rangedWeapon === 'triple'
      p.cd = hero.delay * speed * (triple ? 1.6 : 1)
      const targets = [target]
      if (triple) {
        const extras = list.filter(
          (m) => m !== target && m.type !== '鹿' && obstruction(p, m, cover) === Infinity,
        )
        extras.sort((a, b) => dist(a, p) - dist(b, p))
        targets.push(...extras.slice(0, 2))
      }
      for (const mark of targets)
        p.bolts.push({
          ...pos(p.x, p.y),
          z: height(p.x, p.y) + 24,
          target: mark,
          damage: weaponHit(p, p.rangedWeapon),
          triple: triple || undefined,
        })
    } else {
      p.combo *= -1
      p.swing = { angle: p.angle, t: 0, sign: p.combo, damage: weaponHit(p, p.meleeWeapon) }
      p.cd = hero.melee * speed * (axe ? 1.65 : spear ? 1.15 : 1)
    }
    if (p.durability > 0 && --p.durability === 0)
      say('武器磨损，伤害降低 40%，请到工坊修复', 'Worn out! Fix weapons at the shop.')
  }
  function damage(t: Entity & Health, n: number, ranged = false) {
    if (!alive(t) || ('visit' in t && t.visit)) return
    if ((t === base || t.building) && protectedCamp(story, time)) return
    if (visitor) n = Math.ceil(n * 0.48)
    if (t === driver && tank) {
      if (!ranged && (tank.lift ?? 0) > 0.5) return
      const dealt = Math.ceil(n * 0.65)
      tank.hp -= dealt
      showDamage(tank, dealt, 'enemy')
      if (tank.hp <= 0) {
        driver = null
        world.remove(tank)
        tank = null
        say('载具损毁，已弹出')
        if (blocked(t.x, t.y) || !clear(t, cover, 14)) Object.assign(t, spawnPoint(t.x, t.y, 14))
      }
    } else {
      const victim = party.find((o) => o === t)
      const dealt = victim
        ? Math.max(
            1,
            Math.ceil(
              Math.max(2, n - victim.armor - heroes[victim.hero].armor - armorBonus(victim)) *
                (victim.boosted ? 0.75 : 1) *
                (victim.fields.some((f) => f.kind === 'ward') ? 0.35 : 1),
            ),
          )
        : n
      t.hp = Math.max(0, t.hp - dealt)
      if (t.companion && !t.hp) {
        t.reviveAt = time + 12
        t.action = undefined
        if (t.scout) t.scout.target = undefined
      }
      showDamage(t, dealt, 'enemy')
    }
  }
  function targetHeight(o: Entity) {
    return height(o.x, o.y) + 24 + (tank && driver === o ? altitude(tank) : 0)
  }
  function fireSpine(m: Mob, target: Player) {
    const angle = Math.atan2(target.y - m.y, target.x - m.x)
    const z = height(m.x, m.y) + 24
    const boss = wildBoss(m.type) ? bosses[m.type] : null
    const spread = (boss && m.type === '九头魔龙') || m.packAttack
    for (const offset of spread ? [-0.25, 0, 0.25] : [0])
      p.spines.push({
        ...pos(m.x, m.y),
        angle: angle + offset,
        damage: Math.round((boss?.hit ?? (offset ? 6 : attacks.棘兽.spine)) * (m.attackScale ?? 1)),
        color: boss ? parseInt(boss.color.slice(1), 16) : undefined,
        life: 1.45,
        z,
        slope: (targetHeight(target) - z) / Math.max(1, dist(m, target)),
      })
    m.cd = attacks.棘兽.volley
  }
  function advanceSpines(dt: number) {
    p.spines = p.spines.filter((s) => {
      const end = pos(s.x + dt * 290 * Math.cos(s.angle), s.y + dt * 290 * Math.sin(s.angle))
      s.z += dt * 290 * s.slope
      if (s.z <= height(end.x, end.y)) {
        sparks(end)
        return false
      }
      let t = obstruction(s, end, cover, 4),
        victim = null
      for (const obj of [...party, base, ...builds, ...helpers]) {
        if (!alive(obj) || ('visit' in obj && obj.visit)) continue
        if (Math.abs(s.z - targetHeight(obj)) > 26) continue
        const touch = contact(
          s,
          end,
          obj,
          obj.type === '游侠' ? (driver === obj ? 27 : 16) : obj === base ? 28 : 24,
        )
        if (touch < t) {
          t = touch
          victim = obj
        }
      }
      if (t !== Infinity) {
        sparks(along(s, end, t))
        if (victim) damage(victim, s.damage ?? attacks.棘兽.spine, true)
        return false
      }
      Object.assign(s, end)
      return (s.life -= dt) > 0
    })
  }
  // Keep a single open east-west lane. Night attacks come from the other approaches too.
  function invasion() {
    if (protectedCamp(story, time)) {
      if (time >= nextNight) nextNight = (Math.floor(time / DAY_SECONDS) + 1.5) * DAY_SECONDS
      return
    }
    if (time < nextNight && time < nextValley) return
    const level = day() - 1
    function spawn(x: number, y: number, ranged: boolean, valley: boolean) {
      const m = enemy(x, y, ranged ? '棘兽' : '兽', true)
      m.valley = valley
      m.attackScale = 1 + level * 0.045
      m.hp = m.max = Math.round((valley ? 32 : 36) + level * 4)
    }
    if (time >= nextValley) {
      nextValley = time + Math.max(3, 13 - level * 0.42)
      if (mobs.filter((m) => m.valley).length < 48) spawn(3930, rand() * 40 - 30, rand() < 0.22, true)
    }
    if (time >= nextNight) {
      nextNight = (Math.floor(time / DAY_SECONDS) + 1.5) * DAY_SECONDS
      if (time % DAY_SECONDS < DAY_SECONDS / 2) return
      const count = 4 + Math.floor(level * 0.65) + 2 * (party.length - 1)
      for (let i = 0; i < count; i++) {
        const lane = i % 3,
          spread = Math.floor(i / 3) * 50
        spawn(
          lane === 0 ? -830 - spread : lane === 1 ? 850 + spread : -135,
          lane === 2 ? 830 + spread : i * 3,
          i % 4 === 3,
          false,
        )
      }
      say('夜袭！' + count + ' 只妖兽正扑向营火', 'Night raid! ' + count + ' beasts are coming!')
    }
  }
  function environmentSystem(dt: number) {
    time += dt
    ttl -= dt
    if (!isolated) {
      if (time >= nextRaid) {
        raid()
        if (story.next < time + DAY_SECONDS) story.next = time + DAY_SECONDS + 5
      }
      tickStory(story, time, dt, nextRaid, {
        party,
        base,
        builds,
        mobs,
        nav,
        enemy,
        remove: (m) => world.remove(m),
        say,
        beam,
      })
      invasion()
    }
    for (let id = 0; id < respawns.length; id++) {
      if (respawns[id] && time >= respawns[id] && !party.some((o) => dist(o, dens[id]) < 150))
        spawnDen(id)
    }
    for (let i = drops.length - 1; i >= 0; i--) if (time - drops[i].born >= dropLife) drops.splice(i, 1)
    if (fallen.length) fallen = fallen.filter((f) => (f.age += dt) < f.duration)
    fx = fx.filter((f) => (f.life -= dt) > 0)
    const regrowth = dt * (1 + (dedicated ? Math.max(0, party.length - 4) * 0.1 : 0))
    for (let o of nodes)
      if (!o.hp && (o.regrow -= o.crystal ? dt : regrowth) <= 0) {
        if (
          party.some((player) => overlaps(player, o, 25)) ||
          mobs.some((m) => overlaps(m, o, 16)) ||
          builds.some((b) => overlaps(b, o, 26)) ||
          (tank && overlaps(tank, o, 26)) ||
          (tank?.crossing &&
            contact(tank.crossing.from, tank.crossing.to, o, radius(o) + 24) !== Infinity)
        )
          o.regrow = 2
        else o.hp = 3
      }
  }
  function collectDrops() {
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]
      if (
        time - drop.born < 0.85 ||
        dist(drop, p) > 72 ||
        Math.abs(height(drop.x, drop.y) - height(p.x, p.y)) > 30
      )
        continue
      drops.splice(i, 1)
      const { item, amount } = drop
      if (item === 'gem' || item === 'ore') {
        p.bag[item === 'gem' ? crystalSlot : 1] += amount
        say(
          (item === 'gem' ? '星晶' : '矿石') + ' +' + amount,
          '+' + amount + (item === 'ore' ? ' ore' : amount === 1 ? ' gem' : ' gems'),
        )
      } else {
        const { name, buff } = relics[item]
        if (p.relics.includes(item)) {
          p.bag[crystalSlot]++
          say(name + ' 重复 · 星晶 +1', english(name) + ' · Extra item → +1 gem')
        } else {
          p.relics.push(item)
          say('已装备 ' + name + ' · ' + buff, english(name) + ' on · ' + english(buff))
        }
      }
    }
  }
  // The guest replays only this movement step, never pickups, damage or costs.
  function movePlayer(
    p: Player,
    machine: Tank | null,
    dx: number,
    dy: number,
    dt: number,
    time: number,
    step = move,
  ) {
    const airborne = !!machine?.lift
    const length = Math.max(1, Math.hypot(dx, dy))
    let ease = 1 - Math.exp(-dt * (dx || dy ? 17 : 26))
    p.vx += (dx / length - p.vx) * ease
    p.vy += (dy / length - p.vy) * ease
    let speedNow = (machine ? driveSpeed(machine) : heroes[p.hero].speed) * Math.hypot(p.vx, p.vy)
    if (!machine && p.relics.includes('boots')) speedNow *= 1.18
    if (!machine && p.fields.some((f) => f.kind === 'haste' || f.kind === 'blink')) speedNow *= 1.45
    if ((p.slowedUntil ?? 0) > time) speedNow *= 0.58
    if (speedNow > 2)
      step(
        p,
        pos(p.x + p.vx * 100, p.y + p.vy * 100),
        dt * speedNow,
        airborne || machine?.mode === 3,
        airborne ? 0 : machine ? 23 : 14,
      )
  }
  function playerSystem(dt: number) {
    const { keys, held } = input
    p.mana = Math.min(100, p.mana + dt * (dist(p, base) <= 165 + 35 * (base.fireLevel ?? 0) ? 10 : 2))
    const dx = input.stick?.x ?? Number(!!keys.d) - Number(!!keys.a),
      dy = input.stick?.y ?? Number(!!keys.s) - Number(!!keys.w)
    const machine = driver === p ? tank : null
    if (machine?.mode === 4) {
      const lift = machine.lift ?? 0
      machine.lift = machine.flying ? Math.min(1, lift + dt / 0.72) : Math.max(0, lift - dt / 0.72)
    }
    const busy = machine && (shifting(machine, time) || changingAltitude(machine))
    if (machine && !busy && (dx || dy)) approachLedge(machine, p, dx, dy, cover)
    const crossing = machine?.crossing
    const locked = busy || crossing
    const airborne = !!machine?.lift || !!crossing
    const old = pos(p.x, p.y)
    if (machine && crossing && crossLedge(machine, p, dt, time))
      fx.push({ ...pos(p.x, p.y), machine: true, kind: 'land', life: 0.55 })
    if (locked) p.vx = p.vy = 0
    else movePlayer(p, machine, dx, dy, dt, time)
    if (isolated && dist(p, center) > roomRadius)
      Object.assign(p, along(center, p, roomRadius / dist(p, center)))
    if (!isolated)
      for (const site of sites) {
        if (
          airborne ||
          looted.has(site.name) ||
          Math.abs(p.x - site.x) > 110 ||
          dist(p, chest(site)) > 56
        )
          continue
        const reward = supplies[site.kind]
        p.bag[reward.item] += reward.amount
        looted.add(site.name)
        say(
          site.name + ' · ' + reward.label + ' +' + reward.amount,
          english(site.name) + ' · +' + reward.amount + ' ' + english(reward.label).toLowerCase(),
        )
      }
    if (!airborne) collectDrops()
    if (!isolated) gather(dt, dx || dy)
    let step = dist(old, p)
    p.walk += (Math.min(1, step / (180 * dt || 1)) - p.walk) * (1 - Math.exp(-dt * 24))
    // One gait cycle covers two 28-unit steps.
    p.stride += (step * tau) / 56
    if (!machine && step > 0.1 && !p.work && !p.swing && p.aim <= 0)
      turn(Math.atan2(p.y - old.y, p.x - old.x))
    fight(dt)
    if (!machine) return
    Object.assign(machine, pos(p.x, p.y))
    if (locked) return
    if (held || p.clicked) turn(Math.atan2(input.aim.y - p.y, input.aim.x - p.x))
    else if (keys[' '] && p.cd <= 0) {
      let target: Mob | undefined,
        range = machineRange(machine)
      for (const m of mobs) {
        if (!alive(m) || m.type === '鹿') continue
        const d = dist(p, m)
        if (d < range && obstruction(p, m, cover, 6) === Infinity) {
          target = m
          range = d
        }
      }
      if (target) {
        turn(Math.atan2(target.y - p.y, target.x - p.x))
        p.aim = 0.23
      } else if (dx || dy) turn(Math.atan2(dy, dx))
    } else if ((dx || dy) && p.aim <= 0) turn(Math.atan2(dy, dx))
    machine.facing = Math.PI / 2 - p.angle
    if ((keys[' '] || held || p.queue > 0) && p.cd <= 0) {
      p.clicked = false
      p.queue = 0
      const damage = vehiclePower(p.lv, machine.mode)
      shoot(
        machine,
        p,
        time,
        ecs,
        (m) => hit(m, damage),
        (n) => {
          fx.push({
            ...pos(n.x, n.y),
            machine: true,
            kind: n.type === '木' ? 'wood' : 'rock',
            life: 0.8,
          })
        },
      )
      const end = machine.action!
      fx.push({
        ...pos(p.x, p.y),
        machine: true,
        kind: 'salvo',
        life: 0.58,
        mode: machine.mode,
        vehicle: !!machine.vehicle,
        angle: p.angle,
        altitude: altitude(machine),
        end: pos(end.x, end.y),
      })
      p.cd = weaponDelay[machine.mode]
    }
  }
  function down(actor: Player) {
    if (actor.reviveAt !== undefined) return
    actor.reviveAt = time + RESPAWN_SECONDS
    actor.hp = 0
    actor.goldLost = actor.bag[2]
    actor.bag[2] = 0
    if (driver === actor) {
      if (tank && (tank.crossing || tank.lift || tank.flying || water(tank.x, tank.y))) park(tank)
      driver = null
    }
    Object.assign(actor, pos(base.x, base.y))
    actor.vx = actor.vy = actor.queue = actor.walk = actor.aim = 0
    actor.clicked = false
    actor.swing = actor.work = actor.targeting = actor.chips = null
    actor.fields = []
    actor.fireballs = []
    actor.bolts = []
    const seat = guests.get(actor.seat)
    if (seat) seat.placing = null
    else placing = null
    const controls = seat?.input ?? input
    controls.keys = {}
    controls.held = false
    controls.stick = controls.harvest = undefined
  }
  function cleanupSystem() {
    if (alive(base))
      for (const actor of party) {
        if (alive(actor)) continue
        down(actor)
        if (time + 1e-8 < actor.reviveAt!) continue
        Object.assign(actor, spawnPoint(actor.seat % 2 ? 85 : -85, actor.seat <= 2 ? 55 : -65, 14))
        actor.mana = 100
        actor.hp = actor.max
        actor.reviveAt = undefined
        actor.goldLost = undefined
        say(playerTag(actor) + ' 在营地复活', playerTag(actor) + ' is back at camp')
      }
    for (const o of ecs.mortal)
      if (!alive(o) && !o.companion && o !== base && o.type !== '游侠') world.remove(o)
    over = !alive(base)
  }
  // A simulation step consumes seconds, including the speed multiplier applied by the host.
  function update(dt: number) {
    if (over || arena?.result || !party.length) return
    for (const actor of party) if (!alive(actor) && actor.reviveAt === undefined) down(actor)
    if (p.visit && party.length === 1) {
      visitTick(dt)
      return
    }
    environmentSystem(dt)
    for (const a of party) a.boosted = false
    for (const a of party) {
      const l = a.link
      if (!l) continue
      const b = party.find((o) => o.seat === l.seat)
      if (
        !b ||
        !alive(a) ||
        !alive(b) ||
        a.visit ||
        b.visit ||
        a === driver ||
        b === driver ||
        time >= l.until ||
        dist(a, b) > l.range
      )
        delete a.link
      else b.boosted = true
    }
    if (p.visit) visitTick(dt)
    else if (!dedicated) {
      spells.update(dt, time)
      if (alive(p)) playerSystem(dt)
    }
    for (const id of guests.keys())
      asGuest(id, () => {
        ttl -= dt
        if (p.visit) return visitTick(dt)
        spells.update(dt, time)
        if (alive(p)) playerSystem(dt)
      })
    runUnits(dt, time, protectedCamp(story, time))
    advanceSpines(dt)
    if (isolated) {
      for (const m of mobs)
        if (dist(m, center) > roomRadius)
          Object.assign(m, along(center, m, roomRadius / dist(center, m)))
    }
    if (arena) {
      if (!alive(p)) {
        arena.result = 'lost'
        return
      }
    }
    cleanupSystem()
    if (arena && !mobs.length) arena.result = 'won'
  }
  const affordable = (cost: number[]) => cost.every((v, i) => p.bag[i] >= v)
  function pay(cost: number[]) {
    if (!affordable(cost)) {
      say('还缺 ' + shortfall(cost, p.bag), 'Need ' + shortfall(cost, p.bag, true))
      return false
    }
    cost.forEach((v, i) => (p.bag[i] -= v))
    return true
  }
  function plan(type: Structure) {
    if (isolated) return
    if (!alive(p)) return
    p.targeting = null
    placing = placing === type ? null : type
    if (placing === '墙') say('从空地拖出一排墙 · 每段 3 木材', 'Drag to build a row · 3 wood each')
    else say(placing ? '点击附近空地建造 · 右键取消' : '取消建造')
  }
  function valid(o: Point) {
    return (
      dist(o, p) < 285 &&
      dist(o, base) > 62 &&
      dist(o, garagePad) > 67 &&
      flat(o.x, o.y) &&
      !dens.some((d) => dist(o, d) < 110) &&
      !sites.some((s) => !looted.has(s.name) && dist(chest(s), o) < 45) &&
      !nearest(o, builds, 54) &&
      clear(o, cover, 24) &&
      inBounds(o.x, o.y)
    )
  }
  function preview(at: Point): Preview | null {
    if (!placing) return null
    let o = at
    if (placing === '墙') {
      const anchor = nearest(
        at,
        builds.filter((b) => b.type === '墙'),
        68,
      )
      if (anchor && dist(anchor, at) >= 38) {
        const angle = Math.atan2(at.y - anchor.y, at.x - anchor.x)
        const aligned = Math.round(angle / (tau / 8)) * (tau / 8)
        const a = Math.abs(aligned - angle) < 0.16 ? aligned : angle
        const snapped = pos(anchor.x + 56 * Math.cos(a), anchor.y + 56 * Math.sin(a))
        if (valid(snapped) && Math.abs(height(snapped.x, snapped.y) - height(anchor.x, anchor.y)) <= 6)
          o = snapped
      }
    }
    const enough = affordable(costs[placing])
    return { ...o, type: placing, valid: enough && valid(o), affordable: enough }
  }
  function wallPreview(from: Point, to: Point): Preview | null {
    if (placing !== '墙') return null
    const start = preview(from)!
    if (!start.valid) return start
    const row = [pos(start.x, start.y)]
    const angle = (Math.round((Math.atan2(to.y - start.y, to.x - start.x) * 8) / tau) * tau) / 8
    const steps = Math.min(Math.round(dist(start, to) / 56) + 1, Math.floor(p.bag[0] / costs.墙[0]), 11)
    while (row.length < steps) {
      const prev = row[row.length - 1]
      const next = pos(prev.x + 56 * Math.cos(angle), prev.y + 56 * Math.sin(angle))
      if (!valid(next) || Math.abs(height(next.x, next.y) - height(prev.x, prev.y)) > 6) break
      row.push(next)
    }
    return { ...start, row }
  }
  function wallLine(from: Point, to: Point) {
    if (over || !alive(p) || placing !== '墙') return
    const row = wallPreview(from, to)?.row
    if (!row) return place(from)
    if (!pay(costs.墙.map((n) => n * row.length))) return
    for (const o of row)
      world.add({
        ...o,
        type: '墙',
        building: true,
        siteId: ++serial,
        owner: p.seat,
        cd: 0,
        hp: 180,
        max: 180,
      })
    placing = null
    say('木墙 × ' + row.length, 'Walls × ' + row.length)
  }
  function place(at: Point) {
    if (!alive(p)) return
    const o = preview(at)
    if (!placing || !o) return
    if (!valid(o)) return say('请选择附近空地')
    if (pay(costs[placing])) {
      let hp = placing === '塔' ? 96 : 180
      world.add({
        x: o.x,
        y: o.y,
        type: placing,
        building: true,
        siteId: ++serial,
        owner: p.seat,
        cd: 0,
        hp,
        max: hp,
        ...(placing === '塔' ? { defense: { damage: 13, interval: 0.74, range: towerRange(o) } } : {}),
      })
      placing = null
      say('建造完成')
    }
  }
  function upgrade(siteId: number, index: number) {
    const site = builds.find((b) => b.siteId === siteId)
    const spec = towers[index]
    if (
      over ||
      !alive(p) ||
      !site ||
      !alive(site) ||
      site.type !== '塔' ||
      site.tower !== undefined ||
      !Number.isInteger(index) ||
      !spec ||
      !pay(spec.cost)
    )
      return false
    site.tower = index
    site.max += 64
    site.hp += 64
    site.defense = {
      damage: spec.damage,
      interval: spec.interval,
      range: towerRange(site) + spec.extra,
      splash: index === 2 ? 40 : 0,
    }
    say(spec.name + ' 已完成', spec.en + ' ready')
    return true
  }
  function park(o: Tank) {
    Object.assign(o, garagePad)
    o.crossing = o.landedAt = undefined
    o.action = o.shiftAt = undefined
    o.flying = false
    o.lift = 0
    o.facing = 0.55
  }
  function transform(o: Tank) {
    if (!o.mode) return say('到营火北侧机械库改装', 'Visit the garage north of the fire.')
    if (o.crossing || shifting(o, time) || changingAltitude(o)) return
    o.vehicle = !o.vehicle
    o.shiftAt = time
    o.action = undefined
    if (o.mode === 4 && o.vehicle) o.flying = true
    p.queue = 0
    say('变形 · ' + formName(o), 'Change · ' + english(formName(o)))
  }
  function flight(o: Tank) {
    if (o.crossing || o.mode !== 4 || shifting(o, time) || changingAltitude(o)) return
    if (
      o.flying &&
      (!flat(p.x, p.y) ||
        !clear(p, cover, 25) ||
        dist(p, base) < 54 ||
        builds.some((b) => dist(p, b) < 50))
    )
      return say('请飞到陆地空地再降落', 'Find clear land first.')
    o.flying = !o.flying
    say(o.flying ? '起飞' : '降落')
  }
  function ride() {
    if (driver && driver !== p) return say('队友正在驾驶', 'A friend is driving')
    if (!tank) return say('按 B 制造坦克')
    if (tank.crossing || shifting(tank, time)) return
    if (driver === p && (tank.flying || tank.lift)) return say('请先降落', 'Land first.')
    if (driver === p && water(p.x, p.y)) return say('请靠岸后下车')
    if (dist(tank, p) > 95) return say('走近战车后按 F')
    if (driver !== p) {
      if (
        obstruction(p, tank, cover, 14) !== Infinity ||
        Math.abs(height(tank.x, tank.y) - height(p.x, p.y)) > 25
      )
        return say('请从无遮挡的一侧上车')
      Object.assign(p, pos(tank.x, tank.y))
      if (tank.facing !== undefined) turn(Math.PI / 2 - tank.facing)
      tank.facing = Math.PI / 2 - p.angle
      p.work = null
      p.swing = null
    } else {
      // Keep the pilot visible alongside the parked vehicle, without crossing cover or water.
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * 0.86 + (i * tau) / 12
        const exit = pos(tank.x + 67 * Math.cos(a), tank.y + 67 * Math.sin(a))
        if (arena && dist(exit, center) > roomRadius) continue
        if (!inBounds(exit.x, exit.y) || obstruction(tank, exit, cover, 14) !== Infinity) continue
        if (
          [0.25, 0.5, 0.75, 1].some((f) => {
            const q = along(p, exit, f)
            return blocked(q.x, q.y)
          })
        )
          continue
        Object.assign(p, exit)
        break
      }
    }
    p.vx = p.vy = p.queue = 0
    p.clicked = false
    p.targeting = null
    driver = driver ? null : p
    if (driver === p) say('正在驾驶 ' + formName(tank), 'Driving · ' + english(formName(tank)))
    else say('已下车')
  }
  function eat() {
    if (p.hp >= p.max) return say('生命已满')
    if (!p.bag[3]) return say('狩猎鹿可获得肉')
    if (visitor) visitor.bag[3]--
    p.bag[3]--
    p.hp = Math.min(p.hp + 45, p.max)
    say('恢复生命')
  }

  function companion(type: Ally) {
    const unit: Helper = {
      ...pos(p.x + rand() * 80 - 40, p.y + 50),
      companion: true,
      owner: p.seat,
      type,
      cd: 0,
      hp: 80,
      max: 80,
    }
    if (type === '采') unit.harvester = { interval: 1.8 }
    else if (type === '战') unit.scout = { slot: ecs.scouts.entities.length, scanAt: 0 }
    else
      unit.defense = {
        range: 340,
        damage: type === '紫角兽' ? 16 : type === '青羽灵' ? 8 : 12,
        interval: type === '紫角兽' ? 1.6 : 1.2,
        splash: type === '焰尾狐' ? 7 : 0,
      }
    if (type === '青羽灵') unit.healing = 0
    if (type !== '采' && type !== '战') unit.follow = true
    world.add(unit)
    return unit
  }
  function clearControls() {
    input.keys = {}
    input.held = false
    input.harvest = input.stick = undefined
    p.queue = p.vx = p.vy = 0
    p.work = p.swing = p.targeting = null
    placing = null
  }
  function enterGate(id: number): boolean {
    const gate = gates[id]
    if (
      !Number.isInteger(id) ||
      !gate ||
      p.visit ||
      over ||
      !alive(p) ||
      p === driver ||
      dist(p, gate) > 115 ||
      p.wins[id] === Math.floor(time / DAY_SECONDS) + 1
    )
      return false
    clearControls()
    delete p.link
    p.fields = []
    p.fireballs = []
    p.bolts = []
    p.visit = { id, x: gate.x, y: gate.y, age: 0, misses: 0 }
    if (id === 0) {
      const entry = visits.get(p) ?? 0
      p.visit.layout = (gate.seed + 7 * entry + 5 * (p.seat - 1)) % denCount
      visits.set(p, entry + 1)
    }
    return true
  }
  function leaveGate() {
    const d = p.visit?.den
    if (d) {
      p.durability = d.actor.durability
      p.cooldowns = d.actor.cooldowns
      p.mana = d.actor.mana
      p.bow = d.actor.bow
    }
    rooms.delete(p)
    delete p.visit
    clearControls()
  }
  function reward(id: number, type?: Species) {
    p.wins[id] = Math.floor(time / DAY_SECONDS) + 1
    if (type && !p.pets.some((pet) => pet.type === type)) {
      p.pets.push({ type, level: 1 })
      say('捕获 ' + type + ' · 打开装备放出', english(type) + ' · Open Gear to call it!')
    } else {
      p.bag[2] += 4
      p.bag[4]++
      say('奖励 · 4 金币，1 星晶', 'Won 4 gold and 1 gem!')
    }
    leaveGate()
  }
  function finishGate(id: number, log: string) {
    if (
      !id ||
      over ||
      p.visit?.id !== id ||
      p.visit.age < pullTime ||
      !verifyTrial(id, gates[id].seed, log)
    )
      return false
    reward(id)
    return true
  }
  function gateAction(action: GateAction, shown = 0): void {
    const v = p.visit
    if (!v || over) return
    if (action === 'leave' && !v.ball) return leaveGate()
    if (!v.species || v.ready === undefined || v.ball) return
    if (action === 'feed' && v.misses && !v.fed && p.bag[3] > 0) {
      p.bag[3]--
      v.fed = true
    }
    if (action === 'throw') {
      const at = Number.isFinite(shown) ? Math.max(v.age - 0.24, Math.min(shown, v.age)) : v.age
      const mark = meter(at - v.ready),
        perfect = Math.abs(mark - 0.5) <= perfectZone
      const won = rollLoot() < captureChance(perfect, !!v.fed, v.misses)
      v.ball = { at: v.age, won, perfect, mark }
    }
  }
  function visitTick(dt: number): void {
    const v = p.visit!
    v.age += dt
    if (v.age > 300) return leaveGate()
    if (v.age < pullTime || v.id !== 0) return
    let room = rooms.get(p)
    if (!room) {
      room = createGame(rollLoot, p)
      rooms.set(p, room)
    }
    if (v.species) {
      if (v.den) v.den.actor.aim = v.ball ? Math.max(0, 0.34 - (v.age - v.ball.at)) : 0
      if (v.ball && v.age - v.ball.at > 2.14) {
        if (v.ball.won) return reward(0, v.species)
        v.misses++
        delete v.ball
      }
      return
    }
    Object.assign(room.input, input)
    room.update(dt)
    const { p: actor, mobs, fx, fallen, time } = room.raw()
    v.den = { actor, mobs, fx, fallen, time }
    if (!alive(actor)) {
      leaveGate()
      say('守卫击退了你，可以再试', 'The guard won. Try again!')
      return
    }
    if (!mobs.length) {
      const pool = species.filter((type) => !p.pets.some((pet) => pet.type === type))
      const choices = pool.length ? pool : species
      v.species = choices[Math.floor(Math.random() * choices.length)]
      v.ready = v.age
      Object.assign(actor, {
        x: center.x,
        y: center.y + 100,
        angle: -Math.PI / 2,
        walk: 0,
        fields: [],
        fireballs: [],
        bolts: [],
        swing: null,
        targeting: null,
      })
      v.den.fallen = []
      v.den.fx = []
      clearControls()
    }
  }
  function summon(i: number) {
    if (!alive(p) || p.visit || over || !Number.isInteger(i) || !p.pets[i]) return
    const old = helpers.find((b) => b.owner === p.seat && b.follow !== undefined)
    if (old && p.activePet !== undefined) {
      const stored = p.pets[p.activePet]
      stored.hp = old.hp
      stored.ready = time + old.cd
      world.remove(old)
      if (p.activePet === i) {
        delete p.activePet
        return
      }
    }
    p.activePet = i
    const pet = p.pets[i],
      unit = companion(pet.type)
    unit.hp = pet.hp ?? 80
    unit.cd = Math.max(0, (pet.ready ?? 0) - time)
    if (!unit.hp) unit.reviveAt = time + 12
    unit.defense!.damage += 3 * (pet.level - 1)
    if (unit.healing !== undefined) unit.healing = 4
  }
  function offers() {
    const list: (Omit<Recipe, 'buy'> & { apply: () => void })[] = []
    function recipe(name: string, cost: number[], desc: string, apply: () => void, lock = false) {
      list.push({ name, cost, desc: tr(desc), apply, disabled: lock || !affordable(cost) })
    }
    const weapon = weaponCosts(p.gun)
    const maxed = p.gun >= maxWeaponLevel
    const upgrade = maxed
      ? '武器已满级'
      : en
        ? `Level ${p.gun + 1} · +${growth.weapon} damage`
        : '升至 Lv.' + (p.gun + 1) + ' · 武器伤害 +' + growth.weapon
    for (const [name, cost] of [
      ['强化剑与弩', weapon.forge],
      ['购买武器', weapon.shop],
    ] as const)
      recipe(
        name === '强化剑与弩' && (p.hero === 'mage' || p.hero === 'link') ? '强化剑与杖' : name,
        cost,
        upgrade,
        () => p.gun++,
        maxed,
      )
    recipe(
      '购买护甲',
      p.armor ? price(0, 20, 30, 1) : price(0, 8, 18),
      p.armor >= 4 ? '护甲已满级' : '受到伤害 −2，最高减伤 4',
      () => (p.armor += 2),
      p.armor >= 4,
    )
    for (const id of forged) {
      const { name, cost, tip } = forge[id]
      const made = p.arsenal.includes(id)
      recipe(
        name,
        [...cost],
        made ? (en ? 'Made · Pick it in Gear' : '已打造 · 点击装备格换装') : tip,
        () => p.arsenal.push(id),
        made,
      )
    }
    recipe(
      '修复营火',
      [4],
      '恢复 120 点',
      () => (base.hp = Math.min(base.max, base.hp + 120)),
      base.hp >= base.max,
    )
    for (const type of ['采', '战'] as const) {
      const count = helpers.filter((o) => o.type === type && o.owner === p.seat).length
      recipe(
        type === '采' ? '采集机器人' : '战斗机器人',
        robotCost(type, count),
        (type === '采'
          ? en
            ? 'Bring wood and ore to a factory'
            : '运回工厂后入账，请先建工厂'
          : en
            ? `Guards ${drone.radius / 10} m · Hits for ${drone.damage} every ${drone.interval}s`
            : drone.radius / 10 + ' 米内巡逻 · ' + drone.damage + ' 伤害 / ' + drone.interval + ' 秒') +
          ' · ' +
          count +
          '/3',
        () => companion(type),
        count >= 3,
      )
    }
    if (!tank)
      recipe('制造坦克', vehicleCosts[0], '出现在身边，F 驾驶', () => {
        tank = { type: '战车', ...spawnPoint(p.x + 52, p.y, 25), hp: 240, max: 240, mode: 0 }
        world.add(tank)
      })
    else {
      recipe(
        '维修' + forms[tank.mode],
        price(0, 8),
        tank.hp + (en ? '/240 · Add 100 life' : '/240　恢复 100'),
        () => {
          if (tank) tank.hp = Math.min(240, tank.hp + 100)
        },
        tank.hp >= 240,
      )
      if (atGarage(p)) {
        const busy = !!driver || shifting(tank, time)
        recipe(
          '召回机甲',
          price(0),
          en ? 'Park by the garage' : '停到机械库东侧',
          () => {
            if (tank) park(tank)
          },
          busy,
        )
        for (let i = 1; i < forms.length; i++) {
          const owned = tank.unlocked?.includes(i)
          const desc = ['', '远程范围炮击', '高速近身横扫', '水上行走', '空中飞行'][i]
          recipe(
            forms[i],
            owned ? price(0) : vehicleCosts[i],
            tr(vehicles[i]) +
              ' · ' +
              tr(desc) +
              (i === tank.mode
                ? en
                  ? ' · In use'
                  : ' · 已装配'
                : owned
                  ? en
                    ? ' · Free'
                    : ' · 免费换装'
                  : ''),
            () => {
              if (!tank) return
              if (!owned) (tank.unlocked ??= []).push(i)
              park(tank)
              tank.mode = i
              tank.vehicle = false
            },
            busy || i === tank.mode,
          )
        }
      }
    }

    if (p.activePet !== undefined) {
      const pet = p.pets[p.activePet]
      const cost = price(0, 0, pet.level * 2)
      cost[3] = 2 * pet.level
      recipe(
        '喂养伙伴',
        cost,
        tr(pet.type) + ' Lv.' + pet.level + (en ? ' · +3 hit' : ' · 攻击 +3'),
        () => {
          pet.level++
          const b = helpers.find((o) => o.owner === p.seat && o.follow !== undefined)
          if (b?.defense) b.defense.damage += 3
        },
        pet.level >= 5,
      )
    }
    const tier = (base.fireLevel ?? 0) + 1
    recipe(
      '修复武器',
      price(3, 3),
      en ? 'Restore both weapons' : '恢复两把武器耐久',
      () => {
        p.durability = 100
      },
      p.durability >= 100,
    )
    recipe(
      '升级营火',
      price(16 * tier, 10 * tier, 4 * tier),
      tier > 3
        ? en
          ? 'Max level'
          : '已满级'
        : (en ? 'Near fire · +150 life, +3.5m mana zone' : '靠近营火 · 生命 +150，回魔范围 +3.5米') +
            ' · Lv.' +
            tier,
      () => {
        base.fireLevel = tier
        base.max += 150
        base.hp += 150
      },
      tier > 3 || dist(p, base) > 165,
    )
    recipe('出售物资', price(16, 12), '换取 6 金币', () => {
      p.bag[2] += 6
    })
    return list
  }
  function recipes(): Recipe[] {
    const owner = p,
      installed = tank?.mode
    return offers().map(({ name, cost, desc, disabled }) => ({
      name,
      cost,
      desc,
      disabled,
      buy() {
        // An upgrade bought via one path also changes the price on the other path.
        if (!alive(p) || p !== owner || (forms.includes(name) && tank?.mode !== installed)) return false
        const current = offers().find((r) => r.name === name)
        if (!current || current.disabled || current.cost.some((v, i) => v !== cost[i])) return false
        if (!pay(current.cost)) return false
        current.apply()
        return true
      },
    }))
  }
  function equip(id: Weapon) {
    if (
      over ||
      !alive(p) ||
      driver === p ||
      (id !== 'blade' && id !== 'shot' && !p.arsenal.includes(id))
    )
      return false
    if (id === 'shot' || id === 'triple') {
      p.bow = true
      p.rangedWeapon = id
    } else {
      p.bow = false
      p.meleeWeapon = id
    }
    p.targeting = null
    p.swing = null
    p.queue = p.aim = 0
    const name = weaponName(p, id)
    say('手持 · ' + name, 'In hand · ' + english(name))
    return true
  }
  function chooseHero(id: Hero) {
    if (!canChooseHero()) return false
    equipHero(p, id)
    say(
      heroes[id].name + ' · ' + heroes[id].role,
      english(heroes[id].name) + ' · ' + english(heroes[id].role),
    )
    return true
  }
  function canChooseHero() {
    return !(
      over ||
      !alive(p) ||
      driver === p ||
      dist(p, base) > 165 ||
      p.fields.length ||
      p.fireballs.length ||
      p.bolts.length ||
      p.cooldowns.some((c) => c > 0)
    )
  }
  function cast(slot: number, at?: Point): boolean {
    if (p.visit) return !p.visit.species && (rooms.get(p)?.cast(slot, at) ?? false)
    if (
      at &&
      (visitor || (arena && heroes[p.hero].skills[slot] === 'blink')) &&
      dist(at, center) > roomRadius
    )
      return false
    if (
      over ||
      !alive(p) ||
      driver === p ||
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot >= 3 ||
      p.cooldowns[slot] > 0
    )
      return false
    if (p.mana < manaCosts[slot]) {
      say('魔法不足，靠近营火加快恢复', 'Low mana. Stay near the fire.')
      return false
    }
    if (!at) ttl = 0
    placing = null
    input.held = false
    input.harvest = undefined
    p.queue = 0
    p.work = null
    return spells.cast(slot, time, at)
  }
  function press(k: string): void {
    if (p.visit) {
      if (!p.visit.species && [...skillKeys, ' ', 'r', 'q'].includes(k)) rooms.get(p)?.press(k)
      return
    }
    if (!alive(p)) return
    const slot = skillKeys.indexOf(k)
    if (slot >= 0) {
      cast(slot)
      return
    }
    if (k === ' ' || k === 'e' || k === 'r') p.targeting = null
    if (k === ' ') p.queue = 0.18
    if (driver === p && tank) {
      if (k === 'r') return transform(tank)
      if (k === 'g') return flight(tank)
    }
    if (k === 'r' && driver !== p && !p.swing) {
      p.bow = !p.bow
      p.aim = 0
      say(
        p.bow
          ? weaponName(p, p.rangedWeapon) + ' · 远程攻击'
          : weaponName(p, p.meleeWeapon) + ' · 近战攻击',
        p.bow
          ? english(weaponName(p, p.rangedWeapon)) + ' · Shoot from far away'
          : english(weaponName(p, p.meleeWeapon)) + ' · Hit up close',
      )
    }
    if (arena && !tank && k === 'f') return
    if (k === '1' || k === '2') plan(k === '1' ? '塔' : '墙')
    if (k === 'f') ride()
    if (k === 'q') eat()
  }
  // Touch jobs stop after one resource, even if another tree is within reach.
  function collect(target?: Resource) {
    if (!alive(p)) return
    if (driver === p || placing) return
    p.targeting = null
    if (input.harvest && (!target || target === input.harvest)) {
      input.harvest = undefined
      p.work = null
      return
    }
    const node = target ?? nearest(p, nodes.filter(alive), 245)
    if (!node || !alive(node) || dist(p, node) > 245) return say('请靠近树木或矿石')
    if (
      obstruction(
        p,
        node,
        cover.filter((o) => o !== node),
      ) !== Infinity
    )
      return say('换个方向靠近资源')
    p.work = null
    input.harvest = node
  }
  function click(at: Point): void {
    if (p.visit) {
      if (!p.visit.species) rooms.get(p)?.click(at)
      return
    }
    if (!alive(p)) return
    if (p.targeting !== null) {
      cast(p.targeting, at)
      return
    }
    input.aim = at
    if (placing) place(at)
    else {
      input.held = true
      p.queue = 0.16
      p.clicked = true
    }
  }
  function checkpoint() {
    if (!dedicated || over) throw Error('inactive')
    const profiles = new Map(offline)
    for (const [id, member] of online) profiles.set(member.key, profile(guests.get(id)!.p, member.owner))
    const vehicle = tank && { ...tank }
    if (vehicle && driver) park(vehicle)
    return structuredClone({
      capacity,
      time,
      round,
      nextNight,
      nextValley,
      story,
      serial,
      seed: rand.state(),
      kills,
      won,
      base,
      gates,
      respawns,
      drops,
      looted: [...looted],
      resources: nodes.map((n) => [n.hp, n.regrow]),
      profiles: [...profiles],
      nextOwner,
      tank: vehicle,
      builds: builds.map((b) => ({ ...b, owner: online.get(b.owner ?? 0)?.owner ?? b.owner })),
      mobs: mobs.map((m) => ({
        ...m,
        path: undefined,
        route: undefined,
        cast: m.cast && { ...m.cast, ally: undefined },
      })),
    })
  }
  function restore(data: ReturnType<typeof checkpoint>) {
    const s = structuredClone(data)
    dedicate(s.capacity)
    if (s.resources.length !== nodes.length) throw Error('map')
    ;({ time, round, nextNight, nextValley, serial, kills, won, gates, nextOwner, tank } = s)
    nextRaid = RAID_TIMES[round] ?? Infinity
    story = s.story ?? newStory(time)
    if (story.active) delete story.active.carrier
    nextValley = Math.max(nextValley, valleyStart)
    rand = randomStream(s.seed)
    Object.assign(base, s.base)
    respawns.splice(0, respawns.length, ...s.respawns)
    drops.push(...s.drops)
    for (const name of s.looted) looted.add(name)
    for (const [key, record] of s.profiles) offline.set(key, record)
    for (const [i, node] of nodes.entries()) [node.hp, node.regrow] = s.resources[i]
    for (const m of [...mobs]) world.remove(m)
    for (const obj of [...s.mobs, ...s.builds]) world.add(obj)
    if (tank) world.add(tank)
  }
  function raw() {
    return {
      p,
      base,
      workshop,
      capacity,
      paused: false,
      hostOnly: dedicated,
      bag: p.bag,
      arena,
      story,
      nodes: arena ? arenaNodes : nodes,
      respawns,
      drops,
      looted,
      mobs,
      builds,
      helpers,
      tank,
      riding: driver === p,
      party,
      driver,
      gates,
      visit: p.visit,
      won,
      time,
      round,
      nextRaid,
      fx,
      fallen,
      notice,
      noticeEn,
      ttl,
      over,
      placing,
      kills,
      entities: world.entities.length,
      day: day(),
      bossTimer: countdown(BOSS_TIME),
      raidTimer: round < 4 ? countdown(nextRaid) : '',
      keys: input.keys,
    }
  }
  start()
  return {
    read: (): ReturnType<typeof raw> => scene(raw()),
    raw,
    enterGate,
    gateAction,
    movePlayer,
    dedicate,
    resume,
    checkpoint,
    restore,
    join,
    leave,
    asGuest,
    report: say,
    controls: (id: number) => guests.get(id)?.input,
    // Guest-side shop prices and building previews use the last confirmed world.
    mirror(state: {
      p: Player
      base: Entity & Health
      builds: typeof builds
      helpers: typeof helpers
      tank: Tank | null
      looted: Set<string>
      driver: Player | null
      time: number
    }) {
      ;({ p, base, builds, helpers, tank, driver, time } = state)
      looted.clear()
      for (const name of state.looted) looted.add(name)
    },
    ecs,
    input,
    start,
    enemy,
    update,
    plan,
    upgrade,
    place,
    valid,
    preview,
    wallPreview,
    wallLine,
    affordable,
    day,
    countdown,
    press,
    equip,
    rename(value: string) {
      p.nickname = cleanName(value) || undefined
    },
    chooseHero,
    canChooseHero,
    cast,
    click,
    collect,
    finishGate,
    summon,
    recipes,
    cancel: (): void => {
      rooms.get(p)?.cancel()
      p.targeting = null
      placing = null
    },
    challenge: () => {
      if (round < 4) {
        for (const m of [...mobs]) if (m.eventBoss) world.remove(m)
        delete story.active
        story.safeUntil = 0
        time = BOSS_TIME
        round = 3
        raid()
      }
    },
  }
}
export type Game = ReturnType<typeof createGame>
export type Snapshot = ReturnType<Game['raw']>
