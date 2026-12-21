import { build } from 'vite'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import paths from './paths.cjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const folder = paths.qa + '/views'
mkdirSync(folder, { recursive: true })
const js = await build({
  configFile: false,
  logLevel: 'error',
  build: { write: false, rollupOptions: { input: 'tools/views.ts' } },
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 736, height: 460 } })
  page.setDefaultTimeout(180000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (
      m.type() === 'error' ||
      /INVALID_(ENUM|VALUE|OPERATION)|INVALID_FRAMEBUFFER|GL_OUT_OF_MEMORY/.test(m.text())
    ) {
      errors.push(m.text())
      console.error(m.text().slice(-1000))
    }
  })
  await page.setContent(
    '<style>body{margin:0}button,main,aside{display:none}</style><main></main><aside></aside><dialog id="guide"></dialog><button id="audio"></button><button id="meter"></button><button id="sample"></button>',
  )
  await page.evaluate(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail: r }) => {
      if (r.isWebGLRenderer) {
        window.gl = r.getContext()
        window.stats = r.info
        r.info.autoReset = false
      }
    })
    let seed = 42
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  })
  await page.addScriptTag({ content: js.output.find((c) => c.type === 'chunk').code })
  const views = {
    warm: [0, -2, -2, 0, 0, 9.25],
    stormBase: [0, -2, -2, 0, 0, 9.25],
    storm: [0, -2, -2, 1, 0, 9.25],
    stormAA: [0, -2, -2, 1, 1, 9.25],
    settle: [2, -2, 1.2],
    entryBase: [2, -2, 1.2],
    havenWind: [0, -2, -2, 1, 0, 12, 0, 1.75],
    gyreWind: [1, -2, -2, 1, 0, 12, 0, 1.75],
    flareWind: [2, -2, -2, 1, 0, 12, 0, 1.75],
    riftWind: [3, -2, -2, 1, 0, 12, 0, 1.75],
    site0: [0],
    site1: [1],
    site2: [2],
    site3: [3],
    entry: [2, 1.2],
    craterBase: [2, 2.25, 2.25, 0],
    crater: [2, 2.25],
    craterGPU: [2, 2.25, 2.25, 1, 0, 12, 1],
    crest: [2, 2.84],
    crestGPU: [2, 2.84, 2.84, 1, 0, 12, 1],
    crestAA: [2, 2.84, 2.84, 1, 1],
    front: [2, 3.26],
    focus: [2, 5.31],
    jet: [2, 5.52],
    tearBase: [2, -2, 6.35],
    tear: [2, 6.35],
    boil: [2, 7.94],
    impactBase: [2, -2, 9.62],
    impact: [2, 9.62],
    glass: [2, 11.52],
  }
  for (const [name, parameters] of Object.entries(views)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
    const data = await page.evaluate((args) => {
      window.stats.reset()
      const aa = window.photo(...args)
      const { calls, triangles } = window.stats.render
      return { calls, triangles, programs: window.stats.programs.length, aa, error: window.gl.getError() }
    }, parameters)
    await page.screenshot({ path: folder + '/' + name + '.png' })
    assert.deepEqual(errors, [])
    assert.equal(data.error, 0, name)
    console.log('Rendered', name, data)
  }
} finally {
  await browser.close()
}
