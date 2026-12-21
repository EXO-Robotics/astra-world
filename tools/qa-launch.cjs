const paths = require('./paths.cjs')
// Exercise the inline production file offline. Clock control advances
// through unobserved frames without changing player or cinematic state.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const folder = paths.qa
fs.mkdirSync(folder, { recursive: true })
const shots = [
  [0, 'ready'],
  [0.97, 'enter'],
  [2.43, 'soldier'],
  [4.6, 'sun'],
  [8.4, 'spires'],
  [10.7, 'targets'],
  [12.38, 'turn'],
  [14.48, 'warning'],
  [17.46, 'earth'],
  [18.78, 'touch'],
  [18.97, 'press'],
  [19.64, 'doors'],
  [20.13, 'wave'],
  [20.43, 'jolt'],
  [20.68, 'snag'],
  [20.76, 'tumble'],
  [20.85, 'release'],
  [21, 'breach'],
  [21.2, 'pitch'],
  [21.32, 'catch'],
  [21.53, 'snap'],
  [21.88, 'swallowed'],
  [22.4, 'dive'],
  [22.83, 'splash'],
  [24.25, 'pilot'],
]
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader'],
  })
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 880, height: 550 } })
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
            window.draws++
            return draw.apply(this, args)
          }
        }
      }
      const start = AudioBufferSourceNode.prototype.start
      window.lines = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 23.9 && this.buffer.duration < 24.1)
          lines.push([this.context.state, this.buffer.duration, ...args])
        return start.apply(this, args)
      }
      window.advance = (seconds, render) => {
        let n = Math.max(1, Math.ceil(seconds * 5))
        for (let i = 0; i < n; i++) {
          paint = render && i === n - 1
          t += (seconds * 1000) / n
          for (const fn of queue.splice(0)) fn(t)
        }
      }
    })
    await page.setContent(fs.readFileSync(paths.release(), 'utf8'))
    console.log('Package loaded')
    const move = (t, render = false) => page.evaluate(([t, draw]) => advance(t, draw), [t, render])
    const read = (id) => page.locator('#' + id).textContent()
    let last = 0
    const select = process.argv.slice(2)
    for (const [sec, name] of shots) {
      const render = select.length === 0 || select.includes(name)
      await move(sec - last, render)
      last = sec
      if (render) await page.screenshot({ path: folder + '/' + name + '.png' })
      assert.deepEqual(errors, [])
      console.log(name, await read('line'), await read('mode'), await read('prompt'))
      if (name === 'ready') {
        assert(await page.locator('#begin').isVisible())
        const before = await page.evaluate(() => window.draws)
        await move(0.4, true)
        assert.equal(await page.evaluate(() => window.draws), before, 'GPU drawing while waiting')
        await page.locator('#begin').click()
        await page.evaluate(() => {
          for (const label of ['Fire %', 'Briefing width %']) {
            const input = Array.from(document.querySelectorAll('aside label'))
              .find((el) => el.textContent.startsWith(label))
              .querySelector('input')
            const start = input.value
            for (const v of [0, start]) {
              input.value = v
              input.dispatchEvent(new Event('input'))
            }
          }
        })
      }
      if (name === 'soldier' || name === 'earth') assert.equal(await read('speaker'), 'Captain')
      if (name === 'soldier') assert.match(await read('line'), /soldier/)
      if (name === 'targets') assert.match(await read('line'), /gravity beacons/)
      if (name === 'earth') assert.match(await read('line'), /counting on you/)
      if (name === 'press' || name === 'catch') assert.equal(await read('line'), '')
    }
    assert.equal(await read('mode'), 'Motorboat')
    const voice = await page.evaluate(() => lines)
    assert(
      voice.some((s) => s[0] === 'running'),
      'no decoded radio speech',
    )
    console.log('Embedded speech detected', voice[0])
    await page.keyboard.down('w')
    await move(0.65)
    await page.keyboard.up('w')
    assert(+(await read('speed')) > 0)
    await page.keyboard.press('r')
    await move(0.1)
    await page.keyboard.press('Enter')
    await move(4)
    assert.match(await read('line'), /Sun/)
    await page.keyboard.press('p')
    await move(7)
    assert.match(await read('line'), /Sun/)
    await page.keyboard.press('p')
    await move(0.35)
    await page.keyboard.press('Space')
    await move(0.25)
    assert.equal(await read('mode'), 'Motorboat')
    await page.keyboard.press('r')
    await move(0.1)
    await page.evaluate(() => {
      window.pad = {
        connected: true,
        mapping: 'standard',
        index: 0,
        id: 'Xbox',
        axes: [0, 0, 0, 0],
        buttons: [
          { pressed: true, value: 1 },
          { pressed: false, value: 0 },
        ],
      }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
    })
    await move(0.15)
    await page.evaluate(() => (window.pad.buttons[0].pressed = false))
    await move(1.5)
    assert.match(await read('line'), /soldier/)
    await page.evaluate(() => (window.pad.buttons[1].pressed = true))
    await move(0.1)
    assert.equal(await read('mode'), 'Motorboat')
    assert.deepEqual(errors, [])
    console.log(
      'Intro to helm, voice decode, captions, restart, pause, keyboard skip and simulated controller start/skip passed.',
    )
  } finally {
    await browser.close()
  }
})()
