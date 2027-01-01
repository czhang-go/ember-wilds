import { en, tr } from './i18n'
import {
  manaCosts,
  heroes,
  roster,
  skillStats,
  healPulses,
  skillKeys,
  swordName,
  type Hero,
  type Skill,
} from './heroes'
import type { Game, Snapshot } from './simulation'
import { mobile } from './device'
import './heroes.css'

const marks: Record<Skill, string> = {
  hook: 'M2 22 15 9Q22 3 21 12T10 14L10 18M4 14 10 20',
  blink: 'M3 6 9 12 3 18M12 4 21 12 12 20',
  bridge: 'M2 14Q12 -4 22 14M2 20Q12 2 22 20M12 9V22',
  wheel: 'M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9M12 8l3 4-3 4-3-4zM4 9 1 7m15-3 2-3m2 14 3 2M9 20l-2 3',
  rain: 'M9 2 3 16m0-6v6l4-3M16 4 9 21m0-6v6l5-3M22 4l-5 12m0-5v5l4-3',
  haste: 'M2 9h12a3 3 0 1 0-3-3M3 13h15a3 3 0 1 0-2-5M6 17h7a3 3 0 1 1-3 3',
  ice: 'M12 1v22M2 6l20 12M2 18 22 6M9 3l3 3 3-3M9 21l3-3 3 3M3 10l3-2-1-4m16 10-3 2 1 4M3 14l3 2-1 4m16-10-3-2 1-4',
  fire: 'M13 2c1 6-5 7-3 12-3-1-4-3-4-5-7 10 5 17 11 11 6-5 0-13-4-18Z M12 21c-3-3 1-4 2-7 2 3 3 6-2 7',
  frog: 'M4 11a4 4 0 1 1 7-4h2a4 4 0 1 1 7 4C28 24-4 24 4 11ZM7 8h.1M17 8h.1M7 14q5 5 10 0',
  quake: 'M1 16l4-5 3 4 3-10 4 14 4-8 4 4M3 20h5m10 0h4',
  ward: 'M12 2 3 5v6q1 7 9 11 8-4 9-11V5ZM12 6v12M8 10h8',
  spin: 'M7 12C6 4 26 4 22 14q-2 5-7 7M17 12C18 20-2 20 2 10q2-5 7-7M5 2l4 1-1 4m11 15-4-1 1-4',
  heal: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  roots: 'M12 22V8M12 14Q2 14 2 5q9 0 10 9M12 10Q12 2 22 2q0 8-10 8M6 21l6-6 6 6',
  volley: 'M3 21 21 3m-9 0h9v9M4 10l2-7 2 7M14 18l7-2-7-2M5 14v5h5',
}
const rune = (id: Skill) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${marks[id]}"/></svg>`

// Portraits share their silhouette and colours with the field equipment.
export function portrait(id: Hero) {
  const h = heroes[id]
  const dark = {
    link: '#932376',
    ranger: '#89381e',
    mage: '#423b90',
    sage: '#175445',
    guard: '#4d6075',
  }[id]
  const crowns = {
    link: '<path fill="#ff93e6" d="M12 15L30 31 50 5 70 31 88 15 79 48 50 34 21 48Z"/><path fill="#ffea9c" d="M50 20L60 32 50 44 40 32Z"/>',
    ranger:
      '<path fill="#e26817" d="M19 66Q8 42 30 16L59 4Q94 19 82 68L75 56 70 33 52 21 30 32Z"/><path fill="#ffbe50" d="M20 67 25 31 55 15 74 31 80 69 68 36 52 24 31 35Z"/><path fill="#243148" d="M28 52 51 60 74 51 71 72 47 86 29 72Z"/>',
    mage: '<path fill="#c8e7ff" d="M19 81 23 36 43 17 77 30 85 84 68 71 72 52 62 35Q54 45 35 46L47 35 26 46 31 70Z"/><path fill="#47439d" d="M4 40 21 31 37 6 76 1 63 16 78 30 97 41 54 35Z"/><path fill="#80dfee" d="M18 34 26 27 70 24 84 35 56 30Z"/><path fill="#fff" d="M53 19 60 28 53 38 46 28Z"/>',
    sage: '<path fill="#185844" d="M22 83 14 40 37 15 63 17 82 36 76 82 65 74 71 49 60 32Q42 48 24 45L30 69Z"/><path fill="#70c069" d="M51 34Q25 46 8 10 36 14 51 34Q60 16 91 12 78 38 51 34Z"/><path fill="#ffe19e" d="M50 40 36 24 47 28 51 13 56 28 65 23Z"/><path fill="#ffc998" d="m27 54-19-9 18 18m49-10 17-9-17 19"/>',
    guard:
      '<path fill="#849aa9" d="M19 66 17 27 33 13 50 9 72 15 83 32 80 68 68 59 73 42 51 47 30 42 33 58Z"/><path fill="#d4472b" d="M45 18Q31 6 16 11 39-7 57 7L56 20Z"/><path fill="#2b3a50" d="M26 44 73 42 71 69 51 82 28 68Z"/><path fill="#ffc375" d="M16 31 46 40 48 14 54 14 58 40 84 31 77 40 56 47 51 62 46 47 23 41Z"/><path fill="#fff8b8" d="M30 45 44 49 42 53 32 50M71 45 58 49 59 53 69 50"/>',
  }
  return `<svg class="portrait" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="garb-${id}" x2="0.25" y2="1"><stop stop-color="${h.color}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
 <path fill="${dark}" d="M14 92 19 37Q48-12 80 36L89 91Z"/>
 <ellipse cx="50" cy="51" rx="25" ry="29" fill="#e6a374"/><path fill="#ffcc99" d="M34 35Q67 25 71 47T47 73L51 58 35 54Z"/>
 <path d="M33 46l11 3m14 0 10-3M40 50v3m22-3v3M47 65h8" stroke="#382746" stroke-width="3" stroke-linecap="round"/>
 ${crowns[id]}
 <path fill="url(#garb-${id})" d="M0 100V84L25 69 52 83 78 69 100 83V100Z"/>
 <path fill="${dark}" d="M19 65 50 76 81 65 74 80 49 92 24 78Z"/>
 <path fill="${h.color}" d="M21 68 50 80 80 68 77 73 50 86 24 73Z"/><path fill="#ffefa6" d="M51 76 57 84 51 92 45 84Z"/></svg>`
}
function skillText(key: Skill, p: Snapshot['p']) {
  const s = skillStats(key, p)
  const description = tr(s.desc)
    .replace('{time}', String(s.seconds))
    .replace('{heal}', String(s.healing * healPulses))
  const stats: string[] = []
  const reach = key === 'fire' || key === 'volley' ? s.radius : s.range
  if (reach) stats.push((en ? 'Range ' : '射程 ') + reach / 10 + ' m')
  if (key !== 'haste' && key !== 'ward' && key !== 'volley') {
    const label =
      key === 'frog'
        ? en
          ? 'Aim help '
          : '选取半径 '
        : key === 'fire'
          ? en
            ? 'Blast '
            : '爆炸半径 '
          : en
            ? 'Radius '
            : '半径 '
    stats.push(label + (s.blast || s.radius) / 10 + ' m')
  }
  if (key === 'bridge' || key === 'hook' || key === 'blink')
    stats.push(Number(s.seconds.toFixed(2)) + (en ? 's' : ' 秒'))
  if (s.damage) stats.push(en ? s.damage + ' per hit' : '每击 ' + s.damage)
  return { ...s, description, detail: stats.join(' · ') }
}

export function heroSelect(
  dlg: HTMLDialogElement,
  game: Game,
  initial: boolean,
  finish: () => void,
  selected?: Hero,
  friends?: (id: Hero) => void,
) {
  const info = dlg.querySelector<HTMLElement>('#info')!
  const box = dlg.querySelector<HTMLElement>('#items')!
  const { p } = game.read()
  dlg.querySelector('h2')!.textContent = tr(initial ? '选择你的主角' : '主角与技能')
  info.innerHTML = `<div class="roster">${roster.map((id) => `<button data-hero="${id}" style="--tint:${heroes[id].color}">${portrait(id)}<b>${tr(heroes[id].name)}</b><small>${tr(heroes[id].role)}</small></button>`).join('')}</div>`
  const choices = info.querySelectorAll('button')
  function show(id: Hero) {
    choices.forEach((b, i) => b.setAttribute('aria-pressed', String(roster[i] === id)))
    const h = heroes[id]
    const current = !initial && id === p.hero
    const practice = box.querySelector('#practice')
    box.innerHTML = `<section class="hero-details" style="--tint:${h.color}"><b>${tr(h.trait)}</b>
    ${initial ? '' : `<div class="skill-level">Lv.${p.lv} · ${en ? 'Skills grow as you level up' : '技能随等级提升'}</div>`}
   <div class="attributes">${tr('基础生命')} ${h.hp}　${tr('护甲')} ${h.armor}　${tr(swordName(id))} ${h.sword}　${tr(h.weapon)} ${h.bow}</div>
   ${h.skills
     .map((key, i) => {
       const s = skillText(key, p)
       return `<div class="ability" style="--tone:${s.color}">${rune(key)}<strong>${mobile ? '' : skillKeys[i].toUpperCase() + ' '}${tr(s.name)}</strong><span>${s.description}${!initial && s.detail ? `<span class="skill-values">${s.detail}</span>` : ''}</span><em>${s.cd}${en ? 's' : ' 秒'}</em></div>`
     })
     .join('')}</section>
   <small>${tr(initial ? (mobile ? '按住技能拖动瞄准，松手施放，拖远取消。' : 'Z / X / C 施放技能，左键选定目标，右键取消。') : '回营火旁下车，等待技能结束并冷却后可换人。保留装备、等级和生命比例。')}</small>
   <button class="begin" style="--tint:${h.color}">${current ? tr('继续游戏') : (en ? (initial ? 'Play as ' : 'Switch to ') : (initial ? '出发' : '切换') + ' · ') + tr(h.name)}</button>`
    if (practice) box.append(practice)
    if (friends) {
      const b = document.createElement('button')
      b.id = 'friends'
      b.textContent = en ? 'Play with friends · 2–4' : '好友联机 · 2–4 人'
      b.onclick = () => friends(id)
      box.append(b)
    }
    box.querySelector('button')!.onclick = () => {
      if (current || game.chooseHero(id)) finish()
      else dlg.querySelector('#msg')!.textContent = tr('请靠近营火、离开载具并等待全部技能冷却。')
    }
  }
  choices.forEach((b, i) => (b.onclick = () => show(roster[i])))
  show(selected ?? p.hero)
}
export function skillBar(act: (k: string) => void) {
  const bar = document.createElement('div')
  bar.id = 'hero-skills'
  const parent = mobile ? document.querySelector('#controls .actions')! : document.body
  parent.append(bar)
  const buttons = skillKeys.map((k) => {
    const b = document.createElement('button')
    b.onpointerdown = (e) => e.stopPropagation()
    b.onclick = (e) => {
      if (mobile && e.detail) return
      b.blur()
      act(k)
    }
    bar.append(b)
    return b
  })
  let hero: Hero | undefined,
    level = 0,
    weapon = 0,
    wasEnglish = en
  return ({ p, riding, placing }: Snapshot) => {
    bar.hidden = !!placing || riding || p.hp <= 0
    if (hero !== p.hero || level !== p.lv || weapon !== p.gun || wasEnglish !== en) {
      level = p.lv
      weapon = p.gun
      wasEnglish = en
      hero = p.hero
      buttons.forEach((b, i) => {
        const key = heroes[p.hero].skills[i],
          s = skillText(key, p)
        b.style.setProperty('--tone', s.color)
        b.innerHTML =
          rune(key) +
          '<span>' +
          (mobile ? '' : skillKeys[i].toUpperCase() + ' ') +
          tr(s.name) +
          ' · ' +
          manaCosts[i] +
          '</span><b></b>'
        b.title =
          tr(s.name) +
          ' · ' +
          s.description +
          (s.detail ? ' · ' + s.detail : '') +
          (en ? ' · Wait ' + s.cd + ' seconds' : ' · 冷却 ' + s.cd + ' 秒')
        b.setAttribute('aria-label', tr(s.name))
      })
    }
    buttons.forEach((b, i) => {
      const cd = Math.ceil(p.cooldowns[i])
      const disabled = cd > 0 || p.mana < manaCosts[i]
      if (b.disabled !== disabled) b.disabled = disabled
      const label = cd ? String(cd) : ''
      if (b.lastChild!.textContent !== label) b.lastChild!.textContent = label
      b.classList.toggle('armed', p.targeting === i)
    })
  }
}

const faces = new Map<Hero, HTMLImageElement>()
export function face(c: CanvasRenderingContext2D, hero: Hero) {
  let image = faces.get(hero)
  if (!image) {
    image = new Image()
    image.src =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        portrait(hero).replace(
          '<svg ',
          '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ',
        ),
      )
    faces.set(hero, image)
  }
  c.beginPath()
  c.arc(0, 0, 30, 0, Math.PI * 2)
  c.clip()
  if (image.naturalWidth) c.drawImage(image, -30, -30, 60, 60)
}
