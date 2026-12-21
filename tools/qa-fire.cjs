const paths = require('./paths.cjs')
// Standalone audition through the normal gain, reflections and safety limiter.
// The skiff passes vent 01 to port and starboard, then we cut to the last flare.
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const { chromium } = require('playwright')
const code = require('esbuild').buildSync({
  stdin: {
    contents: "export {ambience} from './sound'; export {fireAt} from './fire'",
    resolveDir: require('node:path').resolve('src/audio'),
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'take',
}).outputFiles[0].text
const path = paths.qa
fs.mkdirSync(path, { recursive: true })
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    const page = await browser.newPage({ offline: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => errors.push(r.url()))
    await page.addScriptTag({ content: code })
    const { pcm, db, check } = await page.evaluate(async () => {
      const hz = 48000,
        n = 21
      const ctx = new OfflineAudioContext(2, n * hz, hz),
        mix = take.ambience(ctx)
      mix.levels(0.6, 0.12, 0.75)
      mix.set(true)
      const base = {
        x: 6,
        y: 2,
        z: 37,
        speed: 0,
        kick: 0,
        rough: 0,
        atSea: 2.55,
        intro: 24,
        end: -1,
        rightX: 1,
        rightZ: 0,
      }
      const check = [
        {},
        { rightX: -1 },
        { y: 29 },
        { x: 100 },
        { intro: 16 },
        { intro: 20.68 },
        { intro: 22.44 },
        { end: 11 },
        { end: 29 },
      ].map((k) => take.fireAt({ ...base, ...k }))
      const stops = Array.from({ length: n * 20 - 1 }, (_, i) => ctx.suspend((i + 1) / 20))
      const done = ctx.startRendering()
      for (let i = 1; i <= stops.length; i++) {
        await stops[i - 1]
        const t = i / 20,
          end = t < 11 ? -1 : t - 11 + 5.24
        const x = t < 4 ? 6 : t < 7 ? 6 - (t - 4) * 4 : -6
        const speed = t < 11 ? 9 : 0
        mix.fire({ ...base, end, x, atSea: t, speed, z: 37 + 7 * Math.sin(((2.55 - t) * Math.PI * 2) / 5.8) })
        mix.update(speed, end, false, 0)
        if (i === 380) mix.pause(true)
        await ctx.resume()
      }
      const audio = await done
      const left = audio.getChannelData(0),
        right = audio.getChannelData(1)
      function levels(a, b) {
        let l = 0,
          r = 0,
          m = 0
        for (let j = (a * hz) | 0; j < b * hz; j++) {
          l += left[j] ** 2
          r += right[j] ** 2
          m = Math.max(m, Math.abs(left[j]), Math.abs(right[j]))
        }
        const db = (x) => +(20 * Math.log10(Math.max(1e-10, x))).toFixed(2)
        return { L: db(Math.sqrt(l / ((b - a) * hz))), R: db(Math.sqrt(r / ((b - a) * hz))), peak: db(m) }
      }
      const db = {
        full: levels(0, n),
        port: levels(2.25, 2.77),
        starboard: levels(8.02, 8.6),
        flare: levels(15, 17),
        pause: levels(20, 21),
      }
      const pcm = new Int16Array(hz * n * 2)
      left.forEach((v, i) => {
        pcm[2 * i] = 32767 * v
        pcm[2 * i + 1] = 32767 * right[i]
      })
      let raw = ''
      const arr = new Uint8Array(pcm.buffer)
      for (let j = 0; j < arr.length; j += 16384) raw += String.fromCharCode(...arr.subarray(j, j + 16384))
      return { db, pcm: btoa(raw), check }
    })
    console.table(db)
    fs.writeFileSync(path + '/fire.pcm', Buffer.from(pcm, 'base64'))
    const [L, R, high, far, sealed, leap, dive, large, black] = check
    assert(L.pan < -0.8 && R.pan > 0.8 && L.plume === R.plume)
    assert(high.snap < L.snap && far.plume === 0 && sealed.hearth === 0 && sealed.plume === 0)
    assert(
      leap.pan > 0.45 && dive.pan < -0.45 && large.flare > 0.98 && black.flare === 0 && black.hearth === 0,
    )
    assert(db.port.L > db.port.R + 1 && db.starboard.R > db.starboard.L + 1)
    assert(db.full.peak < -2 && db.full.peak > -30 && db.pause.peak < -85)
    assert.deepEqual(errors, [])
    console.log(
      'Hatch, directional vent, camera reversal, distance, lift, breach, final flare and mute passed.',
    )
  } finally {
    await browser.close()
  }
})()
