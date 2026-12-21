const paths = require('./paths.cjs')
// Use the actual standalone build with a deterministic clock. Suppress draws
// between checkpoints on software renderers. All movement is by browser input.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const folder = paths.qa + '/film'
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
fs.mkdirSync(folder, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader'],
  })
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 540 } })
    const errors = []
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (
        m.type() === 'error' ||
        /Radio audio unavailable|GL_INVALID|INVALID_OPERATION|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(
          m.text(),
        )
      ) {
        console.error(m.text().slice(-1600))
        errors.push(m.text().slice(-400))
      }
    })
    page.on('request', (r) => errors.push(r.url()))
    await page.evaluate(() => {
      let seed = 42,
        t = 1000,
        queue = [],
        paint = true
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      performance.now = () => t
      window.requestAnimationFrame = (fn) => queue.push(fn)
      window.draws = 0
      // Avoid issuing the many material and uniform calls on unobserved
      // frames. The actual render and frame buffer remain intact on samples.
      window.__THREE_DEVTOOLS__ = new EventTarget()
      __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: r }) => {
        if (!r.isWebGLRenderer) return
        const render = r.render.bind(r)
        r.render = (...args) => {
          if (paint) return render(...args)
        }
      })
      const gl = WebGL2RenderingContext.prototype
      for (const name of [
        'drawElements',
        'drawArrays',
        'drawArraysInstanced',
        'drawElementsInstanced',
        'copyTexSubImage2D',
        'blitFramebuffer',
        'clear',
      ]) {
        const draw = gl[name]
        gl[name] = function (...args) {
          if (paint) {
            if (name.startsWith('draw')) window.draws++
            return draw.apply(this, args)
          }
        }
      }
      window.advance = (n, render = false, dt = 250) => {
        for (let i = 0; i < n; i++) {
          paint = render && i === n - 1
          window.draws = 0
          t += dt
          for (const fn of queue.splice(0)) fn(t)
        }
        return window.draws
      }
    })
    await page.setContent(fs.readFileSync(paths.release(true), 'utf8'), { timeout: 180000 })
    const tick = (n = 1, render = false, dt = 250) => page.evaluate((a) => advance(...a), [n, render, dt])
    const gpu = process.argv.includes('--gpu')
    const fluids = page.locator('#filmFluids')
    if (await fluids.count()) {
      assert.equal(await fluids.getAttribute('aria-pressed'), 'false')
      if (gpu) {
        await fluids.click()
        assert.equal(await fluids.getAttribute('aria-pressed'), 'true')
      }
    } else assert(!gpu)
    const record = process.argv.includes('--record')
    const button = page.locator(record ? '#skip' : '#begin')
    assert.match(await page.locator('#playText').textContent(), /1:39/)
    assert(await button.isVisible())
    await button.click()
    await tick()
    assert(await page.locator('main').isHidden())
    await tick(1, !process.argv.includes('--logic'))
    await page.keyboard.press('Space')
    await tick(4)
    await page.keyboard.press('Space')
    let elapsed = 0.25
    for (const [t, name] of [
      [2, 'globe'],
      [6, 'wildlife'],
      [12, 'captain'],
      [17.75, 'strike'],
      [23, 'shark'],
      [27.5, 'quench'],
      [34.75, 'cable'],
      [39, 'spiral'],
      [44.75, 'crank'],
      ...(process.argv.includes('--clip')
        ? Array.from({ length: 11 }, (_, i) => [45.25 + i * 0.25, 'field' + String(i).padStart(2, '0')])
        : [[47, 'wind']]),
      [48.75, 'gyre'],
      [50, 'alignment'],
      [51.5, 'lensing'],
      [54, 'jet'],
      [55, 'cooling'],
      [57.25, 'meteor'],
      [58.25, 'crater'],
      [61.5, 'spout'],
      [63.25, 'drop'],
      [65.5, 'landfall'],
      [67.25, 'glass'],
      [70, 'rift'],
      [73, 'sync'],
      [74.75, 'lever'],
      [79, 'four'],
      [83, 'dark'],
      [86, 'answer'],
      [92.5, 'wave'],
      [93.25, 'collapse'],
      [95, 'title'],
      [96, 'escape'],
      [98, 'transmission'],
      [99, 'end'],
    ]) {
      const paint =
        !process.argv.includes('--logic') &&
        (only.includes(name) || (process.argv.includes('--clip') ? name.startsWith('field') : !only.length))
      const draws = await tick((t - elapsed) * 4, paint)
      elapsed = t
      if (name === 'transmission') assert(await page.locator('main').isHidden())
      if (paint || name === 'title') await page.screenshot({ path: folder + '/' + name + '.png' })
      console.log(name, t, draws)
      assert.deepEqual(errors, [])
    }
    assert(await page.locator('main').isVisible())
    if (record) {
      const link = page.locator('a[download]')
      await link.waitFor({ timeout: 30000 })
      assert.match(await link.getAttribute('href'), /^blob:/)
      console.log(await link.textContent())
    }
    await page.locator('#begin').click()
    await tick(2)
    assert(await page.locator('main').isHidden())
    // Hiding the menu alone doesn't prove the director restarted. Advance
    // the second play through the last simulation tick, including a frame
    // just shy of 99 s that rounds up to that tick.
    await tick(394)
    assert(await page.locator('main').isHidden())
    await tick(1, false, 249.999999)
    await tick()
    assert(await page.locator('main').isVisible(), 'Replay must complete and return to the menu')
    await page.locator('#begin').click()
    await tick(2)
    await page.keyboard.press('Escape')
    assert(await page.locator('main').isVisible())
    assert.deepEqual(errors, [])
    console.log('Walkthrough, pause, return to menu and replay passed.')
  } finally {
    await browser.close()
  }
})()
