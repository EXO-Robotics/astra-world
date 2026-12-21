import test from 'node:test'
import assert from 'node:assert/strict'
import { stickAxes, touchActions } from '../src/input/touch.ts'
import { messages } from '../src/ui/prompts.ts'
import { gyres } from '../src/simulation/solar.ts'
import { action, start, step, stairs, summit, atPort } from '../src/core/simulation.ts'

test('mobile helm clears the tutorial but keeps hazards, notices and landing instructions', () => {
  const s = start()
  action(s, 'skip')
  const camera = { trackingField: () => false, viewingFlow: () => false, survey: () => 0 }
  const helm = (drove = true) => messages(s, camera, '', null, 0, true, drove)
  assert.match(helm(false).prompt, /thumb/)
  assert.equal(helm().prompt, '')
  s.atSea = 7
  assert.equal(helm(false).prompt, '')
  s.x = gyres[0].x
  s.z = gyres[0].z
  const warning = helm()
  assert(warning.warning)
  assert.match(warning.phase, /Whirlpool/)
  assert.equal(warning.prompt + warning.hint, '')
  assert.match(messages(s, camera, '', null, 0).prompt, /Guide/)
  s.alert = true
  s.meteor = { kind: 'active', site: 0, elapsed: 1 }
  assert.match(helm().phase, /Lava jet/)
  s.timer = 1
  s.notice = 'Clipped a reef'
  assert.equal(helm().prompt, s.notice)
  s.timer = 0
  s.meteor = { kind: 'dormant' }
  s.alert = false
  s.x = 0
  s.z = 9.8
  assert.match(helm().prompt, /Land/)
})

test('stick rejects drift and caps diagonals while retaining variable throttle', () => {
  assert.deepEqual(stickAxes(0.02, -0.08), { drive: 0, steer: 0 })
  assert.equal(stickAxes(0.1, -1).steer, 0)
  assert(stickAxes(0, -0.4).drive > 0 && stickAxes(0, -0.4).drive < 0.5)
  assert.equal(stickAxes(0, 2).drive, -1)
  const { drive, steer } = stickAxes(-3, -4)
  assert(drive > 0 && steer < 0)
  assert(Math.abs(Math.hypot(drive, steer) - 1) < 1e-9)
})

test('touch actions reflect guidance, landing, attachment, view and boarding', () => {
  const s = start()
  action(s, 'skip')
  assert.deepEqual(touchActions(s, false), ['Guide', 'Boost', 'View'])
  action(s, 'guide')
  assert.deepEqual(touchActions(s, true), ['Cancel', 'Boost', 'Helm'])
  action(s, 'guide')
  s.z = 9.8
  assert.equal(touchActions(s, false)[0], 'Land')
  action(s, 'board')
  assert.deepEqual(touchActions(s, false), ['Attach', 'Board'])
  action(s, 'operate')
  assert.deepEqual(touchActions(s, false), ['Board', 'Turn'])
  action(s, 'board')
  s.fields[0] = true
  assert.equal(touchActions(s, false)[1], 'Revisit')
  s.fields.fill(true)
  assert.equal(touchActions(s, false)[0], 'Finish')
})

test('the touch stick follows the spiral in both directions without changing manual walking', () => {
  const s = start()
  action(s, 'skip')
  s.z = 9.8
  action(s, 'board')
  action(s, 'operate')
  const keys = new Set()
  const heading = s.phase.footYaw
  step(s, keys, 1 / 60, { drive: 1, steer: 0 })
  assert.equal(s.phase.footYaw, heading)
  const relative = () => s.phase.footYaw + s.walk * stairs.angle
  const aim = relative()
  const touch = { drive: 1, steer: 0, followStairs: true }
  for (let n = 0; n < 1500 && !summit(s); n++) step(s, keys, 1 / 60, touch)
  assert(summit(s))
  assert(Math.abs(aim - relative()) < 1e-7)
  assert.deepEqual(touchActions(s, true), ['Use', 'Turn', 'Lever'])
  action(s, 'turnAround')
  for (let n = 0; n < 1500 && !atPort(s); n++) step(s, keys, 1 / 60, touch)
  assert(atPort(s))
})
