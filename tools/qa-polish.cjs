const paths = require('./paths.cjs')
// Use the actual standalone build with a deterministic clock. Suppress draws
// between checkpoints on software renderers. All movement is by browser input.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const before = process.argv.includes('--before')
const touch = process.argv.includes('--touch')
const folder = paths.qa + '/' + (touch ? 'touch' : before ? 'before' : 'after')
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
fs.mkdirSync(folder, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--use-angle=swiftshader'],
  })
  try {
    const viewport = touch
      ? { width: 812, height: 375 }
      : process.argv.includes('--small')
        ? { width: 512, height: 288 }
        : { width: 1024, height: 576 }
    const page = await browser.newPage({ offline: true, viewport, hasTouch: touch, isMobile: touch })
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
    await page.evaluate((logic) => {
      let seed = 42,
        t = 1000,
        queue = [],
        paint = !logic
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      performance.now = () => t
      window.requestAnimationFrame = (fn) => queue.push(fn)
      window.draws = 0
      // Avoid issuing the many material and uniform calls on unobserved
      // frames. The actual render and frame buffer remain intact on samples.
      window.__THREE_DEVTOOLS__ = new EventTarget()
      __THREE_DEVTOOLS__.addEventListener('observe', ({ detail: r }) => {
        if (!r.isWebGLRenderer) return
        window.engine = r
        Object.defineProperty(window, 'info', { get: () => r.info })
        const target = r.setRenderTarget.bind(r)
        r.setRenderTarget = (next, ...args) => {
          if (paint && next !== r.getRenderTarget()) window.switches++
          return target(next, ...args)
        }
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
            if (name.startsWith('draw')) {
              window.draws++
              const count = name.startsWith('drawElements') ? args[1] : args[2]
              const instances = name.endsWith('Instanced') ? args.at(-1) : 1
              if (args[0] === this.TRIANGLES) window.triangles += Math.floor(count / 3) * instances
            }
            return draw.apply(this, args)
          }
        }
      }
      window.advance = (n, render = false, dt = 250) => {
        for (let i = 0; i < n; i++) {
          paint = render && i === n - 1
          window.draws = window.triangles = window.switches = 0
          t += dt
          for (const fn of queue.splice(0)) fn(t)
        }
        return window.draws
      }
    }, process.argv.includes('--logic'))
    if (touch) await page.evaluate(require('./qa-touch.cjs').listen)
    await page.setContent(fs.readFileSync(paths.release(false, before), 'utf8'), { timeout: 180000 })
    const tick = (n = 1, render = false, dt = 250) => page.evaluate((a) => advance(...a), [n, render, dt])
    const key = async (k, n = 0) => {
      await page.keyboard.down(k)
      if (n) await tick(n)
      await page.keyboard.up(k)
    }
    const read = (id) => page.locator('#' + id).textContent()
    async function shot(name, n = 1) {
      const paint = only.length ? only.includes(name) : !process.argv.includes('--logic')
      const previous = paint ? await page.evaluate(() => window.info.programs.length) : 0
      const draws = await tick(n, paint)
      if (name === 'valve' && !before && viewport.width === 512) {
        const lines = await page
          .locator('#hint')
          .evaluate((hint) => hint.clientHeight / parseFloat(getComputedStyle(hint).lineHeight))
        assert(lines > 0 && lines < 1.1, 'Keep pressure, heat and stable time on a single line')
      }
      if (paint) {
        const [count, triangles, switches] = await page.evaluate(() => [
          window.info.programs.length,
          window.triangles,
          window.switches,
        ])
        console.log(
          name,
          'programs',
          count,
          'new',
          count - previous,
          'triangles',
          triangles,
          'target changes',
          switches,
        )
        if (
          name === 'helm' &&
          !before &&
          !process.argv.includes('--archive') &&
          (!only.length || only.includes('ready'))
        ) {
          assert.equal(count, previous, 'Additional programs compiled on direct skip')
        }
      }
      if (paint) await page.screenshot({ path: folder + '/' + name + '.png', timeout: 120000 })
      assert.deepEqual(errors, [])
      console.log(name, draws, await read('phase'), await read('prompt'))
    }
    await shot('ready')
    if (touch) {
      await require('./qa-touch.cjs').route(page, tick, shot)
      assert.deepEqual(errors, [])
      return
    }
    if (!before && !process.argv.includes('--archive')) {
      assert(
        await page.evaluate(() => {
          const ids = Array.from(document.querySelectorAll('[id]'), (e) => e.id)
          return ids.length === new Set(ids).size
        }),
        'HUD ids must be unique',
      )
    }
    const assist = process.argv.includes('--assist')
    // The current and previous builds have station-specific controls and rescue cues.
    const current = !process.argv.includes('--archive')
    const protectedShot = !assist && !process.argv.includes('--archive')
    const pad = (active, move = active) =>
      page.evaluate(
        ([active, move]) => {
          navigator.getGamepads = () => [
            {
              id: 'Xbox',
              index: 0,
              mapping: 'standard',
              connected: true,
              axes: move ? [0, 1, 1, -1] : [0, 0, 0, 0],
              buttons: Array.from({ length: 16 }, (_, i) => ({
                pressed: active && i === 2,
                value: active && i === 2 ? 1 : 0,
              })),
            },
          ]
        },
        [active, move],
      )
    if (assist) {
      await key('p')
      await page.locator('#hold').check()
      await page.locator('#steady').check()
      await page.locator('#resume').click()
    }
    await key('Space')
    await shot('helm', 2)
    if (process.argv.includes('--restore')) {
      const memory = () =>
        page.evaluate(() => ({ ...window.info.memory, programs: window.info.programs.length }))
      const initial = await memory()
      const phase = await read('phase')
      await page.evaluate(async () => {
        const canvas = window.engine.domElement
        const ext = window.engine.getContext().getExtension('WEBGL_lose_context')
        const once = (event) =>
          new Promise((resolve) => canvas.addEventListener(event, resolve, { once: true }))
        const lost = once('webglcontextlost')
        ext.loseContext()
        await lost
        const restored = once('webglcontextrestored')
        await new Promise((r) => setTimeout(r, 100))
        ext.restoreContext()
        await restored
      })
      const draws = await tick(2, true)
      assert(draws > 100)
      assert.equal(await read('phase'), phase)
      assert.deepEqual(errors, [])
      const recovered = await memory()
      console.log('Restored helm', draws, initial, recovered)
      // The carrier is still cold in the rebuilt renderer. Compare
      // allocations only after both the bay and helm have drawn again.
      assert(recovered.textures > 0 && recovered.programs > 0)
      await page.screenshot({ path: folder + '/restored.png' })
      for (let cycle = 0; cycle < 3; cycle++) {
        await key('r')
        await tick(1, true)
        await key('Space')
        await tick(2, true)
        assert.equal(await read('phase'), phase)
        const sample = await memory()
        console.log('Restart', cycle + 1, sample)
        if (cycle === 0) {
          assert(Math.abs(sample.geometries - initial.geometries) < 5)
          Object.assign(recovered, sample)
        } else assert.deepEqual(sample, recovered)
      }
      assert.deepEqual(errors, [])
      return
    }
    await key('h')
    await shot('clean', 16)
    await key('v')
    await shot('city', 4)
    await key('v')
    await key('h')
    await key('w', 34)
    await shot('dock')
    if (process.argv.includes('--short')) return
    async function walk(up, station) {
      const arrow = up ? 'ArrowRight' : 'ArrowLeft'
      await page.keyboard.down('w')
      for (let i = 0; i < 78; i++) {
        if (i % 2) await page.keyboard.down(arrow)
        if (up && i === 14 && station === 3) await shot('rift')
        else if (up && i === 5 && station === 0) await shot('stairs')
        else await tick()
        if (i % 2) await page.keyboard.up(arrow)
        if (i > 45 && (i % 2 || i > 55) && (up ? /Prime/ : /Board/).test(await read('prompt'))) break
      }
      await page.keyboard.up('w')
    }
    for (let i = 0; i < 4; i++) {
      if (i) {
        await key('g')
        await page.keyboard.down('w')
        let cue = false
        for (let j = 0; j < 125; j++) {
          await tick()
          const phase = await read('phase')
          if (!cue && /current|Jets/.test(phase)) {
            cue = true
            await shot(i === 1 ? 'current' : 'vents')
          }
          if ((await read('prompt')).includes('Step ashore')) break
        }
        await page.keyboard.up('w')
        console.log('Approach', i + 1, await read('phase'), cue)
      }
      assert.match(await read('prompt'), /Step ashore/)
      await key('f')
      await key('e', 7)
      assert.equal(await read('heatMode'), 'Cable linked')
      await walk(true, i)
      assert.match(await read('prompt'), /Prime/)
      if (i === 0) await shot('summit')
      if (current && process.argv.includes('--pad')) {
        // Send the actual button edge and release through navigator.
        // All four mechanisms must be usable without any keyboard actuator.
        const operate = async (held, n = 1) => {
          await pad(held, false)
          await tick(n)
        }
        await operate(true, 5)
        if (assist) await operate(true, 14)
        else if (i === 1) {
          await operate(true, 4)
          assert.match(await read('prompt'), /Release X/)
        } else if (i === 3) await operate(true, 7)
        else {
          const taps = i === 0 ? 6 : 4
          for (let j = 0; j < taps; j++) {
            await operate(false)
            await operate(true)
          }
        }
        await operate(false)
        for (let j = 0; j < 12 && (await page.locator('#progress .lit').count()) <= i; j++) await tick()
        console.log('Pad starter', i + 1, await read('prompt'))
      } else {
        await key('e', 5)
        if (current && i > 0) {
          if (assist) await key('e', 14)
          else {
            if (i === 1) {
              await shot('alignment')
              await key('e', 4)
            } else if (i === 2) {
              for (let j = 0; j < 4; j++) await key('e', 1)
              await shot('valve')
            } else await page.keyboard.down('e')
            for (let j = 0; j < 18 && (await page.locator('#progress .lit').count()) <= i; j++) await tick()
            await page.keyboard.up('e')
          }
        } else if (assist) {
          assert.match(await read('prompt'), /crank/)
          await key('e', 14)
        } else {
          assert.match(await read('prompt'), /Release/)
          for (let j = 0; j < 6; j++) await key('e', 1)
        }
      }
      assert.equal(await page.locator('#progress .lit').count(), i + 1)
      if (protectedShot) {
        assert.match(await read('prompt'), /Projector firing/)
        if (current && i === 1) await pad(true)
        await page.keyboard.down('w')
        await page.keyboard.down('ArrowRight')
        await key('e')
        await key('v')
        await key('q')
        await page.mouse.dblclick(700, 280)
        if (i === 0) {
          await key('p')
          await tick(16)
          await key('p')
        }
        await shot(i === 3 ? 'ignition' : 'ignition' + i, 5)
        assert.match(await read('prompt'), /Gravity field engaged/)
        await tick(5)
        assert.match(await read('prompt'), /Gravity field engaged/)
        await tick(i === 1 ? 11 : 5)
        await page.keyboard.up('w')
        await page.keyboard.up('ArrowRight')
        if (i === 1) {
          await pad(false)
          await tick()
        }
        assert.match(await read('prompt'), /Face down/)
        assert.equal(await page.locator('#progress .lit').count(), i + 1)
      } else if (i === 3) await shot('ignition', 3)
      await key('q', 1)
      await walk(false, i)
      assert.match(await read('prompt'), /Board/)
      assert.equal(await read('heat'), '0%')
      await key('f')
      if (i < 3) await tick()
      if (i === 2 && !process.argv.includes('--archive')) {
        assert.match(await read('phase'), /Asteroid strike/)
        await key('v')
        await shot('approachStrike', 4)
        assert.match(await read('prompt'), /Ocean rupture/)
        await shot('breakaway', 20)
        await shot('seaStrike', 13)
        assert.match(await read('prompt'), /Flash cooling/)
        await key('v')
        await shot('returnHelm', 1)
        assert.doesNotMatch(await read('prompt'), /Flash cooling/)
      }
    }
    let elapsed = 0
    for (const [name, at] of [
      ['array', 2],
      ['cleared', 5.75],
      ['palace', 6.25],
      ['answer', 8.25],
      ['atlantis', 11],
      ['flare', 16],
      ['wall', 26],
      ['infall', 31.5],
      ['escape', 41.5],
      ['restart', 42.25],
    ]) {
      await shot(name, 4 * (at - elapsed))
      elapsed = at
      assert.equal(
        await page.locator('#rescue').isVisible(),
        at === 8.25 || at === 11 || (current && (at === 2 || at === 16)),
      )
      if (at === 8.25 && !process.argv.includes('--archive'))
        assert.equal(await read('rescueMessage'), 'You saved Nautilus from a solar disaster.')
      if (at < 42) assert.equal(await page.locator('#replay').isVisible(), false)
    }
    assert(await page.locator('#replay').isVisible())
    await page.locator('#restart').click()
    await tick()
    assert.equal(await page.locator('#progress .lit').count(), 0)
    assert(await page.locator('#begin').isVisible())
    assert.deepEqual(errors, [])
    console.log('All ports and both directions, four activations, 42-second ending, restart passed offline.')
  } finally {
    await browser.close()
  }
})()
