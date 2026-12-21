import assert from 'node:assert/strict'
import test from 'node:test'
import { wakeField, width } from '../src/simulation/liquid.ts'
import {
  spectralCells,
  spectralPropagator,
  spectralStep,
  wakeDepth,
} from '../src/simulation/spectral-wake.ts'

const rest = { x: 0, z: 0, speed: 0, yaw: 0, slam: 0 }
const spectralWake = () => wakeField({ spectral: true })
function index(wake, x, z) {
  const row = wake.cells / 2 + Math.round((z - wake.z) / wake.cell)
  return row * wake.cells + wake.cells / 2 + Math.round((x - wake.x) / wake.cell)
}

test('finite-depth frequencies and damping for long, diagonal and short travelling waves', () => {
  const n = spectralCells
  const step = spectralPropagator(width)
  // Initial h = cos(phase), v = omega * sin(phase) should translate by
  // omega * t, including when the two frequency indices have opposite signs.
  for (const [mx, mz] of [
    [1, 0],
    [3, -4],
    [0, 17],
    [n / 2, 0],
  ]) {
    const k = (2 * Math.PI * Math.hypot(mx, mz)) / width
    const omega = Math.sqrt(9.81 * k * Math.tanh(k * wakeDepth))
    const phase = Float64Array.from(
      { length: n * n },
      (_, i) => ((2 * Math.PI) / n) * ((i % n) * mx + Math.floor(i / n) * mz),
    )
    const height = Float32Array.from(phase, (p) => Math.cos(p))
    const rate = Float32Array.from(phase, (p) => omega * Math.sin(p))
    const t = 15 * spectralStep
    for (let i = 0; i < 15; i++) step(height, rate)
    const decay = Math.exp(-(0.48 + 0.065 * k * k) * t)
    for (let i = 0; i < height.length; i++) {
      const p = phase[i] - omega * t
      assert(Math.abs(height[i] - decay * Math.cos(p)) < 1e-5)
      assert(Math.abs(rate[i] - decay * omega * Math.sin(p)) < 2e-5)
    }
  }
})

test('independent world-space impacts persist between ticks and travel beyond the footprint', () => {
  const w = spectralWake()
  const boat = { ...rest, x: 140, z: 84 }
  assert.equal(w.advance(boat, spectralStep), false)
  w.impulse(800, 800, 4, 3)
  assert.equal(w.advance(boat, spectralStep), false)
  assert(!w.active)
  w.impulse(133, 84, 2, 3)
  assert.equal(w.advance(boat, spectralStep / 2), false)
  w.impulse(147, 84, -1, 3)
  assert.equal(w.advance(boat, spectralStep / 2), true)
  const left = index(w, 133, 84),
    right = index(w, 147, 84)
  assert(w.height[left] > 0.06 && w.height[right] < -0.03)
  assert(Math.abs(w.height.reduce((a, b) => a + b, 0)) < 1e-5)
  const pixels = w.pack()
  assert.equal(pixels.length, w.cells * w.cells * 2)
  assert.equal(pixels[left * 2], 128 + Math.round(w.height[left] * 180))
  assert(pixels[left * 2 + 1] > 0 && pixels[right * 2] < 128)
  const far = index(w, 133, 88.375)
  assert(Math.abs(w.height[far]) < 0.0001)
  for (let i = 1; i < 60; i++) w.advance(boat, spectralStep)
  assert(w.height[far] > 0.01)
  for (let i = 60; i < 150; i++) w.advance(boat, spectralStep)
  assert(!w.active)
  assert(w.pack().every((v, i) => v === (i % 2 ? 0 : 128)))
})

test('hull forcing follows the same 30 Hz ticks at different render rates', () => {
  function cruise(hz) {
    const w = spectralWake()
    const boat = { ...rest, speed: 15 }
    w.advance(boat, 0)
    let uploads = 0
    for (let i = 1; i <= 2 * hz; i++) {
      boat.z = (-15 * i) / hz
      if (w.advance(boat, 1 / hz)) uploads++
    }
    assert.equal(uploads, Math.min(30, hz) * 2)
    assert(Math.max(...w.height) > 0.19 && Math.min(...w.height) < -0.24)
    assert(w.heat[index(w, 0, -22)] > 0.4 && w.heat[index(w, 0, -37)] === 0)
    const snapshot = w.pack().slice()
    const old = w.heat[index(w, 0, -22)]
    w.advance({ ...boat, x: 1, z: -29, yaw: Math.PI / 2 }, 0.1)
    assert(Math.abs(w.heat[index(w, 0, -22)] - old * Math.exp(-0.104)) < 0.0001)
    return snapshot
  }
  const reference = cruise(30)
  for (const hz of [4, 15, 24, 60, 120]) assert.deepEqual(cruise(hz), reference)
})

test('a brief slam survives a partial tick, and a long pause has bounded catch-up', () => {
  const w = spectralWake()
  assert.equal(w.advance({ ...rest, slam: 1 }, spectralStep / 2), false)
  assert(w.advance(rest, spectralStep / 2))
  assert(Math.max(...w.height) > 0.001)
  w.advance(rest, 10)
  const reference = spectralWake()
  reference.advance({ ...rest, slam: 1 }, spectralStep)
  reference.advance(rest, 0.25)
  assert.deepEqual(w.height, reference.height)
})

test('both wake grids tolerate repeated impacts, clear queued impulses and sleep after a jump', () => {
  for (const spectral of [false, true]) {
    const w = wakeField({ spectral })
    for (let i = 0; i < 24; i++) {
      w.impulse(0, 0, 1000, 0.001)
      w.impulse(NaN, 0, 2, 4)
      w.advance({ ...rest, speed: 30, slam: 1 }, spectralStep)
      assert(w.active)
      assert(w.height.every((v) => Math.abs(v) < 0.681))
      assert(w.heat.every((v) => v >= 0 && v <= 1))
    }
    w.advance({ ...rest, x: 300 }, spectralStep)
    assert(!w.active)
    assert(w.height.every((v) => v === 0) && w.heat.every((v) => v === 0))
    w.impulse(300, 0, 1, 2)
    w.reset()
    assert.equal(w.advance({ ...rest, x: 300 }, spectralStep), false)
  }
})

// Compare the moving grids and pack only changed frames. Exclude startup,
// texture transfer and GPU time. Discard one second of warm-up per case.
if (process.argv.includes('--profile')) {
  const cpuUsage = process.threadCpuUsage ?? process.cpuUsage
  for (const spectral of [false, true]) {
    for (const hz of [30, 60]) {
      const wake = wakeField({ spectral })
      const boat = { ...rest, speed: 26 }
      const cost = []
      let uploads = 0
      let cpu
      for (let i = 0; i < hz * 6; i++) {
        if (i === hz) cpu = cpuUsage()
        boat.z -= boat.speed / hz
        const start = performance.now()
        const changed = wake.advance(boat, 1 / hz)
        if (changed) wake.pack()
        const ms = performance.now() - start
        if (i >= hz) {
          cost.push(ms)
          if (changed) uploads++
        }
      }
      const { user, system } = cpuUsage(cpu)
      cost.sort((a, b) => a - b)
      const pct = (p) => cost[Math.floor(cost.length * p)].toFixed(3)
      const mean = (cost.reduce((a, b) => a + b, 0) / cost.length).toFixed(3)
      console.log(
        spectral ? 'Spectral' : 'Legacy',
        hz,
        'Hz. Median',
        pct(0.5),
        'ms, p95',
        pct(0.95),
        'ms, average',
        mean,
        'ms wall,',
        ((user + system) / (1000 * cost.length)).toFixed(3),
        'ms CPU/frame,',
        uploads / 5,
        'packs/s.',
      )
    }
  }
}
