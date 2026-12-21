import assert from 'node:assert/strict'
import { readPad } from '../src/input/controller.ts'
import {
  start,
  step,
  action,
  faceStairs,
  docked,
  atPort,
  summit,
  stairs,
  tuning,
  holdSeconds,
  strokes,
  finaleSeconds,
} from '../src/core/simulation.ts'
import { rescueStart, rescueEnd, finaleClock } from '../src/cinematics/rescue.ts'
import { pier } from '../src/gameplay/route.ts'

assert.equal(finaleSeconds, 42)
assert.equal(tuning.hold, 0, 'manual ratchet is the default')
const nothing = new Set()
for (const method of ['operate', 'pad']) {
  for (const rate of [30, 60, 120]) {
    const s = start()
    action(s, 'skip')
    Object.assign(s, pier(0, 9.7), { site: 0 })
    action(s, 'board')
    action(s, 'operate')
    s.phase.walk = stairs.end
    const operate = (seconds, held = true) => {
      const keys = held ? new Set([method]) : nothing
      const pad = { drive: 0, steer: 0, boost: false, operate: method === 'pad' && held }
      for (let i = 0; i < Math.round(seconds * rate); i++) step(s, keys, 1 / rate, pad)
    }
    tuning.hold = 1
    operate(holdSeconds + 0.42)
    assert.equal(s.taps, 1)
    action(s, 'cancelStarter')
    assert.equal(s.starter.kind === 'ratcheting' ? s.starter.held : 0, 0)
    operate(holdSeconds + 0.28 * (strokes - 0.35))
    assert.equal(s.taps, strokes - 1)
    operate(15)
    assert(s.fields[0] && s.starter.kind === 'latched')
    operate(0.1, false)
    operate(holdSeconds + 0.17)
    assert(!s.fields[0] && s.starter.kind === 'latched')
    operate(0.1, false)
    tuning.hold = 0
    operate(2.8)
    assert(s.prime === 1 && !s.taps && !s.fields[0])
    for (let i = 0; i < 6; i++) action(s, 'operate')
    assert(s.fields[0])
    s.phase.brace = 0.6
    action(s, 'overboard')
    assert.equal(s.brace, 0)
    action(s, 'restart')
    assert.equal(s.starter.kind === 'ratcheting' ? s.starter.held : 0, 0)
  }
}
const s = start()
action(s, 'skip')
Object.assign(s, pier(3, 9.7))
for (let i = 0; i < 60; i++) step(s, nothing, 1 / 60)
assert(Math.abs(s.boilOffset - 0.32) < 1e-6)
s.fields.fill(true)
s.ages.fill(30)
s.retreat = 0.32
action(s, 'finish')
for (let n = 0; n < finaleSeconds * 60; n++) {
  step(s, nothing, 1 / 60)
  if (s.ending >= rescueStart && s.ending < rescueEnd) {
    assert(s.retreat >= 0.95, 'evaporation must have stopped when the lights respond')
    assert.equal(finaleClock(s.ending), 6)
  }
}
assert(Math.abs(finaleClock(s.ending) - 36) < 1e-8)
console.log(
  'Manual and sustained cranking by key, mouse and pad, release latch, heat reset and rescue timing passed.',
)

// Apply the right-stick response once per display frame, matching main.ts.
// The 60 Hz physics substeps between input samples do not turn the camera.
const bend = 0.18 + (0.78 * (Math.sqrt(0.16 + (2.4 * 0.817) / 2.16) - 0.4)) / 1.2
for (const fps of [4, 30, 60]) {
  for (const hold of [0, 1]) {
    tuning.hold = hold
    const pilot = start()
    action(pilot, 'skip')
    function advance(sec, buttons = [], axes = [0, 0, 0, 0]) {
      const motion = readPad({
        connected: true,
        id: 'DualSense Wireless Controller',
        index: 0,
        mapping: 'standard',
        axes,
        buttons: Array.from({ length: 17 }, (_, i) => ({
          pressed: buttons.includes(i),
          value: +buttons.includes(i),
        })),
      })
      for (let n = 0; n < Math.ceil(sec * fps); n++) {
        if (pilot.ashore) pilot.phase.footYaw -= (motion.lookX * 2.16) / fps
        for (let t = 0; t < 60 / fps; t++) step(pilot, nothing, 1 / 60, motion)
      }
    }
    for (let site = 0; site < 4; site++) {
      action(pilot, 'guide')
      advance(23, [7, 10])
      assert(docked(pilot) && pilot.site === site)
      action(pilot, 'board')
      action(pilot, 'operate')
      advance(1.8)
      assert(pilot.tethered && pilot.coolant === 1)
      faceStairs(pilot, false)
      advance(site === 3 ? 16 : 15, [], [0, -1, bend, 0])
      assert(summit(pilot))
      action(pilot, 'operate')
      if (hold || site === 3) advance(4, [2])
      else if (site === 1) {
        advance(2.35, [2])
        advance(1.2)
      } else {
        advance(1.4, [2])
        advance(0.1)
        for (let i = 0; i < (site === 0 ? 6 : 4); i++) {
          action(pilot, 'operate')
          advance(0.11, [2])
          advance(0.11)
        }
        if (site === 2) advance(2.5)
      }
      advance(0.1)
      assert(pilot.fields[site])
      action(pilot, 'turnAround')
      advance(15, [], [0, -1, -bend, 0])
      assert(atPort(pilot) && pilot.heat === 0)
      action(pilot, 'board')
    }
    assert(pilot.ending === 0)
  }
}
console.log(
  'Six controller input routes completed with assist steering, trigger and stick, free climbs, cranking, returns and boarding.',
)
tuning.hold = 0
