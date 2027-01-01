import { forged, type Weapon, weaponName, weaponHit } from './weapons'
import type { Player } from './ecs'
import { heroes } from './heroes'
import { armorBonus, relics } from './hunts'
import { en, tr } from './i18n'
import './gear.css'

const art = {
  spear: 'M3 21 15 9 M10 7 17 14 M13 7 22 2 17 11Z M6 15 9 18',
  axe: 'M4 21 18 4 M12 5Q12 10 21 12L17 18Q7 16 5 6Z M17 4 21 8',
  triple: 'M2 6Q12 1 22 6 M2 12Q12 7 22 12 M2 18Q12 13 22 18 M12 2V22 M5 6 12 17 19 6',
  blade: 'M4 20 9 15 M5 12 12 19 M8 14 17 4 21 3 20 7 10 16',
  shot: 'M3 5Q20 2 19 21L3 5 M4 20 21 3 M15 4 21 3 20 9',
  armor: 'M8 3 3 5 2 11 6 12 6 21H18V12L22 11 21 5 16 3Q12 11 8 3Z M9 13 12 16 15 13',
  fang: 'M3 3Q12 19 21 3 M9 11 16 11Q17 18 9 22Q12 16 9 11Z',
  shell: 'M12 2 21 6 19 16 12 22 5 16 3 6Z M12 2V22 M4 8 12 13 20 8',
  boots: 'M12 3 21 5 17 16V21H3Q2 16 8 15L12 3Z M11 8 16 10 M9 12 14 14 M3 3H7 M2 7H5',
}
export function gearPanel(p: Player, riding: boolean) {
  const h = heroes[p.hero]
  function slot(key: keyof typeof art, name: string, stat: string, owned: boolean, id?: Weapon) {
    const current = id && (p.bow ? p.rangedWeapon : p.meleeWeapon) === id && !riding
    const selected = id && (p.meleeWeapon === id || p.rangedWeapon === id)
    const button = id && owned && !riding
    const status = !owned
      ? en
        ? 'Empty'
        : '空槽'
      : current
        ? en
          ? 'In hand'
          : '当前手持'
        : id && !selected && !riding
          ? en
            ? 'Use'
            : '点击换上'
          : id
            ? en
              ? 'Ready'
              : '备用'
            : en
              ? 'Equipped'
              : '已装备'
    const content = `<span>${status}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${art[key]}"/></svg>
      <strong>${tr(name)}</strong><small>${stat}</small>`
    return `<li class="${!owned ? 'empty' : current ? 'current' : ''}">${button ? `<button data-weapon="${id}">${content}</button>` : content}</li>`
  }
  function weapon(id: Weapon) {
    const owned = id === 'blade' || id === 'shot' || p.arsenal.includes(id)
    const detail = owned
      ? (en ? 'Hit ' : '攻击 ') +
        weaponHit(p, id) +
        (id === 'triple' ? (en ? ' · 1–3' : ' · 1–3 目标') : '')
      : en
        ? 'Make in Shop'
        : '工坊打造'
    return slot(id, weaponName(p, id), detail, owned, id)
  }
  const armor = p.armor + h.armor + armorBonus(p)
  return `<div class="gear-summary">${tr(h.name)} · Lv.${p.lv}　${tr('护甲')} ${armor}　${en ? 'Weapons' : '武器'} Lv.${p.gun} · ${en ? 'Strength left' : '耐久'} ${p.durability}%</div>
    <ul class="gear-grid">${weapon('blade')}${weapon('shot')}
    ${slot('armor', en ? 'Body armor' : '身甲', p.armor ? tr('护甲') + ' +' + p.armor : en ? 'Buy in Shop' : '工坊购买', p.armor > 0)}
    ${forged.map(weapon).join('')}
    ${(Object.keys(relics) as (keyof typeof relics)[]).map((id) => slot(id, relics[id].name, tr(relics[id].buff), p.relics.includes(id))).join('')}</ul>
    <small>${riding ? (en ? 'Get out to change weapons.' : '下车后可更换武器。') : en ? 'Tap a weapon to use it. Find the bottom three items at beast camps.' : '点武器换装，切换键会记住近战和远程各一把。下排装备打野掉落，靠近自动穿戴。'}</small>`
}
