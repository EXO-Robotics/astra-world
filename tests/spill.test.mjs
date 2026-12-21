import assert from 'node:assert/strict'
import { overflow, crustField, pixel } from '../src/simulation/spill.ts'

const base = {
  x: 0,
  z: 0,
  y: 0,
  yaw: 0,
  roll: 0,
  pitch: 0,
  speed: 0,
  accel: 0,
  lateral: 0,
  slam: 0,
  side: 0,
  aft: 0,
  motion: 0,
  amount: 1,
}
const sea = () => 0
const flat = overflow()
flat.advance(base, 0.25, sea, assert.fail)
assert.equal(flat.active, 0)
assert.equal(flat.crust.changed(), false)
flat.advance({ ...base, slam: 1, amount: 0 }, 0.25, sea, assert.fail)
assert.equal(flat.active, 0)
flat.reset()
for (const bank of [-1, 1]) {
  const sim = overflow()
  sim.advance({ ...base, lateral: -bank * 17, side: bank * 0.055 }, 0.2, sea, assert.fail)
  const spray = sim.drops.filter((d) => d.age > 0)
  assert(spray.length > 25)
  for (const d of spray) {
    assert.equal(d.bank, bank)
    assert(d.x * bank > 0 && d.vx * bank > 0 && d.vy > 0)
  }
  assert(sim.loss > 0)
  const parcel = spray[0],
    vx = parcel.vx,
    y = parcel.y,
    vy = parcel.vy
  sim.advance({ ...base, yaw: Math.PI }, 0.02, sea, assert.fail)
  assert(vx * parcel.vx > 0)
  assert(Math.abs(parcel.y - y - 0.02 * (vy - 0.0981)) < 1e-6)
  sim.reset()
  assert(!sim.active && !sim.loss && !sim.crust.active)
}
function brake(fps) {
  const sim = overflow()
  let hits = 0,
    min = 10,
    peak = 0,
    wet = 0
  function contact(d) {
    assert(d.vy < 0 && d.z < -2.1 && d.y === 0)
    assert(sim.crust.pixels[sim.crust.index(d.x, d.z)] > 0)
    min = Math.min(min, d.age)
    hits++
  }
  for (let j = 0; j < fps * 3; j++) {
    sim.advance({ ...base, accel: j < fps / 3 ? -33 : 0, aft: -0.06 }, 1 / fps, sea, contact)
    peak = Math.max(peak, sim.active)
    wet = Math.max(wet, sim.loss)
  }
  assert(peak > 140 && hits > 160 && min > 0.45 && wet > 0.01 && wet <= 0.052)
  assert(sim.crust.active && !sim.active && sim.loss === 0)
  for (let k = 0; k < fps * 9; k++) sim.advance(base, 1 / fps, sea, assert.fail)
  assert(!sim.crust.active && sim.crust.pixels.every((v) => !v))
  return hits
}
const count = brake(60)
for (const fps of [15, 30, 120]) assert.equal(brake(fps), count)
const rebound = overflow()
rebound.advance({ ...base, speed: 17, accel: 40 }, 0.22, sea, assert.fail)
rebound.advance({ ...base, speed: 17 }, 0.22, sea, assert.fail)
rebound.advance({ ...base, accel: -38, aft: -0.03 }, 0.08, sea, assert.fail)
assert(rebound.jets.every((j) => j.id === 2))
const field = crustField()
field.stamp(2, -4, 0.8)
const value = field.pixels[field.index(2, -4)]
for (const [x, z] of [
  [0.4, -0.6],
  [-5, 10],
  [18, 2],
  [0, 0],
]) {
  field.advance(x, z, 0.001)
  assert.equal(field.pixels[field.index(2, -4)], value)
  assert(Number.isInteger(field.x / pixel) && Number.isInteger(field.z / pixel))
}
field.advance(90, 14, 0.01)
assert(!field.active && field.pixels.every((v) => !v))
console.log(
  'Rail load, cutoff, pump, ballistic flight, reset, world-space cooling and remelt passed.',
  count,
  'braking hits at 15/30/60/120 Hz.',
)

// Optional diagnostic. Exercise the real geometry update with a repeated
// boost and throttle cut. No GPU submission or shader time is included.
if (process.argv.includes('--profile')) {
  const { createModuleServer } = await import('./modules.mjs')
  const T = await import('three')
  const server = await createModuleServer()
  try {
    const { wakeField } = await server.ssrLoadModule('/src/simulation/liquid.ts')
    const { u } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
    const { quenching } = await server.ssrLoadModule('/src/rendering/quench.ts')
    const g = new T.Group(),
      spray = quenching(g, wakeField())
    const [dots, sheet] = g.children
    const work = []
    let triangles = 0,
      maxBeads = 0,
      maxDraws = 0,
      sounds = 0
    const p = {
      x: 0,
      y: 0,
      z: 76,
      yaw: 0,
      roll: 0,
      pitch: 0,
      speed: 0,
      accel: 0,
      lateral: 0,
      slam: 0,
      side: 0,
      aft: 0,
      motion: 0.9,
      amount: 1,
    }
    const hiss = () => sounds++
    for (let i = 0; i < 1020; i++) {
      const t = i / 60,
        j = i % 180
      p.speed = j < 24 ? j : Math.max(0, 24 - (j - 24) * 0.52)
      p.accel = j < 24 ? 60 : j < 66 ? -31 : 0
      p.z -= p.speed / 60
      u.boat.value.set(0, p.z, 1, 0)
      u.sea.value.set(t, 0.45, 0, 1)
      const then = performance.now()
      spray.update(p, 1 / 60, 600, 1, hiss)
      const cost = performance.now() - then
      const draws = g.children.filter((m) => m.visible).length
      maxDraws = Math.max(maxDraws, draws)
      if (i > 180 && draws > 0) work.push(cost)
      if (dots.visible) maxBeads = Math.max(maxBeads, dots.count)
      if (sheet.visible) {
        triangles = Math.max(triangles, sheet.geometry.drawRange.count / 3)
        assert(!sheet.geometry.attributes.normal.array.some(Number.isNaN))
      }
    }
    work.sort((a, b) => a - b)
    console.log({
      triangles,
      maxBeads,
      maxDraws,
      sounds,
      activeFrames: work.length,
      medianMs: work[work.length >> 1],
      p95Ms: work[Math.floor(0.95 * work.length)],
    })
    assert(maxBeads > 100 && triangles > 90 && sounds > 0 && maxDraws === 3)
    spray.reset()
    assert(g.children.every((f) => !f.visible) && !u.chillFrame.value.w)
  } finally {
    await server.close()
  }
}
