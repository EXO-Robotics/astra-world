import paths from './paths.cjs'
// Private cover photographer. Re-render directly from the game scene, without
// including any camera hooks or automation dependencies in the player's file.
import { build } from 'vite'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const shots = [
  [-17, 4, 29, -0.12, 0.245, 54, 3.68],
  [-19, 6, 28, -0.13, 0.24, 57, 10.55],
  [-18, 7, 38, -0.04, 0.24, 54, 8.8],
  [-15, 4, 29, -0.14, 0.21, 52, 2.65],
]
const folder = paths.qa + '/covers'
mkdirSync(folder, { recursive: true })
const full = process.argv.includes('--full')
const width = full ? 1920 : 768,
  height = (width * 9) / 16
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader'],
})
try {
  const index = Number(process.argv.slice(2).find((x) => !x.startsWith('-')))
  if (full && !Number.isInteger(index)) throw new Error('Select one camera index with --full')
  for (const [i, [x, y, z, yaw, pitch, fov, clock]] of shots.entries()) {
    if (Number.isFinite(index) && index !== i) continue
    const js = await build({
      configFile: false,
      mode: 'cover',
      logLevel: 'error',
      build: { write: false, rollupOptions: { input: 'tools/cover.ts' } },
      define: {
        'import.meta.env.VITE_SHOT': JSON.stringify([x, y, z, yaw, pitch, fov, clock]),
      },
    })
    const page = await browser.newPage({ offline: true, viewport: { width, height } })
    page.setDefaultTimeout(180000)
    page.on('pageerror', (e) => console.error(e))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(-800))
    })
    await page.setContent(
      readFileSync('index.html', 'utf8')
        .replace(/<meta http-equiv="refresh"[^>]*>\n/, '')
        .replace(
          '</body>',
          () => '<script>' + js.output.find((chunk) => chunk.type === 'chunk').code + '</script></body>',
        ),
    )
    await page.waitForFunction(() => document.documentElement.dataset.printed, {}, { timeout: 140000 })
    const path = full ? folder + '/nautilus.jpg' : folder + '/angle' + i + '.jpg'
    await page.screenshot({ path, type: 'jpeg', quality: 94, timeout: 160000 })
    await page.close()
    console.log('Rendered', path)
  }
} finally {
  await browser.close()
}
