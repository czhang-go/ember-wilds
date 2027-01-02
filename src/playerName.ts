import type { Player } from './ecs'

export const nameLimit = 12
export function cleanName(value: unknown) {
  if (typeof value !== 'string') return ''
  const text = value
    .slice(0, 96)
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>]/gu, '')
    .trim()
    .replace(/\s+/gu, ' ')
  return Array.from(text).slice(0, nameLimit).join('').trim()
}
export function playerTag(p: Pick<Player, 'nickname' | 'seat'>) {
  return 'P' + p.seat + (p.nickname ? ' · ' + p.nickname : '')
}
