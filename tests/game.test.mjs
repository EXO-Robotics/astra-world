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
press('board')
assert(!s.ashore)
s.heat = 90
tick(10, 'forward')
assert(docked(s) && s.heat === 0)
press('operate')
assert(!s.tethered)
press('board')
assert(atPort(s) && getRemainingSafeTime(s) === Infinity)
tick(100)
assert.equal(s.heat, 0)
press('operate')
assert(s.tethered, 'tap once for immediate coolant')
press('operate')
assert(s.tethered, 'tapping again should not disconnect')
const launchYaw = s.phase.footYaw,
  launchPitch = s.phase.footPitch
tick(0.25, 'forward')
assert(s.walk > 0 && s.phase.footYaw === launchYaw && s.phase.footPitch === launchPitch)
tick(0.6, 'reverse')
assert(atPort(s))
// Hold forward and steer the curve with the same keys as the browser test.
function wind(up) {
  for (let i = 0; i < 90; i++) {
    tick(0.25, 'forward', i % 2 ? (up ? 'lookRight' : 'lookLeft') : '')
    if (s.walk === (up ? stairs.end : 0)) return
  }
  assert.fail('failed to reach ' + (up ? 'the summit' : 'the port'))
}
wind(true)
assert(summit(s) && heightAt(s.walk) === 19.11 && s.heat === 0)
tick(300)
assert(s.ashore && s.tethered && s.heat === 0 && getRemainingSafeTime(s) === Infinity)
assert.equal(s.coolant, 1)
import { startDrive as commission } from './start-drive.mjs'
function startDrive() {
  if (s.site !== 0 || count(s) === 3) return commission(s)
  press('operate')
  tick(1.35, 'operate')
  assert.equal(s.prime, 1)
  tick(0.05)
  for (let i = 0; i < 6; i++) {
    assert.equal(s.taps, i)
    press('operate')
    tick(0.06, 'operate')
    tick(0.06)
  }
  assert(s.fields[s.site])
}
const view = s.phase.footYaw
press('skip')
assert(!s.fields[0])
press('operate')
tick(0.45, 'operate')
tick(0.1)
assert(!s.fields[0] && s.prime === 0)
tick(2, 'operate')
assert(s.prime === 1 && !s.taps && !s.fields[0])
tick(4)
assert(!s.prime)
startDrive()
assert(s.fields[0] && view === s.phase.footYaw)
tick(3)
assert(s.retreat > 0 && s.retreat < 1)
press('operate')
tick(0.2, 'operate')
tick(0.1)
assert(s.fields[0], 'one extra tap cannot shut down')
tick(1.35, 'operate')
const hold = s.retreat
tick(1)
assert(!s.fields[0] && s.retreat === hold)
startDrive()
press('turnAround')
wind(false)
assert(atPort(s) && s.fields[0] && s.retreat === 0.043 && s.heat === 0 && s.tethered)
press('board')
assert(!s.ashore && s.fields[0] && !s.tethered)
press('board')
wind(true)
assert(s.ashore && s.heat > 0 && !s.tethered && getRemainingSafeTime(s) > 40)
tick(getRemainingSafeTime(s) + 0.1)
assert(!s.ashore && s.fields[0] && s.timer > 0 && s.notice.includes('overheated') && s.heat === 0)
press('restart')
press('skip')
assert(!s.fields[0] && !launching(s))
tick(10, 'forward')
press('board')
tuning.heat = 0
wind(true)
assert(summit(s) && getRemainingSafeTime(s) === Infinity)
press('overboard')
assert(!s.ashore && s.timer > 0 && docked(s) && s.walk === 0)
console.log(
  'Port safety, immediate tether, five-minute stay, free ascent/descent, lever, retreat and respawns passed.',
)

import { sites, pier } from '../src/gameplay/route.ts'
tuning.heat = 1.6
function voyage() {
  press('restart')
  press('skip')
}
function visit(i, attach = true) {
  assert.equal(destination(s), i)
  press('guide')
  assert(s.path.length > 0)
  tick(210 / tuning.speed + 5, 'forward')
  assert(docked(s) && s.site === i, 'missed dock ' + i + ' ' + s.x + ' ' + s.z)
  press('board')
  assert(atPort(s))
  if (attach) press('operate')
  wind(true)
  assert(summit(s))
  assert(!s.fields[i])
  startDrive()
  assert.equal(count(s), i + 1)
  tick(2)
  assert.equal(s.ending, null)
}
for (const speed of [3, 8, 16]) {
  tuning.speed = speed
  voyage()
  for (let i = 0; i < sites.length; i++) {
    visit(i)
    press('turnAround')
    wind(false)
    assert(atPort(s) && s.fields[i] && s.heat === 0 && s.tethered)
    press('board')
    assert(!s.ashore)
    assert.equal(s.ending, i === 3 ? 0 : null)
  }
  assert(complete(s))
  tick(finaleSeconds + 1, 'forward')
  assert.equal(s.ending, finaleSeconds)
  assert.equal(s.retreat, 1)
  press('overboard')
  assert.equal(s.ending, finaleSeconds)
}
voyage()
assert.equal(count(s), 0)
tuning.speed = 8
press('guide')
tick(0.5, 'right')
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
    press('guide')
    tick(18, 'forward')
    assert(docked(s) && s.site === site, 'flank approach ' + site + ' ' + k)
  }
}
voyage()
for (let i = 0; i < 4; i++) {
  visit(i, i < 3)
  if (i < 3) {
    press('turnAround')
    wind(false)
    press('board')
  }
}
tick(64)
assert(!s.ashore && s.ending === null && complete(s))
press('finish')
assert.equal(s.ending, 0)
voyage()
for (const i of [2, 1, 3, 0]) {
  Object.assign(s, pier(i, 10), { site: i })
  press('board')
  press('operate')
  wind(true)
  startDrive()
  press('turnAround')
  wind(false)
  press('board')
  assert.equal(s.ending, i === 0 ? 0 : null)
}
console.log(
  'All four assisted dockings at three speeds, flank approaches, switch persistence, arbitrary order, final overheat, ending gate and reset passed.',
)
