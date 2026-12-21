import assert from 'node:assert/strict'
import { start, action, step, tuning, seaLevel, docked } from '../src/core/simulation.ts'
import { pier, lengthTo, crossingCue, jetGate, passageJet, jetAt } from '../src/gameplay/route.ts'
import { passageGyre, currentAt, footprint } from '../src/simulation/solar.ts'

const dt = 1 / 60,
  drive = new Set(['forward']),
  idle = new Set()
function leg(i, departure = 0, wait = false) {
  const s = start()
  action(s, 'skip')
  Object.assign(s, pier(i - 1, 9.7), { site: i - 1, seaTime: departure, atSea: departure, rough: i / 4 })
  for (let j = 0; j < i; j++) s.fields[j] = true
  action(s, 'guide')
  const from = s.path.at(-3),
    to = s.path.at(-2)
  let heading = false,
    warning = false,
    kick = 0,
    offset = 0,
    slow = Infinity,
    warningAt = Infinity
  for (let n = 0; n < 20 / dt; n++) {
    const cue = crossingCue(s, seaLevel(s), tuning.current)
    if (cue) {
      assert.equal(cue.site, i, 'steering assist should ignore other passages')
      if (cue.warning) {
        warning = true
        warningAt = Math.min(warningAt, s.atSea)
      } else heading = true
    }
    const hold = wait && cue?.warning && lengthTo(s, jetGate) > 12
    step(s, hold ? idle : drive, dt)
    if (i === 1 && lengthTo(s, passageGyre) < passageGyre.r) {
      const distance = Math.abs((s.x - from.x) * (to.z - from.z) - (s.z - from.z) * (to.x - from.x))
      offset = Math.max(offset, distance / lengthTo(to, from))
    }
    if (i === 2 && lengthTo(s, jetGate) < 5) slow = Math.min(slow, s.speed)
    if (s.kick > 0.1) assert(s.atSea > warningAt, 'a kick precedes the warning')
    kick = Math.max(kick, s.kick)
    if (!s.path.length) break
  }
  assert(docked(s) && !s.path.length && s.site === i && s.heat === 0)
  assert.equal(crossingCue(s, seaLevel(s), tuning.current), null)
  return { heading, warning, offset, kick, slow }
}

const current = leg(1)
assert(current.heading && current.warning && current.offset > 1)
tuning.current = 0
const still = leg(1)
assert(!still.heading && !still.warning && still.offset < 0.3)
tuning.current = 1
// A guide holds position when stopped and permits even a light trigger
// to make headway. Coasting manually leaves the skiff in the current.
for (const speed of [0, 0.1, 1, 3, 8, 13, 16])
  for (let j = 0; j < 72; j++) {
    const t = j / 4,
      g = footprint(passageGyre, t)
    const x = g.x + 0.72 * g.r
    const free = currentAt(x, g.z, 1, 1, t)
    const guided = currentAt(x, g.z, 1, 1, t, speed)
    assert(Math.hypot(free.x, free.z) > 13)
    assert(Math.hypot(guided.x, guided.z) <= (speed * 2) / 3)
  }
console.log(
  '02 assisted cross-track offset',
  current.offset.toFixed(2),
  'm, current disabled',
  still.offset.toFixed(2),
  'm.',
)

// The warning, both eruptions and the clear window share one repeating
// clock, including the negative times used by the plume history.
for (let t = -1.5; t < 14.4; t += dt) {
  const jet = passageJet(t, 0.5)
  assert.equal(jetAt(1, t, 0.5).warning, jet.warning)
  assert.equal(jetAt(1, t, 0.5).power, jet.power)
  assert(Math.abs(jetAt(2, t + 0.24, 0.5).power - jet.power) < 1e-9)
  assert(Math.abs(passageJet(t + 7.2, 0.5).power - jet.power) < 1e-9)
}
const hot = leg(2),
  clear = leg(2, 0, true)
assert(hot.warning && hot.kick > 0.5 && hot.slow < 6)
assert(clear.warning && clear.heading && clear.kick === 0 && clear.slow > 10)
for (let n = 1; n < 8; n++) leg(2, n * 0.9)
console.log(
  '03 minimum speed in the throat',
  hot.slow.toFixed(2),
  'm/s in eruption,',
  clear.slow.toFixed(2),
  'm/s after waiting for clear. Eight phase offsets docked.',
)
