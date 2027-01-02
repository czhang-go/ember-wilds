import type { KingMove } from './hornKing'
import type { Forged } from './weapons'
import type { Boss, Barrage } from './bosses'
import type { Relic } from './hunts'
import type { Hero, Field, Fireball } from './heroes'
import { World, type With } from 'miniplex'

export type Point = { x: number; y: number }
export type Health = { hp: number; max: number }
export type Specialist = '赤鬃犀' | '霜网蛛' | '岩炉巨像' | '潮钳蟹' | '苔灯蛾'
export type MobType = '兽' | '棘兽' | '王' | '鹿' | Specialist | Boss
export type Cast = {
  kind: '冲锋' | '突进' | '眩晕' | '霜网' | '重砸' | '甲壳' | '回春' | KingMove
  marks?: Point[]
  launch?: Point
  aim: Point
  remaining: number
  duration: number
  ally?: Mob
}
export type Structure = '墙' | '塔' | '工厂'
export type Preview = Point & { type: Structure; valid: boolean; affordable: boolean; row?: Point[] }
export type Species = '焰尾狐' | '青羽灵' | '紫角兽'
export type Ally = Species | '采' | '战'
export type Navigation = {
  side?: number
  path?: Point[]
  followUntil?: number
  route?: Point[]
  searchAt?: number
  retry?: number
}
export type Defense = { range: number; damage: number; interval: number; splash?: number }
export type Entity = Point &
  Navigation & {
    type: MobType | Structure | Ally | '木' | '矿' | '游侠' | '营火' | '工坊' | '战车' | '地标'
    hp?: number
    max?: number
    cd?: number
    flash?: number
    dummy?: boolean
    training?: boolean
    facing?: number
    petCast?: Point & { at: number; heal: boolean }
    glide?: number
    cast?: Cast
    barrage?: Barrage
    packAttack?: boolean
    frogUntil?: number
    stunUntil?: number
    rootUntil?: number
    chillUntil?: number
    reviveAt?: number
    alertedUntil?: number
    luredUntil?: number
    launcher?: number
    fireLevel?: number
    rageUntil?: number
    recovery?: number
    home?: Point
    raid?: boolean
    den?: number
    leader?: boolean
    retreat?: boolean
    crystal?: true
    grove?: 'pine' | 'maple' | 'birch'
    size?: number
    regrow?: number
    building?: true
    siteId?: number
    tower?: number
    cargo?: '木' | '矿'
    valley?: boolean
    eventBoss?: boolean
    attackScale?: number
    owner?: number
    companion?: true
    follow?: boolean
    mode?: number
    sequence?: number
    crown?: number
    awakened?: number
    action?: Point & { at: number; wood?: boolean; move?: KingMove; marks?: Point[] }
    defense?: Defense
    healing?: number
    scout?: { slot: number; scanAt: number; target?: Mob; returning?: boolean }
    harvester?: { interval: number }
  }
export type Resource = With<Entity, 'hp' | 'size' | 'regrow'>
export type Mob = With<Entity, 'hp' | 'max' | 'cd' | 'home' | 'raid' | 'flash'>
// A detached mob retains its final pose identity but no longer belongs to any ECS query.
export type Fallen = { mob: Mob; age: number; duration: number }
export type Helper = With<Entity, 'companion' | 'cd' | 'hp' | 'max'>
export type Tank = With<Entity, 'mode' | 'hp' | 'max'> & {
  vehicle?: boolean
  crossing?: { from: Point; to: Point; up: boolean; phase: number; lift: number }
  landedAt?: number
  shiftAt?: number
  flying?: boolean
  lift?: number
  unlocked?: number[]
}
export type Building = With<Entity, 'building' | 'hp' | 'max'>
export type Player = Entity &
  Health & {
    bag: number[]
    visit?: import('./den').Visit
    wins: number[]
    pets: { type: Species; level: number; hp?: number; ready?: number }[]
    activePet?: number
    durability: number
    link?: { seat: number; until: number; range: number }
    boosted?: boolean
    mana: number
    goldLost?: number
    arsenal: Forged[]
    meleeWeapon: 'blade' | 'spear' | 'axe'
    rangedWeapon: 'shot' | 'triple'
    relics: Relic[]
    seat: number
    nickname?: string
    hero: Hero
    fields: Field[]
    fireballs: Fireball[]
    targeting: number | null
    cooldowns: number[]
    slowedUntil?: number
    lv: number
    xp: number
    gun: number
    armor: number
    cd: number
    work: null | { target: Resource; phase: number; hit: boolean; ready: boolean }
    chips: null | (Point & { wood: boolean; angle: number; age: number })
    swing: null | { sign: number; t: number; angle: number; damage: number; hit?: boolean }
    face: number
    angle: number
    stride: number
    walk: number
    vx: number
    vy: number
    aim: number
    combo: number
    queue: number
    bow: boolean
    clicked: boolean
    bolts: (Point & {
      z: number
      target: Mob
      damage: number
      triple?: boolean
      star?: boolean
      done?: boolean
    })[]
    spines: (Point & {
      angle: number
      z: number
      life: number
      slope: number
      damage?: number
      color?: number
    })[]
  }
export type DamageSource = 'player' | 'enemy' | 'drone' | 'ally'
export type DamageNotice = Point & {
  life: number
  amount: number
  source: DamageSource
  hits: number
  subject: Entity['type']
}
export type MachineEffect = Point & { life: number; machine: true } & (
    | { kind: 'salvo'; end: Point; altitude: number; angle: number; mode: number; vehicle: boolean }
    | { kind: 'wood' | 'rock' | 'land' }
  )
export type Effect = Point & { life: number } & (
    | MachineEffect
    | DamageNotice
    | { spark: true }
    | { spark?: false; end: Point; color: string; tower?: boolean }
  )
export type Controls = {
  keys: Record<string, boolean>
  held: boolean
  aim: Point
  stick?: Point
  harvest?: Resource
}

// Miniplex owns the objects. Views stay connected across destruction and restarts.
export function registry() {
  const world = new World<Entity>()
  return {
    world,
    cover: world.with('size', 'hp').connect().entities,
    nodes: world.with('size', 'regrow', 'hp').connect().entities,
    mobs: world.with('home', 'raid', 'flash', 'hp', 'max', 'cd').connect().entities,
    builds: world.with('building', 'hp', 'max').connect().entities,
    helpers: world.with('companion', 'cd', 'hp', 'max').connect().entities,
    defenders: world.with('defense', 'cd').connect(),
    scouts: world.with('scout', 'cd').connect(),
    collectors: world.with('harvester', 'cd').connect(),
    healers: world.with('healing').connect(),
    cooldowns: world.with('cd').connect(),
    mortal: world.with('hp', 'max').connect(),
  }
}
