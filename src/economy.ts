// Keep inventory slots in sync with supply chests, food and the two HUDs.
export const materials = ['木材', '矿石', '金币', '鲜肉', '星晶'] as const
export const symbols = ['木', '矿', '金', '肉', '晶'] as const
export const crystalSlot = materials.indexOf('星晶')
export const price = (wood: number, ore = 0, gold = 0, crystals = 0) => [wood, ore, gold, 0, crystals]
export const costs = { 墙: price(3), 塔: price(20, 12, 6), 工厂: price(14, 10, 4) }
export const vehicleCosts = [
  price(36, 48, 36, 3), // tank
  price(32, 64, 54, 5), // artillery
  price(28, 52, 42, 4), // assault
  price(36, 56, 48, 4), // amphibious
  price(42, 76, 68, 6), // flight
]

export const maxWeaponLevel = 6
export function weaponCosts(level: number) {
  const step = Math.min(level, maxWeaponLevel - 1)
  const crystals = Math.max(0, step - 2)
  return {
    forge: price(4 + 4 * step, 4 + 8 * step, 0, crystals),
    shop: price(0, 0, 6 + 12 * step, crystals),
  }
}

export function robotCost(type: '采' | '战', owned: number) {
  const extra = Math.min(owned, 2)
  const base = type === '采' ? price(16, 12, 6) : price(12, 16, 12)
  return price(base[0] + 4 * extra, base[1] + 8 * extra, base[2] + 6 * extra, extra === 2 ? 1 : 0)
}
export function shortfall(cost: number[], bag: number[], english = false) {
  return cost
    .map((n, i) => (n > bag[i] ? n - bag[i] + (english ? ' ' + unit(i, n - bag[i]) : symbols[i]) : ''))
    .filter(Boolean)
    .join(' ')
}

export function unit(index: number, count: number) {
  if (index === crystalSlot) return count === 1 ? 'gem' : 'gems'
  return ['wood', 'ore', 'gold', 'meat'][index]
}
