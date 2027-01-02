import { cleanName, nameLimit } from './playerName'
import { en } from './i18n'
import type { Game } from './simulation'

const key = 'ember-wilds.nickname'
let saved = ''
try {
  saved = cleanName(localStorage.getItem(key))
} catch {
  /* Private browsing can block storage. */
}
export function applyName(game: Game) {
  if ((game.read().p.nickname ?? '') !== saved) game.rename(saved)
}
export function nameField(parent: HTMLElement, game: Game) {
  const label = document.createElement('label')
  label.className = 'player-name'
  label.textContent = en ? 'Your name' : '角色名字'
  const field = document.createElement('input')
  field.id = 'player-name'
  field.autocomplete = 'off'
  field.enterKeyHint = 'done'
  field.value = saved
  field.placeholder = en ? 'Optional · up to 12' : '选填，最多 12 个字'
  field.maxLength = 2 * nameLimit
  function remember() {
    saved = cleanName(field.value)
    try {
      localStorage.setItem(key, saved)
    } catch {
      /* Keep the name for this page. */
    }
  }
  field.oninput = (e) => {
    if ((e as InputEvent).isComposing) return
    remember()
    if (Array.from(field.value).length > nameLimit) field.value = cleanName(field.value)
  }
  field.onchange = () => {
    remember()
    field.value = saved
    applyName(game)
  }
  field.onkeydown = (e) => {
    e.stopPropagation()
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      field.blur()
    }
  }
  label.append(field)
  parent.append(label)
}
