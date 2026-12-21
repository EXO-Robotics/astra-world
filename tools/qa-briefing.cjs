const paths = require('./paths.cjs')
// Print the launch through the actual sound graph, including the in-game
// recording, spatial cues, gain envelopes and the limiter. No live output.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  assert = require('node:assert/strict')
const dir = paths.qa
fs.mkdirSync(dir, { recursive: true })
const code = require('esbuild').buildSync({
  stdin: {
    contents:
      "export {ambience} from './sound'; export {comms} from './comms'; export {briefingCues} from '../cinematics/launch'",
    resolveDir: require('node:path').resolve('src/audio'),
  },
  loader: { '.mp3': 'dataurl' },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'take',
}).outputFiles[0].text
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    const page = await browser.newPage({ offline: true })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => errors.push(r.url()))
    await page.addScriptTag({ content: code })
    const report = await page.evaluate(async () => {
      let seed = 152
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      const hz = 44100,
        ctx = new OfflineAudioContext(2, 24 * hz, hz)
      const mixer = take.ambience(ctx),
        radio = take.comms(mixer)
      await radio.ready
      mixer.levels(0.6, 0.12)
      mixer.set(true)
      mixer.briefing(0)
      const stops = Array.from({ length: 1199 }, (_, i) => ctx.suspend((i + 1) / 50))
      const done = ctx.startRendering()
      radio.sync(0, true)
      for (let i = 1; i <= stops.length; i++) {
        await stops[i - 1]
        const t = i / 50
        mixer.fire({
          intro: t,
          atSea: 0,
          end: -1,
          rough: 0,
          x: 0,
          y: 3,
          z: 76,
          rightX: 1,
          rightZ: 0,
          speed: 0,
          kick: 0,
        })
        mixer.briefing(t)
        const cues = []
        take.briefingCues((i - 1) / 50, t, cues)
        cues.forEach(radio.foley)
        mixer.update(0, -1, false, 0)
        await ctx.resume()
      }
      const out = await done
      const channels = [out.getChannelData(0), out.getChannelData(1)]
      function analyze(a, b) {
        let peak = 0,
          power = 0
        for (const ch of channels)
          for (let i = (a * hz) | 0; i < ((b * hz) | 0); i++) {
            peak = Math.max(peak, Math.abs(ch[i]))
            power += ch[i] ** 2
          }
        return {
          peak: +(20 * Math.log10(peak)).toFixed(1),
          rms: +(10 * Math.log10(power / (2 * (b - a) * hz))).toFixed(1),
        }
      }
      const pcm = new Int16Array(out.length * 2)
      channels.forEach((ch, c) => ch.forEach((x, i) => (pcm[2 * i + c] = Math.round(32767 * x))))
      const view = new Uint8Array(pcm.buffer)
      let raw = ''
      for (let i = 0; i < view.length; i += 16384) raw += String.fromCharCode(...view.subarray(i, i + 16384))
      return {
        pcm: btoa(raw),
        levels: {
          voice: analyze(1.22, 3.36),
          rest: analyze(3.5, 3.68),
          earth: analyze(16.84, 18.64),
          doors: analyze(18.88, 20.08),
          wave: analyze(20.14, 20.65),
          bite: analyze(21.49, 21.85),
          dive: analyze(22.1, 23.4),
          total: analyze(0, 24),
        },
      }
    })
    console.log('Launch radio and Foley check, dBFS', report.levels)
    const { voice, rest, earth, doors, wave, bite, dive, total } = report.levels
    assert.deepEqual(errors, [])
    assert(voice.rms > rest.rms + 6 && earth.rms > rest.rms + 6 && total.peak < -1)
    for (const event of [doors, wave, bite, dive]) assert(event.peak > -40)
    fs.writeFileSync(dir + '/launch.pcm', Buffer.from(report.pcm, 'base64'))
  } finally {
    await browser.close()
  }
})()
