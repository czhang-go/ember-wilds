// All presets are purely visual. Never change simulation or warning positions.
export const presets = {
  low: { pixelRatio: 1, shadow: 0, reflections: 0, bursts: 0, trees: 0 },
  mid: { pixelRatio: 1.35, shadow: 1024, reflections: 18, bursts: 5, trees: 0.39 },
  high: { pixelRatio: 1.6, shadow: 2048, reflections: 36, bursts: 12, trees: 0.62 },
}
export type Quality = keyof typeof presets
export function initialQuality(saved: string | null, mobile: boolean, cores: number): Quality {
  if (saved === 'low' || saved === 'mid' || saved === 'high') return saved
  if (cores > 0 && cores <= 4) return mobile ? 'low' : 'mid'
  return mobile ? 'mid' : 'high'
}

const levels = Object.keys(presets) as Quality[]
const key = 'ember-wilds.quality'
export let quality = presets.mid

export function qualityButton(mobile: boolean) {
  let saved = null
  try {
    saved = localStorage.getItem(key)
  } catch {
    /* Storage may be disabled. */
  }
  let level = initialQuality(saved, mobile, navigator.hardwareConcurrency)
  quality = presets[level]
  return (en: boolean) => {
    const button = document.createElement('button')
    button.id = 'quality'
    const refresh = () => {
      const name = en ? { low: 'Low', mid: 'Mid', high: 'High' } : { low: '低', mid: '中', high: '高' }
      button.textContent = (en ? 'Quality · ' : '画质 · ') + name[level]
      button.dataset.level = level
      button.title = en ? 'Tap to change quality' : '点击切换画质'
    }
    refresh()
    button.onclick = () => {
      level = levels[(levels.indexOf(level) + 1) % levels.length]
      quality = presets[level]
      refresh()
      try {
        localStorage.setItem(key, level)
      } catch {
        /* Keep the setting for this tab. */
      }
    }
    return button
  }
}
