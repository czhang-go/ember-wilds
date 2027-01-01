import { power } from './combat'
import type { Player } from './ecs'
import { heroes, swordName } from './heroes'
import { armorBonus, relics } from './hunts'
import { en, tr } from './i18n'
import './gear.css'

const art = {
  blade: 'M4 20 9 15 M5 12 12 19 M8 14 17 4 21 3 20 7 10 16',
  shot: 'M3 5Q20 2 19 21L3 5 M4 20 21 3 M15 4 21 3 20 9',
  armor: 'M8 3 3 5 2 11 6 12 6 21H18V12L22 11 21 5 16 3Q12 11 8 3Z M9 13 12 16 15 13',
  fang: 'M3 3Q12 19 21 3 M9 11 16 11Q17 18 9 22Q12 16 9 11Z',
  shell: 'M12 2 21 6 19 16 12 22 5 16 3 6Z M12 2V22 M4 8 12 13 20 8',
  boots: 'M12 3 21 5 17 16V21H3Q2 16 8 15L12 3Z M11 8 16 10 M9 12 14 14 M3 3H7 M2 7H5',
}
export function gearPanel(p: Player) {
  const h = heroes[p.hero]
  function slot(key: keyof typeof art, name: string, stat: string, owned = true, active = false) {
    const status = !owned
      ? en
        ? 'Empty'
        : '空槽'
      : active
        ? en
          ? 'In hand'
          : '当前手持'
        : en
          ? 'Equipped'
          : '已装备'
    return `<li class="${!owned ? 'empty' : active ? 'current' : ''}">
      <span>${status}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${art[key]}"/></svg>
      <strong>${tr(name)}</strong><small>${stat}</small></li>`
  }
  const attack = (type: 'sword' | 'bow') =>
    'Lv.' + p.gun + ' · ' + (en ? 'Hit ' : '攻击 ') + power(p, type)
  const armor = p.armor + h.armor + armorBonus(p)
  return `<div class="gear-summary">${tr(h.name)} · Lv.${p.lv}　${tr('护甲')} ${armor}</div>
    <ul class="gear-grid">${slot('blade', swordName(p.hero), attack('sword'), true, !p.bow)}
    ${slot('shot', h.weapon, attack('bow'), true, p.bow)}
    ${slot('armor', en ? 'Body armor' : '身甲', p.armor ? tr('护甲') + ' +' + p.armor : en ? 'Buy in Shop' : '工坊购买', p.armor > 0)}
    ${(Object.keys(relics) as (keyof typeof relics)[]).map((id) => slot(id, relics[id].name, tr(relics[id].buff), p.relics.includes(id))).join('')}</ul>
    <small>${en ? 'Find the bottom three items at beast camps. Walk up to put it on. Extra copies give 1 gem.' : '下排是打野装备，靠近掉落物自动穿戴，重复装备换成 1 星晶。'}</small>`
}
