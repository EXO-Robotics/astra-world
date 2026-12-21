import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
const { chromium } = createRequire(import.meta.url)('playwright')
const bundle = await build({
  entryPoints: ['tools/splash-probe.ts'],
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
    if (m.type() === 'error') errors.push(m.text().slice(-1600))
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const result = await page.evaluate(() => window.probe.testSplash())
  console.log(result)
  assert.deepEqual(errors, [])
  const { count, compressed, tensile, corrected, drift, samples, replay, error } = result
  assert.equal(error, 0)
  assert.equal(count, 32768)
  assert(compressed > 1000 && tensile > 1000)
  assert(corrected > count / 2 && drift < 0.0001)
  assert(replay)
  assert.equal(samples[0].active, count)
  let alive = count
  for (const { active, span, tick } of samples) {
    assert(active <= alive)
    assert(span <= Math.min(275, 65 + (265 * tick) / 30))
    alive = active
  }
  const high = Math.max(...samples.map((s) => s.peak))
  assert(high > 80 && high < 150)
  assert.equal(alive, 0)
} finally {
  await browser.close()
}
