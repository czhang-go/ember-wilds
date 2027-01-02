import { cleanName } from './playerName'
import { scene } from './den'
import { forged, type Weapon } from './weapons'
import type { Controls, Mob, Point, Resource } from './ecs'
import { manaCosts, heroes, roster, skillKeys, skills, type Hero } from './heroes'
import type { Game, Snapshot } from './simulation'
import { pos } from './math'
import { guestMotion } from './guestMotion'

// Commands carry intent only. Never accept a position, hit, loot or price as an outcome.
type Command =
  | ['input', string, Point | null, boolean, Point, number?]
  | ['key', string]
  | ['attack', Point]
  | ['row', Point, Point]
  | ['build', '墙' | '塔' | '工厂', Point]
  | ['upgrade', number, number]
  | ['skill', number, Point?]
  | ['collect', number]
  | ['hero', Hero]
  | ['rename', string]
  | ['equip', Weapon]
  | ['buy', string, number[]]
  | ['gate', number, string]
  | ['enter', number]
  | ['visit', string, number?]
  | ['pet', number]
  | ['stop']

function point(value: unknown): value is Point {
  const o = value as Point
  return (
    !!o && Number.isFinite(o.x) && Number.isFinite(o.y) && Math.abs(o.x) < 10000 && Math.abs(o.y) < 10000
  )
}
const coords = (o: Point) => pos(o.x, o.y)
// Echo input time in the sender's clock; no clock synchronization required.
const received = new WeakMap<Controls, { stamp: number; time: number }>()
const heldKeys = ['a', 'd', 'w', 's', 'e', ' ']
export function movement(input: Controls): Command {
  return [
    'input',
    heldKeys.filter((k) => input.keys[k]).join(''),
    input.stick ?? null,
    input.held,
    coords(input.aim),
  ]
}
export function command(game: Game, id: number, data: unknown) {
  const input = game.controls(id)
  const state = game.raw()
  if (
    !input ||
    !Array.isArray(data) ||
    state.over ||
    !state.party.some((o) => o.seat === id && o.hp > 0)
  )
    return
  const [op, a, b, c, d] = data
  if (op === 'input') {
    if (typeof a !== 'string' || (b !== null && !point(b)) || !point(d)) return
    if (Number.isFinite(data[5])) received.set(input, { stamp: data[5], time: state.time })
    for (const key of heldKeys) input.keys[key] = a.includes(key)
    input.stick = b ? coords(b) : undefined
    input.held = c === true
    if (input.held) input.aim = coords(d)
    return
  }
  game.asGuest(id, () => {
    if (game.raw().visit && !['gate', 'visit', 'attack', 'skill', 'key', 'stop'].includes(op)) return
    switch (op) {
      case 'enter':
        game.enterGate(a)
        break
      case 'visit':
        game.gateAction(a, b)
        break
      case 'key':
        if (['r', 'q', 'f', 'g', ' '].includes(a)) game.press(a)
        break
      case 'attack':
        if (point(a)) {
          const wasHeld = input.held
          game.click(coords(a))
          input.held = wasHeld
        }
        break
      case 'skill':
        if (
          Number.isInteger(a) &&
          a >= 0 &&
          a < 3 &&
          (point(b) || !skills[heroes[game.read().p.hero].skills[a]].range)
        )
          game.cast(a, point(b) ? coords(b) : undefined)
        break
      case 'upgrade':
        if (Number.isSafeInteger(a) && Number.isInteger(b)) game.upgrade(a, b)
        break
      case 'row':
        if (point(a) && point(b)) {
          game.plan('墙')
          game.wallLine(coords(a), coords(b))
          game.cancel()
        }
        break
      case 'build':
        if ((a === '墙' || a === '塔' || a === '工厂') && point(b)) {
          game.plan(a)
          game.place(coords(b))
          game.cancel()
        }
        break
      case 'equip':
        if (a === 'blade' || a === 'shot' || forged.includes(a)) game.equip(a)
        break
      case 'rename':
        if (typeof a === 'string') game.rename(a)
        break
      case 'hero':
        if (roster.includes(a)) game.chooseHero(a)
        break
      case 'collect':
        if (a === -1) game.collect()
        else if (Number.isInteger(a) && game.ecs.nodes[a]) game.collect(game.ecs.nodes[a])
        break
      case 'buy': {
        const item = game.recipes().find((item) => item.name === a)
        if (item && Array.isArray(b) && item.cost.every((n, i) => n === b[i])) {
          const ok = item.buy()
          game.report(ok ? '已购买' : '材料不足', ok ? 'Done!' : 'Need more items')
        } else game.report('价格已变，请重新打开工坊', 'The price changed. Open the shop again.')
        break
      }
      case 'gate':
        game.finishGate(a, b)
        break
      case 'pet':
        game.summon(a)
        break
      case 'stop':
        input.harvest = undefined
        game.cancel()
    }
  })
}

// The map is seeded. Transfer only resource health and keep stable mob identities for animation.
export function encoder(game: Game) {
  const ids = new WeakMap<Mob, number>()
  let serial = 0
  function mob(o: Mob) {
    if (!ids.has(o)) ids.set(o, ++serial)
    const id = ids.get(o)!
    // Most late-game units are regular raiders. Keep every frame self-contained
    // so guests can drop stale frames without needing a previous delta.
    if (o.raid && (o.type === '兽' || o.type === '棘兽') && !o.cast && !o.action && !o.barrage) {
      return [
        id,
        o.type === '兽' ? 0 : 1,
        Math.round(o.x * 10),
        Math.round(o.y * 10),
        o.hp,
        o.max,
        Math.round(o.home.x * 10),
        Math.round(o.home.y * 10),
        Math.max(0, o.cd),
        Math.max(0, o.flash),
        o.facing,
        o.chillUntil,
        o.stunUntil,
        o.rootUntil,
        o.frogUntil,
        !!o.valley,
        !!o.packAttack,
        o.attackScale,
      ]
    }
    return { ...o, id }
  }
  return (paused = false) => {
    const s = game.raw()
    const messages = s.party.map((actor) => {
      let { notice, noticeEn, ttl } = s
      if (actor.seat !== 1)
        game.asGuest(actor.seat, () => {
          const local = game.read()
          if (local.ttl > 0) ({ notice, noticeEn, ttl } = local)
        })
      const input = game.controls(actor.seat)
      const ack = input && received.get(input)
      return {
        notice,
        noticeEn,
        ttl,
        ack: ack && ack.stamp + (s.time - ack.time) * 1000,
        harvest: input?.harvest ? s.nodes.indexOf(input.harvest) : -1,
      }
    })
    return JSON.stringify(
      {
        ...s,
        paused: paused || undefined,
        visit: undefined,
        p: undefined,
        bag: undefined,
        keys: undefined,
        placing: null,
        driver: s.driver?.seat,
        party: s.party.map((o) => ({
          ...o,
          targeting: null,
          work: o.work && { ...o.work, node: s.nodes.indexOf(o.work.target), target: undefined },
        })),
        nodes: s.nodes.map((o) => o.hp).join(''),
        looted: [...s.looted],
        messages,
        mobs: s.mobs.map(mob),
        fallen: s.fallen.map((f) => ({ ...f, mob: mob(f.mob) })),
      },
      (key, v) => {
        if (key === 'route' || key === 'path' || key === 'searchAt' || key === 'followUntil')
          return undefined
        if ((key === 'ally' || key === 'target') && v)
          return { x: v.x, y: v.y, type: v.type, hp: v.hp, cast: !!v.cast }
        return typeof v === 'number' ? Math.round(v * 1000) / 1000 : v
      },
    )
  }
}

// Walk parsed data directly instead of invoking a JSON reviver per coordinate.
function checkFrame(value: unknown, depth = 0) {
  if (depth > 32) throw Error('Frame too deep')
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) {
      for (const child of value) checkFrame(child, depth + 1)
    } else
      for (const key in value) {
        if (key === '__proto__' || key === 'prototype' || key === 'constructor')
          throw Error('Invalid key')
        checkFrame((value as Record<string, unknown>)[key], depth + 1)
      }
  } else if (
    (typeof value === 'string' && /[<>&]/.test(value)) ||
    (typeof value === 'number' && !Number.isFinite(value))
  )
    throw Error('Invalid data')
}
function expandRaider(row: (number | boolean | null)[]) {
  if (
    row.length !== 18 ||
    !row.every((v, i) =>
      i === 15 || i === 16 ? typeof v === 'boolean' : typeof v === 'number' || (i >= 10 && v === null),
    )
  )
    throw Error('Invalid raider')
  const [id, type, x, y, hp, max, hx, hy, cd, flash, facing, chill, stun, root, frog, , , scale] =
    row as number[]
  return {
    id,
    type: type ? '棘兽' : '兽',
    raid: true,
    x: x / 10,
    y: y / 10,
    hp,
    max,
    home: pos(hx / 10, hy / 10),
    cd,
    flash,
    facing: facing ?? undefined,
    chillUntil: chill ?? undefined,
    stunUntil: stun ?? undefined,
    rootUntil: root ?? undefined,
    frogUntil: frog ?? undefined,
    valley: !!row[15],
    packAttack: !!row[16],
    attackScale: scale ?? undefined,
  } satisfies Mob & { id: number }
}
export function decoder(nodes: Resource[], id: number) {
  let cache = new Map<number, Mob>()
  return (text: string): Snapshot & { harvest: number; ack?: number } => {
    const s = JSON.parse(text)
    checkFrame(s)
    if (
      s.nodes.length !== nodes.length ||
      !Array.isArray(s.drops) ||
      !Array.isArray(s.respawns) ||
      !Array.isArray(s.party) ||
      !s.party.length ||
      s.party.length > (s.capacity ?? 4) ||
      ![4, 6, 8].includes(s.capacity ?? 4)
    )
      throw Error('Map mismatch')
    const next = new Map<number, Mob>()
    function restore(row: (Mob & { id: number }) | (number | boolean | null)[]) {
      const m = Array.isArray(row) ? expandRaider(row) : row
      const live = cache.get(m.id) ?? m
      if (live !== m) {
        for (const k of Object.keys(live)) if (!Object.hasOwn(m, k)) Reflect.deleteProperty(live, k)
        Object.assign(live, m)
      }
      next.set(m.id, live)
      return live
    }
    s.mobs = s.mobs.map(restore)
    for (const f of s.fallen) f.mob = restore(f.mob)
    cache = next
    nodes.forEach((n, i) => (n.hp = Number(s.nodes[i])))
    for (const [i, actor] of s.party.entries()) {
      if (
        !Array.isArray(actor.bag) ||
        actor.bag.length !== 5 ||
        !actor.bag.every(Number.isSafeInteger) ||
        !roster.includes(actor.hero) ||
        !Array.isArray(actor.relics) ||
        !Array.isArray(actor.arsenal) ||
        !['blade', 'spear', 'axe'].includes(actor.meleeWeapon) ||
        !['shot', 'triple'].includes(actor.rangedWeapon) ||
        !Number.isInteger(actor.seat) ||
        actor.seat < 1 ||
        actor.seat > (s.capacity ?? 4) + 1
      )
        throw Error('Bad player')
      actor.nickname = cleanName(actor.nickname) || undefined
      if (actor.work) actor.work.target = nodes[actor.work.node]
      if (actor.seat === id) {
        s.p = actor
        s.bag = actor.bag
        const { notice, noticeEn, ttl, harvest, ack } = s.messages[i]
        Object.assign(s, { notice, noticeEn, ttl, harvest, ack })
      }
      if (actor.seat === s.driver) s.driver = actor
    }
    if (!s.p) throw Error('Missing player')
    s.driver ??= null
    s.riding = s.p === s.driver
    s.nodes = nodes
    s.looted = new Set<string>(s.looted)
    s.nextRaid ??= Infinity
    return s
  }
}

// Guests aim locally. Only a host snapshot can change the world or finish a purchase.
export function guestController(local: Game, id: number, send: (cmd: Command) => void) {
  const decode = decoder(local.ecs.nodes, id)
  const motion = guestMotion(local)
  const { input } = local
  let roster: Snapshot['party'] = []
  let state: Snapshot
  function receive(text: string) {
    const raw = decode(text)
    roster = raw.party
    raw.visit = raw.p.visit
    const frame = scene(raw)
    if (
      state &&
      (!!frame.visit !== !!state.visit || !!state.visit?.species !== !!frame.visit?.species)
    ) {
      input.keys = {}
      input.stick = input.harvest = undefined
      input.held = false
    }
    if (
      state &&
      !!frame.visit?.den === !!state.visit?.den &&
      frame.p.hp > 0 &&
      state.p.hp > 0 &&
      frame.p.hero === state.p.hero &&
      !frame.riding
    )
      frame.p.targeting = state.p.targeting
    frame.keys = input.keys
    input.harvest = frame.nodes[raw.harvest]
    local.mirror(frame)
    if (frame.p.hp <= 0) local.cancel()
    motion.receive(frame, performance.now(), raw.ack)
    state = frame
  }
  function read() {
    return { ...state, keys: input.keys, placing: local.read().placing }
  }
  function cast(slot: number, at?: Point) {
    const p = state.p
    if (state.riding || p.mana < manaCosts[slot] || p.cooldowns[slot] > 0) return false
    const cancel = p.targeting === slot
    local.cancel()
    input.held = false
    if (!at && skills[heroes[p.hero].skills[slot]].range) p.targeting = cancel ? null : slot
    else send(['skill', slot, at])
    return true
  }
  function place(at: Point) {
    const preview = local.preview(at)
    if (!preview) return
    send(['build', preview.type, coords(at)])
    if (preview.valid) local.cancel()
  }
  const controls: Partial<Game> = {
    read,
    cast,
    place,
    wallLine(a, b) {
      send(['row', coords(a), coords(b)])
      local.cancel()
    },
    update: () => {},
    cancel: () => {
      local.cancel()
      send(['stop'])
    },
    click(at) {
      if (state.p.targeting !== null) cast(state.p.targeting, at)
      else if (read().placing) place(at)
      else {
        input.held = true
        input.aim = coords(at)
        send(['attack', coords(at)])
      }
    },
    press(k) {
      const slot = skillKeys.indexOf(k)
      if (slot >= 0) cast(slot)
      else if (k === '1' || k === '2') local.press(k)
      else if (['r', 'q', 'f', 'g', ' ', 'e'].includes(k)) {
        state.p.targeting = null
        if (k !== 'e') send(['key', k])
      }
    },
    upgrade(site, index) {
      send(['upgrade', site, index])
      return true
    },
    equip(id) {
      if (state.riding) return false
      send(['equip', id])
      return true
    },
    rename(value) {
      send(['rename', cleanName(value)])
    },
    chooseHero(hero) {
      if (!local.canChooseHero()) return false
      send(['hero', hero])
      return true
    },
    collect(target) {
      state.p.targeting = null
      send(['collect', target ? state.nodes.indexOf(target) : -1])
    },
    recipes: () =>
      local.recipes().map((item) => ({
        ...item,
        buy() {
          send(['buy', item.name, item.cost])
          return false
        },
      })),
    enterGate(id) {
      send(['enter', id])
      return true
    },
    gateAction(action, t) {
      send(['visit', action, t])
    },
    finishGate: (id, log) => {
      send(['gate', id, log])
      return true
    },
    summon: (i) => send(['pet', i]),
  }
  return { receive, controls, roster: () => roster, present: motion.present }
}
