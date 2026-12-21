import assert from 'node:assert/strict'
import { action, start, step, tuning, seaLevel } from '../src/core/simulation.ts'
import { jetAt, shoals, vents, lengthTo, course, pier } from '../src/gameplay/route.ts'
import { surge, cut, finaleSeconds, sink, lensTime } from '../src/cinematics/tide.ts'

const drive = new Set(['forward', 'boost']),
  back = new Set(['reverse'])
const dt = 1 / 60
for (const bank of shoals) {
  const s = start()
  assert.deepEqual(action(s, 'skip'), ['launched'])
  s.x = bank.x
  s.z = bank.z + bank.r + 5
  let bump = false
  for (let n = 0; n < 75; n++) {
    step(s, drive, dt)
    assert(lengthTo(bank, s) >= bank.r + 1.65 - 1e-5, 'penetrated ' + bank.x)
    if (s.impact > 0.1) bump = true
  }
  assert(bump, 'no contact at ' + bank.x)
  for (let n = 0; n < 75; n++) step(s, back, dt)
  assert(lengthTo(bank, s) > bank.r + 3, 'could not reverse at ' + bank.x)
}
// Preserve the centre sightline from the helm to the first boiling collar.
const helm = { x: 0, z: 76.66 },
  foot = { x: -89, z: -181 }
for (const bank of shoals) {
  const span = lengthTo(helm, foot)
  const d = Math.abs((foot.x - helm.x) * (bank.z - helm.z) - (foot.z - helm.z) * (bank.x - helm.x)) / span
  assert(d > bank.r, 'near drop hidden behind ' + bank.x)
}
for (let i = 0; i < vents.length; i++) {
  const s = start()
  assert.deepEqual(action(s, 'skip'), ['launched'])
  const source = vents[i]
  s.x = source.x
  s.z = source.z
  const currents = tuning.current
  tuning.current = 0
  let hot = 0,
    warn = false,
    cool = false
  for (let n = 0; n < 710; n++) {
    step(s, new Set(), dt)
    const jet = jetAt(i, s.atSea, seaLevel(s))
    if (jet.warning) warn = true
    if (warn && s.kick > 0.8) hot++
    if (hot && s.kick < 0.01) cool = true
  }
  assert(warn && hot && cool && s.heat === 0)
  tuning.current = currents
}
console.log(
  'All 11 basalt formations stop the skiff and allow reverse. All five vents warn, erupt and subside.',
)
for (let i = 0; i < 4; i++) {
  for (let j = 0; j < 4; j++) {
    if (i === j) continue
    const path = course(pier(i, 9.7), j)
    assert(path.length > 0)
    let a = pier(i, 9.7)
    for (const p of path) {
      for (let l = 0; l <= 100; l++) {
        const pt = { x: a.x + ((p.x - a.x) * l) / 100, z: a.z + ((p.z - a.z) * l) / 100 }
        for (const bank of shoals) assert(lengthTo(pt, bank) > bank.r + 1.65)
      }
      a = p
    }
  }
}
assert(surge(cut).lift === 0 && surge(10).flare > 0.99 && surge(10).lift < 0)
assert(surge(13).lift < -6.5 && surge(12).rush > 0.97)
assert(surge(14.5).z - surge(8).z > 65 && surge(21.8).z < surge(14.5).z - 30)
assert(surge(14).drift > 120 && surge(22).drift < 25)
assert(lensTime(14) < 0 && surge(14).wave > 0.5)
assert(surge(18).lift > 10 && lensTime(18) > 1.5)
assert(surge(21.75).reach === 19 && surge(21.75).lift > 26)
assert(surge(22).curl > 0.95 && surge(22).pull < 0.05)
assert(surge(26).pull > 0.7 && surge(30).wave === 0)
assert(lensTime(finaleSeconds - 1) > 15)
for (let t = 0; t <= finaleSeconds; t += dt) {
  const state = surge(t)
  assert(Object.values(state).every(Number.isFinite))
  assert(Math.abs(surge(t + dt).lift - state.lift) < 0.14)
  assert(sink(t).x > 0 && sink(t).x < 1 && sink(t).y > 0 && sink(t).y < 1)
}
console.log(
  '12 directed courses clear. Flare, ascent, curling lip, drawdown, black hold and lens timing passed.',
)
