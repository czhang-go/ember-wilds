// Optional browser integration checks. Start Vite first, then run with Playwright and Chrome.
const { chromium, webkit, devices } = require('playwright')
const iphone = process.env.WEBKIT === '1'
const assert = require('node:assert/strict')
const url = process.argv[2] ?? 'http://127.0.0.1:5173/'
async function check(browser) {
  const page = await browser.newPage(
    iphone
      ? devices['iPhone 13']
      : {
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        },
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(iphone ? 60000 : 9000)
  const cdp = iphone ? null : await page.context().newCDPSession(page)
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
    await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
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
  if (!iphone) {
    await page.tap('#fullscreen')
    await page.waitForFunction(() => document.fullscreenElement !== null)
    await page.tap('#fullscreen')
    await page.waitForFunction(() => document.fullscreenElement === null)
  }
  await page.tap('.begin')
  await page.waitForSelector('dialog', { state: 'hidden' })
  assert.ok(
    await page.evaluate(() =>
      ['gesturestart', 'gesturechange'].every(
        (name) => !document.dispatchEvent(new Event(name, { cancelable: true })),
      ),
    ),
  )
  await page.tap('[data-action="i"]')
  await page.waitForSelector('.gear-grid')
  assert.equal(await page.locator('.gear-grid li').count(), 9)
  assert.equal(await page.locator('.gear-grid .empty').count(), 7)
  await snap('gear')
  await page.tap('#close')
  await page.tap('[data-action="r"]')
  await page.tap('[data-action="i"]')
  assert.match(await page.locator('.gear-grid .current').innerText(), /连弩/)
  await page.tap('#close')
  await page.tap('[data-action="r"]')
  if (iphone) {
    // Rotate and vary the space available under Safari's browser bars.
    for (const [w, h] of [
      [390, 664],
      [844, 390],
      [844, 338],
      [390, 844],
    ]) {
      await layout(w, h)
      await page.touchscreen.tap(w / 2, h / 2)
      await page.touchscreen.tap(w / 2, h / 2)
      await page.waitForTimeout(320)
      assert.deepEqual(
        await page.evaluate(() => {
          const v = visualViewport
          const rect = document.querySelector('#hud').getBoundingClientRect()
          return [v.scale, v.width, v.height, rect.width, rect.height]
        }),
        [1, w, h, w, h],
      )
    }
    assert.deepEqual(errors, [])
    console.log('Passed WebKit iPhone layout, gesture cancellation, rotation and double-tap checks.')
    return
  }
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
  const skill = await position(first, 2)
  await down(skill)
  await end('touchCancel')
  assert.equal(await page.locator(first + '.aiming').count(), 0)
  await down(skill)
  await move({ ...skill, x: skill.x - 120 })
  await page.waitForSelector(first + '.discard')
  await end()
  assert.ok(await page.locator(first).isEnabled())
  await down(drag)
  await down(drag, skill)
  await move(drag, { ...skill, x: skill.x - 24, y: skill.y - 18 })
  await page.waitForSelector(first + '.aiming')
  assert.ok(await moving())
  await page.waitForTimeout(300)
  await snap('aim')
  await end()
  await page.waitForSelector(first + ':disabled')
  const self = '#hero-skills button:last-child'
  await down(await position(self))
  await page.waitForSelector(self + '.aiming')
  assert.ok(await page.locator(self).isEnabled())
  await end()
  await page.waitForSelector(self + ':disabled')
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
  await page.touchscreen.tap(260, 420)
  await page.touchscreen.tap(260, 420)
  await cdp.send('Input.synthesizePinchGesture', {
    x: 260,
    y: 420,
    scaleFactor: 2,
    gestureSourceType: 'touch',
  })
  await page.waitForTimeout(320)
  assert.equal(await page.evaluate(() => visualViewport.scale), 1)
  // Reproduce a browser that ignores viewport limits. Both canvases must fit
  // the *visible* area even when the layout viewport never receives resize.
  await page.evaluate(() => {
    const meta = document.querySelector('meta[name=viewport]')
    if (!meta.content.includes('maximum-scale=1')) throw Error('Missing mobile zoom limit')
    meta.content = 'width=device-width,initial-scale=1,maximum-scale=5,user-scalable=yes'
  })
  // Chrome reapplies updated viewport constraints on a layout resize.
  await page.setViewportSize({ width: 390, height: 843 })
  await page.waitForFunction(() => innerHeight === 843)
  async function forceScale(scale) {
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: scale })
    await page.waitForFunction((s) => {
      const v = visualViewport
      return (
        Math.abs(s - v.scale) < 0.01 &&
        ['#hud', 'body > canvas:not(#hud)'].every((selector) => {
          const r = document.querySelector(selector).getBoundingClientRect()
          return (
            Math.abs(r.x - v.offsetLeft) < 1 &&
            Math.abs(r.y - v.offsetTop) < 1 &&
            Math.abs(r.width - v.width) < 1 &&
            Math.abs(r.height - v.height) < 1
          )
        })
      )
    }, scale)
  }
  await forceScale(2)
  await layout(390, 843)
  await snap('zoom-protection')
  await forceScale(1)
  await layout(844, 390)
  await forceScale(2)
  await layout(844, 390)
  await snap('zoom-wide')
  await page.tap('[data-action="h"]')
  await page.waitForSelector('dialog[open]')
  assert.ok(
    await page.evaluate(() => {
      const rect = document.querySelector('dialog').getBoundingClientRect()
      const v = visualViewport
      return (
        rect.left >= v.offsetLeft &&
        rect.top >= v.offsetTop &&
        rect.right <= v.offsetLeft + v.width &&
        rect.bottom <= v.offsetTop + v.height
      )
    }),
  )
  await page.tap('#close')
  await forceScale(1)
  await open('?trial=gear&lang=en')
  await page.tap('[data-action=i]')
  assert.equal(await page.locator('.gear-grid button').count(), 5)
  await snap('armory')
  await page.tap('[data-weapon=triple]')
  await page.waitForSelector('[data-action="attack"][aria-label="Tri-bow"]')
  await page.tap('[data-action=r]')
  await page.waitForSelector('[data-action="attack"][aria-label="Spear"]')
  await page.tap('[data-action=i]')
  await page.tap('[data-weapon=axe]')
  await page.waitForSelector('[data-action="attack"][aria-label="Axe"]')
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
  const browser = iphone
    ? await webkit.launch()
    : await chromium.launch({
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
