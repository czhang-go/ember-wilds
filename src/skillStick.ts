import { heroes, skillKeys, skillStats } from './heroes'
import { clamp, pos } from './math'
import type { Game, Snapshot } from './simulation'
import type { Point } from './ecs'

export type SkillAim = { slot: number; point: Point; cancel: boolean; ranged: boolean }

// Keep the gesture local. Only the release sends a cast to the host.
export function skillStick(root: HTMLElement, game: Game, start: () => void) {
  let drag:
    | {
        id: number
        button: HTMLButtonElement
        slot: number
        hero: string
        origin: Point
        unit: number
        time: number
        moved: boolean
        delta: Point
        cancel: boolean
      }
    | undefined
  function reset() {
    drag?.button.classList.remove('aiming', 'discard')
    drag = undefined
  }
  function preview(s: Snapshot): SkillAim | undefined {
    if (!drag) return
    const { p } = s
    const { slot, delta, cancel } = drag
    if (s.riding || s.placing || s.over || p.hp <= 0 || p.hero !== drag.hero || p.cooldowns[slot] > 0) {
      reset()
      return
    }
    const { range } = skillStats(heroes[p.hero].skills[slot], p)
    // Undo the camera's foreshortening while keeping a circular thumb travel.
    const x = delta.x,
      y = delta.y / 0.63
    const length = Math.hypot(x, y)
    const k = length ? ((range - 0.01) * Math.hypot(delta.x, delta.y)) / length : 0
    return {
      slot,
      point: range ? pos(p.x + x * k, p.y + y * k) : pos(p.x, p.y),
      cancel,
      ranged: !!range,
    }
  }
  root.addEventListener(
    'pointerdown',
    (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>('#hero-skills button')
      if (!button || button.disabled || e.button !== 0 || drag) return
      const slot = Array.from(button.parentElement!.children).indexOf(button)
      const { p } = game.read()
      if (p.cooldowns[slot] > 0) return
      e.preventDefault()
      try {
        button.setPointerCapture(e.pointerId)
      } catch {
        return
      }
      const box = button.getBoundingClientRect()
      drag = {
        id: e.pointerId,
        button,
        slot,
        hero: p.hero,
        origin: pos(e.clientX, e.clientY),
        unit: button.offsetWidth / box.width,
        time: e.timeStamp,
        moved: false,
        delta: pos(0, 0),
        cancel: false,
      }
      button.classList.add('aiming')
      button.style.setProperty('--dx', '0px')
      button.style.setProperty('--dy', '0px')
    },
    true,
  )
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const dx = (e.clientX - drag.origin.x) * drag.unit,
      dy = (e.clientY - drag.origin.y) * drag.unit
    const d = Math.hypot(dx, dy)
    const gain = clamp((d - 4) / 34, 0, 1) / (d || 1)
    drag.delta = pos(dx * gain, dy * gain)
    drag.moved ||= d >= 7
    drag.cancel = d > 100
    drag.button.classList.toggle('discard', drag.cancel)
    drag.button.style.setProperty('--dx', drag.delta.x * 31 + 'px')
    drag.button.style.setProperty('--dy', drag.delta.y * 31 + 'px')
  }
  window.addEventListener('pointermove', move, true)
  window.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || e.pointerId !== drag.id) return
      move(e)
      const tap = !drag.moved && e.timeStamp - drag.time < 250
      const target = preview(game.read())
      reset()
      if (!target || target.cancel) return
      start()
      if (tap && target.ranged) game.press(skillKeys[target.slot])
      else {
        game.cancel()
        game.cast(target.slot, target.ranged ? target.point : undefined)
      }
    },
    true,
  )
  for (const event of ['pointercancel', 'lostpointercapture'] as const)
    window.addEventListener(
      event,
      (e) => {
        if (e.pointerId === drag?.id) reset()
      },
      true,
    )
  return { reset, preview }
}
