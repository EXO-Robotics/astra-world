import assert from 'node:assert/strict'
import { reservoir, wakeField, cells, cell } from '../src/simulation/liquid.ts'

// Drive the tank without simulating the engine. A right turn loads port.
// The spill limit must hold even on a boost followed by reverse.
const rest = { lateral: 0, accel: 0, pitch: 0, roll: 0, slam: 0 }
const magnitude = (xs) => Math.hypot(...xs)
function play(hz) {
  const tank = reservoir()
  const frames = []
  let maxWater = 0
  for (let i = 0; i < 4 * hz; i++) {
    const turn = i / hz
    const input =
      turn < 1
        ? { ...rest, lateral: 14, roll: -0.067 }
        : turn < 2
          ? { ...rest, accel: 44, pitch: 0.11 }
          : turn < 3
            ? { ...rest, accel: -61, pitch: -0.15, slam: 1 }
            : rest
    const k = tank.advance(input, 1 / hz)
    assert(k >= 0 && k <= 1)
    const height = tank.field.reduce((a, v) => a + Math.abs(v), 0)
    maxWater = Math.max(height, maxWater)
    assert(height <= 0.136001)
    if ((i + 1) % (hz / 2) === 0) frames.push([...tank.field])
  }
  assert(frames[1][0] < -0.045)
  assert(frames[3][1] > 0.05 && frames[5][1] < -0.045)
  assert(magnitude(frames[6]) > 0.005, 'coolant should keep moving after braking')
  for (let i = 0; i < hz * 15; i++) tank.advance(rest, 1 / hz)
  assert(magnitude(tank.field) < 0.001)
  tank.advance({ ...rest, slam: 1 }, 1 / hz)
  tank.reset()
  assert.equal(magnitude(tank.field), 0)
  return { samples: frames.flat(), maxWater }
}
const ref = play(60)
for (const hz of [4, 20, 30, 120])
  play(hz).samples.forEach((x, i) => assert(Math.abs(x - ref.samples[i]) < 0.004))
console.log(
  'Reservoir turn, throttle, brake, free decay and reset passed, peak displacement bound',
  Math.round(ref.maxWater * 1000),
  'mm',
)

const fields = []
const idx = (x, z, w) =>
  (cells / 2 + Math.round((z - w.z) / cell)) * cells + cells / 2 + Math.round((x - w.x) / cell)
for (const hz of [15, 30, 60, 120]) {
  const w = wakeField()
  const boat = { x: 0, z: 0, speed: 15, yaw: 0, slam: 0 }
  const energies = []
  for (let i = 0; i < 2 * hz; i++) {
    boat.z = (-15 * (i + 1)) / hz
    w.advance(boat, 1 / hz)
    w.pack()
    if ((i + 1) % hz === 0) energies.push(w.height.reduce((a, v) => a + v * v, 0))
  }
  assert(w.active)
  assert(Math.max(...w.height) > 0.19 && Math.min(...w.height) < -0.24)
  assert(w.heat[idx(0, -22, w)] > 0.4 && w.heat[idx(0, -37, w)] === 0)
  assert(w.heat[idx(0, -15, w)] < w.heat[idx(0, -22, w)])
  assert(Math.abs(w.height[idx(-2, -28, w)] - w.height[idx(2, -28, w)]) < 1e-4)
  fields.push(energies)
  // A sharp change in heading must never rotate the old wake.
  const old = w.heat[idx(0, -22, w)]
  boat.yaw = Math.PI / 2
  boat.x = 1
  boat.z = -29
  w.advance(boat, 0.1)
  assert(Math.abs(w.heat[idx(0, -22, w)] - old * Math.exp(-0.104)) < 0.0001)
  assert(w.heat[idx(-8, -29, w)] === 0)
  for (let i = 0; i < 22; i++) w.advance({ ...boat, speed: 0 }, 0.25)
  assert(!w.active && w.height.every((v) => v === 0) && w.heat.every((v) => v === 0))
  assert(w.pack().every((v, i) => v === (i % 2 ? 0 : 128)))
}
for (const e of fields) e.forEach((x, i) => assert(Math.abs(x / fields[2][i] - 1) < 0.05))
const w = wakeField()
for (let i = 0; i < 24; i++) {
  const t = i / 4
  w.advance(
    { x: 30 * Math.cos(t), z: 30 * Math.sin(t), yaw: t + Math.PI, speed: 30, slam: i % 3 ? 0 : 1 },
    0.25,
  )
  assert(w.height.every((v) => Math.abs(v) < 0.681) && w.heat.every((v) => v >= 0 && v <= 1))
}
w.advance({ x: 0, z: 0, speed: 0, yaw: 0, slam: 0 }, 1 / 60)
assert(!w.active)
console.log(
  'Moving grid, old wake retention, propagation at 15–120 Hz, high load, sleep and discontinuity passed.',
)

if (process.argv.includes('--profile')) {
  // Wall time in Node for the moving grid and upload packing only.
  for (const hz of [60, 30]) {
    const wake = wakeField(),
      boat = { x: 0, z: 0, yaw: 0, slam: 0, speed: 26 }
    const cost = []
    for (let i = 0; i < hz * 6; i++) {
      boat.z -= 26 / hz
      const at = performance.now()
      wake.advance(boat, 1 / hz)
      wake.pack()
      const dt = performance.now() - at
      if (i >= hz) cost.push(dt)
    }
    cost.sort((a, b) => a - b)
    const pct = (n) => cost[Math.floor(cost.length * n)].toFixed(3)
    console.log('Wake at', hz, 'Hz, 26 m/s. Median', pct(0.5), 'ms. 95th percentile', pct(0.95), 'ms.')
  }
}
