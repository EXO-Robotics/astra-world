import test from 'node:test'
import assert from 'node:assert/strict'
import { action, step, start, stairs, tuning } from '../src/core/simulation.ts'
import { pier } from '../src/gameplay/route.ts'
import { startDrive } from './start-drive.mjs'
import { anomaly, advanceAnomaly, bearing, tideAt, volumeBias } from '../src/simulation/gravity-anomaly.ts'
import { districts, arrivals } from '../src/simulation/districts.ts'
import { align, cool, pump, couple, synchronize } from '../src/gameplay/commission.ts'
import { clock, simulationStep, sequence } from '../src/core/timing.ts'
import { budget } from '../src/rendering/budget.ts'
import { traceBeam, impactParameter } from '../src/rendering/lens-table.ts'
import { transmission } from '../src/cinematics/transmission.ts'

function permutations(remaining) {
  if (!remaining.length) return [[]]
  return remaining.flatMap((i) => permutations(remaining.filter((j) => j !== i)).map((rest) => [i, ...rest]))
}
test('Every station order locks the array, starts one strike and reaches the rescue, manual and assisted', () => {
  const before = tuning.hold
  try {
    const orders = permutations([0, 1, 2, 3])
    assert.equal(orders.length, 24)
    for (const assist of [false, true]) {
      tuning.hold = Number(assist)
      for (const order of orders) {
        const s = start(),
          events = []
        action(s, 'skip')
        for (const [i, site] of order.entries()) {
          Object.assign(s, pier(site, 9.7), { site })
          action(s, 'board')
          action(s, 'operate')
          s.phase.walk = stairs.end
          startDrive(s, events, [30, 60, 120][site % 3], assist)
          assert.equal(s.anomaly.peak, i + 1)
          assert.equal(s.fields[site], true)
          s.phase.walk = 0
          events.push(...action(s, 'board'))
          for (let j = 0; j < 750; j++) step(s, new Set(), simulationStep, undefined, events)
        }
        assert.equal(s.meteorSite, order[2])
        for (const event of ['meteorArmed', 'meteorStarted', 'meteorContact', 'landfall', 'answer'])
          assert.equal(events.filter((e) => e === event).length, 1, event)
        assert.equal(events.filter((e) => e === 'fieldOn').length, 4)
        assert.equal(s.retreat, 1)
        assert(s.anomaly.amplitude < 0.01)
        action(s, 'restart')
        assert.deepEqual(s, start())
      }
    }
  } finally {
    tuning.hold = before
  }
})

test('Capture cone, overpressure and interrupted synchronization all permit recovery', () => {
  const servo = { error: 13, sweep: -1, stable: 0 }
  for (let i = 0; i < 120; i++) assert(!align(servo, 1 / 60, false, false))
  for (let i = 0; i < 50; i++) align(servo, 1 / 60, true, false)
  for (let i = 0; i < 60; i++) align(servo, 1 / 60, false, false)
  assert(servo.stable > 0.6)
  const valve = { temperature: 1, pressure: 0, stable: 0 }
  for (let i = 0; i < 7; i++) pump(valve)
  assert(!cool(valve, 1 / 60, 0) && valve.pressure > 0.85)
  for (let i = 0; i < 150; i++) cool(valve, 1 / 60, i / 60)
  assert(valve.stable > 1.5 && valve.temperature < 0.75)
  const d = synchronize(true, false)
  for (let i = 0; i < 70; i++) assert(!couple(d, 1 / 60, true))
  assert(d.stable > 0)
  assert(!couple(d, 1 / 60, false) && !d.stable)
  for (let i = 0; i < 100; i++) couple(d, 1 / 60, true)
  assert(d.coherence > 0.97 && d.stable > 1)
})

test('Tidal quadrupole preserves mean volume and progresses irreversibly until rescue', () => {
  let error = 0
  const a = anomaly()
  for (const height of [0.5, 2, 5, 10, 22, 25]) {
    const bias = volumeBias(height)
    let volume = 0
    for (let i = 0; i < 2048; i++) {
      const mu = (i + 0.5) / 1024 - 1
      volume += ((250 + bias + height * (1.5 * mu * mu - 0.5)) / 250) ** 3
    }
    error = Math.max(error, Math.abs(volume / 2048 - 1))
    assert(Math.abs(tideAt(bearing, height, bias) - height - bias) < 1e-10)
  }
  assert(error < 0.000001)
  advanceAnomaly(a, 3, 10, 0)
  advanceAnomaly(a, 1, 10, 0)
  assert.equal(a.peak, 3)
  assert(Math.abs(a.amplitude - 10) < 1e-5)
  const s = start()
  action(s, 'skip')
  advanceAnomaly(s.anomaly, 3, 1, 0)
  assert.match(transmission(s)[1], /black hole/)
})

test('Palace signal reaches each sector before the rescue shot ends', () => {
  assert.equal(districts.length, 8)
  for (let i = 1; i < districts.length; i++) {
    assert(arrivals[i] > 0.18 && arrivals[i] < 3)
    assert(districts[i].links.some((j) => arrivals[j] < arrivals[i]))
  }
})
test('Lens samples the critical orbit densely and agrees with weak-field deflection', () => {
  assert.equal(impactParameter(256), 1)
  assert(impactParameter(257) - 1 < 0.0002)
  assert(traceBeam(0.99).captured)
  assert(!traceBeam(1.001).captured)
  assert(traceBeam(1.001).deflection > Math.PI * 2)
  const b = 8,
    weak = 2 / (b * 1.5 * Math.sqrt(3))
  assert(Math.abs(traceBeam(b).deflection / weak - 1) < 0.1)
  for (const impact of [0.05, 0.75, 1, 1.04, 2.1, 4.6, 7.85]) {
    const { beam } = traceBeam(impact)
    assert(beam.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
  }
})
test('Simulation agrees across refresh rates, discards backlog, isolates cosmetic sequences', () => {
  const run = (hz) => {
    const frames = clock(),
      s = start()
    action(s, 'skip')
    const held = new Set(['forward'])
    for (let i = 0; i < 4 * hz; i++) {
      const steps = frames.advance(1 / hz)
      for (let j = 0; j < steps; j++) step(s, held, simulationStep)
    }
    return s
  }
  const reference = run(60)
  for (const rate of [4, 24, 30, 59, 90, 144]) assert.deepEqual(run(rate), reference)
  const frames = clock()
  assert.equal(frames.advance(30), 15)
  assert.equal(frames.advance(0), 0)
  const a = sequence(5),
    b = sequence(5),
    c = sequence(6)
  assert.notEqual(a(), c())
  b()
  assert.equal(a(), b())
})
test('Auto scale requires sustained overload and longer recovery, respecting manual ceiling', () => {
  const q = budget()
  for (let i = 0; i < 42; i++) q.update(1 / 20, true)
  assert.equal(q.level, 0)
  for (let i = 0; i < 220; i++) q.update(1 / 20, true)
  assert.equal(q.level, 4)
  for (let i = 0; i < 510; i++) q.update(1 / 60, true)
  assert.equal(q.level, 4)
  for (let i = 0; i < 65; i++) q.update(1 / 60, true)
  assert.equal(q.level, 3)
  q.update(1 / 20, false)
  assert.equal(q.scale, 1)
})
