// Optional browser integration checks. Start Vite first, then run with Playwright and Chrome.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = process.argv[2] ?? 'http://127.0.0.1:5173/'
async function check(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(9000)
  const cdp = await page.context().newCDPSession(page)
  await page.addInitScript(() => {
    window.loadSteps = []
    new MutationObserver(() => {
      const progress = document.querySelector('#boot progress')
      if (progress && window.loadSteps.at(-1) !== progress.value) window.loadSteps.push(progress.value)
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['value'] })
  })
  const snap = async (name) => {
    if (process.env.MOBILE_PREVIEWS)
      await page.screenshot({ path: process.env.MOBILE_PREVIEWS + '/' + name + '.png', scale: 'css' })
  }
  async function open(query) {
    await page.goto(url + query, { waitUntil: 'commit' })
    if (query === '?lang=zh') {
      await page.waitForSelector('#boot progress')
      await snap('loading')
    }
    await page.waitForSelector('#boot', { state: 'detached' })
    const steps = await page.evaluate(() => window.loadSteps)
    assert.ok(
      steps.length >= 4 && steps.at(-1) === 100 && steps.every((v, i) => !i || steps[i - 1] < v),
      steps.join(','),
    )
  }
  const attack = '[data-action="attack"]',
    first = '#hero-skills button:first-child'
  const stick = '#stick',
    knob = '#stick i'
  const down = (...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
  const move = (...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
  const end = (type = 'touchEnd') => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [] })
  async function position(selector, id = 1) {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box, selector)
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id }
  }
  async function layout(width, height) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction((w) => window.innerWidth === w, width)
    await page.waitForTimeout(90)
    const issues = await page.evaluate(() => {
      const problems = []
      const rects = []
      for (const e of document.querySelectorAll('#controls button,#stick')) {
        const r = e.getBoundingClientRect()
        if (!r.width) continue
        const x = r.x + r.width / 2,
          y = r.y + r.height / 2
        const name = e.getAttribute('aria-label')
        if (
          r.left < 0 ||
          r.top < 0 ||
          r.right > innerWidth ||
          r.bottom > innerHeight ||
          !e.contains(document.elementFromPoint(x, y))
        )
          problems.push(name + ' covered')
        const radius = Math.min(r.width, r.height) / 2
        for (const b of rects)
          if (Math.hypot(b.x - x, b.y - y) < radius + b.radius - 1)
            problems.push(name + ' overlaps ' + b.name)
        rects.push({ name, x, y, radius })
      }
      return problems
    })
    assert.deepEqual(issues, [], width + 'x' + height + ' ' + issues.join(','))
    await snap('pad-' + width)
  }
  await open('?lang=zh')
  await snap('select')
  await page.tap('#fullscreen')
  await page.waitForFunction(() => document.fullscreenElement !== null)
  await page.tap('#fullscreen')
  await page.waitForFunction(() => document.fullscreenElement === null)
  await page.tap('.begin')
  await page.waitForSelector('dialog', { state: 'hidden' })
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390],
    [1024, 768],
    [390, 844],
  ])
    await layout(w, h)
  const left = await position(stick),
    right = await position(attack, 2)
  const drag = { ...left, x: left.x + 46 }
  const moving = () => page.locator(knob).evaluate((e) => e.style.transform !== '')
  const firing = () => page.locator(attack).evaluate((e) => e.classList.contains('pressed'))
  await down(left)
  await move(drag)
  assert.ok(await moving())
  await down(drag, right)
  assert.ok((await firing()) && (await moving()))
  await page.evaluate(() => dispatchEvent(new Event('resize')))
  assert.ok(await moving())
  await end('touchCancel')
  assert.ok(!(await moving()) && !(await firing()))
  await down(drag)
  await down(drag, await position(first, 2))
  await end()
  await page.waitForSelector(first + '.armed')
  assert.ok(!(await moving()))
  await page.tap(first)
  await page.waitForSelector(first + '.armed', { state: 'detached' })
  await down(drag)
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  assert.ok(!(await moving()))
  await end()
  await page.waitForSelector('dialog[open] #fullscreen')
  await page.tap('#close')
  await down(drag)
  assert.ok(await moving())
  await end()
  assert.ok(!(await moving()))
  await page.touchscreen.tap(190, 300)
  await page.touchscreen.tap(190, 300)
  await page.waitForTimeout(320)
  assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  await open('?trial=flight&lang=en')
  await page.waitForSelector('[data-action="g"]')
  assert.equal(await page.locator('#hero-skills').isVisible(), false)
  await layout(390, 844)
  await layout(844, 390)
  await open('?trial=hydra&lang=en')
  await layout(844, 390)
  await layout(390, 844)
  await page.tap('[data-action="m"]')
  await page.waitForSelector('#atlas')
  await page.tap('#close')
  assert.deepEqual(errors, [])
  console.log(
    'Passed loading, full screen, controls, multi-touch, cancel, focus, zoom, flight, boss and map tests.',
  )
}
;(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--no-proxy-server'],
  })
  try {
    await check(browser)
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
