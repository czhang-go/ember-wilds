// A URL override also lets desktop browsers exercise the touch layout.
const override = new URLSearchParams(location.search).get('touch')
export const mobile =
  override === null
    ? matchMedia('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints > 0 && Math.min(innerWidth, innerHeight) < 1024)
    : override === '1'
document.documentElement.classList.toggle('mobile', mobile)

export function bounds() {
  const css = getComputedStyle(document.documentElement)
  const space = (side: string) => parseFloat(css.getPropertyValue('padding-' + side)) || 0
  return {
    left: space('left'),
    right: innerWidth - space('right'),
    top: space('top'),
    bottom: innerHeight - space('bottom'),
  }
}
