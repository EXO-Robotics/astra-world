// Measure the unmodified file with the real browser clock and all draws enabled.
const { chromium } = require('playwright')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { pathToFileURL } = require('node:url')
const { createHash } = require('node:crypto')
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const paths = require('./paths.cjs')
const run = promisify(execFile)
const film = process.argv.includes('--walkthrough')
const file = paths.release(film, process.argv.includes('--before'))
const viewport = { width: 1280, height: 720 }

// Only query the test browser's own process IDs. RSS includes shared pages.
async function memory(cdp) {
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
  const pids = processInfo
    .map((p) => p.id)
    .filter((id) => id > 0)
    .join(',')
  if (process.platform === 'win32') {
    const { stdout } = await run('powershell.exe', [
      '-NoProfile',
      '-Command',
      '(Get-Process -Id ' + pids + ' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum',
    ])
    return Number(stdout) / 1048576
  }
  const { stdout } = await run('ps', ['-o', 'rss=', '-p', pids])
  return (
    stdout
      .trim()
      .split(/\s+/)
      .reduce((sum, n) => sum + Number(n), 0) / 1024
  )
}

async function measure() {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chromium' }),
    args: [
      '--enable-gpu',
      '--disable-software-rasterizer',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    ],
  })
  let timer
  try {
    const page = await browser.newPage({ offline: true, viewport, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 220))
    })
    const cdp = await browser.newBrowserCDPSession()
    let peak = 0,
      samples = 0
    const sample = async () => {
      peak = Math.max(peak, await memory(cdp))
      samples++
    }
    await sample()
    let sampling = false
    timer = setInterval(async () => {
      if (sampling) return
      sampling = true
      try {
        await sample()
      } catch (e) {
        if (browser.isConnected()) errors.push(e.message)
      } finally {
        sampling = false
      }
    }, 500)
    await page.goto(pathToFileURL(file).href, { timeout: 60000 })
    const info = await page.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const startupMs = performance.now()
      const gl = document.querySelector('canvas').getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      if (!ext || gl.isContextLost()) throw Error('Cannot confirm WebGL 2 renderer')
      return {
        renderer: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        startupMs,
      }
    })
    assert.doesNotMatch(info.renderer, /swiftshader|software|llvmpipe|warp|lavapipe/i)
    console.log(file, info)
    await page.evaluate((walkthrough) => {
      const menu = document.querySelector('main')
      const gl = document.querySelector('canvas').getContext('webgl2')
      const frames = []
      let start
      window.benchmark = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Playback timed out')), 180000)
        function frame() {
          const now = performance.now()
          if (document.hidden || gl.isContextLost()) return reject(Error('Lost visibility or context'))
          if (!start) start = now
          if (walkthrough || now - start >= 3000) frames.push(now)
          if (walkthrough ? !menu.hidden : now - start >= 23000) {
            clearTimeout(timeout)
            resolve(frames)
          } else requestAnimationFrame(frame)
        }
        document
          .querySelector(walkthrough ? '#begin' : '#skip')
          .addEventListener('click', () => requestAnimationFrame(frame), { once: true })
      })
    }, film)
    await page.locator(film ? '#begin' : '#skip').click()
    const frames = await page.evaluate(() => window.benchmark)
    clearInterval(timer)
    const elapsed = frames.at(-1) - frames[0]
    assert(
      elapsed >= (film ? (process.argv.includes('--before') ? 96000 : 98000) : 19500),
      'Incomplete measurement',
    )
    if (!film) assert(await page.locator('#progress').isVisible())
    assert.deepEqual(errors, [])
    const intervals = frames
      .slice(1)
      .map((t, i) => t - frames[i])
      .sort((a, b) => a - b)
    const percentile = (p) => intervals[Math.ceil(intervals.length * p) - 1]
    const result = {
      file,
      sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
      browser: browser.version(),
      platform: process.platform,
      viewport,
      ...info,
      elapsed,
      count: intervals.length,
      fps: (1000 * intervals.length) / elapsed,
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      peakBrowserRssMiB: peak,
      samples,
    }
    console.log(result)
    mkdirSync(paths.qa, { recursive: true })
    writeFileSync(paths.qa + '/hardware-' + Date.now() + '.json', JSON.stringify({ ...result, frames }))
  } finally {
    clearInterval(timer)
    await browser.close()
  }
}
measure().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
