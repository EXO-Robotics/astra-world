const finaleShots = require('./finale-shots.cjs')
const paths = require('./paths.cjs')
// Play the shipped HTML offline. Advance the clock through uninspected
// intervals, rasterize real checkpoint frames, collect console errors.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const mode = process.argv[2] || 'route'
const before = process.argv.includes('--before')
const approachOnly = process.argv.includes('--approach')
const lastPass = process.argv.includes('--last-passage')
const folder = paths.qa + (before ? '/baseline' : '')
fs.mkdirSync(folder, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader'],
  })
  try {
    const small = mode === 'ldr'
    const page = await browser.newPage({
      offline: true,
      viewport:
        mode === 'steam' || mode === 'sea'
          ? { width: 960, height: 600 }
          : mode === 'vapor' || mode === 'reel' || mode === 'breach'
            ? { width: 640, height: 400 }
            : small ||
                mode === 'spill' ||
                mode === 'hands' ||
                mode === 'physics' ||
                mode === 'story' ||
                mode === 'weather' ||
                mode === 'pad'
              ? { width: 800, height: 500 }
              : { width: 1080, height: 675 },
    })
    page.setDefaultTimeout(180000)
    const errors = []
    page.on('console', (m) => {
      if (
        m.type() === 'error' ||
        /GL_INVALID|INVALID_OPERATION|GL_OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE/.test(m.text())
      ) {
        console.error(m.text().slice(-1300))
        errors.push(m.text())
      }
    })
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('request', (r) => errors.push(r.url()))
    await page.evaluate((small) => {
      let seed = 43,
        t = 1000,
        queue = [],
        paint = true
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      performance.now = () => t
      window.requestAnimationFrame = (fn) => queue.push(fn)
      const proto = WebGL2RenderingContext.prototype
      const ext = proto.getExtension
      proto.getExtension = function (name) {
        if (small && name.includes('color_buffer')) return null
        return ext.call(this, name)
      }
      for (const name of [
        'drawElements',
        'drawArrays',
        'drawArraysInstanced',
        'drawElementsInstanced',
        'copyTexSubImage2D',
        'blitFramebuffer',
        'clear',
      ]) {
        const draw = proto[name]
        proto[name] = function (...args) {
          if (paint) return draw.apply(this, args)
        }
      }
      window.stepQA = (frames, render, ms = 250) => {
        paint = render
        for (let i = 0; i < frames; i++) {
          t += ms
          for (const fn of queue.splice(0)) fn(t)
        }
      }
    }, small)
    await page.setContent(fs.readFileSync(paths.release(false, before), 'utf8'), { timeout: 120000 })
    const tick = (n, render = false) => page.evaluate((a) => window.stepQA(...a), [n, render])
    async function finishActivation() {
      if (before || process.argv.includes('--archive')) return
      for (let n = 0; n < 16 && /Projector firing|Gravity field engaged/.test(await text('prompt')); n++)
        await tick(1)
    }
    const key = async (k, n = 0) => {
      await page.keyboard.down(k)
      if (n) await tick(n)
      await page.keyboard.up(k)
    }
    const text = (id) => page.locator('#' + id).textContent()
    const shot = async (name, n = 1) => {
      if (
        process.argv.includes('--few') &&
        !/^(swell|climbWave|tidal|lip|rescue|drawOff|black|reset)$/.test(name)
      ) {
        await tick(n)
        return
      }
      if (
        lastPass &&
        !/^(array|release|eruption|drain|swell|climbWave|tidal|lip|rescue|drawOff|eclipse9|plunge|black|reset)$/.test(
          name,
        )
      ) {
        await tick(n)
        return
      }
      if (n > 1) await tick(n - 1)
      if (mode === 'story' && /^(bay|turn|dock|climb$|lever|guide)/.test(name)) {
        await tick(1)
        return
      }
      await tick(1, true)
      assert.deepEqual(errors, [])
      if (name === 'black') {
        const brightest = await page.evaluate(() => {
          const gl = document.querySelector('canvas').getContext('webgl2')
          const texels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4)
          gl.readPixels(
            0,
            0,
            gl.drawingBufferWidth,
            gl.drawingBufferHeight,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            texels,
          )
          let max = 0
          for (let i = 0; i < texels.length; i += 4)
            max = Math.max(max, texels[i], texels[i + 1], texels[i + 2])
          return max
        })
        assert.equal(brightest, 0, 'fade did not finish')
      }
      const keep =
        mode === 'physics' ||
        mode === 'story' ||
        mode === 'steam' ||
        mode === 'solar' ||
        mode === 'stairs' ||
        mode === 'sea' ||
        mode === 'pad' ||
        mode === 'route' ||
        mode === 'weather' ||
        name === 'world' ||
        name === 'eclipse9' ||
        name === 'black'
      if (keep)
        await page.screenshot({ path: folder + '/' + (small ? 'ldr-' : '') + name + '.png', timeout: 120000 })
      console.log(name, await text('phase'), await text('prompt'))
    }
    // Real movement events with a rightward yaw correction on ascent and
    // the opposite correction after turning around. No game-state injection.
    async function curve(up, n = 60) {
      const arrow = up ? 'ArrowRight' : 'ArrowLeft'
      await page.keyboard.down('w')
      for (let i = 0; i < n; i++) {
        if (i % 2) await page.keyboard.down(arrow)
        await tick(1)
        if (i % 2) await page.keyboard.up(arrow)
      }
      await page.keyboard.up('w')
    }
    if (mode === 'wildlife') {
      const requested = process.argv.slice(3).filter((a) => !a.startsWith('--'))
      const capture = async (name, n) => {
        if (requested.length && !requested.includes(name)) return tick(n)
        if (n > 1) await tick(n - 1)
        await tick(1, true)
        assert.deepEqual(errors, [])
        await page.screenshot({ path: folder + '/' + name + '.png', timeout: 120000 })
        console.log('Rendered', name)
      }
      await key('Space')
      await tick(1)
      await key('v')
      await key('h')
      await capture('shoal', 9)
      assert.equal(await text('phase'), 'Water world')
      await capture('channel', 10)
      await capture('reef', 10)
      await capture('banking', 18)
      await capture('glide', 26)
      await page.evaluate(() => document.getElementById('eco').click())
      await capture('ecoLife', 14)
      await key('v')
      await key('h')
      await key('w', 4)
      assert(+(await text('speed')) > 5)
      assert.equal(await text('mode'), 'Motorboat')
      assert.deepEqual(errors, [])
      console.log('Offline water world, low preset, return to helm and throttle passed.')
      return
    }
    if (mode === 'spill' || mode === 'hands') {
      const step = (n = 1, paint = false, ms = 50) =>
        page.evaluate((a) => window.stepQA(...a), [n, paint, ms])
      const drag = async (dx, dy) => {
        await page.mouse.move(400, 250)
        await page.mouse.down()
        await page.mouse.move(400 + dx, 250 + dy)
        await page.mouse.up()
      }
      const sample = async (name, n = 1, ms = 50) => {
        if (n > 1) await step(n - 1, false, ms)
        const wanted = process.argv.slice(3).filter((a) => !a.startsWith('--'))
        const paint = wanted.length === 0 || wanted.includes(name)
        await step(1, paint, ms)
        if (paint) {
          assert.deepEqual(errors, [])
          await page.screenshot({ path: folder + '/' + name + '.png', timeout: 120000 })
          console.log('Rendered', name, await text('speed'), await text('mode'))
        }
      }
      if (mode === 'spill' && process.argv.includes('--controller')) {
        await page.evaluate(() => {
          window.skiffPad = {
            connected: true,
            mapping: 'standard',
            index: 0,
            id: 'Xbox Wireless Controller',
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
          }
          Object.defineProperty(navigator, 'getGamepads', { value: () => [window.skiffPad] })
        })
        const pad = (buttons) =>
          page.evaluate(
            (keys) =>
              window.skiffPad.buttons.forEach((k, i) => {
                k.pressed = keys.includes(i)
                k.value = +k.pressed
              }),
            buttons,
          )
        await step()
        await pad([1])
        await step()
        await pad([])
        await step(6)
        assert.equal(await text('mode'), 'Motorboat')
        await pad([7, 10])
        await sample('running', 12)
        assert.equal(await text('boostKey'), 'L3')
        assert.equal(await text('boostLabel'), 'Boost')
        assert(+(await text('speed')) > 20)
        await pad([])
        await sample('quenched', 27)
        assert(+(await text('speed')) < 1)
        assert.equal(await text('heat'), '0%')
        await key('t')
        const slider = page.locator('label').filter({ hasText: 'Coolant splash' }).locator('input')
        assert.equal(await slider.inputValue(), '1')
        await slider.fill('0')
        await key('t')
        await step(2)
        assert.deepEqual(errors, [])
        console.log('Default helm, pad boost, coast, safe temperature and overflow tuner passed offline.')
        return
      }
      await key('Space')
      await key('h')
      if (mode === 'spill') {
        await step(6)
        if (!process.argv.includes('--helm')) await drag(0, 104)
        await page.keyboard.down('w')
        await page.keyboard.down('Shift')
        await sample('surge', 7)
        await sample('spill', 5)
        await page.keyboard.up('Shift')
        await page.keyboard.up('w')
        await sample('brake', 9)
        await sample('beads', 8)
        await sample('steam', 11)
        await sample('glass', 24)
        await drag(-240, 40)
        await sample('cooled', 6)
        await drag(240, -40)
        await sample('hot', 42)
        await sample('melt', 166)
        await key('r')
        await key('Space')
        await key('h')
        await step(6)
        await drag(-115, 55)
        await page.keyboard.down('w')
        await step(14)
        await page.keyboard.down('d')
        await sample('heel', 13)
        await page.keyboard.up('d')
        await page.keyboard.up('w')
        await sample('port', 17)
      } else {
        await tick(1)
        await key('v')
        await sample('pass', 17, 250)
        await sample('wing', 12, 250)
        await key('v')
        await key('w', 36)
        await tick(1)
        await key('f', 1)
        await sample('reel')
        await key('e')
        await sample('catch', 4)
        await sample('link', 6)
        await sample('stow', 7)
        await step(18)
        assert.equal(await text('heatMode'), 'Cable linked')
        await curve(true, 24)
        await sample('treads')
        await curve(true, 36)
        await sample('handle')
        assert.match(await text('prompt'), /Prime/)
        await page.keyboard.down('e')
        await sample('prime', 11)
        await step(20)
        await page.keyboard.up('e')
        await key('e', 1)
        await key('e', 1)
        await key('e')
        await sample('tap', 2)
        for (let i = 0; i < 3; i++) await key('e', 1)
        await sample('release', 4)
        await sample('wind', 20)
        await finishActivation()
        assert.equal(await page.locator('#progress .lit').count(), 1)
        await key('q', 1)
        await curve(false, 62)
        assert.match(await text('prompt'), /Board/)
        await key('f', 1)
        assert.equal(await text('mode'), 'Motorboat')
      }
      assert.deepEqual(errors, [])
      console.log('Offline ' + mode + ' path passed')
      return
    }
    if (mode === 'physics') {
      const step = (n = 1, paint = false, ms = 50) =>
        page.evaluate((a) => window.stepQA(...a), [n, paint, ms])
      const drag = async (dx, dy) => {
        await page.mouse.move(400, 250)
        await page.mouse.down()
        await page.mouse.move(400 + dx, 250 + dy)
        await page.mouse.up()
      }
      const sample = async (name, n, ms = 50) => {
        if (n > 1) await step(n - 1, false, ms)
        const paint =
          process.argv.length === 3 ||
          process.argv.slice(3).filter((a) => !a.startsWith('--')).length === 0 ||
          process.argv.includes(name)
        await step(1, paint, ms)
        if (paint) {
          assert.deepEqual(errors, [])
          await page.screenshot({ path: folder + '/' + name + '.png', timeout: 120000 })
          console.log('Rendered', name, await text('speed'), await text('mode'))
        }
      }
      await key('Space')
      await key('h')
      await sample('crossing', 11, 250)
      await sample('sounding', 4, 250)
      await drag(-115, -80)
      await sample('cloud', 39, 250)
      await key('r')
      await key('Space')
      await key('h')
      await drag(0, 183)
      await sample('pool', 12)
      await page.keyboard.down('w')
      await page.keyboard.down('Shift')
      await step(7)
      await page.keyboard.down('d')
      await sample('bank', 11)
      await drag(0, -152)
      await sample('power', 8)
      await page.keyboard.up('Shift')
      await page.keyboard.up('w')
      await page.keyboard.up('d')
      await drag(392, 117)
      await drag(391, 0)
      await sample('astern', 5)
      await key('r')
      await key('Space')
      await key('w', 36)
      await tick(1)
      assert.match(await text('prompt'), /Step ashore/)
      await key('f')
      await key('e', 1)
      await tick(6)
      assert.equal(await text('heatMode'), 'Cable linked')
      await curve(true, 60)
      assert.match(await text('prompt'), /Prime/)
      await key('e', 5)
      for (let i = 0; i < 6; i++) await key('e', 1)
      await key('h')
      await sample('pressure', 18)
      await sample('rebound', 17)
      await key('h')
      await key('q', 1)
      await curve(false, 62)
      assert.match(await text('prompt'), /Board/)
      await key('f', 1)
      assert.equal(await text('mode'), 'Motorboat')
      assert.deepEqual(errors, [])
      console.log('Steer, boost, brake, free ascent, ignition, return and boarding passed.')
      return
    }
    if (mode === 'solar') {
      // Start at launch release. Capture quadrature and both conjunctions
      // relative to the same clock as the production telescope.
      await key('Space')
      await tick(28)
      await shot('sun')
      await key('l')
      await shot('gyre')
      assert.match(await text('prompt'), /Sunspots/)
      await key('h')
      await shot('spirals', 5)
      await key('l')
      await shot('luna')
      assert.match(await text('prompt'), /Earth and Moon/)
      await shot('farSide', 14)
      await shot('separation', 36)
      await shot('transit', 36)
      await key('h')
      await key('l', 1)
      assert.match(await text('prompt'), /Guide/)
      await key('l', 1)
      await key('w', 2)
      assert.match(await text('prompt'), /Guide/)
      await key('w', 28)
      await shot('landfall')
      assert.match(await text('prompt'), /Step ashore/)
      await key('f', 1)
      await key('e', 7)
      assert.equal(await text('coolant'), '100%')
      await curve(true)
      await key('e', 5)
      for (let k = 0; k < 6; k++) await key('e', 1)
      await tick(1)
      await finishActivation()
      assert.match(await text('hint'), /Shut down/)
      await key('q', 1)
      await curve(false, 62)
      await key('f', 1)
      assert.equal(await text('mode'), 'Motorboat')
      assert.deepEqual(errors, [])
      console.log('Solar and lunar views, steering exit, approach and first beacon passed.')
      return
    }
    if (mode === 'stairs') {
      await tick(1, true)
      await key('Space')
      await shot('skiff')
      await tick(7)
      await shot('launchFin')
      await shot('crossing')
      await shot('above')
      await shot('overBow')
      await shot('dive', 2)
      await key('w', 28)
      await key('f', 1)
      await shot('socket')
      assert.match(await text('prompt'), /E Attach coolant/)
      await page.mouse.click(0.74 * page.viewportSize().width, 0.37 * page.viewportSize().height)
      await shot('link')
      assert.equal(await text('heatMode'), 'Filling')
      await shot('pressurized', 6)
      assert.equal(await text('coolant'), '100%')
      await curve(true, 24)
      await shot('wayUp')
      const h = +(await text('speed'))
      assert(h > 6 && h < 16)
      await curve(true, 36)
      await page.mouse.dblclick(50, 180)
      await shot('switch')
      assert.match(await text('prompt'), /Prime projector/)
      await page.mouse.move(0.5 * page.viewportSize().width, 0.5 * page.viewportSize().height)
      await page.mouse.down()
      await tick(5)
      await page.mouse.up()
      assert.match(await text('prompt'), /Release, then tap/)
      for (let i = 0; i < 6; i++) {
        await page.mouse.click(0.5 * page.viewportSize().width, 0.5 * page.viewportSize().height)
        if (i === 2) await shot('winding')
        else await tick(1)
      }
      await finishActivation()
      assert.match(await text('hint'), /Shut down/)
      await shot('online')
      await key('q', 1)
      await curve(false, 30)
      await shot('wayDown')
      assert(+(await text('speed')) > 5 && +(await text('speed')) < 17)
      await curve(false, 32)
      await shot('returned')
      assert.match(await text('prompt'), /F Board/)
      await key('f', 1)
      assert.equal(await text('mode'), 'Motorboat')
      assert.deepEqual(errors, [])
      console.log('Attached, used forward and arrow-key steering both ways and returned to boat.')
      return
    }
    if (mode === 'sea') {
      const preview = async (level) =>
        page.evaluate((level) => {
          const r = document.querySelectorAll('input')[18]
          if (!r.parentElement.textContent.includes('Sea preview')) throw new Error('Missing sea preview')
          r.value = level
          r.dispatchEvent(new Event('input'))
        }, level)
      await tick(1, true)
      await key('Space')
      await tick(34)
      await key('h')
      await page.mouse.move(480, 240)
      await page.mouse.down()
      await page.mouse.move(480, 286)
      await page.mouse.up()
      for (const level of [0, 1, 2, 3, 4]) {
        await preview(level)
        await page.evaluate(() => window.stepQA(1, true, 0))
        assert.deepEqual(errors, [])
        await page.screenshot({ path: folder + '/sea' + level + '.png', timeout: 120000 })
        console.log('Frozen view, sea level', level)
      }
      await key('h')
      await preview(-1)
      await page.keyboard.down('w')
      await page.keyboard.down('Shift')
      await tick(4)
      await shot('boost')
      assert.equal(await text('boostLabel'), 'Boost')
      assert(+(await text('speed')) > 25)
      assert.equal(await text('boostKey'), 'Shift')
      await page.keyboard.up('Shift')
      await tick(20)
      await page.keyboard.up('w')
      assert.match(await text('prompt'), /F Step ashore/)
      assert.equal(await text('boostPct'), '100%')
      await key('f', 1)
      assert.equal(await text('mode'), 'Elevation')
      assert(!(await page.locator('#nitrous').isVisible()))
      assert.deepEqual(errors, [])
      console.log('Keyboard boost, release, refill, dock and disembarkation passed.')
      return
    }
    if (mode === 'steam') {
      await key('Space')
      await tick(28)
      await key('h')
      await shot('helm', 9)
      await page.mouse.move(505, 258)
      await page.mouse.down()
      await page.mouse.move(405, 195)
      await page.mouse.up()
      await shot('peeling', 3)
      await shot('wakes', 4)
      await shot('winding', 4)
      await shot('flash', 3)
      await shot('rising', 4)
      await shot('cyclone', 6)
      await key('a', 1)
      await key('w', 32)
      await shot('closer', 4)
      await shot('closerBoil', 6)
      await shot('closerAfter', 6)
      assert.deepEqual(errors, [])
      return
    }
    if (mode === 'vapor' || mode === 'reel' || mode === 'breach') {
      // Sample a real, fixed-step storm cycle with audio from the game clock.
      const fps = mode === 'vapor' ? 8 : 10,
        seconds = mode === 'vapor' ? 7 : mode === 'breach' ? 3.6 : 10
      await page.evaluate((seconds) => {
        window.AudioContext = class {
          constructor() {
            return (window.mix = new OfflineAudioContext(2, 44100 * seconds, 44100))
          }
        }
        const r = document.querySelectorAll('input')[6]
        r.value = 0
        r.dispatchEvent(new Event('input'))
      }, seconds)
      await tick(1, true)
      if (mode === 'breach') {
        await key('Space')
        await tick(4)
      } else if (mode === 'vapor') {
        // Follow the second cycle from open water between the launch and 04.
        await key('Space')
        await tick(60)
        await key('a', 1)
        await key('w', 32)
        await page.mouse.move(405, 253)
        await page.mouse.down()
        await page.mouse.move(369, 151)
        await page.mouse.up()
      } else {
        await key('Space')
        await tick(28)
        await page.mouse.move(455, 213)
        await page.mouse.down()
        await page.mouse.move(335, 133)
        await page.mouse.up()
      }
      await key('h')
      await key('m')
      await page.evaluate(
        ([fps, seconds]) => {
          const ctx = window.mix
          window.points = Array.from({ length: seconds * fps }, (_, i) => ctx.suspend((i + 0.1) / fps))
          window.result = ctx.startRendering()
        },
        [fps, seconds],
      )
      for (let i = 0; i < seconds * fps; i++) {
        const jpeg = await page.evaluate(
          async ([i, fps]) => {
            await window.points[i]
            window.stepQA(1, true, 1000 / fps)
            const j = document.querySelector('canvas').toDataURL('image/jpeg', 0.96).split(',')[1]
            await window.mix.resume()
            return j
          },
          [i, fps],
        )
        assert(jpeg.length > 5000, 'empty game canvas')
        fs.writeFileSync(
          folder + '/' + mode + String(i).padStart(3, '0') + '.jpg',
          Buffer.from(jpeg, 'base64'),
        )
        if (i % 10 === 0) console.log('frame', i)
        assert.deepEqual(errors, [])
      }
      const encoded = await page.evaluate(async () => {
        const out = await window.result
        const pcm = new Int16Array(2 * out.length)
        for (let c = 0; c < 2; c++) {
          const channel = out.getChannelData(c)
          for (let i = 0; i < out.length; i++) pcm[i * 2 + c] = Math.round(channel[i] * 32767)
        }
        const bytes = new Uint8Array(pcm.buffer)
        const chunks = []
        for (let i = 0; i < bytes.length; i += 24576)
          chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))
        return chunks
      })
      fs.writeFileSync(
        folder + '/' + mode + '.pcm',
        Buffer.concat(encoded.map((s) => Buffer.from(s, 'base64'))),
      )
      if (mode === 'breach' && process.argv.includes('--keyboard')) {
        await key('h')
        await key('m')
        await key('w', 28)
        await key('f', 1)
        await key('e', 1)
        assert.equal(await text('heatMode'), 'Filling')
        await curve(true)
        assert.equal(await text('coolant'), '100%')
        assert.match(await text('prompt'), /Hold E Prime/)
        await key('e', 5)
        assert.match(await text('prompt'), /Release, then tap E/)
        for (let i = 0; i < 6; i++) await key('e', 1)
        await shot('keyboardActive')
        await finishActivation()
        assert.match(await text('hint'), /Hold E Shut down/)
        await key('e', 6)
        await tick(1)
        assert.match(await text('prompt'), /Hold E Prime/)
        await key('q', 1)
        await curve(false, 62)
        await key('f', 1)
        assert.equal(await text('mode'), 'Motorboat')
        assert.deepEqual(errors, [])
        console.log('Keyboard connection, hold, six taps, shutdown and return passed.')
      }
      return
    }
    if (mode === 'pad') {
      const set = async (buttons = [], axes = [], n = 1) => {
        await page.evaluate(
          ([buttons, axes]) => {
            window.pad =
              buttons === null
                ? null
                : {
                    id: window.namePS ? 'DualSense Wireless Controller 054c' : 'Xbox Wireless Controller',
                    connected: true,
                    mapping: 'standard',
                    index: 2,
                    axes: [0, 1, 2, 3].map((i) => axes[i] || 0),
                    buttons: Array.from({ length: 17 }, (_, i) => ({
                      value: +buttons.includes(i),
                      pressed: buttons.includes(i),
                    })),
                  }
          },
          [buttons, axes],
        )
        await tick(n)
      }
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'getGamepads', { value: () => [null, null, window.pad] }),
      )
      await page.evaluate(() => document.getElementById('eco').click())
      await tick(1, true)
      await key('m')
      assert.equal(await text('audio'), 'Sound on')
      await set([1])
      await set()
      assert.match(await text('prompt'), /Y Guide/)
      await set([9])
      await set()
      assert(await page.locator('#guide').isVisible())
      await shot('controller')
      await set([0])
      await set()
      assert(!(await page.locator('#guide').isVisible()))
      await set([5])
      await set()
      assert.match(await text('phase'), /Water world/)
      await set([], [0, 0, 0.55, -0.7], 4)
      await set([11])
      await set()
      assert.match(await text('phase'), /Projectors/)
      await shot('helmPad')
      await set([2])
      await set()
      assert.match(await text('prompt'), /Sunspots/)
      assert.match(await text('hint'), /X Lunar orbit/)
      await set([2])
      await set()
      assert.match(await text('prompt'), /Earth and Moon/)
      if (process.argv.includes('--orbit')) {
        // One in-game month sampled at half-second intervals via the Xbox
        // telescope control. Only the framebuffer is recorded, without the HUD.
        await page.evaluate(() => document.getElementById('detail').click())
        for (let j = 0; j < 72; j++) {
          const jpeg = await page.evaluate(() => {
            window.stepQA(1, false)
            window.stepQA(1, true)
            return document.querySelector('canvas').toDataURL('image/jpeg', 0.97).split(',')[1]
          })
          assert(jpeg.length > 5000, 'empty telescope')
          assert.deepEqual(errors, [])
          fs.writeFileSync(
            folder + '/moon' + String(j).padStart(2, '0') + '.jpg',
            Buffer.from(jpeg, 'base64'),
          )
          if (j % 18 === 0) console.log('Lunar frame', j)
        }
        await page.evaluate(() => document.getElementById('eco').click())
      }
      await set([1])
      await set()
      assert.match(await text('phase'), /Projectors/)

      await set(null)
      assert(await page.locator('#guide').isVisible())
      await page.evaluate(() => (window.namePS = true))
      await set()
      await set([1])
      await set()
      assert.match(await text('prompt'), /△ Guide/)
      await set([2])
      await set()
      assert.match(await text('hint'), /□ Lunar orbit/)
      await set([2])
      await set()
      await set([2])
      await set()
      assert.match(await text('phase'), /Projectors/)
      await key('v')
      await tick(1)
      assert.match(await text('hint'), /V Return/)
      await key('v')
      await tick(1)
      for (let i = 1; i <= 4; i++) {
        await set([3])
        await set()
        assert.match(await text('phase'), /Guide/)
        if (i === 1) {
          await set([7, 10], [], 5)
          assert.equal(await text('boostKey'), 'L3')
          assert.equal(await text('boostLabel'), 'Boost')
          assert(+(await text('speed')) > 25)
          assert(parseInt(await text('boostPct')) < 65)
          await shot('boostPad')
        }
        if (i % 2) await set([7, 10], [], 110)
        else await set([10], [0, -1], 110)
        assert.match(await text('prompt'), /✕ Step ashore/)
        assert.match(await text('phase'), new RegExp('0' + i))
        await set([0, 7])
        await set([7], [], 2)
        assert.match(await text('prompt'), /□ Attach coolant/)
        if (i === 1) await shot('hookup')
        await set([2])
        await set()
        assert.equal(await text('heatMode'), 'Filling')
        if (i === 1) await shot('attached')
        await set([], [], 6)
        assert.equal(await text('coolant'), '100%')
        // Forward throughout both legs. Apply real right-stick yaw input
        // around the curve, with only the explicit R3 and B alignment taps.
        const bend = 0.18 + (0.78 * (Math.sqrt(0.16 + (2.4 * 0.817) / 2.16) - 0.4)) / 1.2
        await set([11])
        await set()
        await set([], [0, -1, bend, 0], 22)
        await set()
        if (i === 1) await shot('climbPad')
        await set([], [0, -1, bend, 0], i === 4 ? 43 : 35)
        await set()
        assert.match(await text('prompt'), /□ Prime/)
        if (i === 1) {
          await shot('summitPad')
          await page.evaluate(() => (window.namePS = false))
          await set([11])
          await set()
          assert.match(await text('prompt'), /X Prime/)
          await shot('summitXbox')
          await page.evaluate(() => (window.namePS = true))
        }
        await set([2], [], 3)
        await set()
        assert.match(await text('prompt'), /Prime/)
        await set([2], [], 6)
        assert.match(await text('prompt'), /Release, then tap/)
        await set()
        for (let k = 1; k <= 6; k++) {
          await set([2])
          await set()
          if (k === 3 && i === 1) await shot('ratchet')
          if (k < 6) assert.equal(await page.locator('#progress .lit').count(), i - 1)
        }
        if (i === 1) await shot('recoil')
        await finishActivation()
        assert.match(await text('hint'), /Shut down/)
        assert.equal(await page.locator('#progress .lit').count(), i)
        await set([1])
        await set()
        await set([], [0, -1, -bend, 0], 28)
        await set()
        assert(+(await text('speed')) < 16 && +(await text('speed')) > 5)
        if (i === 1) {
          await shot('descentPad')
          await set([], [], 200)
          assert.equal(await text('heat'), '0%')
          assert.equal(await text('heatMode'), 'Cable linked')
        }
        await set([], [0, -1, -bend, 0], 30)
        await set()
        assert.match(await text('prompt'), /✕ Board/)
        await set([0])
        await set()
        if (i < 4) assert.equal(await text('heatMode'), 'Water cooling')
        console.log('Returned from port', i)
      }
      assert(!(await page.locator('main').isVisible()))
      await tick(171)
      assert(await page.locator('#replay').isVisible())
      await set([0])
      await set()
      assert.match(await text('prompt'), /Mission briefing/)
      await set([0])
      await set()
      await set([8], [], 7)
      await set()
      assert.match(await text('prompt'), /Mission briefing/)
      assert.deepEqual(errors, [])
      console.log(
        'Controller journey, prompts, disconnect, manual look, lever debounce, ending and restart passed.',
      )
      return
    }
    if (mode === 'story' && !lastPass) {
      // Same lens, idle skiff. No game-state injection for the effects pass.
      await tick(1, true)
      await key('Space')
      await key('h')
      await key('l')
      await shot('gyre', 12)
      await key('l')
      await key('l')
      await page.mouse.move(407, 257)
      await page.mouse.down()
      await page.mouse.move(369, 202)
      await page.mouse.up()
      await shot('plume', 15)
      await page.mouse.move(407, 257)
      await page.mouse.down()
      await page.mouse.move(322, 232)
      await page.mouse.up()
      await shot('fall', 15)
      await shot('boil', 9)
      await shot('twist', 8)
      await key('r')
    }
    if (mode === 'weather')
      await page.evaluate(() => {
        const e = document.querySelectorAll('input')[6]
        e.value = 0
        e.dispatchEvent(new Event('input'))
      })
    if (small) await page.evaluate(() => document.getElementById('eco').click())
    await tick(1, true)
    await key('Space')
    if (mode === 'weather' || small) await tick(10)
    else await shot('bay', 10)
    if (mode === 'weather') await tick(18)
    else await shot('helm', 18)
    await key('h')
    if (mode === 'weather') await tick(1)
    else await shot('sea')
    if (mode === 'weather') {
      await page.mouse.move(505, 258)
      await page.mouse.down()
      await page.mouse.move(380, 178)
      await page.mouse.up()
      await shot('draw')
      await tick(9)
      for (let i = 0; i < 14; i++) await shot('boil' + i, i === 0 ? 1 : 2)
      return
    }
    await key('v')
    await shot('world')
    await key('v')
    await key('h')
    for (let i = 0; i < 4; i++) {
      if (i > 0) {
        await key('g')
        await key('w', 16)
        if (i === 1) await shot('turn')
      }
      if (i === 0 && mode === 'story') {
        await key('w', 10)
        await shot('jet')
        if (approachOnly) {
          assert.deepEqual(errors, [])
          return
        }
        await key('w', 25)
      } else await key('w', i === 0 ? 36 : 100)
      await shot('dock' + (i + 1))
      assert.match(await text('prompt'), /Step ashore/)
      assert.match(await text('phase'), new RegExp('0' + (i + 1)))
      await key('f')
      await key('e', 1)
      await tick(6)
      assert.equal(await text('heatMode'), 'Cable linked')
      await curve(true, 16)
      if (i === 0) await shot('climb')
      await curve(true, 44)
      await shot('lever' + (i + 1))
      assert.match(await text('prompt'), /Prime/)
      const startDrive = async () => {
        await key('e', 5)
        assert.match(await text('prompt'), /Release, then tap/)
        for (let k = 0; k < 6; k++) await key('e', 1)
        await tick(1)
        await finishActivation()
        assert.match(await text('hint'), /Shut down/)
      }
      await startDrive()
      if (i === 0) {
        await key('e', 6)
        await tick(1)
        assert.match(await text('prompt'), /Prime/)
        await startDrive()
      }
      assert.equal(await page.locator('#progress .lit').count(), i + 1)
      if (i === 0 || i === 3) {
        if (mode === 'story') {
          await key('h')
          await shot('brace' + (i + 1))
          await shot('hit' + (i + 1), 2)
          await key('h')
        }
        await key('v')
        await key('h')
        if (i === 0 && mode === 'story') {
          await shot('pressure', 2)
          await shot('flow1', 9)
        } else await shot('flow' + (i + 1), 14)
        await key('h')
        await key('v')
      }
      await key('q', 1)
      await curve(false, 62)
      assert.match(await text('prompt'), /Board/)
      await key('f')
      if (i < 3) {
        await tick(1)
        assert.equal(await text('mode'), 'Motorboat')
      }
      if (i === 0) await shot('guide')
    }
    await shot('array', 4)
    assert.equal(await page.locator('main').isVisible(), false)
    // After the wide view, the camera cuts back to the boat. Test
    // the flare, breaking wall, lensing, black hold and accessible replay.
    let elapsed = 4
    for (const { name, seconds } of finaleShots) {
      const instant = seconds * 4
      await shot(name, instant - elapsed)
      elapsed = instant
    }
    assert(!(await page.locator('#replay').isVisible()))
    await tick(4)
    assert(await page.locator('#replay').isVisible())
    await page.locator('#replay').getByText('Restart voyage').waitFor()
    await page.screenshot({ path: folder + '/restart.png', animations: 'disabled' })
    if (mode === 'story') {
      await page.evaluate(() => {
        window.replayPad = {
          connected: true,
          mapping: 'standard',
          index: 0,
          id: 'Xbox Wireless Controller',
          axes: [0, 0, 0, 0],
          buttons: [{ pressed: false, value: 0 }],
        }
        Object.defineProperty(navigator, 'getGamepads', { value: () => [window.replayPad] })
      })
      await tick(2)
      await page.evaluate(() => (window.replayPad.buttons[0] = { pressed: true, value: 1 }))
      await tick(1)
      await page.evaluate(() => (window.replayPad.buttons[0] = { pressed: false, value: 0 }))
      console.log('Tested controller replay')
    } else await page.locator('#restart').click()
    await shot('reset')
    assert(!(await page.locator('#replay').isVisible()))
    assert.equal(await page.locator('#progress .lit').count(), 0)
    assert.equal(await page.locator('main').isVisible(), true)
    assert.match(await text('prompt'), /Mission briefing/)
    assert.deepEqual(errors, [])
    console.log(
      'All four drives, cable connections, climbs, toggles, returns, ending and restart passed offline.',
    )
  } finally {
    await browser.close()
  }
})()
