import assert from 'node:assert/strict'
import { padTracker, readPad, padHint, getPads } from '../src/input/controller.ts'
import { start, step, action, stairs } from '../src/core/simulation.ts'
const pad = {
  index: 1,
  id: 'Xbox Wireless Controller',
  connected: true,
  mapping: 'standard',
  axes: [-0.09, 0.14, 0.07, -0.12],
  buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
}
const tracker = padTracker(),
  sample = (p = pad) => tracker.poll([null, p], 0.25)
assert(!sample().active)
pad.axes = [0.55, -0.54, 0.58, -0.88]
let input = readPad(pad)
assert(input.steer > 0.4 && input.steer < 0.6 && input.drive > 0.4 && input.drive < 0.6)
assert(input.lookX > 0 && input.lookY < 0)
const s = start()
action(s, 'skip')
step(s, new Set(), 0.05, input)
assert(s.yaw > 0 && s.speed > 0 && s.speed < 4)
action(s, 'guide')
assert(s.path.length)
step(s, new Set(), 0.05, input)
assert.equal(s.path.length, 0)
pad.axes.fill(0)
pad.buttons[6].value = 0.5
assert(readPad(pad).drive < 0)
pad.buttons[6].value = 0
pad.buttons[12].pressed = true
assert.equal(readPad(pad).drive, 1)
pad.buttons[12].pressed = false
pad.buttons[2].pressed = true
assert(sample().pressed(2))
assert(!sample().pressed(2))
assert(!sample().pressed(2), 'held action does not repeat')
assert(sample(null).lost)
assert(!sample().input.buttons)
pad.buttons[2].pressed = false
sample()
pad.id = 'DualSense Wireless Controller'
pad.buttons[2].pressed = true
assert.equal(sample().layout, 'ps')
assert.equal(padHint('Hold <kbd>E</kbd>', 'ps'), 'Hold <kbd>□</kbd>')
assert(!sample({ ...pad, mapping: '' }).connected)
assert.deepEqual(getPads(), [])
console.log(
  'Controller drift, analog throttle and steering, guide cancellation, triggers, D-pad, debounce, disconnect, mapping and fallback passed.',
)

// Verify in world space that a stick pushes in the direction of the lens
// on either winding of the staircase. Steering is independent of looking.
const walk = start()
action(walk, 'skip')
walk.z = 9.8
action(walk, 'board')
action(walk, 'operate')
pad.axes.fill(0)
pad.buttons[2].pressed = false
const coords = () => [
  walk.radius * Math.sin(-walk.walk * stairs.angle),
  walk.radius * Math.cos(-walk.walk * stairs.angle),
]
for (const tread of [12, 65, 110, 126]) {
  for (let i = 0; i < 8; i++)
    for (const [side, fwd] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
      [1, 1],
    ]) {
      walk.phase.walk = tread
      walk.phase.radius = stairs.radius
      const yaw = (walk.phase.footYaw = -stairs.angle * tread + (i * Math.PI) / 4)
      const pitch = (walk.phase.footPitch = -0.62)
      const [x, z] = coords()
      pad.axes[0] = side
      pad.axes[1] = -fwd
      step(walk, new Set(), 1 / 60, readPad(pad))
      const [xx, zz] = coords()
      const dx = xx - x,
        dz = zz - z
      const viewDot =
        dx * (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) +
        dz * (-Math.cos(yaw) * fwd - Math.sin(yaw) * side)
      assert(viewDot / (Math.hypot(dx, dz) * Math.hypot(side, fwd)) > 0.9998)
      assert.equal(walk.phase.footYaw, yaw)
      assert.equal(walk.phase.footPitch, pitch)
    }
}
walk.phase.walk = 37
walk.phase.footYaw = -stairs.angle * walk.walk + Math.PI / 2
const original = walk.phase.footYaw
for (let i = 0; i < 80; i++) step(walk, new Set(['forward']), 1 / 60)
assert.equal(walk.phase.footYaw, original, 'following a bend must never drag the view')
assert(walk.walk > 37)
action(walk, 'turnAround')
const ankle = walk.walk
step(walk, new Set(['forward']), 0.1)
assert(walk.walk < ankle, 'forward goes down when looking down the stairs')
const h = walk.walk
step(walk, new Set(['reverse']), 0.1)
assert(walk.walk > h, 'backward goes up when looking downhill')
walk.phase.footYaw = -stairs.angle * walk.walk + Math.PI / 2
for (let i = 0; i < 60; i++) step(walk, new Set(['left']), 1 / 60)
assert.equal(walk.radius, stairs.max)
for (let i = 0; i < 60; i++) step(walk, new Set(['right']), 1 / 60)
assert.equal(walk.radius, stairs.min)
console.log('160 world-space stick directions, fixed head pose, both rails and forward descent passed.')
