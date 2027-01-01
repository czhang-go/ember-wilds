import type { ArenaSetup } from './simulation'
import { heroes, roster, skills } from './heroes'
import { portrait } from './heroUI'
import { forms, vehicles } from './mechs'
import { bosses, bossTypes } from './bosses'
import { en, tr } from './i18n'
import './arena.css'

export function arenaPicker(root: HTMLElement, setup: ArenaSetup) {
  const opponents = ['target', 'pack', ...bossTypes, '王'] as const
  const levels = [1, 5, 10] as const
  root.innerHTML =
    '<h3>' +
    (en ? 'Hero' : '英雄') +
    '</h3><div class="fighters"></div><p></p><h3>' +
    (en ? 'Ride' : '机甲') +
    '</h3><div class="rides"></div><p></p><div class="rules"><label>' +
    (en ? 'Fight' : '练习对手') +
    '<select id="opponent"></select></label><label>' +
    (en ? 'Hero level' : '英雄等级') +
    '<select id="rank"></select></label></div><small></small>'
  const heroLine = root.querySelectorAll('p')[0],
    mechLine = root.querySelectorAll('p')[1]
  const foe = root.querySelector<HTMLSelectElement>('#opponent')!
  const level = root.querySelector<HTMLSelectElement>('#rank')!
  for (const id of opponents)
    foe.add(
      new Option(
        id === 'target'
          ? en
            ? 'Training target'
            : '固定练习靶'
          : id === 'pack'
            ? en
              ? 'Wolf pack'
              : '近战狼群与棘兽'
            : tr(id === '王' ? '裂角兽王' : id),
        id,
      ),
    )
  for (const lv of levels) level.add(new Option('Lv. ' + lv, String(lv)))
  foe.value = setup.enemy
  level.value = String(setup.level)
  foe.onchange = () => {
    setup.enemy = opponents[foe.selectedIndex]
    sync()
  }
  level.onchange = () => {
    setup.level = levels[level.selectedIndex]
  }
  const cards = (
    selector: string,
    names: string[],
    icon: (i: number) => string,
    choose: (i: number) => void,
  ) =>
    names.map((name, i) => {
      const b = document.createElement('button')
      b.innerHTML = icon(i) + '<span>' + tr(name) + '</span>'
      b.onclick = () => {
        choose(i)
        sync()
      }
      root.querySelector(selector)!.append(b)
      return b
    })
  const people = cards(
    '.fighters',
    roster.map((id) => heroes[id].name),
    (i) => portrait(roster[i]),
    (i) => (setup.hero = roster[i]),
  )
  const rides = cards(
    '.rides',
    [en ? 'On foot' : '步战', ...forms.slice(1)],
    (i) =>
      i
        ? '<img alt="" src="' + new URL(`../art/garage/mech-${i}.png`, import.meta.url).href + '">'
        : '<svg viewBox="0 0 80 80" fill="#95e1d7"><path d="M10 7L22 10 55 47 61 40 66 45 58 53 71 66 65 72 52 59 44 67 39 62 46 55 10 21ZM70 7L69 21 51 40 43 31 57 11ZM27 40L37 51 30 58 18 71 11 65 23 52 15 45 20 40 26 46 31 41Z"/></svg>',
    (i) => (setup.mode = i as ArenaSetup['mode']),
  )
  function sync() {
    const hero = heroes[setup.hero]
    people.forEach((b, i) => b.setAttribute('aria-pressed', String(roster[i] === setup.hero)))
    rides.forEach((b, i) => b.setAttribute('aria-pressed', String(i === setup.mode)))
    heroLine.textContent =
      tr(hero.role) + '  ·  ' + hero.skills.map((id) => tr(skills[id].name)).join('  /  ')
    mechLine.textContent = setup.mode
      ? tr(vehicles[setup.mode]) +
        '  ·  ' +
        tr(['', '远程范围炮击', '高速近身横扫', '水上行走', '空中飞行'][setup.mode]) +
        (en ? ' · Get out to use skills' : ' · 下车可练英雄技能')
      : en
        ? 'Start on foot with all three skills.'
        : '步战入场，可使用三种英雄技能。'
    const enemy = setup.enemy
    root.querySelector('small')!.textContent =
      enemy === 'target'
        ? en
          ? 'No attacks. Healers and star guides get a friend to help.'
          : '练习靶不会还击。青葵和织星还会有一名陪练队友。'
        : enemy === 'pack'
          ? en
            ? 'Dodge spikes and fight three wolves.'
            : '两只近战狼和一只棘兽，注意躲避远程攻击。'
          : enemy === '王'
            ? en
              ? 'Final boss · Move into the safe center after the first blast.'
              : '最终首领 · 终焉第一击后，立刻回到圆心躲避余波。'
            : tr(bosses[enemy].skill) + ' · ' + tr(bosses[enemy].tip)
  }
  sync()
}
