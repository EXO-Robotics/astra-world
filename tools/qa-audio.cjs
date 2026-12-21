const paths = require('./paths.cjs')
// Render a stereo sound check in an offline browser. No microphones, assets
// or remote connections. Uses the installed build toolchain and Playwright.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const folder = paths.qa
fs.mkdirSync(folder, { recursive: true })
const file = 'src/audio/sound.ts'
const code = require('esbuild').buildSync({
  entryPoints: [file],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'soundCheck',
}).outputFiles[0].text
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    const page = await browser.newPage({ offline: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => errors.push(r.url()))
    await page.addScriptTag({ content: code })
    if (process.argv.includes('--finale')) {
      const levels = await page.evaluate(async () => {
        const rate = 44100
        const ctx = new OfflineAudioContext(2, rate * 42, rate)
        const mixer = soundCheck.ambience(ctx)
        mixer.set(true)
        mixer.levels(0.6, 0.12)
        const stops = Array.from({ length: 419 }, (_, i) => ctx.suspend((i + 1) / 10))
        const done = ctx.startRendering()
        for (let i = 1; i <= stops.length; i++) {
          await stops[i - 1]
          const end = i <= 60 ? i / 10 : i < 120 ? 6 : i / 10 - 6
          mixer.update(0, end, false, 0, 0, 1, 0.07, 0, i / 10, 1, 1)
          if (i === 60) mixer.cue('answer', 0, 0.85)
          if (i === 141) mixer.cue('boil', 0, 1)
          if (i === 265) mixer.cue('splash', 0, 0.7)
          await ctx.resume()
        }
        const data = await done
        function peak(a, b) {
          let top = 0
          for (let c = 0; c < 2; c++) {
            const x = data.getChannelData(c)
            for (let i = Math.floor(a * rate); i < b * rate; i++) top = Math.max(top, Math.abs(x[i]))
          }
          return Math.round(200 * Math.log10(Math.max(1e-9, top))) / 10
        }
        return {
          all: peak(0, 42),
          answer: peak(6, 12),
          flare: peak(14, 18),
          wave: peak(23, 28),
          pull: peak(30, 34),
          black: peak(41.5, 42),
        }
      })
      console.log('Finale peaks in dBFS', levels)
      assert(
        levels.all < -2 &&
          levels.answer > -55 &&
          levels.flare > -55 &&
          levels.wave > -55 &&
          levels.pull > -55 &&
          levels.black < -85,
      )
      assert.deepEqual(errors, [])
      return
    }
    const sample = await page.evaluate(async () => {
      let seed = 1937
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      const rate = 44100,
        seconds = 22
      const ctx = new OfflineAudioContext(2, rate * seconds, rate)
      const mixer = soundCheck.ambience(ctx)
      mixer.set(true)
      mixer.levels?.(0.6, 0.12)
      const times = Array.from({ length: seconds * 10 - 1 }, (_, i) => i + 1)
      const checkpoints = times.map((i) => ctx.suspend(i / 10))
      const done = ctx.startRendering()
      for (const i of times) {
        await checkpoints[i - 1]
        const t = i / 10
        const foot = t > 10
        const speed = t < 2 || t > 9 ? 0 : Math.min(8, (t - 2) * 6, (9 - t) * 6)
        const boost = t >= 3.5 && t < 5.5 ? 1 : 0
        const drive =
          t < 13
            ? 0
            : t < 14.2
              ? (t - 13) * 0.35
              : t < 15.5
                ? 0.42 + (Math.floor((t - 14.2) * 5) * 0.58) / 6
                : t < 18.8
                  ? 0.28 + 0.72 * Math.exp(-(t - 15.5) * 0.51)
                  : 0
        mixer.update(
          boost ? 26 : speed,
          -1,
          foot,
          Math.exp(-(((t - 6) / 1.5) ** 2)),
          boost,
          t > 6 ? 0.75 : 0,
          drive,
          Math.exp(-Math.abs(t - 15.6) * 2),
          -1,
          0.81,
          Math.min(1, Math.max(0, (t - 14) / 1.5)),
        )
        if (i === 15) mixer.sizzle()
        if (i === 24) mixer.cue?.('breach', -0.74)
        if (i >= 145 && i < 155 && i % 2 === 1) mixer.cue?.('ratchet')
        if (i === 60) mixer.cue?.('boil', -0.44, 0.89)
        if (i === 100) mixer.cue?.('splash', 0, 0.32)
        if (i === 110) mixer.cue?.('attach')
        if (i >= 128 && i < 132 && i % 4 === 0) mixer.cue?.('step', 0, 0.78)
        if (i === 155) mixer.chime(true)
        if (i === 188) mixer.chime(false)
        if (i === 205) mixer.pause?.(true)
        if (i === 212) mixer.set(false)
        await ctx.resume()
      }
      const out = await done
      const channels = [out.getChannelData(0), out.getChannelData(1)]
      const db = (x) => Math.round(200 * Math.log10(Math.max(x, 1e-9))) / 10
      const stats = {}
      for (const [name, a, b] of [
        ['idle', 0.5, 1.45],
        ['boost', 3.5, 5.5],
        ['evaporation', 6, 8.5],
        ['port', 11, 12.4],
        ['steps', 12.8, 15],
        ['gravity', 15.5, 18.5],
        ['pause', 20.9, 21.2],
        ['mute', 21.85, 22],
        ['all', 0, 22],
      ]) {
        let peak = 0,
          power = 0,
          width = 0,
          count = 0
        for (let i = Math.floor(a * rate); i < Math.floor(b * rate); i++) {
          const x = channels[0][i],
            y = channels[1][i]
          peak = Math.max(peak, Math.abs(x), Math.abs(y))
          power += x * x + y * y
          width += (x - y) ** 2
          count++
        }
        stats[name] = {
          peak: db(peak),
          rms: db(Math.sqrt(power / (2 * count))),
          difference: db(Math.sqrt(width / count)),
        }
      }
      const pcm = new Int16Array(out.length * 2)
      for (let i = 0; i < out.length; i++)
        for (let c = 0; c < 2; c++) pcm[2 * i + c] = Math.round(channels[c][i] * 32767)
      const bytes = new Uint8Array(pcm.buffer)
      const chunks = []
      for (let i = 0; i < bytes.length; i += 24576)
        chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))
      return { stats, chunks }
    })
    const name = 'passage'
    fs.writeFileSync(
      folder + '/' + name + '.pcm',
      Buffer.concat(sample.chunks.map((s) => Buffer.from(s, 'base64'))),
    )
    fs.writeFileSync(folder + '/' + name + '.json', JSON.stringify(sample.stats, null, 2))
    console.table(sample.stats)
    assert.deepEqual(errors, [])
    const m = sample.stats
    assert(m.all.peak < -2 && m.all.rms > -60)
    {
      assert(m.idle.difference > -60 && m.boost.rms > m.idle.rms)
      assert(m.pause.peak < -85 && m.mute.peak < -85)
      // With the same random seed the only difference in the first two
      // recordings is the rain trim. The last one deliberately stacks
      // events that usually happen in different parts of a voyage.
      const margin = await page.evaluate(async () => {
        const rate = 48000
        async function take(rain, stress) {
          let seed = 715
          Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
          const ctx = new OfflineAudioContext(2, rate * 4, rate)
          const mixer = soundCheck.ambience(ctx)
          mixer.set(true)
          mixer.levels(stress ? 1 : 0.6, rain)
          if (stress) {
            mixer.update(40, -1, false, 1, 1, 1.5, 1, 1)
            const times = [0.4, 0.75, 1.12, 1.42, 1.8, 2.15, 2.5, 2.88, 3.23]
            const beats = times.map((t) => ctx.suspend(t))
            const rendered = ctx.startRendering()
            for (let i = 0; i < times.length; i++) {
              await beats[i]
              mixer.cue('boil', (i % 2) * 2 - 1, 1)
              mixer.cue('splash')
              mixer.cue('sizzle')
              mixer.cue('step')
              mixer.cue('breach')
              mixer.cue('ratchet')
              mixer.cue('overheat')
              mixer.cue('attach')
              mixer.chime(i % 2 === 0)
              await ctx.resume()
            }
            return rendered
          }
          return ctx.startRendering()
        }
        const a = await take(0, false),
          b = await take(0.12, false),
          stress = await take(1, true)
        let diff = 0,
          mix = 0,
          peak = 0
        for (let c = 0; c < 2; c++) {
          const dry = a.getChannelData(c),
            wet = b.getChannelData(c),
            loud = stress.getChannelData(c)
          for (let i = 0; i < wet.length; i++) {
            peak = Math.max(peak, Math.abs(loud[i]))
            if (i < rate * 0.5) continue
            diff += (dry[i] - wet[i]) ** 2
            mix += wet[i] ** 2
          }
        }
        return { rainRelativeDB: 10 * Math.log10(diff / mix), stressPeakDBFS: 20 * Math.log10(peak) }
      })
      console.log('48 kHz trim and overlap checks', margin)
      assert(Number.isFinite(margin.rainRelativeDB) && margin.rainRelativeDB < -20)
      assert(margin.stressPeakDBFS < 0 && margin.stressPeakDBFS > -20)
      assert.deepEqual(errors, [])
    }
  } finally {
    await browser.close()
  }
})()
