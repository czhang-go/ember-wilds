// A URL override also lets desktop browsers exercise the touch layout.
const override = new URLSearchParams(location.search).get('touch')
export const mobile =
  override === null
    ? matchMedia('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints > 0 && Math.min(innerWidth, innerHeight) < 1024)
    : override === '1'
export const desktopHost =
  !mobile &&
  !matchMedia('(pointer: coarse)').matches &&
  !(navigator.maxTouchPoints > 0 && Math.min(innerWidth, innerHeight) < 1024)
document.documentElement.classList.toggle('mobile', mobile)

// A pinch can start on one control and end on another. Keep Pointer Events
// for both thumbs and leave single-finger menu scrolling to the browser.
export function protectGameViewport() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!
  meta.content += ',minimum-scale=1,maximum-scale=1,user-scalable=no'
  const options = { capture: true, passive: false }
  for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
    document.addEventListener(name, (e) => e.preventDefault(), options)
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault()
    },
    options,
  )

  // Some browsers can still zoom the visual viewport without resizing the
  // layout viewport. Keep both canvases and controls in the visible rectangle.
  const view = window.visualViewport
  if (!view) return
  const body = document.body
  const dialog = document.querySelector('dialog')!
  function fit() {
    if (!view || view.scale <= 1.001) {
      body.style.transform = dialog.style.transform = ''
      return
    }
    const { offsetLeft: x, offsetTop: y, scale, width, height } = view
    body.style.transform = `translate(${x}px,${y}px) scale(${1 / scale})`
    // Modal dialogs live in the top layer, centered independently of body.
    const dx = x + (width - innerWidth) / 2
    const dy = y + (height - innerHeight) / 2
    dialog.style.transform = `translate(${dx}px,${dy}px) scale(${1 / scale})`
  }
  view.addEventListener('resize', fit)
  view.addEventListener('scroll', fit)
  window.addEventListener('resize', fit)
  window.addEventListener('pageshow', fit)
  fit()
}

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
