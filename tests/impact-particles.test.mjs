import assert from 'node:assert/strict'
import test from 'node:test'
import { createImpactParticles, impactProjection } from '../src/simulation/impact-particles.ts'
import { contact, strikeAxis } from '../src/simulation/meteor.ts'

const center = { x: 28, y: 642, z: -176 }
const pole = strikeAxis.map((v) => v / Math.hypot(...strikeAxis))
const buffer = () => new Float32Array(4096 * 4)

test('Pressure opens a compressed patch across grid cells and preserves its centre of mass', () => {
  const project = impactProjection()
  const p = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, 0, 0, 0, 0, 0, 8])
  const q = new Float32Array(p.length)
  assert.equal(project(p, q), 10)
  assert(q[0] < p[0] && q[1] < p[1] && q[6] > p[6] && q[7] > p[7])
  // The distant bead occupies the same tangent cell as the centre bead.
  assert.deepEqual(q.slice(-3), p.slice(-3))
  for (let d = 0; d < 3; d++) {
    let sum = 0
    for (let i = d; i < p.length; i += 3) sum += q[i] - p[i]
    assert(Math.abs(sum) < 1e-5)
  }
  // A pair under tension draws together, until outside the kernel support.
  const pair = new Float32Array([0, 0, 0, 3, 0, 0])
  const result = new Float32Array(6)
  project(pair, result)
  assert(result[0] > 0 && result[3] < 3)
  pair[3] = 6
  project(pair, result)
  assert.deepEqual(result, pair)
})

test('Contact ejects a bounded crown along the strike pole, then each bead returns to the globe', () => {
  const sim = createImpactParticles(),
    out = buffer()
  let peak = 0,
    previous = 1024
  for (const clock of [-2, -1, 0, contact - 0.00001, 4.3, 8.8, 17]) {
    assert.equal(sim.write(out, 11, center, clock), 11)
  }
  for (let frame = 0; frame <= 75; frame++) {
    const n = sim.write(out, 0, center, contact + frame / 30)
    assert(n <= previous)
    previous = n
    if (frame === 0) assert(n >= 512)
    if (frame === 30) assert(n > 300 && n < 700)
    if (frame === 60) assert(n > 0 && n < 120)
    let axisSum = 0
    for (let j = 0; j < 4 * n; j += 4) {
      const x = out[j] - center.x,
        y = out[j + 1] - center.y,
        z = out[j + 2] - center.z
      const distance = Math.hypot(x, y, z)
      assert(distance >= 249.999 && distance < 400)
      assert(out[j + 3] > 0 && out[j + 3] < 4)
      const axial = x * pole[0] + y * pole[1] + z * pole[2]
      axisSum += axial / distance
      if (frame === 0) {
        const r = Math.sqrt(distance * distance - axial * axial)
        assert(r > 23 && r < 46)
      }
      peak = Math.max(peak, distance - 250)
    }
    if (frame === 0) assert(axisSum / n > 0.98)
  }
  assert(peak > 90 && peak < 140)
  assert.equal(previous, 0)
})

test('Changing cadence, pausing, skipping and rewinding retain the same packed world coordinates', () => {
  const clock = contact + 1.133,
    out = buffer()
  const direct = createImpactParticles()
  const count = direct.write(out, 0, center, clock)
  const expected = out.slice(0, 4 * count)
  const full = new Float32Array(4097 * 4).fill(-1)
  assert.equal(direct.write(full, 4095, center, clock), 4096)
  assert.equal(direct.write(full, 4096, center, clock), 4096)
  assert.deepEqual(full.subarray(4095 * 4, 4096 * 4), expected.subarray(0, 4))
  assert.equal(full[4096 * 4], -1)
  for (const hz of [15, 24, 60, 120]) {
    const sim = createImpactParticles()
    for (let frame = 0; frame / hz < clock; frame++) sim.write(out, 0, center, frame / hz)
    for (const reset of [clock, 4.01, -2]) {
      sim.write(out, 0, center, reset)
      out.fill(-1)
      assert.equal(sim.write(out, 7, center, clock), 7 + count)
      assert(out.subarray(0, 28).every((v) => v === -1))
      assert.deepEqual(out.subarray(28, 28 + 4 * count), expected)
      assert.equal(out[28 + 4 * count], -1)
    }
    const short = new Float32Array(10).fill(-1)
    assert.equal(sim.write(short, 1, center, clock), 2)
    assert.deepEqual(short.subarray(4, 8), expected.subarray(0, 4))
    assert.equal(short[8], -1)
  }
})

// Optional CPU-only diagnostic. Timings vary with JIT and host load, so
// regressions in buffer and particle budgets are tested independently.
if (process.argv.includes('--profile')) {
  const sim = createImpactParticles(),
    out = buffer(),
    active = [],
    coupled = [],
    seek = []
  for (let run = 0; run < 16; run++) {
    for (let frame = 0; frame < 72; frame++) {
      const start = performance.now()
      const n = sim.write(out, 0, center, contact + frame / 30)
      const ms = performance.now() - start
      if (run > 1 && n) {
        active.push(ms)
        if (frame < 12) coupled.push(ms)
      }
    }
    sim.write(out, 0, center, contact)
    const start = performance.now()
    sim.write(out, 0, center, contact + 2.25)
    if (run > 1) seek.push(performance.now() - start)
  }
  for (const [name, times] of Object.entries({ coupled, active, seek })) {
    times.sort((a, b) => a - b)
    console.log(name, {
      samples: times.length,
      medianMs: times[times.length >> 1],
      p95Ms: times[Math.floor(0.95 * times.length)],
    })
  }
}
