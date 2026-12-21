import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { chromium } = createRequire(import.meta.url)('playwright')
const bundle = await build({
  entryPoints: ['tools/target-probe.ts'],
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
    if (m.type() === 'error') errors.push(m.text().slice(-800))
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
      return window.probe.testTarget()
    }, legacy)
    console.log(result)
    assert.deepEqual(errors, [])
    if (legacy) assert.equal(result.hdr, false)
    for (const row of result.samples) {
      assert.equal(row.error, 0)
      if (!result.hdr) assert.equal(row.samples, 0)
      assert(row.pass, 'Scene color readback failed')
    }
  }
} finally {
  await browser.close()
}
