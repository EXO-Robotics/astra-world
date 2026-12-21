import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { chromium } = createRequire(import.meta.url)('playwright')
const bundle = await build({
  entryPoints: ['tools/wake-probe.ts'],
  bundle: true,
  format: 'iife',
  globalName: 'probe',
  write: false,
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ offline: true })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-1400))
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  for (const legacy of [false, true]) {
    const result = await page.evaluate((hideFloat) => {
      if (hideFloat) {
        const gl = WebGL2RenderingContext.prototype
        const get = gl.getExtension
        gl.getExtension = function (name) {
          if (name === 'EXT_color_buffer_float' || name === 'EXT_color_buffer_half_float') return null
          return get.call(this, name)
        }
      }
      return window.probe.testWake()
    }, legacy)
    console.log(result)
    assert.deepEqual(errors, [])
    assert.equal(result.hdr, !legacy)
    assert.equal(result.idle, 0)
    assert.equal(result.error, 0)
    assert.equal(result.fallback, 64)
    assert.equal(result.size, legacy ? 64 : 256)
    assert(result.cached && result.restored)
    assert.equal(result.calls, legacy ? 0 : 19)
    if (!legacy) {
      assert.equal(result.programs, 5)
      assert(result.finite && result.repeat)
      assert(Math.abs(result.center - result.displayed) < 0.001)
      assert(result.center > 0.06 && result.center < 0.067)
      assert(Math.abs(result.initial) < 0.0001 && result.travel < -0.004)
    }
  }
} finally {
  await browser.close()
}
