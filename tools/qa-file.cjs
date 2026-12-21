const paths = require('./paths.cjs')
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader'],
  })
  try {
    const p = await browser.newPage({ offline: true, viewport: { width: 540, height: 338 } })
    const errors = [],
      requests = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('request', (r) => requests.push(r.url()))
    const html = require('node:fs').readFileSync(paths.release(), 'utf8')
    await p.setContent(html, { timeout: 90000 })
    await p.evaluate(() => {
      for (const [i, v] of [
        [6, 0],
        [7, 0.45],
      ]) {
        const el = document.querySelectorAll('input')[i]
        el.value = v
        el.dispatchEvent(new Event('input'))
      }
    })
    await p.keyboard.press('Space')
    await p.waitForFunction(() => document.getElementById('mode').textContent === 'Motorboat', null, {
      timeout: 90000,
    })
    await p.keyboard.down('w')
    await p.waitForFunction(() => +document.getElementById('speed').textContent > 0, null, { timeout: 90000 })
    await p.keyboard.up('w')
    await p.keyboard.press('t')
    assert(await p.locator('aside').isVisible())
    console.log(
      'Local file ready with WebGL2',
      await p.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')),
      await p.locator('#speed').textContent(),
      'm/s',
    )
    await p.evaluate(() => {
      document.querySelector('#eco').click()
      document.querySelector('#sample').click()
    })
    await p.waitForFunction(() => document.getElementById('meter').textContent.includes('medians'), null, {
      timeout: 120000,
    })
    console.log(await p.locator('#meter').textContent())
    assert.deepEqual(requests, [])
    assert.deepEqual(errors, [])
    console.log('No external requests or errors')
  } finally {
    await browser.close()
  }
})()
