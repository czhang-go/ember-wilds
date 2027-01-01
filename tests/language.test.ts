import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { en, english, setLanguage, tr } from '../src/i18n'
import { heroes, roster, skills, swordName } from '../src/heroes'
import { book, species } from '../src/enemies'
import { sites, chest } from '../src/region'
import { dens } from '../src/hunts'
import { lakes, district, limitX, limitY } from '../src/terrain'
import { materials, shortfall, costs } from '../src/economy'
import { createGame, forms } from '../src/simulation'
import { loadTrial } from '../src/scenario'

afterEach(() => setLanguage(false))

function checkEnglish(...labels: string[]) {
  for (const label of labels) {
    assert.doesNotMatch(label, /\p{Script=Han}/u, label)
    assert.match(label, /[A-Za-z]/)
  }
}

test('heroes, skills, enemies, materials and map names all have English labels', () => {
  for (const id of roster) {
    const h = heroes[id]
    checkEnglish(...[h.name, h.role, h.trait, h.weapon, swordName(id)].map(english))
    for (const key of h.skills) {
      const skill = skills[key]
      checkEnglish(english(skill.name), english(skill.desc))
      assert.ok(english(skill.name).length <= 5, 'Skill names must fit phone buttons')
    }
  }
  for (const id of species) checkEnglish(...[id, book[id].role, book[id].tip].map(english))
  for (const site of [...sites, ...lakes, ...dens]) checkEnglish(english(site.name))
  for (let x = -limitX; x <= limitX; x += 150)
    for (let y = -limitY; y <= limitY; y += 150) checkEnglish(english(district(x, y)))
  checkEnglish(...[...materials, ...forms].map(english))
})
test('switching text leaves hero, inventory, cooldowns and recipe IDs untouched', () => {
  const game = createGame()
  game.start('mage')
  game.cast(1)
  const { p, bag } = game.read()
  const before = structuredClone({ p, bag })
  const offers = () => game.recipes().map(({ name, cost, disabled }) => ({ name, cost, disabled }))
  const original = offers()
  assert.equal(tr('选择你的主角'), '选择你的主角')
  setLanguage(true)
  assert.ok(en)
  assert.equal(tr('选择你的主角'), 'Pick a hero')
  assert.deepEqual(offers(), original)
  for (const item of game.recipes()) checkEnglish(tr(item.name), item.desc)
  setLanguage(false)
  assert.deepEqual({ p, bag }, before)
  assert.equal(tr('星晶'), '星晶')
})

test('tank upgrades, workshop costs and trial recipes still work in English', () => {
  setLanguage(true)
  for (const trial of ['tank', 'assault', 'amphibious', 'artillery', 'flight']) {
    const game = createGame()
    assert.ok(loadTrial(game, trial))
    const state = game.read()
    assert.ok(state.riding)
    checkEnglish(state.noticeEn)
    for (const item of game.recipes()) checkEnglish(tr(item.name), item.desc)
  }
  assert.equal(shortfall(costs.塔, [12, 8, 12, 1, 0], true), '8 wood 4 ore')
  assert.equal(shortfall(costs.塔, [12, 8, 12, 1, 0]), '8木 4矿')
})
test('notices from a running game can be shown in either language', () => {
  const game = createGame()
  game.start('mage')
  game.cast(2, { x: 2400, y: 0 })
  assert.equal(game.read().notice, '超出施法范围')
  assert.equal(game.read().noticeEn, 'Too far. Move closer.')
  game.press('r')
  checkEnglish(game.read().noticeEn)
  game.chooseHero('guard')
  checkEnglish(game.read().noticeEn)
  const { p } = game.read()
  Object.assign(p, chest(sites[0]))
  game.update(1 / 120)
  assert.ok(game.read().noticeEn.startsWith(english(sites[0].name)))
  checkEnglish(game.read().noticeEn)
  game.challenge()
  checkEnglish(game.read().noticeEn)
})
