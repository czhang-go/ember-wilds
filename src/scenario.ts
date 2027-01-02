import { forge, forged } from './weapons'
import { bosses, bossTypes } from './bosses'
import { growth } from './combat'
import { forms, type Game } from './simulation'
import { dist, randomStream, tau } from './math'

// Shared by the browser and the headless benchmark. Each run gets an isolated world.
export function loadScenario(game: Game, count: number) {
  const { mobs, base, p, bag } = game.read()
  for (const m of [...mobs]) game.ecs.world.remove(m)
  p.hp = p.max = base.hp = base.max = 100000
  bag[0] = bag[1] = bag[2] = 500
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      r = i === 7 ? 82 : 112
    game.plan('塔')
    game.place({ x: Math.cos(a) * r, y: Math.sin(a) * r })
  }
  const random = randomStream(47)
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count,
      r = 195 + random() * 420
    game.enemy(Math.cos(a) * r, Math.sin(a) * r, i % 5 === 0 ? '棘兽' : '兽', true)
  }
}

// Exploration trials start beside each landmark with the same controls as a normal flight mech.
export const tours = new Map([
  ['snow', { x: 268, y: -2190 }],
  ['dune', { x: -2930, y: -446 }],
  ['bloom', { x: 3060, y: -532 }],
  ['bay', { x: 1580, y: 2540 }],
])

// A fresh, opt-in test drive. Use the real recipes and leave the starting inventory intact.
export function loadTrial(game: Game, key: string | null) {
  const { p, nodes, mobs, bag, helpers } = game.read()
  if (key === 'den') {
    const gate = game.read().gates[0]
    Object.assign(p, { x: gate.x, y: gate.y })
    return game.enterGate(0)
  }
  if (key && ['den', 'glow', 'gems', 'well'].includes(key)) {
    const gate = game.read().gates[['den', 'glow', 'gems', 'well'].indexOf(key)]
    const { x, y } = Object.assign(gate, { x: 142, y: 92 })
    Object.assign(p, { x: x + 65, y })
    return true
  }
  if (key === 'lure') {
    for (const m of [...mobs]) game.ecs.world.remove(m)
    Object.assign(p, { x: 286, y: -1670 })
    for (const n of [...nodes]) if (dist(n, p) < 520) game.ecs.world.remove(n)
    game.enemy(p.x + 325, p.y, '牛头人')
    for (const dy of [-45, 0, 45]) game.enemy(p.x - 125, p.y + dy, '兽', true)
    game.report('向右引狼，靠近牛头人后侧闪', 'Run right. Dodge as the wolves reach the bull.')
    return true
  }
  if (key === 'valley') {
    Object.assign(p, { x: 2200, y: 0 })
    bag.fill(180)
    for (const x of [2140, 2200]) {
      game.plan('塔')
      game.place({ x, y: 205 })
    }
    p.x = 2070
    for (let i = 0; i < 8; i++) game.enemy(2380 + i * 90, 20 * ((i % 3) - 1), '兽', true)
    return true
  }
  const boss = bossTypes.find((name) => bosses[name].trial === key)
  if (key === 'skills' || boss) {
    game.chooseHero('mage')
    p.lv = 6
    p.max += (p.lv - 1) * growth.hp
    p.hp = p.max
    if (boss) {
      Object.assign(p, { x: 286, y: -1670 })
      for (const m of [...mobs]) game.ecs.world.remove(m)
      for (const n of [...nodes]) if (dist(n, p) < 394) game.ecs.world.remove(n)
      const foe = game.enemy(p.x - 54, p.y - 157, boss)
      foe.recovery = 0
      game.update(1 / 120)
      return true
    }
    // Remain in hero-switching range while keeping all three wolves below the phone HUD.
    Object.assign(p, { x: -20, y: -138 })
    for (const offset of [-155, 0, 155]) game.enemy(p.x + offset, p.y - 305)
    return true
  }
  const buy = (name: string) => {
    const entry = game.recipes().find((item) => item.name === name)!
    entry.cost.forEach((n, i) => (bag[i] += n))
    if (!entry.buy()) throw new Error('Trial recipe unavailable: ' + name)
  }
  if (key === 'gear') {
    for (const id of forged) buy(forge[id].name)
    game.equip('spear')
    for (const dx of [68, 104, 140]) game.enemy(p.x + dx, p.y)
    return true
  }
  const kingTrial = key === 'boss' || key === 'boss2' || key === 'boss3'
  if (key === 'beasts' || key === 'patrol' || kingTrial) {
    Object.assign(p, { x: -38, y: -498 })
    for (const m of [...mobs]) game.ecs.world.remove(m)
    for (const n of [...nodes]) if (dist(p, n) < 330) game.ecs.world.remove(n)
    if (kingTrial) {
      const king = game.enemy(p.x - 181, p.y - 102, '王', true)
      if (key !== 'boss') {
        king.crown = key === 'boss2' ? 2 : 3
        king.hp = king.max * (king.crown === 2 ? 0.65 : 0.3)
        p.lv = 10
        p.max += (p.lv - 1) * growth.hp
        p.hp = p.max
        p.gun = 4
      }
      king.recovery = 0
      game.update(1 / 60)
      return true
    }
    if (key === 'patrol') {
      buy('战斗机器人')
      buy('战斗机器人')
      helpers.forEach((b, i) => Object.assign(b, { x: p.x + (i ? -95 : 95), y: p.y }))
      game.enemy(p.x + 188, p.y + 219)
      game.enemy(p.x - 190, p.y - 211)
      game.enemy(p.x + 175, p.y - 122, '鹿')
      return true
    }
    game.enemy(p.x - 207, p.y - 69, '赤鬃犀')
    game.enemy(p.x, p.y - 140, '岩炉巨像')
    game.enemy(p.x + 196, p.y - 78, '霜网蛛')
    game.enemy(p.x - 164, p.y + 150, '潮钳蟹')
    game.enemy(p.x + 148, p.y + 118, '苔灯蛾')
    // Start with a wounded spider to demonstrate the interruptible heal.
    for (const m of mobs) {
      m.facing = Math.atan2(p.x - m.x, p.y - m.y)
      if (m.type === '霜网蛛') m.hp -= 22
    }
    return true
  }
  const tour = tours.get(key ?? '')
  const mode =
    key === 'climb'
      ? 1
      : tour
        ? 4
        : ['tank', 'artillery', 'assault', 'amphibious', 'flight'].indexOf(key ?? '')
  if (mode < 0) return false
  Object.assign(p, { x: 123, y: -114 })
  buy('制造坦克')
  if (mode === 4) for (const name of forms.slice(1, 4)) buy(name)
  if (mode) buy(forms[mode])
  game.press('f')
  if (key === 'climb') {
    Object.assign(p, { x: 1060, y: -32, angle: -Math.PI / 2 })
    Object.assign(game.read().tank!, { x: p.x, y: p.y, facing: Math.PI })
    return true
  }
  if (tour) {
    Object.assign(p, tour)
    Object.assign(game.read().tank!, tour)
  }
  if (mode === 4) return true
  const arena = mode === 3 ? { x: 136, y: 536 } : { x: 84, y: 35 }
  Object.assign(game.read().tank!, arena)
  Object.assign(p, arena)
  buy('采集机器人')
  buy('战斗机器人')
  for (const b of helpers) {
    b.x = p.x + (b.type === '采' ? 48 : -63)
    b.y = p.y + (b.type === '采' ? -85 : 72)
  }
  game.enemy(p.x - (mode === 2 ? 94 : 160), p.y - 89)
  game.enemy(p.x - 163, p.y - 33)
  return true
}
