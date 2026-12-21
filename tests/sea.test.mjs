import { landing } from '../src/core/state.ts'
import assert from 'node:assert/strict'
import {
  start,
  action,
  step,
  docked,
  seaLevel,
  tuning,
  stairs,
  nosDuration,
  nosRefill,
} from '../src/core/simulation.ts'
import { elevation } from '../src/simulation/sea.ts'
import { sites, pier, lengthTo } from '../src/gameplay/route.ts'
import { readPad } from '../src/input/controller.ts'
const dt = 1 / 60
function run(s, seconds, keys = [], pad) {
  const down = new Set(keys)
  for (let i = 0; i < Math.round(seconds / dt); i++) step(s, down, dt, pad)
}
function launch() {
  const s = start()
  action(s, 'skip')
  s.yaw = -Math.PI / 2
  return s
}
function engage(s) {
  run(s, 1.3, ['operate'])
  for (let i = 0; i < 6; i++) action(s, 'operate')
  assert(s.fields[s.site])
}
const forward = ['forward'],
  boost = ['forward', 'boost']
const boat = launch()
run(boat, 2, forward)
assert(boat.speed > 12.95 && boat.nos === 1)
run(boat, 1, boost)
assert(boat.speed > 25.8 && boat.boost && Math.abs(boat.nos - 2 / 3) < 0.001)
run(boat, nosDuration - 1 + 0.1, boost)
assert(boat.nos === 0 && boat.boostLock && !boat.boost)
run(boat, 1, boost)
assert(!boat.boost && boat.nos > 0, 'empty tank cannot pulse automatically')
run(boat, nosRefill)
assert(!boat.boostLock && boat.nos === 1)
run(boat, 1, ['boost', 'reverse'])
assert(boat.speed < 0 && !boat.boost && boat.nos === 1)
run(boat, 0.4, ['boost', 'forward'])
assert(boat.boost && boat.nos < 1)
action(boat, 'overboard')
assert(!boat.boost && boat.speed === 0)
action(boat, 'restart')
assert(boat.nos === 1 && boat.rough === 0)
run(boat, 2, boost)
assert(boat.nos === 1 && !boat.boost)
const pad = readPad({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 10, value: +(i === 7) })),
  axes: [],
})
const driven = launch()
run(driven, 1, [], pad)
assert(driven.boost && driven.speed > 25)
for (const held of [forward, boost]) {
  const s = launch()
  s.yaw = 0
  let n = 0,
    peak = 0
  while (!docked(s) && n++ < 600) {
    run(s, dt, held)
    peak = Math.max(s.speed, peak)
  }
  assert(docked(s))
  console.log(held.join('+'), 'peak', peak.toFixed(2), 'm/s, first port in', (n * dt).toFixed(2), 's')
  run(s, 1, held)
  assert(!s.boost && s.speed < 1 && docked(s))
  action(s, 'board')
  run(s, 1, boost)
  assert(s.ashore && s.walk > 0 && !s.boost)
}
// Pilot assist should still negotiate the four aprons at maximum NOS.
for (const cruise of [3, 13, 16])
  for (const multiplier of [1.25, 2, 2.5]) {
    tuning.speed = cruise
    tuning.boostFactor = multiplier
    const s = launch()
    for (let i = 0; i < 4; i++) {
      action(s, 'guide')
      for (let f = 0; f < 60 * (210 / cruise + 6); f++) {
        run(s, dt, boost)
        assert(sites.every((p) => lengthTo(s, p) >= 9.65 - 1e-6))
        if (!s.path.length && docked(s)) break
      }
      assert(docked(s) && s.site === i, 'assisted boost missed port ' + i)
      action(s, 'board')
      action(s, 'operate')
      run(s, 7)
      assert(s.tethered && s.nos === 1)
      s.phase.walk = stairs.end
      engage(s)
      s.phase.walk = 0
      action(s, 'board')
    }
    assert(s.ending === 0)
  }
const s = launch()
s.phase = landing()
s.phase.walk = stairs.end
s.phase.tethered = true
let rms = 0
for (let i = 0; i <= 4; i++) {
  if (i) {
    s.site = [2, 3, 0, 1][i - 1]
    const last = seaLevel(s)
    engage(s)
    assert(Math.abs(seaLevel(s) - last) < 0.001)
    run(s, 5)
  }
  const level = seaLevel(s)
  assert(Math.abs(level - i / 4) < 0.001)
  let power = 0,
    peak = 0
  for (let n = 0; n < 10000; n++) {
    const h = elevation((n % 100) * 0.8 - 40, 26 + Math.floor(n / 100) * 0.6, n * 0.017, level)
    peak = Math.max(peak, h)
    power += h * h
  }
  const next = Math.sqrt(power / 10000)
  console.log(i, 'active, open sea RMS', next.toFixed(2), 'm, sampled crest', peak.toFixed(2), 'm')
  assert(next > rms + 0.19)
  rms = next
  for (let k = 0; k < 4; k++) {
    const p = pier(k)
    assert(elevation(p.x, p.z, 11, level) === 0)
  }
}
run(s, 1.4, ['operate'])
run(s, 5)
assert(Math.abs(seaLevel(s) - 0.75) < 0.001)
tuning.preview = 4
assert.equal(seaLevel(s), 1)
assert.equal(s.fields.filter(Boolean).length, 3)
tuning.preview = -1
assert(Math.abs(seaLevel(s) - 0.75) < 0.001)
console.log(
  'NOS lockout, release, refill, pad, braking, 36 assisted approaches, sea levels and toggle-off passed.',
)

import { currentAt, gyres, regions, localGlow, bowlAt } from '../src/simulation/solar.ts'
assert.equal(gyres.length, 5)
for (const g of regions) {
  assert(localGlow(g.x, g.z) < 0.36)
  assert(localGlow(g.x + 0.73 * g.r, g.z) > 1)
}
for (const g of gyres) {
  assert(bowlAt(g.x, g.z, 0) < -1.5)
  assert(bowlAt(g.x + 0.74 * g.r, g.z, 0) > 0.3)
  const free = launch()
  Object.assign(free, { x: g.x + g.r * 0.46, z: g.z, yaw: Math.PI / 2 })
  const initial = free.x
  tuning.current = 0
  run(free, 1)
  assert.equal(free.x, initial)
  tuning.current = 1
  run(free, 0.5)
  assert(free.x < initial && (free.z - g.z) * g.spin > 0.55)
  assert.equal(free.yaw, Math.PI / 2)
  for (let i = 0; i < 8; i++) {
    const p = launch()
    p.x = g.x
    p.z = g.z
    p.yaw = (i * Math.PI) / 4
    tuning.preview = 4
    tuning.speed = 3
    let escaped = false
    for (let j = 0; j < 60 * 22; j++) {
      run(p, dt, forward)
      if (lengthTo(p, g) > g.r) {
        escaped = true
        break
      }
    }
    assert(escaped, 'trapped at minimum throttle ' + g.x + ' ' + i)
    assert.equal(p.heat, 0)
  }
}
for (let i = 0; i < 4; i++) {
  const dock = pier(i, 10)
  assert(!currentAt(dock.x, dock.z, 1, 1).inside)
  assert.equal(bowlAt(dock.x, dock.z, 1), 0)
}
console.log('Five gyres, idle drift, current toggle, safe docks, local bounce and 40 low-speed exits passed.')

// A coasting boat should be drawn onto a moving orbit, with its heading
// untouched. A field setting changes both the sea clock and the current.
for (const g of gyres)
  for (const preview of [0, 4]) {
    tuning.preview = preview
    const p = launch()
    Object.assign(p, { x: g.x + 0.77 * g.r, z: g.z })
    const yaw = p.yaw
    let turn = 0,
      previous = 0
    for (let frame = 0; frame < 360; frame++) {
      run(p, dt)
      const a = Math.atan2(p.z - g.z, p.x - g.x)
      turn += Math.atan2(Math.sin(a - previous), Math.cos(a - previous))
      previous = a
      if (frame > 150) {
        const r = lengthTo(p, g) / g.r
        assert(r > 0.17 && r < 0.53, 'skiff should neither stall in the eye nor fly out')
      }
    }
    assert(turn * g.spin > 2 * Math.PI, 'must travel a full orbit in the marked direction')
    assert.equal(p.yaw, yaw)
    assert.equal(p.heat, 0)
  }
for (const spot of regions.filter((g) => !g.spin)) {
  const heights = Array.from({ length: 120 }, (_, n) => bowlAt(spot.x, spot.z, 0.5, n * 0.1))
  assert(Math.max(...heights) < -0.4, 'cool centre is depressed')
  assert(Math.max(...heights) - Math.min(...heights) > 0.38, 'spot evolves over time')
  let rim = 0
  for (let n = 0; n < 60; n++) {
    const x = spot.x + 0.7 * spot.r * Math.cos(n * 0.4),
      z = spot.z + 0.7 * spot.r * Math.sin(n * 0.4)
    rim = Math.max(rim, bowlAt(x, z, 0.5, 0.2 * n))
  }
  assert(rim > 0.24, 'spot displaces nearby waves upwards')
}
for (let frame = 0; frame < 120; frame++) {
  const t = frame * 0.25
  for (const anchor of [start(), ...sites.map((_, i) => pier(i))]) {
    // Sample around the entire boarding radius, not just the pier itself.
    const radius = anchor.z === 76 ? 0 : 5.99
    for (let j = 0; j < 16; j++) {
      const x = anchor.x + Math.cos((j * Math.PI) / 8) * radius,
        z = anchor.z + Math.sin((j * Math.PI) / 8) * radius
      assert.deepEqual(currentAt(x, z, 1, 1, t), { x: 0, z: 0, inside: false })
      assert.equal(bowlAt(x, z, 1, t), 0)
    }
  }
}
console.log(
  'Full coasting orbits at calm and maximum sea, six moving sunspot profiles, safe launch and boarding radii passed.',
)
