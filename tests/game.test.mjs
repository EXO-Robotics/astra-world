import assert from 'node:assert/strict'
import {
  introDuration,
  start,
  step,
  action,
  docked,
  atPort,
  stairs,
  tuning,
  summit,
  launching,
  heightAt,
  getRemainingSafeTime,
  complete,
  count,
  destination,
  finaleSeconds,
} from '../src/core/simulation.ts'
const s = start()
function tick(seconds, ...keys) {
  const held = new Set(keys)
  for (let i = 0; i < Math.round(seconds * 60); i++) step(s, held, 1 / 60)
}
const press = (key) => action(s, key)
assert(launching(s))
tick(introDuration + 0.1)
assert(!launching(s))
tick(100)
assert.equal(s.heat, 0)
press('KeyF')
assert(!s.foot)
s.heat = 90
tick(10, 'KeyW')
assert(docked(s) && s.heat === 0)
press('KeyE')
assert(!s.tethered)
press('KeyF')
assert(atPort(s) && getRemainingSafeTime(s) === Infinity)
tick(100)
assert.equal(s.heat, 0)
press('KeyE')
assert(s.tethered, 'tap once for immediate coolant')
press('KeyE')
assert(s.tethered, 'tapping again should not disconnect')
const launchYaw = s.footYaw,
  launchPitch = s.footPitch
tick(0.25, 'KeyW')
assert(s.walk > 0 && s.footYaw === launchYaw && s.footPitch === launchPitch)
tick(0.6, 'KeyS')
assert(atPort(s))
// Hold forward and steer the curve with the same keys as the browser test.
function wind(up) {
  for (let i = 0; i < 90; i++) {
    tick(0.25, 'KeyW', i % 2 ? (up ? 'ArrowRight' : 'ArrowLeft') : '')
    if (s.walk === (up ? stairs.end : 0)) return
  }
  assert.fail('failed to reach ' + (up ? 'the summit' : 'the port'))
}
wind(true)
assert(summit(s) && heightAt(s.walk) === 19.11 && s.heat === 0)
tick(300)
assert(s.foot && s.tethered && s.heat === 0 && getRemainingSafeTime(s) === Infinity)
assert.equal(s.coolant, 1)
function startDrive() {
  press('KeyE')
  tick(1.35, 'KeyE')
  assert.equal(s.prime, 1)
  tick(0.05)
  for (let i = 0; i < 6; i++) {
    assert.equal(s.taps, i)
    press('KeyE')
    tick(0.06, 'KeyE')
    tick(0.06)
  }
  assert(s.fields[s.site])
}
const view = s.footYaw
press('Space')
assert(!s.fields[0])
press('KeyE')
tick(0.45, 'KeyE')
tick(0.1)
assert(!s.fields[0] && s.prime === 0)
tick(2, 'KeyE')
assert(s.prime === 1 && !s.taps && !s.fields[0])
tick(4)
assert(!s.prime)
startDrive()
assert(s.fields[0] && view === s.footYaw)
tick(3)
assert(s.retreat > 0 && s.retreat < 1)
press('KeyE')
tick(0.2, 'KeyE')
tick(0.1)
assert(s.fields[0], 'one extra tap cannot shut down')
tick(1.35, 'KeyE')
const hold = s.retreat
tick(1)
assert(!s.fields[0] && s.retreat === hold)
startDrive()
press('KeyQ')
wind(false)
assert(atPort(s) && s.fields[0] && s.retreat === 0.043 && s.heat === 0 && s.tethered)
press('KeyF')
assert(!s.foot && s.fields[0] && !s.tethered)
press('KeyF')
wind(true)
assert(s.foot && s.heat > 0 && !s.tethered && getRemainingSafeTime(s) > 40)
tick(getRemainingSafeTime(s) + 0.1)
assert(!s.foot && s.fields[0] && s.timer > 0 && s.notice.includes('overheated') && s.heat === 0)
press('KeyR')
press('Space')
assert(!s.fields[0] && !launching(s))
tick(10, 'KeyW')
press('KeyF')
tuning.heat = 0
wind(true)
assert(summit(s) && getRemainingSafeTime(s) === Infinity)
press('KeyX')
assert(!s.foot && s.timer > 0 && docked(s) && s.walk === 0)
console.log(
  'Port safety, immediate tether, five-minute stay, free ascent/descent, lever, retreat and respawns passed.',
)

import { sites, pier } from '../src/gameplay/route.ts'
tuning.heat = 1.6
function voyage() {
  press('KeyR')
  press('Space')
}
function visit(i, attach = true) {
  assert.equal(destination(s), i)
  press('KeyG')
  assert(s.path.length > 0)
  tick(210 / tuning.speed + 5, 'KeyW')
  assert(docked(s) && s.site === i, 'missed dock ' + i + ' ' + s.x + ' ' + s.z)
  press('KeyF')
  assert(atPort(s))
  if (attach) press('KeyE')
  wind(true)
  assert(summit(s))
  assert(!s.fields[i])
  startDrive()
  assert.equal(count(s), i + 1)
  tick(2)
  assert.equal(s.ending, -1)
}
for (const speed of [3, 8, 16]) {
  tuning.speed = speed
  voyage()
  for (let i = 0; i < sites.length; i++) {
    visit(i)
    press('KeyQ')
    wind(false)
    assert(atPort(s) && s.fields[i] && s.heat === 0 && s.tethered)
    press('KeyF')
    assert(!s.foot)
    assert.equal(s.ending, i === 3 ? 0 : -1)
  }
  assert(complete(s))
  tick(finaleSeconds + 1, 'KeyW')
  assert.equal(s.ending, finaleSeconds)
  assert.equal(s.retreat, 1)
  press('KeyX')
  assert.equal(s.ending, finaleSeconds)
}
voyage()
assert.equal(count(s), 0)
tuning.speed = 8
press('KeyG')
tick(0.5, 'KeyD')
assert(!s.path.length)
for (let site = 0; site < 4; site++) {
  for (let k = 0; k < 16; k++) {
    voyage()
    const a = (Math.PI * k) / 8
    s.site = site
    s.x = sites[site].x + 9.7 * Math.cos(a)
    s.z = sites[site].z + 9.7 * Math.sin(a)
    s.yaw = a
    for (let j = 0; j < site; j++) s.fields[j] = true
    if (docked(s)) continue
    press('KeyG')
    tick(18, 'KeyW')
    assert(docked(s) && s.site === site, 'flank approach ' + site + ' ' + k)
  }
}
voyage()
for (let i = 0; i < 4; i++) {
  visit(i, i < 3)
  if (i < 3) {
    press('KeyQ')
    wind(false)
    press('KeyF')
  }
}
tick(64)
assert(!s.foot && s.ending === -1 && complete(s))
press('Enter')
assert.equal(s.ending, 0)
voyage()
for (const i of [2, 1, 3, 0]) {
  Object.assign(s, pier(i, 10), { site: i })
  press('KeyF')
  press('KeyE')
  wind(true)
  startDrive()
  press('KeyQ')
  wind(false)
  press('KeyF')
  assert.equal(s.ending, i === 0 ? 0 : -1)
}
console.log(
  'All four assisted dockings at three speeds, flank approaches, switch persistence, arbitrary order, final overheat, ending gate and reset passed.',
)
