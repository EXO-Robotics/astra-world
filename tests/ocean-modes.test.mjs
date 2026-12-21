import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { DataUtils, HalfFloatType, LinearFilter } from 'three'
import { ocean, updateOceanModes } from '../src/rendering/ocean.ts'
import { contact, convergence, dormant } from '../src/simulation/meteor.ts'
import { sampleSurge, oceanModes, oceanSamples, oceanDuration } from '../src/simulation/ocean-modes.ts'

const step = Math.PI / (oceanSamples - 1)
function heights(model, clock) {
  model.update(clock)
  return model.profile.filter((_, i) => i % 4 === 0)
}

test('The balanced crater radiates a ring and refocuses at the far pole', () => {
  const model = oceanModes()
  const start = heights(model, contact + 0.12)
  assert(start[0] < -100 && Math.max(...start) > 40)
  assert(Math.abs(start.at(-1)) < 0.01)
  for (const [clock, angle] of [
    [2.9, 0.71],
    [3.7, Math.PI / 2],
    [4.5, 2.31],
  ]) {
    const ring = heights(model, clock)
    const peak = Math.max(...ring)
    assert(peak > 12 && Math.min(...ring) < -15)
    assert(Math.abs(ring.indexOf(peak) * step - angle) < 0.04)
  }
  let focus = 0,
    peakTime = 0
  for (let i = -30; i <= 30; i++) {
    const clock = convergence + i / 60
    model.update(clock)
    const jet = model.profile.at(-4)
    if (jet > focus) {
      focus = jet
      peakTime = clock
    }
  }
  assert(focus > 120 && focus < 145)
  assert(Math.abs(peakTime - convergence) < 0.04)
  assert(heights(model, convergence + 0.2).at(-1) < -40)
})

test('96 modes converge in height, conserve the area mean and give smooth pole normals', () => {
  const model = oceanModes(),
    reference = oceanModes(128)
  for (const clock of [contact + 0.12, 2.2, 3.7, convergence, 6.1]) {
    const h = heights(model, clock)
    const expected = heights(reference, clock)
    let integral = 0
    for (let i = 0; i < h.length; i++) {
      assert(Math.abs(h[i] - expected[i]) < 0.005)
      integral += h[i] * Math.sin(i * step) * step
      const slope = model.profile[i * 4 + 1]
      if (i === 0 || i === h.length - 1) assert(slope === 0)
      else assert(Math.abs(slope - (h[i + 1] - h[i - 1]) / (2 * step)) < 3)
    }
    assert(Math.abs(integral) < 0.001)
  }
})

// Recover individual modes independently from the sampled profile.
function coefficient(model, degree, clock) {
  const h = heights(model, clock)
  let sum = 0
  for (let i = 0; i < h.length; i++) {
    const mu = Math.cos(i * step)
    let p = 1,
      q = mu
    for (let l = 1; l < degree; l++) [p, q] = [q, ((2 * l + 1) * mu * q - l * p) / (l + 1)]
    sum += q * h[i] * Math.sin(i * step)
  }
  return sum * step * (degree + 0.5)
}

test('Modal periods follow finite-depth dispersion and short waves lose amplitude faster', () => {
  const model = oceanModes()
  const release = contact + 0.12
  const retained = [10, 22].map((l) => {
    const k = Math.sqrt(l * (l + 1)) / 250
    const period = (2 * Math.PI) / Math.sqrt((250 ** 2 / 9) * k * Math.tanh(9 * k))
    const start = coefficient(model, l, release)
    const quarter = coefficient(model, l, release + period / 4)
    assert(Math.abs(quarter / start) < 0.02)
    const cycles = Math.round(3 / period)
    return coefficient(model, l, release + cycles * period) / start
  })
  assert(retained[0] < 0.9 && retained[0] > 0.78)
  assert(retained[1] < retained[0] - 0.12 && retained[1] > 0.55)
})

test('The profile is bounded, replayable and silent outside the encounter', () => {
  const model = oceanModes()
  assert.equal(model.update(dormant), false)
  const initial = heights(model, convergence)
  assert.equal(model.update(convergence), false)
  for (let i = 1; i < oceanDuration * 24; i++) {
    const h = heights(model, contact + i / 24)
    assert(Math.min(...h) > -115 && Math.max(...h) < 165)
    assert(model.profile.every((value) => Math.abs(value) < 65504))
  }
  assert(Math.max(...heights(model, contact + oceanDuration - 0.1)) < 0.2)
  for (const clock of [contact + oceanDuration, dormant, contact]) {
    assert.equal(model.update(clock), false)
    assert(model.profile.every((value) => value === 0))
    assert.deepEqual(heights(model, convergence), initial)
  }
})

test('One reusable 4 KiB row uploads only on changed active frames', (t) => {
  updateOceanModes(dormant)
  assert.equal(ocean.uniforms.oceanProfile.value, null)
  updateOceanModes(convergence)
  const map = ocean.uniforms.oceanProfile.value
  assert.equal(map.image.width, 512)
  assert.equal(map.image.height, 1)
  assert.equal(map.image.data.byteLength, 4096)
  assert.equal(map.type, HalfFloatType)
  assert.equal(map.magFilter, LinearFilter)
  assert(DataUtils.fromHalfFloat(map.image.data.at(-4)) > 120)
  const version = map.version
  for (const clock of [convergence, dormant, contact, 15]) updateOceanModes(clock)
  assert.equal(map.version, version)
  const frames = oceanDuration * 60
  const start = performance.now()
  for (let i = 0; i < frames; i++) updateOceanModes(contact + (i + 0.5) / 60)
  t.diagnostic(
    `CPU synthesis and packing averaged ${((performance.now() - start) / frames).toFixed(3)} ms/frame`,
  )
  assert.equal(map.version, version + frames)
  assert.equal(ocean.uniforms.oceanProfile.value, map)
})

// Include half-float packing and the texture update flag. This measures CPU
// preparation only. A renderer is required to measure the subsequent upload.
if (process.argv.includes('--profile'))
  after(() => {
    const costs = []
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 1; i < 180; i++) {
        const then = performance.now()
        updateOceanModes(contact + i / 30)
        if (pass > 0) costs.push(performance.now() - then)
      }
    }
    costs.sort((a, b) => a - b)
    console.log('Ocean synthesis and packing', {
      samples: costs.length,
      medianMs: costs[Math.floor(costs.length * 0.5)],
      p95Ms: costs[Math.floor(costs.length * 0.95)],
    })
  })

test('Pods dive first on the struck limb and later across the ocean, with a clean reset', () => {
  const model = oceanModes()
  const q = { height: 0, alarm: 0 }
  const alarm = (mu) => {
    sampleSurge(model.profile, mu, q)
    return q.alarm
  }
  model.update(contact + 0.12)
  assert(alarm(1.0000001) > 0.9)
  assert(alarm(-1.0000001) < 0.05)
  model.update(convergence)
  assert(alarm(-1) > 0.9)
  for (let i = 0; i < 511; i++) {
    const response = alarm(Math.cos(step * (i + 0.5)))
    assert(response >= 0 && response < 1)
    assert(Math.abs(q.height - 0.5 * (model.profile[4 * i] + model.profile[4 * i + 4])) < 1e-5)
  }
  model.update(dormant)
  assert.equal(alarm(1), 0)
})
