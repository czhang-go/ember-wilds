import { skillStick } from './skillStick'
import { en, tr } from './i18n'
import { atGarage, melee } from './mechs'
import { bossType } from './bosses'
import { weaponName } from './weapons'
import { costs, type Game, type Snapshot } from './simulation'
import type { Point, Preview } from './ecs'
import { clamp, dist, alive, nearest, pos } from './math'
import { canvas, pick, skillPoint, overWorkshop, pointer, project } from './render'
import './mobile.css'

const icons = {
  gear: 'M8 3 3 5 2 11 6 12 6 21H18V12L22 11 21 5 16 3Q12 11 8 3Z M9 13 12 16 15 13',
  change: 'M4 9a8 8 0 0 1 15-1l2 4m0-6v6h-6M20 15A8 8 0 0 1 5 16l-2-4m0 6v-6h6',
  jet: 'M12 2l3 8 7 5v2l-8-2v4l2 3-4-1-4 1 2-3v-4l-8 2v-2l7-5z',
  magic: 'M2 21 14 9m-3-3 2-4 2 4 5 1-4 3 1 5-4-3-4 3 1-5-4-3z',
  map: 'M2 5l7-3 7 3 6-3v17l-6 3-7-3-7 3zM9 2v17M16 5v17',
  team: 'M2 5h20M2 12h20M2 19h20',
  pause: 'M8 5v14M16 5v14',
  spear: 'M3 21 15 9 M10 7 17 14 M13 7 22 2 17 11Z',
  axe: 'M4 21 18 4 M12 5Q12 10 21 12L17 18Q7 16 5 6Z',
  sword: 'M5 20l5-5M4 12l8 8M8 13L18 3l4-1-1 5-10 10',
  bow: 'M3 4q17-2 17 17L3 4m1 15L21 2m-6 1 6-1-1 6',
  gun: 'M3 16l4 4L21 6l-4-4zM13 6l5 5M3 21l2-3',
  pick: 'M4 21L16 5M7 3Q20 2 22 16Q16 7 7 3Z',
  tower: 'M2 8l10-6 10 6H2M6 9v6h12V9M4 15h16M8 15l-2 7m10-7 2 7M12 9v3',
  wall: 'M3 21V7l3-4 3 4v14M9 7l3-4 3 4v14M15 7l3-4 3 4v14M2 11h20M2 17h20',
  meat: 'M6 15l-3 3a2 2 0 0 0 3 3l3-3m-2-4q-1-8 9-11c7-1 8 10 1 13q-6 3-10-2ZM14 8l3 1',
  hammer: 'M4 21l9-11M6 6l5-4 10 9-4 5z',
  vehicle: 'M3 14h18v6H3zM6 14V7h10v7M16 10l6-3M7 17h1m4 0h1m4 0h1',
  check: 'M3 12l6 6L21 5',
  cancel: 'M5 5l14 14M5 19L19 5',
}
type Icon = keyof typeof icons
function symbol(key: Icon) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[key] + '"/></svg>'
}
function button(id: string, name: string, icon: Icon, cls = '') {
  return (
    '<button class="' +
    cls +
    '" data-action="' +
    id +
    '" aria-label="' +
    name +
    '">' +
    symbol(icon) +
    '<b>' +
    name +
    '</b></button>'
  )
}
export function touchControls(
  game: Game,
  act: (key: string) => void,
  inspectTower: () => boolean,
  start: () => void,
) {
  const root = document.getElementById('controls')!
  const aim = skillStick(root, game, start)
  root.hidden = false
  root.innerHTML = `
 <div class="head">${button('m', '地图', 'map')}${button('h', '暂停', 'pause')}</div>
 <div id="stick" aria-label="移动摇杆">${[0, 90, 180, 270].map((r) => '<span style="--r:' + r + 'deg"></span>').join('')}<i></i></div>
 <div class="belt">${button('1', '箭塔', 'tower')}${button('2', '木墙', 'wall')}${button('q', '吃肉', 'meat')}${button('b', '工坊', 'hammer')}${button('i', '装备', 'gear')}</div>
 <div class="actions">${button('attack', '挥剑', 'sword', 'attack')}<div class="utility">${button('gather', '采集', 'pick', 'secondary')}${button('r', '换弩', 'bow', 'switch')}${button('f', '驾驶', 'vehicle', 'board')}</div></div>
 <div class="placing" hidden>${button('cancel', '取消', 'cancel')}${button('place', '建造', 'check', 'confirm')}</div>`
  const find = (s: string) => root.querySelector<HTMLElement>(s)!
  const fixedLabels = Array.from(root.querySelectorAll('button')).map((button) => ({
    button,
    label: button.getAttribute('aria-label')!,
  }))
  let wasEnglish: boolean | undefined
  const stick = find('#stick'),
    knob = find('#stick i'),
    attack = find('.attack'),
    actions = find('.actions'),
    utility = find('.utility')
  const { input } = game
  let joystick: number | undefined, trigger: number | undefined
  let wallStart: Point | undefined
  let anchor: Point | undefined
  const fingers = new Set<number>()
  let multiTouch = false
  const capture = (el: HTMLElement, e: PointerEvent) => {
    e.preventDefault()
    // Window listeners also track the pointer when a browser drops capture.
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* An interrupted touch can vanish before capture. */
    }
  }
  let moveTouch: number | undefined
  // Safari may cancel a captured pointer while the original finger is still down.
  stick.addEventListener(
    'touchstart',
    (e) => {
      if (moveTouch === undefined) moveTouch = e.changedTouches[0]?.identifier
    },
    { passive: true },
  )
  window.addEventListener(
    'touchmove',
    (e) => {
      if (moveTouch === undefined) return
      for (const t of Array.from(e.changedTouches)) if (t.identifier === moveTouch) steer(t)
    },
    { passive: true },
  )
  function steer(e: PointerEvent | Touch) {
    const box = stick.getBoundingClientRect()
    const unit = stick.offsetWidth / box.width
    const dx = (e.clientX - box.left - box.width / 2) * unit,
      dy = (e.clientY - box.top - box.height / 2) * unit
    const d = Math.hypot(dx, dy),
      r = stick.offsetWidth * 0.33
    const k = clamp((d - 5) / (r - 5), 0, 1) / (d || 1)
    input.stick = pos(dx * k, dy * k)
    knob.style.transform = 'translate(' + dx * k * r + 'px,' + dy * k * r + 'px)'
  }
  function stopMoving() {
    input.stick = undefined
    joystick = moveTouch = undefined
    knob.style.transform = ''
  }
  function stopAttack() {
    trigger = undefined
    input.keys[' '] = false
    attack.classList.remove('pressed')
  }
  function reset() {
    aim.reset()
    stopMoving()
    stopAttack()
    fingers.clear()
    multiTouch = false
    input.harvest = undefined
    wallStart = anchor = undefined
  }
  stick.onpointerdown = (e) => {
    // A fresh press can take over after an OS gesture swallowed the previous release.
    if (joystick !== undefined && stick.hasPointerCapture(joystick)) return
    capture(stick, e)
    joystick = e.pointerId
    start()
    steer(e)
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== joystick) return
      if (e.pointerType === 'mouse' && !e.buttons) stopMoving()
      else if (moveTouch === undefined) steer(e)
    },
    true,
  )
  attack.onpointerdown = (e) => {
    capture(attack, e)
    trigger = e.pointerId
    attack.classList.add('pressed')
    input.keys[' '] = true
    act(' ')
  }
  function endControl(e: PointerEvent) {
    // Capture may move from a child icon to the button on the first drag.
    if (e.type === 'lostpointercapture' && e.pointerType === 'touch') return
    if (e.pointerId === joystick && (e.type !== 'pointercancel' || moveTouch === undefined)) stopMoving()
    if (e.pointerId === trigger) stopAttack()
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    window.addEventListener(event, endControl, true)
  // Safari can end a gesture without the final pointer event. Never clear one
  // thumb just because the other thumb lifted.
  const endGesture = (e: TouchEvent) => {
    if (moveTouch !== undefined && !Array.from(e.touches).some((t) => t.identifier === moveTouch))
      stopMoving()
    if (!e.touches.length) {
      aim.reset()
      stopMoving()
      stopAttack()
      fingers.clear()
      multiTouch = false
    }
  }
  for (const event of ['touchend', 'touchcancel'] as const)
    window.addEventListener(event, endGesture, { passive: true })
  // Secondary touches may not dispatch a compatibility click while the stick is held.
  root.addEventListener('pointerup', (e) => {
    if (!e.isPrimary && e.pointerType === 'touch') {
      const button = (e.target as Element).closest('button')
      if (
        button &&
        !button.closest('#hero-skills') &&
        button !== attack &&
        button.contains(document.elementFromPoint(e.clientX, e.clientY))
      )
        button.click()
    }
  })
  root.addEventListener('click', (e) => {
    const key = (e.target as Element).closest('button')?.dataset.action
    if (!key || key === 'attack') return
    start()
    if (key === 'gather') game.collect()
    else if (key === 'cancel') {
      wallStart = anchor = undefined
      game.cancel()
    } else if (key === 'place') {
      if (!anchor) return
      const type = game.read().placing
      if (wallStart && game.read().placing === '墙') game.wallLine(wallStart, anchor)
      else game.place(anchor)
      if (!game.read().placing) {
        wallStart = anchor = undefined
        if (type === '墙' && game.affordable(costs.墙)) game.plan(type)
      }
    } else {
      if (key === '1' || key === '2') {
        wallStart = anchor = undefined
        stopAttack()
      }
      act(key)
    }
  })
  function tap(e: PointerEvent) {
    if (!alive(game.read().p)) return
    const { p, mobs, nodes, riding } = game.read()
    const point = pointer(e)
    // Prefer the visible body over the ground behind a tall model.
    const enemy = nearest(
      point,
      mobs.filter(alive).map((o) => ({
        ...project(o, p, bossType(o.type) ? 78 : o.type === '苔灯蛾' || o.type === '岩炉巨像' ? 46 : 23),
        o,
      })),
      20,
    )
    if (p.targeting !== null) {
      game.click(skillPoint(game.read()))
      return
    }
    if (point.x < 132 && point.y < 57) {
      act('v')
      return
    }
    if (inspectTower()) return
    if (!enemy && overWorkshop()) {
      act('b')
      return
    }
    if (!enemy && !riding) {
      const target = nearest(
        point,
        nodes
          .filter((o) => alive(o) && dist(p, o) <= 245)
          .flatMap((o) =>
            [0, o.type === '木' ? 55 * o.size : 18].map((lift) => ({ ...project(o, p, lift), o })),
          ),
        23,
      )
      if (target) {
        game.collect(target.o)
        return
      }
    }
    game.click(enemy?.o ?? pick(p, point))
    input.held = false
  }
  // Ignore multi-finger map gestures without turning the last release into an attack.
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    capture(canvas, e)
    fingers.add(e.pointerId)
    if (game.read().placing === '墙') wallStart = anchor = pick(game.read().p, pointer(e))
    if (game.read().p.targeting !== null) pointer(e)
    if (fingers.size > 1) multiTouch = true
  }
  canvas.onpointermove = (e) => {
    if (fingers.has(e.pointerId) && !multiTouch && game.read().p.targeting !== null) pointer(e)
    if (fingers.has(e.pointerId) && !multiTouch && game.read().placing)
      anchor = pick(game.read().p, pointer(e))
  }
  function release(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return
    if (e.type === 'pointerup' && !multiTouch) {
      start()
      if (game.read().placing) anchor = pick(game.read().p, pointer(e))
      else tap(e)
    }
    if (!fingers.size) multiTouch = false
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
  function preview(s: Snapshot) {
    if (!s.placing) {
      wallStart = anchor = undefined
      return null
    }
    anchor ??= pos(s.p.x + 100, s.p.y - 38)
    return wallStart && s.placing === '墙' ? game.wallPreview(wallStart, anchor) : game.preview(anchor)
  }
  function setAction(selector: string, name: string, icon: Icon) {
    name = tr(name)
    const button = find(selector)
    if (button.getAttribute('aria-label') !== name) {
      button.setAttribute('aria-label', name)
      button.innerHTML = symbol(icon) + '<b>' + name + '</b>'
    }
  }
  function sync(s: Snapshot, plan: Preview | null) {
    if (wasEnglish !== en) {
      wasEnglish = en
      stick.setAttribute('aria-label', tr('移动摇杆'))
      for (const { button, label } of fixedLabels) {
        button.setAttribute('aria-label', tr(label))
        button.querySelector('b')!.textContent = tr(label)
      }
    }
    const { p, tank, riding, placing } = s
    setAction(
      '[data-action=h]',
      s.party.length > 1 ? (en ? 'Menu' : '菜单') : '暂停',
      s.party.length > 1 ? 'team' : 'pause',
    )
    stick.hidden = !alive(p)
    actions.hidden = utility.hidden = !!placing || !alive(p)
    // On foot, leave the three easy-to-reach slots around Attack for spells.
    const parent = riding ? actions : root
    if (utility.parentElement !== parent) parent.append(utility)
    find('.placing').hidden = !placing
    find('.belt').hidden = !!placing || !alive(p)
    ;(find('.confirm') as HTMLButtonElement).disabled = !plan?.valid
    find('.board').hidden = !tank || (!riding && dist(p, tank) > 95)
    setAction('[data-action=b]', tank && atGarage(p) ? '机械库' : '工坊', 'hammer')
    find('.switch').hidden = riding && !tank?.mode
    find('.secondary').hidden = riding && tank?.mode !== 4
    find('.secondary').dataset.action = riding ? 'g' : 'gather'
    if (riding) {
      setAction('.switch', '变形', 'change')
      setAction('.secondary', tank?.flying ? '降落' : '起飞', 'jet')
      const slash = tank && melee(tank)
      setAction('.attack', slash ? '横扫' : '开火', slash ? 'sword' : 'gun')
      setAction('.board', '下车', 'vehicle')
    } else {
      setAction('.board', '驾驶', 'vehicle')
      const blade = p.meleeWeapon === 'blade' ? 'sword' : p.meleeWeapon
      const shot =
        p.rangedWeapon === 'triple' ? 'bow' : p.hero === 'mage' || p.hero === 'link' ? 'magic' : 'bow'
      setAction(
        '.attack',
        !p.bow && blade === 'sword' ? '挥剑' : weaponName(p, p.bow ? p.rangedWeapon : p.meleeWeapon),
        p.bow ? shot : blade,
      )
      setAction(
        '.switch',
        p.bow
          ? blade === 'spear'
            ? '换枪'
            : blade === 'axe'
              ? '换斧'
              : '换剑'
          : p.rangedWeapon === 'triple'
            ? '换弩'
            : p.hero === 'mage' || p.hero === 'link'
              ? '换杖'
              : p.hero === 'sage'
                ? '换弓'
                : '换弩',
        p.bow ? blade : shot,
      )
      let nearby: (typeof s.nodes)[number] | undefined,
        best = 245 * 245
      for (const node of s.nodes) {
        if (!alive(node)) continue
        const d = (node.x - p.x) ** 2 + (node.y - p.y) ** 2
        if (d < best) {
          best = d
          nearby = node
        }
      }
      setAction(
        '.secondary',
        input.harvest
          ? '停止'
          : !nearby
            ? '采集'
            : nearby.type === '木'
              ? '伐木'
              : nearby.crystal
                ? '星晶'
                : '采矿',
        input.harvest ? 'cancel' : 'pick',
      )
    }
  }
  window.addEventListener('pagehide', reset)
  window.addEventListener('pageshow', reset)
  document.addEventListener('fullscreenchange', reset)
  // Address bars can generate many resize events during a drag.
  const orientation = matchMedia('(orientation: portrait)')
  orientation.addEventListener('change', reset)
  root.oncontextmenu = (e) => e.preventDefault()
  return { reset, preview, sync, aim: aim.preview }
}
