const paths = require('./paths.cjs')
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const intro = process.argv.includes('--launch')
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    const p = await b.newPage({ offline: true, viewport: { width: 980, height: 716 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('request', (r) => {
      if (!r.url().startsWith('data:')) errors.push(r.url())
    })
    await p.setContent(readFileSync(intro ? paths.qa + '/Intro.html' : paths.qa + '/Scenes.html', 'utf8'), {
      timeout: 120000,
    })
    const frames = await p.locator('#frame').evaluate((el) => +el.max + 1)
    assert(intro ? frames === 22 : frames >= 23)
    for (let i = 0; i < frames; i++) {
      const [w, h, idx] = await p.evaluate(async () => {
        const im = document.getElementById('shot')
        await im.decode()
        return [im.naturalWidth, im.naturalHeight, +document.getElementById('frame').value]
      })
      assert.deepEqual([w, h, idx], intro ? [880, 550, i] : [800, 500, i])
      if (i === 11) await p.screenshot({ path: paths.qa + '/viewport.png' })
      if (i % 2) await p.keyboard.press('ArrowRight')
      else if (i < frames - 1) await p.locator('#next').click()
    }
    assert(await p.locator('#next').isDisabled())
    await p.locator('#prev').click()
    assert.equal(await p.locator('#frame').inputValue(), String(frames - 2))
    await p.keyboard.press('ArrowLeft')
    assert.equal(await p.locator('#frame').inputValue(), String(frames - 3))
    if (intro) {
      await p.locator('#listen').click()
      await p.waitForFunction(() => document.querySelector('audio').ended, null, { timeout: 12000 })
      assert(await p.locator('#next').isDisabled())
      await p.locator('#listen').click()
      await p.waitForFunction(
        () => !document.querySelector('audio').paused && document.querySelector('#frame').value === '1',
      )
      await p.keyboard.press('ArrowRight')
      assert(await p.evaluate(() => document.querySelector('audio').paused))
      console.log('Audio playback, last shot, replay and manual pause passed.')
    }
    assert.deepEqual(errors, [])
    console.log('Offline review passed,', frames, 'stills, both buttons and key navigation.')
  } finally {
    await b.close()
  }
})()
