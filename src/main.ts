import { storyText } from './story'
import { normalizeCode } from './roomCode'
import { voiceUI } from './voiceUI'
import { arenaPicker } from './arenaUI'
import { createArena, type ArenaSetup } from './simulation'
import { towers, towerName } from './towers'
import { weaponName, weaponHit, type Weapon } from './weapons'
import { gearPanel } from './gear'
import { bosses, bossTypes } from './bosses'
import { qualityButton } from './quality'
import { gameSound } from './sound'
import { screenButton } from './fullscreen'
import { dens, armorBonus, relics } from './hunts'
import { tr, en, switchLanguage } from './i18n'
import { applyName, nameField } from './nameField'
import { heroSelect, skillBar } from './heroUI'
import { heroes, skillKeys, type Hero } from './heroes'
import { materials, symbols, shortfall, unit } from './economy'
import { drawAtlas, targetAt, huntInfo } from './views/atlas'
import { sites } from './region'
import { attacks, drone, growth, vehiclePower, xpRequired } from './combat'
import { book, species } from './enemies'
import { mobile, desktopHost } from './device'
import { touchControls } from './touch'
import {
  canvas,
  atlas,
  pick,
  skillPoint,
  pointer,
  buttonAtPointer,
  overWorkshop,
  towerAt,
  zoomForTrial,
  prepareWorld,
  type LoadStep,
  draw,
} from './render'
import { denUI } from './denUI'
import { pullTime } from './den'
import { portalUI } from './portalUI'
import { gateNames } from './portals'
import { createGame, costs, forms, DAY_SECONDS } from './simulation'
import { atGarage, formName, shifting } from './mechs'
import { alive, dist } from './math'
import { monitor } from './performance'
import { loadScenario, loadTrial, tours } from './scenario'
import { createRoom } from './room'
import { lobby, partyLabel, showIncoming, showMetrics } from './lobby'
const local = createGame()
const game = { ...local }
const query = new URLSearchParams(location.search)
const load = Number(query.get('stress'))
const stress = [50, 200, 500].includes(load) ? load : 0
let active = !!stress || ['valley', 'story'].includes(query.get('trial') ?? ''),
  speed = 1,
  clock = 0
function setup() {
  applyName(game)
  if (stress) loadScenario(game, stress)
  else {
    const trial = query.get('trial')
    if (loadTrial(game, trial))
      zoomForTrial(
        bossTypes.some((b) => bosses[b].trial === trial)
          ? 1.96
          : trial === 'valley' || trial === 'lure' || trial === 'story'
            ? 1
            : trial === 'skills'
              ? 1.25
              : tours.has(trial ?? '')
                ? 1.48
                : 2.3,
      )
  }
}
setup()
const meter = monitor(stress)
const { input } = game
const dlg = document.querySelector('dialog')!
const el = (id: string) => document.getElementById(id)!
const touch = mobile
  ? touchControls(game, act, inspectTower, () => {
      active = true
    })
  : null
const syncSkills = skillBar(act)
let initial = !stress && !query.get('trial')
let invitation = location.hash.startsWith('#join=') ? location.hash.slice(6) : ''
let sharedCode = location.hash.startsWith('#room=') ? normalizeCode(location.hash.slice(6)) : ''
if (invitation || sharedCode) history.replaceState(null, '', location.pathname + location.search)
const room = createRoom(
  local,
  game,
  {
    connected(byCode) {
      if (room.dedicated) return
      if (room.guest) applyName(game)
      active = true
      speed = 1
      initial = false
      invitation = ''
      if (byCode && !room.guest) {
        // A later arrival must not interrupt the host's shop or an outstanding link.
        if (room.waiting || dlg.dataset.page !== 'lobby') return
        if (game.read().party.length > 2) {
          if (dlg.open) menu('lobby')
          return
        }
      }
      dlg.close()
    },
    listingStatus(retrying) {
      const zh = retrying
        ? '正在恢复房间码，已加入的队友可以继续玩。'
        : '房间码已恢复，朋友可以重新加入。'
      const english = retrying
        ? 'Reconnecting the code. Keep playing.'
        : 'Code back online. Friends can join.'
      local.report(zh, english)
      const state = document.getElementById('code-state')
      if (state) state.textContent = en ? english : zh
    },
    unlisted() {
      const zh = '房间码已离线，请重新创建。已连接的队友可以继续玩。'
      const english = 'Room code offline. Make a new code. Friends in the game can keep playing.'
      local.report(zh, english)
      if (dlg.open && dlg.dataset.page === 'lobby' && !room.waiting) {
        menu('lobby')
        el('msg').textContent = en ? english : zh
      }
    },
    lost(code) {
      tracked = -1
      initial = true
      active = false
      if (code) {
        menu('lobby')
        const input = document.querySelector<HTMLInputElement>('#room-input')
        if (input) {
          input.value = code
          el('join-code').textContent = en ? 'Rejoin' : '重新连接'
          el('msg').textContent = en
            ? 'Link lost. Rejoin or enter the new code.'
            : '连接中断，请重新连接或输入新房间码。'
          input.focus()
          return
        }
      }
      menu('heroes')
      el('msg').textContent = en ? 'The host left or the link was lost.' : '房主已离开或连接中断'
    },
    failed(sync) {
      if (dlg.dataset.page === 'lobby') {
        menu('lobby')
        if (sync) {
          el('msg').textContent = en
            ? 'Connected, but no game data. Ask the host to keep the game on screen.'
            : '连接已建立，但未收到游戏画面。请房主保持游戏在前台，再试一次。'
          return
        }
        el('msg').textContent = en
          ? 'Link expired or blocked. Try a new link on the same Wi-Fi.'
          : '邀请已过期或网络无法直连，请尝试同一 Wi-Fi 并重新邀请。'
      }
    },
    changed() {
      if (room.dedicated) return
      if (dlg.open && dlg.dataset.page === 'lobby' && !room.waiting) menu('lobby')
    },
  },
  desktopHost,
)
const syncVoice = voiceUI(room, game, dlg)
dlg.addEventListener('close', () => {
  if (!dlg.open) {
    room.cancel()
    if (dlg.dataset.page === 'portal' && game.read().visit) game.gateAction('leave')
  }
})
const showScreenButton = screenButton()
const sound = gameSound()
const makeQualityButton = qualityButton(mobile)
function settings(fullscreen = false) {
  const row = document.createElement('div')
  row.className = 'play-settings'
  if (fullscreen) showScreenButton(row)
  row.append(sound.button(), makeQualityButton(en))
  el('info').prepend(row)
}
const languageButton = el('language')
languageButton.onclick = () => {
  const selected = dlg.querySelector<HTMLElement>('[data-hero][aria-pressed=true]')?.dataset.hero as
    Hero | undefined
  switchLanguage()
  meter.clearText()
  paint()
  menu(dlg.dataset.page, selected)
  languageButton.blur()
}
let tracked = -1,
  lastMap = 0
function paintMap() {
  const map = el('atlas') as HTMLCanvasElement
  const state = game.read()
  drawAtlas(map.getContext('2d')!, atlas, state, mobile, tracked)
  el('story-info').textContent = storyText(state.story, state.time, en, true, state.p.seat)
  el('hunt-info').innerHTML = huntInfo(state, tracked)
  lastMap = performance.now()
}
let inspected = 0
function inspectTower() {
  const b = towerAt(game.read())
  if (!b?.siteId) return false
  inspected = b.siteId
  menu('tower')
  return true
}
const syncDen = denUI(game)
const practice: ArenaSetup = { hero: 'ranger', mode: 0, enemy: 'pack', level: 5 }
let returnTo: { initial: boolean; active: boolean; speed: number } | undefined
let openArena = query.has('arena')
const arenaTools = document.createElement('div')
arenaTools.id = 'arena-tools'
arenaTools.hidden = true
document.body.append(arenaTools)
function startRound() {
  if (room.connected || room.waiting || room.code) return
  returnTo ??= { initial, active, speed }
  active = true
  initial = false
  speed = 1
  touch?.reset()
  Object.assign(game, createArena(practice, input))
  applyName(game)
  document.body.classList.add('practicing')
  arenaTools.hidden = false
  arenaTools.replaceChildren()
  for (const [text, action] of [
    [en ? 'Reset' : '重练', startRound],
    [en ? 'Arena' : '擂台', () => menu('round')],
  ] as const) {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = () => {
      b.blur()
      action()
    }
    arenaTools.append(b)
  }
  dlg.close()
}
function leaveRound() {
  if (!returnTo) return
  touch?.reset()
  input.keys = {}
  input.held = false
  input.harvest = input.stick = undefined
  Object.assign(game, local)
  ;({ initial, active, speed } = returnTo)
  returnTo = undefined
  document.body.classList.remove('practicing')
  arenaTools.hidden = true
  if (initial) menu('heroes', practice.hero)
  else dlg.close()
}
function practiceEntry(selected: Hero) {
  const b = document.createElement('button')
  b.id = 'practice'
  b.textContent = en ? 'Arena · Practice' : '擂台模式 · 自由练习'
  b.onclick = () => {
    practice.hero =
      (dlg.querySelector<HTMLElement>('[data-hero][aria-pressed=true]')?.dataset.hero as Hero) ||
      selected
    menu('arena')
  }
  return b
}
let miniOpen = false
const enter = document.createElement('button')
enter.id = 'enter-gate'
enter.hidden = true
document.body.append(enter)
function nearGate(s: ReturnType<typeof game.read>) {
  return s.visit || s.riding || s.over || s.p.hp <= 0 || s.placing || s.p.targeting !== null
    ? -1
    : s.gates.findIndex((o) => dist(o, s.p) <= 115)
}
enter.onclick = () => {
  const id = nearGate(game.read())
  if (dlg.open || id < 0) return
  active = true
  touch?.reset()
  input.keys = {}
  input.held = false
  game.enterGate(id)
}
function menu(page = 'craft', selected?: Hero) {
  if (room.dedicated && page !== 'lobby') return
  if (returnTo && page !== 'arena') page = 'round'
  if (game.read().visit && !game.read().over && page !== 'portal') return
  touch?.reset()
  const { p, base, over, kills, round, tank } = game.read()
  const { day, affordable, plan } = game
  const bag = game.read().bag
  const inventory = materials.map((name, i) => `<span>${tr(name)} <b>${bag[i]}</b></span>`).join('')
  function costLine(cost: number[]) {
    const parts = cost
      .map((n, i) =>
        n
          ? `<span class="${n > bag[i] ? 'missing' : ''}">${n} ${en ? unit(i, n) : symbols[i]}</span>`
          : '',
      )
      .filter(Boolean)
    const missing = shortfall(cost, bag, en)
    return `<span class="price" title="${missing ? (en ? 'Need ' : '还缺 ') + missing : tr('材料齐全')}">${parts.join(' · ')}</span>`
  }
  input.keys = {}
  input.held = false
  game.cancel()
  const opening = !dlg.open
  if (opening) dlg.showModal()
  if (opening || dlg.dataset.page !== page) dlg.scrollTop = 0
  dlg.dataset.page = page
  let box = el('items')
  box.replaceChildren()
  el('msg').textContent = ''
  el('close').textContent = tr('关闭 ×')
  languageButton.hidden = over || !['heroes', 'help'].includes(page)
  languageButton.textContent = en ? '中文' : 'English'
  languageButton.lang = en ? 'zh-CN' : 'en'
  el('close').hidden = over
  let title = (t: string, i: string) => {
    dlg.querySelector('h2')!.textContent = tr(t)
    el('info').innerHTML = i
  }
  function btn(name: string, desc: string, fn: () => void, disabled = false) {
    let b = document.createElement('button')
    b.innerHTML = tr(name) + '<small>' + tr(desc) + '</small>'
    b.disabled = disabled
    b.onclick = fn
    box.append(b)
    return b
  }
  if (page === 'arena') {
    el('close').hidden = true
    title(en ? 'Practice arena' : '擂台模式', '')
    arenaPicker(el('info'), practice)
    btn(en ? 'Start fight' : '开始练习', '', startRound)
    btn(en ? 'Back' : '返回', '', () =>
      menu(returnTo ? 'round' : initial ? 'heroes' : 'help', practice.hero),
    )
    return
  }
  if (page === 'round') {
    const { arena, time } = game.read()
    if (!arena) return
    el('close').hidden = true
    title(
      arena.result === 'won'
        ? en
          ? 'You win!'
          : '挑战成功'
        : arena.result
          ? en
            ? 'Try again'
            : '本轮结束'
          : en
            ? 'Arena paused'
            : '擂台暂停',
      tr(heroes[p.hero].name) +
        ' · Lv.' +
        p.lv +
        '　' +
        time.toFixed(1) +
        ' s　' +
        (en ? 'Damage ' : '累计伤害 ') +
        arena.damage,
    )
    settings()
    if (!arena.result) btn(en ? 'Keep going' : '继续练习', '', () => dlg.close())
    btn(en ? 'Retry' : '再练一次', '', startRound)
    btn(en ? 'Change gear' : '重新选装', '', () => menu('arena'))
    btn(en ? 'Leave arena' : '退出擂台', '', leaveRound)
    return
  }
  if (page === 'portal' && !over) {
    const state = game.read(),
      id = state.visit?.id ?? -1
    if (id < 0) {
      dlg.close()
      return
    }
    title(gateNames[id], '')
    portalUI(el('info'), id, state.gates[id].seed, room.connected, (log) => {
      game.finishGate(id, log)
      dlg.close()
    })
    return
  }
  if (page === 'tower' && !over) {
    const site = game.read().builds.find((b) => b.siteId === inspected)
    if (!site?.defense) {
      dlg.close()
      return
    }
    const stats = (damage: number, interval: number, range: number) =>
      damage + (en ? ' damage / ' : ' 伤害 / ') + interval + 's · ' + range / 10 + 'm'
    const w = site.defense
    title(
      site.tower === undefined ? '升级箭塔' : towerName(site.tower, en),
      '<small>' +
        stats(w.damage, w.interval, w.range) +
        '</small><div class="inventory">' +
        inventory +
        '</div>',
    )
    if (site.tower === undefined)
      towers.forEach((spec, i) =>
        btn(
          towerName(i, en),
          costLine(spec.cost) +
            '<br>' +
            (en ? spec.help : spec.tip) +
            ' · ' +
            stats(spec.damage, spec.interval, w.range + spec.extra),
          () => {
            game.upgrade(inspected, i)
            dlg.close()
          },
          !affordable(spec.cost),
        ),
      )
    return
  }
  if (page === 'gear' && !over) {
    title('装备', gearPanel(p, game.read().riding))
    if (!p.pets.length)
      el('info').insertAdjacentHTML(
        'beforeend',
        en ? 'Look for a hidden star den in the gates.' : '伙伴 · 探索神秘传送门寻找星兽巢',
      )
    p.pets.forEach(({ type, level }, i) => {
      const out = p.activePet === i
      btn(
        tr(type) + ' Lv.' + level + ' · ' + (out ? (en ? 'Rest' : '收回') : en ? 'Call' : '放出'),
        type === '焰尾狐'
          ? en
            ? 'Fire burst'
            : '火焰溅射'
          : type === '青羽灵'
            ? en
              ? 'Heal you'
              : '治疗主人'
            : en
              ? 'Stun'
              : '短暂眩晕',
        () => {
          game.summon(i)
          dlg.close()
        },
      )
    })
    for (const b of dlg.querySelectorAll<HTMLButtonElement>('[data-weapon]')) {
      b.onclick = () => {
        if (game.equip(b.dataset.weapon as Weapon)) dlg.close()
      }
    }
    return
  }
  if (page === 'lobby' && (!over || room.dedicated)) {
    el('close').hidden = true
    if (initial) applyName(game)
    lobby(
      room,
      game,
      initial,
      selected ?? p.hero,
      invitation,
      () => {
        initial = false
        active = true
        speed = 1
        menu('lobby')
      },
      () => {
        room.cancel()
        invitation = ''
        if (initial) menu('heroes', selected)
        else dlg.close()
      },
      () => {
        if (room.dedicated) {
          room.close()
          location.reload()
          return
        }
        const guest = room.guest
        room.close()
        if (guest) {
          tracked = -1
          initial = true
          active = false
          menu('heroes')
        } else dlg.close()
      },
    )
    if (initial) nameField(el('info'), game)
    const codeInput = dlg.querySelector<HTMLInputElement>('#room-input')
    if (sharedCode && codeInput) {
      codeInput.value = sharedCode
      sharedCode = ''
      codeInput.scrollIntoView({ block: 'center' })
    }
    return
  }
  if (page === 'heroes' && !over) {
    el('close').hidden = initial
    heroSelect(
      dlg,
      game,
      initial,
      () => {
        initial = false
        active = true
        dlg.close()
      },
      selected,
      initial ? (id) => menu('lobby', id) : undefined,
    )
    if (initial) applyName(game)
    nameField(el('info'), game)
    if (initial) box.querySelector('.begin')!.after(practiceEntry(p.hero))
    settings(mobile && initial)
    return
  }
  if (over) {
    dlg.dataset.page = 'over'
    title(
      '守卫失败',
      en
        ? `${tr('营火已熄灭')} · Day ${day()} · Enemies you beat ${kills}`
        : '营火已熄灭' + ' · 第 ' + day() + ' 天 · 击败 ' + kills + ' 只敌人',
    )
    btn('重新开始', '返回第 1 天', () => {
      room.close()
      tracked = -1
      game.start()
      setup()
      active = !!stress || ['valley', 'story'].includes(query.get('trial') ?? '')
      speed = 1
      initial = !stress && !query.get('trial')
      if (initial) menu('heroes')
      else dlg.close()
    })
    return
  }
  if (page === 'map') {
    const state = game.read()
    title(
      en ? 'Twin Woods · North ↑' : '双桥林地　北 ↑',
      `<div id="story-info" style="color:#84ffe0;font-size:14px"></div><canvas id="atlas" width="1080" height="840" style="position:static;width:100%;height:auto;border-radius:10px;cursor:pointer"></canvas>
      <small><span id="hunt-info"></span>${en ? '◎ Portals　Gold · You　Blue P · Friends　Red · Raids　Blue · Ore　Purple · Gems<br>✦ Walk up to get loot. Chests opened ' : '◎ 传送门，金点是你，蓝色 P 是队友，红点是来袭敌人，青色菱形是矿石，紫色菱形是星晶。<br>✦ 靠近拾取战利品或开启补给箱　已开 '}${state.looted.size} / ${sites.length}</small>`,
    )
    const map = el('atlas') as HTMLCanvasElement
    map.onclick = (e) => {
      const id = targetAt(map, e)
      tracked = tracked === id ? -1 : id
      paintMap()
    }
    paintMap()
    return
  }
  if (page === 'book') {
    const damage = en
      ? {
          赤鬃犀: `Hit ${attacks.赤鬃犀.melee} · Charge ${attacks.赤鬃犀.charge}`,
          霜网蛛: `Web ${attacks.霜网蛛.web} · Bite ${attacks.霜网蛛.melee}`,
          岩炉巨像: `Smash ${attacks.岩炉巨像.slam} · Hits buildings for ${attacks.岩炉巨像.siege}`,
          潮钳蟹: `Pinch ${attacks.潮钳蟹.melee}`,
          苔灯蛾: `Hit ${attacks.苔灯蛾.melee}`,
        }
      : {
          赤鬃犀: `顶撞 ${attacks.赤鬃犀.melee} · 冲锋 ${attacks.赤鬃犀.charge}`,
          霜网蛛: `霜网 ${attacks.霜网蛛.web} · 咬工事 ${attacks.霜网蛛.melee}`,
          岩炉巨像: `重砸 ${attacks.岩炉巨像.slam} · 攻城 ${attacks.岩炉巨像.siege}`,
          潮钳蟹: `钳击 ${attacks.潮钳蟹.melee}`,
          苔灯蛾: `近身 ${attacks.苔灯蛾.melee}`,
        }
    title(
      '荒野图鉴',
      (en
        ? `<small>Damage from one hit before armor helps.</small>
      <p>Wolf bite ${attacks.兽.melee} · Spike Beast shot ${attacks.棘兽.spine} or bite ${attacks.棘兽.melee} · Horn King hit ${attacks.王.melee}</p>
      <p><b style="color:#ff946a">Ground Slam · ${attacks.王.quake.damage}</b> The king changes at 70% and 35% HP. Dodge red circles, step into the safe center of a ring. For Sun Burst, move out, then back in. <a href="?trial=boss&lang=en" target="_blank" rel="noopener" style="color:#ffda83">Try it ↗</a></p>`
        : `<small>以下为减伤前的单次伤害</small>
      <p>野狼撕咬 ${attacks.兽.melee}　棘兽红刺 ${attacks.棘兽.spine}、近战 ${attacks.棘兽.melee}　裂角兽王扑击 ${attacks.王.melee}</p>
      <p><b style="color:#ff946a">裂地震 · ${attacks.王.quake.damage} 伤害</b>　兽王在剩余 70% 和 35% 生命时变身。横移躲裂隙，分散躲坠星，咆哮时进入青色内圈。终焉之心先往外跑，爆炸后立刻折返。<a href="?trial=boss&lang=zh" target="_blank" rel="noopener" style="color:#ffda83">试战兽王 ↗</a></p>`) +
        species
          .map((name) => {
            const { color, tip, role, hp } = book[name]
            return `<p><b style="color:${color}">${tr(name)} · ${tr(role)}</b>　${tr('生命')} ${hp}<small>${damage[name]}</small>${tr(tip)}</p>`
          })
          .join('') +
        bossTypes
          .map((type) => {
            const spec = bosses[type]
            const den = dens.find((d) => d.pack[0] === type)!
            return `<p><b style="color:${spec.color}">${tr(type)} · ${tr(den.name)}</b>　${tr('生命')} ${spec.hp}<small>${tr(spec.skill)} · ${spec.damage} ${en ? 'damage' : '伤害'} · ${spec.windup}s</small>${tr(spec.tip)} <a href="?trial=${spec.trial}&lang=${en ? 'en' : 'zh'}" target="_blank" rel="noopener" style="color:#ffda83">${en ? 'Try it' : '试战'} ↗</a></p>`
          })
          .join('') +
        `<a href="?trial=beasts&lang=${en ? 'en' : 'zh'}" target="_blank" rel="noopener" style="color:#ffda83">${en ? 'Try all 5 enemies in a new tab' : '在新标签页试战五种敌人'} ↗</a>`,
    )
    btn('返回', '玩法与时间', () => menu('help'))
    btn('继续探索', '关闭菜单', () => dlg.close())
    return
  }
  if (page === 'help') {
    title(
      '余烬荒野　/　双桥林地',
      en
        ? englishHelp(mobile)
        : mobile
          ? `<p>左手拖摇杆移动，右手长按攻击自动锁敌，也可以轻点目标。点左上角头像查看主角，按住技能拖动瞄准，松手施放，拖远取消。轻点指向技能也能再点地面施放。可切换远近武器，吃肉恢复生命。</p><p>停下后点附近的树木、矿石或采集按钮，自动采完一处。移动或再点一次可停止。点箭塔或木墙，拖动选址，点建造确认。木材充足时可以继续铺墙。</p><p>点工坊可制造机器人、购买装备和维修。靠近战车点驾驶，上岸后才能下车。受袭时退到树石后可挡住红刺。</p><p>守住营火，第 3、11、21 天抵御兽群，第 30 天挑战首领。${room.connected ? '' : '菜单打开时暂停，'}刷新会重新开始。</p>`
          : `<p>守住营火，活到第 30 天并击败裂角兽王。${room.connected ? '营火生命耗尽即失败。' : '阵亡后 60 秒复活，营火熄灭即失败。'}正常速度下每天 2 分钟，昼夜连续推进${room.connected ? '' : '，菜单中暂停'}。</p><p>紫色棘兽会发射红刺。躲到树干或岩石后方，或横向移动闪避。树石也能挡住你的弩箭。按 M 查看地图，按 P 开关性能面板。沿黄土坡登上高地，平坦高地上的箭塔射程从 280 提升到 360。两栖机甲可过湖。滚轮调整视野。WASD 移动，靠近树木或矿石，停下并按住 E，自动用斧头伐木或用矿镐采矿。移动或松开 E 会中断采集。按 V 查看主角，Z、X、C 施放技能，指向技能左键确认，右键取消。按空格普攻，长按连续攻击。R 切换近战和远程，鼠标按住指定方向或目标。打鹿得肉，按 Q 吃肉。击杀野兽得金币与经验。</p><p>1 箭塔，2 木墙，点击附近空地放置，右键取消。靠近已有木墙时可自动接合，虚线圈表示箭塔射程。点击营火北侧的工坊或按 B 打开工坊，可远程建造、购买或维修。靠近坦克按 F 上下车。机甲特性随攻击或移动自动生效。</p><p>第 3、11、21 天迎战兽群，留意屏幕边缘红色方向标。探索神秘传送门，在星兽巢捕获伙伴，打开装备放出。刷新会重新开始。</p>`,
    )
    el('info').insertAdjacentHTML(
      'afterbegin',
      en
        ? '<p>Blue bar = mana. Stay within 16.5 m of the fire to fill it faster. Build a factory in the shop so bots can bring back wood and ore. Tap a tower to upgrade it. Red marks show raiders. Lead them near a wild boss. If hit, it fights both sides for 8 s. <a href="?trial=valley&lang=en" target="_blank" rel="noopener">Try Beast Valley ↗</a> · <a href="?trial=lure&lang=en" target="_blank" rel="noopener">Try a chase ↗</a></p>'
        : '<p>蓝条是魔法，营火周围 16.5 米内恢复加快。工坊可建工厂，机器人送回后物资入账。点击箭塔升级。东边山谷和夜袭敌人有红标。把它们引到野外首领身边，首领受击后狂怒 8 秒，会攻击双方。<a href="?trial=valley&lang=zh" target="_blank" rel="noopener">试守妖兽山谷 ↗</a> · <a href="?trial=lure&lang=zh" target="_blank" rel="noopener">试试引怪 ↗</a></p>',
    )
    if (!stress && !query.get('trial')) {
      const teamButton = btn(
        partyLabel(),
        room.connected
          ? (en ? 'Team · ' : '队伍 · ') + game.read().party.length + '/' + (game.read().capacity ?? 4)
          : en
            ? 'Invite a friend'
            : '邀请好友加入本局',
        () => menu('lobby'),
      )
      teamButton.id = 'friends'
      el('info').prepend(teamButton)
    }
    if (!stress && !query.get('trial') && !room.connected && !room.waiting && !room.code)
      el('info').prepend(practiceEntry(p.hero))
    settings(true)
    el('info').insertAdjacentHTML(
      'beforeend',
      en
        ? '<p>Tap a beast mark on the map to find a pack. Clear it to start the timer. Go at least 15 m away so it can come back. Friends within 42 m of the fight get XP too. Each player has a bag. If you fall, you lose all your gold and return to camp after 60 seconds. Gear goes to the first player to pick it up.</p>'
        : '<p>点地图兽头追踪野怪。清空一处后开始计时，所有人退到营地中心 15 米外才会刷新。击杀者与野怪周围 42 米内的队友均得经验，金币和材料各自持有，装备归拾取者。阵亡损失个人全部金币，60 秒后在营地复活。</p>',
    )
    btn('继续探索', mobile ? '关闭菜单' : 'Esc 返回', () => dlg.close())
    el('info').insertAdjacentHTML(
      'beforeend',
      en
        ? `<p>Bots and pets get back up after 12 seconds. Use Heal to help them sooner.</p><p>Battle bots fly within ${drone.radius / 10} m of you. They see enemies up to ${drone.sight / 10} m away and shoot within ${drone.range / 10} m. Blue numbers show bot hits. Gold shows your hits. Red shows enemy hits.</p><a href="?trial=patrol&lang=en" target="_blank" rel="noopener" style="color:#ffda83">Try the bots in a new tab ↗</a>`
        : `<p>机器人和宠物倒下后 12 秒归队，春泉可以提前救起它们。战斗机器人在你周围 ${drone.radius / 10} 米内巡逻，从机身向外侦察 ${drone.sight / 10} 米，靠近到 ${drone.range / 10} 米内开火。蓝色数字是机器人的伤害，金色是你的伤害，红色是敌人的伤害。<a href="?trial=patrol&lang=zh" target="_blank" rel="noopener" style="color:#ffda83">新标签页试战 ↗</a></p>`,
    )
    el('info').insertAdjacentHTML(
      'beforeend',
      en
        ? '<p>Build a tank. Get out at the garage north of the fire to pick a bot. Press R to change shape and G to fly or land. Fire straight ahead to break trees and rocks. <a style="color:#ffda83" target="_blank" rel="noopener" href="?trial=flight&lang=en">Try all four bots ↗</a></p>'
        : '<p>造好坦克后到营火北侧的机械库下车换装。驾驶时按 R 变形，飞行机甲按 G 起降。向前攻击可打碎树石。<a style="color:#ffda83" target="_blank" rel="noopener" href="?trial=flight&lang=zh">试驾四种机甲 ↗</a></p>',
    )
    btn('主角与技能', '查看技能 · 回营火换人', () => menu('heroes'))
    btn('荒野图鉴', '查看敌人伤害与应对方法', () => menu('book'))
    if (mobile)
      btn('性能面板', '点按显示或隐藏', () => {
        meter.toggle()
        dlg.close()
      })
    if (room.connected) {
      el('info').insertAdjacentHTML(
        'afterbegin',
        en
          ? '<b>Team play · Menus do not pause the game. If you fall, you come back at camp.</b>'
          : '<b>联机时菜单不暂停。倒下后在营地复活，守住营火！</b>',
      )
      return
    }
    btn((en ? 'Speed ×' : '时间 ×') + speed, '点击切换 1 / 3 倍', () => {
      speed = speed === 1 ? 3 : 1
      menu('help')
    })
    if (round < 4)
      btn('提前迎战首领', '跳至第 30 天，跳过剩余小关', () => {
        game.challenge()
        active = true
        dlg.close()
      })
    return
  }
  const garageItem = (name: string) => name === '召回机甲' || forms.includes(name)
  if (page === 'garage' && tank && atGarage(p)) {
    const { driver, time } = game.read()
    const busy = driver || shifting(tank, time)
    const tip = busy
      ? en
        ? 'Stop and get out first. A friend may be driving.'
        : '请先停稳下车，队友驾驶时无法换装或召回。'
      : en
        ? 'Pick a bot to bring it back to the pad. Swap parts you own for free. Damage stays.'
        : '选择机型会自动召回，已装配过的机型可免费切换，战损保留。'
    title(
      '机械库',
      `<div class="inventory">${inventory}</div><p><b style="color:#ffda83">${tr(formName(tank))} · ${tank.hp}/${tank.max}</b>　${Math.round(dist(tank, p) / 10)} m</p><small>${tip}</small>`,
    )
    const choices = game.recipes().filter((o) => garageItem(o.name))
    for (const item of choices.sort(
      (a, b) => Number(a.name === '召回机甲') - Number(b.name === '召回机甲'),
    )) {
      const i = forms.indexOf(item.name)
      const button = btn(
        item.name,
        (item.cost.some(Boolean) ? costLine(item.cost) : '') + item.desc,
        () => {
          const ok = item.buy()
          if (room.guest) return dlg.close()
          menu('garage')
          el('msg').textContent = ok
            ? (en ? 'Ready on the pad · ' : '已停放在平台 · ') + tr(formName(tank))
            : en
              ? 'Check your bot and items.'
              : '请检查机甲状态和材料。'
        },
        item.disabled,
      )
      if (i > 0) {
        const preview = document.createElement('img')
        preview.src = new URL(`../art/garage/mech-${i}.png`, import.meta.url).href
        preview.alt = ''
        button.prepend(preview)
        button.style.setProperty('--paint', ['', '#ff7852', '#64aeff', '#40d5b7', '#b3a0ff'][i])
        button.setAttribute('aria-pressed', String(tank.mode === i))
      }
    }
    btn('工坊', en ? 'Shop and repairs' : '购买、制造与维修', () => menu())
    return
  }
  title(
    '随身工坊　/　商店',
    `<div class="inventory">${inventory}</div>
    ${
      en
        ? `<small>${tr(heroes[p.hero].name)} Lv. ${p.lv} · XP ${p.xp}/${xpRequired(p.lv)} · Weapons Lv. ${p.gun} · Armor ${p.armor + heroes[p.hero].armor + armorBonus(p)} · Fire ${base.hp}/${base.max}</small>
    <b style="color:#ffda83">${tr(weaponName(p, p.meleeWeapon))} ${weaponHit(p, p.meleeWeapon)} · ${tr(weaponName(p, p.rangedWeapon))} ${weaponHit(p, p.rangedWeapon)}${tank ? ' · ' + tr(forms[tank.mode]) + ' ' + vehiclePower(p.lv, tank.mode) : ''}</b>
    <small>Each new level adds ${growth.sword} to sword hits, ${growth.bow} to shots, ${growth.vehicle} to tank hits and ${growth.hp} to life.</small>
    <small><strong class="crystal">◆ Gems</strong>　Mine a purple rock for 1 gem. It grows back in 3 days. Look for beast marks on the map. Beat strong beasts for gear or supplies.</small>
    <small>All weapons level up together. You need gems for level 4 and up. <span class="missing">Red</span> means you need more.</small>`
        : `
    <small>${heroes[p.hero].name} Lv.${p.lv}　经验 ${p.xp}/${xpRequired(p.lv)}　武器 Lv.${p.gun}　护甲 ${p.armor + heroes[p.hero].armor + armorBonus(p)}　营火 ${base.hp}/${base.max}</small>
    <b style="color:#ffda83">${weaponName(p, p.meleeWeapon)} ${weaponHit(p, p.meleeWeapon)}　${weaponName(p, p.rangedWeapon)} ${weaponHit(p, p.rangedWeapon)}${tank ? '　载具 ' + vehiclePower(p.lv, tank.mode) : ''}</b>
    <small>每次升级　近战 +${growth.sword}　远程 +${growth.bow}　载具 +${growth.vehicle}　生命 +${growth.hp}</small>
    <small><strong class="crystal">◆ 星晶</strong>　亲采紫晶矿 +1（3 天再生），地图兽头标出野怪营地，精英和野外首领掉落装备或材料。</small>
    <small>强化和购买共用等级，升至 4 级起消耗星晶。<span class="missing">红色</span>表示材料不足。</small>`
    }`,
  )

  const slots = Object.entries(relics).map(([id, item]) => {
    const worn = p.relics.some((r) => r === id)
    return `<span style="color:${worn ? '#ffd67a' : '#b4c6bf'}">${worn ? '✓' : '◇'} ${tr(item.name)} ${tr(item.buff)}</span>`
  })
  el('info').insertAdjacentHTML(
    'beforeend',
    `<small><b>${en ? 'Wild gear' : '打野装备'}</b>　${slots.join('　')}<br>${en ? 'Walk up within 90 seconds to put gear on. An extra copy gives 1 gem.' : '90 秒内靠近拾取，自动装备。重复装备换成 1 星晶。'}</small>`,
  )
  if (tank) {
    btn(
      '机械库',
      atGarage(p)
        ? en
          ? 'Change bots or call one back'
          : '改装、换装与召回'
        : (en ? 'Go north of the fire · ' : '前往营火北侧 · ') +
            Math.ceil(dist(p, game.read().workshop) / 10) +
            ' m',
      () => menu('garage'),
      !atGarage(p),
    )
  }
  for (const item of game.recipes()) {
    if (garageItem(item.name)) continue
    btn(
      item.name,
      costLine(item.cost) +
        (mobile && item.name === '制造坦克' ? tr('出现在身边，点驾驶上车') : item.desc),
      () => {
        if (room.guest) {
          item.buy()
          dlg.close()
          return
        }
        if (item.buy()) {
          menu()
          el('msg').textContent = (en ? 'Done · ' : '已完成 · ') + tr(item.name)
        } else if (room.connected) {
          menu()
          el('msg').textContent = en
            ? 'Things changed. Check your bag.'
            : '物资或价格有变化，请重新确认。'
        }
      },
      item.disabled,
    )
  }
  for (let t of ['工厂', '塔', '墙'] as const)
    btn(
      t === '工厂' ? '建造工厂' : t === '塔' ? '建造箭塔' : '建造木墙',
      costLine(costs[t]) +
        (t === '工厂'
          ? en
            ? 'Robots drop off wood and ore'
            : '接收机器人运回的木材和矿石'
          : tr(t === '塔' ? '自动射击' : '阻挡敌人')),
      () => {
        dlg.close()
        plan(t)
      },
      !affordable(costs[t]),
    )
  btn('玩法与时间', room.connected ? partyLabel() : '暂停 / 加速 / 提前迎战', () => menu('help'))
}

function englishHelp(phone: boolean) {
  const play = phone
    ? `<p>Move with your left thumb. Hold the big attack button or tap an enemy. Hold a skill and drag to aim. Let go to cast. Drag far away to cancel.</p>
    <p>Tap a tree or rock near you to gather. Move to stop. Tap Tower or Wall. Drag to a clear spot and tap Build.</p>
    <p>Tap Shop to make gear and bots. Tap Drive near a tank. Get back on land to get out. Tap your picture to see your skills.</p>`
    : `<p>Use WASD to move. Hold Space to attack. Press R to switch weapons. Click an enemy to aim. Press V to see your hero. Use Z, X and C for skills. Click to aim or right-click to stop.</p>
    <p>Stand by a tree or rock. Hold E to gather. Hunt deer for meat. Press Q to eat. Beat enemies to get gold and level up.</p>
    <p>Press 1 for a tower or 2 for a wall. Click a clear spot to build. Right-click to stop. Press B to open the shop. Press F near your tank to get in or out.</p>
    <p>Press M for the map. Scroll to zoom. Press P for game stats.</p>`
  return `<p><b>Keep the fire lit!</b> Fight off enemies on days 3, 11 and 21. Beat the boss on day 30. Find a gate to catch a pet.</p>${play}
    <p>Hide behind rocks or trees to block shots. They block your shots too. Towers on hills can shoot farther. The Water Bot can cross lakes.</p>
    <p>One day takes 2 minutes at normal speed. ${room.connected ? '' : 'Menus pause the game. '}If you reload the page, you start over.</p>`
}

function act(k: string) {
  if (dlg.open || (!alive(game.read().p) && !['m', 'h', 'escape', 'p'].includes(k))) return
  if (returnTo) {
    if (k === 'h' || k === 'escape') menu('round')
    else if ([' ', 'r', 'f', 'g', 'q', ...skillKeys].includes(k)) game.press(k)
    return
  }
  if (game.read().visit) {
    if (k === 'escape') game.gateAction('leave')
    else if ([' ', 'r', 'q', ...skillKeys].includes(k)) game.press(k)
    return
  }
  if (k === 'p') {
    meter.toggle()
    return
  }
  active = true
  if (k === 'i') return menu('gear')
  game.press(k)
  if (k === 'v') menu('heroes')
  if (k === 'm') menu('map')
  if (k === 'b') {
    const { tank, p } = game.read()
    menu(tank && atGarage(p) ? 'garage' : 'craft')
  }
  if (mobile && k === 'h') {
    menu('help')
    return
  }
  if (k === 'escape' || k === 'h') {
    if (game.read().placing || game.read().p.targeting !== null) game.cancel()
    else menu('help')
  }
}
// A touch that opens a dialog on pointerup can also synthesize a click
// on a newly appeared purchase button underneath that finger.
let pressedInDialog = false
window.addEventListener(
  'pointerdown',
  (e) => {
    pressedInDialog = dlg.open && dlg.contains(e.target as Node)
  },
  true,
)
dlg.addEventListener(
  'click',
  (e) => {
    if (e.detail && !pressedInDialog) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },
  true,
)
el('close').onclick = () => dlg.close()
dlg.oncancel = (e) => {
  if (room.dedicated) return e.preventDefault()
  if (dlg.dataset.page === 'arena') {
    e.preventDefault()
    menu(returnTo ? 'round' : initial ? 'heroes' : 'help', practice.hero)
    return
  }
  if (returnTo && game.read().arena?.result) {
    e.preventDefault()
    return
  }
  if (game.read().over || initial) e.preventDefault()
  if (initial && dlg.dataset.page === 'lobby') {
    room.cancel()
    invitation = ''
    menu('heroes')
  }
}
window.onkeydown = (e) => {
  if (document.getElementById('boot')) return
  let k = e.key.toLowerCase()
  if (!dlg.open && game.read().visit?.species && k === ' ') {
    e.preventDefault()
    if (!e.repeat) el('throw').click()
    return
  }
  if (dlg.open) {
    if (
      !returnTo &&
      dlg.dataset.page !== 'arena' &&
      dlg.dataset.page !== 'lobby' &&
      !initial &&
      (k === 'i' || k === 'b' || k === 'm' || k === 'v') &&
      !game.read().over &&
      !e.repeat
    )
      dlg.close()
    return
  }
  if (
    !e.repeat &&
    [
      ...skillKeys,
      'v',
      'p',
      'm',
      'w',
      'a',
      's',
      'd',
      'r',
      'e',
      ' ',
      'h',
      'escape',
      '1',
      '2',
      'f',
      'g',
      'q',
      'b',
      'i',
    ].includes(k)
  ) {
    if (k === 'escape' || k === ' ') e.preventDefault()
    input.keys[k] = true
    act(k)
  }
}
window.onkeyup = (e) => (input.keys[e.key.toLowerCase()] = false)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseOnBlur()
})
window.onblur = pauseOnBlur
function pauseOnBlur() {
  touch?.reset()
  input.keys = {}
  input.held = false
  if (active && !dlg.open && !room.connected) menu('help')
}

canvas.oncontextmenu = (e) => e.preventDefault()
let wallStart: ReturnType<typeof pick> | undefined
if (!touch) {
  canvas.onpointermove = pointer
  canvas.onpointerdown = (e) => {
    if (!alive(game.read().p)) return
    wallStart = undefined
    pointer(e)
    if (e.button === 2) {
      game.cancel()
      return
    }
    const k = buttonAtPointer()
    if (k) {
      act(k)
      if (k === 'e' || k === ' ') input.keys[k] = true
      return
    }
    if (game.read().p.targeting === null && !game.read().placing && inspectTower()) return
    if (game.read().p.targeting === null && !game.read().placing && overWorkshop()) {
      act('b')
      return
    }
    active = true
    if (game.read().placing === '墙') {
      wallStart = pick(game.read().p)
      return
    }
    game.click(game.read().p.targeting !== null ? skillPoint(game.read()) : pick(game.read().p))
  }
  window.onpointercancel = () => {
    wallStart = undefined
  }
  window.onpointerup = (e) => {
    if (wallStart && !dlg.open && game.read().placing === '墙') {
      pointer(e)
      game.wallLine(wallStart, pick(game.read().p))
    }
    wallStart = undefined
    input.held = false
    input.keys.e = input.keys[' '] = false
  }
}
function paint(state = game.read()) {
  sound.sample(state)
  const preview = touch
    ? touch.preview(state)
    : state.placing === '墙' && wallStart
      ? game.wallPreview(wallStart, pick(state.p))
      : state.placing
        ? game.preview(pick(state.p))
        : null
  const gate = nearGate(state)
  enter.hidden = gate < 0 || initial
  if (!enter.hidden) {
    enter.disabled = state.p.wins[gate] === Math.floor(state.time / DAY_SECONDS) + 1
    const caption =
      (en ? 'Mystery gate' : '神秘传送门') +
      (enter.disabled ? (en ? ' · Back tomorrow' : ' · 明天再来') : en ? ' · Enter' : ' · 进入')
    if (enter.textContent !== caption) enter.textContent = caption
  }
  const info = draw(state, clock, speed, active, preview, tracked, touch?.aim(state))
  touch?.sync(state, preview)
  syncSkills(state)
  return info
}
let downed = false
let prev = performance.now()
let lastIncoming = 0
let sampled = 0,
  cycles = 0,
  totalMs = 0
function frame(now: number) {
  const elapsed = now - prev,
    dt = Math.min(0.06, elapsed / 1000)
  prev = now
  if (
    !room.dedicated &&
    room.code &&
    dlg.open &&
    dlg.dataset.page === 'lobby' &&
    now - lastIncoming > 1000
  ) {
    lastIncoming = now
    showIncoming(room)
  }
  if (room.dedicated) {
    if (room.connected && !room.paused && !game.raw().over) {
      const before = performance.now()
      const steps = Math.max(1, Math.ceil(dt * 90))
      for (let i = 0; i < steps; i++) game.update(dt / steps)
      totalMs += performance.now() - before
      cycles++
      if (game.raw().over) {
        room.unlist()
        menu('lobby')
      }
    }
    void room.tick(now)
    if (now - sampled >= 1000) {
      showMetrics(
        room,
        game,
        now,
        totalMs / Math.max(cycles, 1),
        Math.round((cycles * 1000) / (now - sampled)),
      )
      sampled = now
      totalMs = cycles = 0
    }
    requestAnimationFrame(frame)
    return
  }
  if (!dlg.open || room.connected) {
    clock += dt
    const before = performance.now()
    if (active) {
      if (input.held) input.aim = pick(game.read().p)
      if (!room.guest) {
        const n = Math.max(1, Math.ceil(dt * 90)) * speed
        for (let i = 0; i < n; i++) game.update((dt * speed) / n)
      }
    }
    const rendered = performance.now()
    const state = game.read()
    if (room.connected) syncVoice(state.over)
    syncDen(state)
    if (!state.visit) {
      miniOpen = false
      if (dlg.open && dlg.dataset.page === 'portal') dlg.close()
    } else if (!miniOpen && state.visit.id !== 0 && state.visit.age >= pullTime && !state.over) {
      miniOpen = true
      menu('portal')
    }
    if (downed !== !alive(state.p)) {
      downed = !alive(state.p)
      touch?.reset()
      input.keys = {}
      input.held = false
      if (downed && dlg.open && !['help', 'map', 'lobby'].includes(dlg.dataset.page ?? '')) dlg.close()
    }
    void room.tick(now)
    if (!dlg.open) {
      const info = paint(room.present(state, performance.now()))
      if (state.arena?.result) menu('round')
      else if (initial) {
        menu(invitation || sharedCode ? 'lobby' : openArena ? 'arena' : 'heroes')
        openArena = false
      }
      meter.sample(elapsed, rendered - before, performance.now() - rendered, state, info, room.syncGap)
    }
    if (dlg.open && dlg.dataset.page === 'map' && now - lastMap > 400) paintMap()
    if (state.over && dlg.dataset.page !== 'over') {
      room.cancel()
      room.unlist()
      menu()
    }
  }
  if (!room.connected) syncVoice(false)
  requestAnimationFrame(frame)
}
export async function begin(step: LoadStep) {
  await prepareWorld(step)
  step(90, '点亮营火', 'Lighting the fire')
  await new Promise((resolve) => requestAnimationFrame(resolve))
  prev = performance.now()
  frame(prev)
}
