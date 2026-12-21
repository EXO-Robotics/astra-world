// Route the moving skiff, the runner and the jaws through one shared clock.
import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
import { start, step, action, launching } from '../src/core/simulation.ts'
import { launch, launchPose, captionAt, switchLift } from '../src/cinematics/launch.ts'

assert.equal(switchLift(10.7), 0)
assert.equal(switchLift(18.82), 1)
assert.equal(switchLift(20.21), 0)
assert.match(captionAt(1.6), /soldier/)
assert.match(captionAt(4.2), /10,000/)
assert.match(captionAt(10.52), /gravity beacons/)
assert.match(captionAt(18.3), /counting on you/)
assert.equal(captionAt(launch.unlock), '')
for (let t = 0; t <= launch.unlock; t += 1 / 30) assert.equal(launchPose(t).opening, 0)
assert.equal(launchPose(20.11).opening, 1)
assert(launchPose(20.39).roll > 0.14 && launchPose(20.8).roll < -0.08)
assert.equal(launchPose(launch.bite).gape, 1)
assert.equal(launchPose(launch.end).z, 76)
for (const fps of [5, 30, 60]) {
  const s = start()
  const dt = 1 / fps
  for (let i = 0; i < fps * launch.end; i++) step(s, new Set(), dt)
  assert.equal(s.heat, 0)
  assert(s.atSea < 0.001)
  step(s, new Set(), dt)
  assert(!launching(s))
  assert.equal(s.z, 76)
  action(s, 'restart')
  assert.equal(s.intro, 0)
  action(s, 'skip')
  assert(!launching(s))
}
const server = await createModuleServer()
try {
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
        fillText() {},
        clearRect() {},
      }),
    }),
  }
  const { interception } = await server.ssrLoadModule('/src/cinematics/interception.ts')
  const scene = new T.Scene(),
    hull = new T.Group(),
    cam = new T.PerspectiveCamera(68, 1.6, 0.055, 1800)
  const movie = interception(scene)
  const bone = (name) => movie.hero.getObjectByName(name)
  function tread(side, z = 0.205) {
    return movie.sled.worldToLocal(bone(side + ' boot').localToWorld(new T.Vector3(0, -0.14, z)))
  }
  // Whole-pose snapshots catch a solver that accidentally depends on
  // seeing the previous frame before a seek or a walkthrough cut.
  const markers = ['Helmet', 'R wrist', 'L wrist', 'R boot', 'L boot', 'Pelvis']
  const snapshot = () => markers.map((name) => bone(name).getWorldPosition(new T.Vector3()))
  const poses = new Map()
  const heights = []
  let previous = null,
    steps = 0,
    air = 0,
    depth = 0,
    clearance = Infinity
  for (let frame = 0; frame <= 24 * 60; frame++) {
    const t = frame / 60,
      p = launchPose(t)
    cam.rotation.set(0, 0, 0)
    hull.position.set(0, p.altitude, p.z)
    hull.rotation.set(p.pitch, 0, p.roll, 'YXZ')
    cam.fov =
      47 +
      21 * T.MathUtils.smoothstep(t, 18.5, 20.5) +
      6 * T.MathUtils.smoothstep(t, 20.56, 21.32) * (1 - T.MathUtils.smoothstep(t, 21.65, 23.9))
    cam.updateProjectionMatrix()
    cam.position.set(0, 2.04, 0.66).applyQuaternion(hull.quaternion).add(hull.position)
    movie.update(t, cam, hull)
    cam.updateMatrixWorld()
    if (t < launch.swallow) {
      const center = movie.hero.localToWorld(new T.Vector3(0, 1.1, 0))
      const xy = center.clone().project(cam)
      if (t >= launch.trip && frame % 3 === 0) poses.set(t, snapshot())
      if (t >= 21.12 && t <= 21.53) {
        // Ensure the line of sight to the torso stays clear of the port lamp.
        const lamp = hull.localToWorld(new T.Vector3(-0.7, 1.4, -2.51))
        const sight = new T.Line3(cam.position, center)
        const near = sight.closestPointToPoint(lamp, true, new T.Vector3())
        clearance = Math.min(clearance, near.distanceTo(lamp))
      }
      if (t > 1.2)
        assert(
          Math.abs(xy.x) < 0.89 && Math.abs(xy.y) < 0.86 && xy.z < 1,
          'flight lead outside visible gate ' + t,
        )
      // Bound travel on the moving runner separately from free flight.
      if (previous)
        assert(
          center.distanceTo(previous) < (t >= launch.skid && t < launch.fall ? 0.311 : 0.25),
          'discontinuous trajectory at ' + t,
        )
      previous = center
      if (t >= 18.74 && t <= 19.02) {
        const error = movie.contact
          .getWorldPosition(new T.Vector3())
          .distanceTo(movie.knuckle.getWorldPosition(new T.Vector3()))
        assert(error < 0.004, 'button missed by ' + error + ' m at ' + t)
      }
      if (t < launch.fall) {
        const foot = movie.sled.worldToLocal(movie.hero.position.clone())
        assert(foot.z >= -5.4 && foot.z < 0.2)
        if (t < 20.37) assert(Math.abs(foot.y) < 0.014)
        else {
          const right = tread('R')
          const low = Math.min(right.y, tread('R', -0.08).y, tread('L').y, tread('L', -0.08).y)
          assert(Math.abs(low - 0.012) < 0.014, 'Floating or buried sole at ' + t)
          if (t >= launch.trip) {
            assert(right.distanceTo(new T.Vector3(0.26, 0.012, -5.08)) < 0.002, 'Sliding toe at ' + t)
            if (t >= 20.8) assert(tread('L').y > 0.35, 'Trailing foot still planted')
          }
        }
        steps++
      } else if (t < launch.bite) {
        air++
        heights.push(center.y)
        if (heights.length >= 3) {
          const [a, b, c] = heights.slice(-3)
          assert(Math.abs((a - 2 * b + c) * 60 ** 2 + 9.81) < 1e-6, 'nonballistic fall at ' + t)
        }
        const [helmet, right, left, boot, other, pelvis] = snapshot()
        if (t === 21) {
          assert(left.distanceTo(right) > 0.65, 'both hands held together')
          assert(Math.abs(boot.y - other.y) > 0.4, 'rigid kick')
        }
        if (t === 21.3)
          assert(helmet.y < pelvis.y && helmet.x > pelvis.x + 0.5, 'suit still upright at catch')
      } else {
        const d = movie.fish.worldToLocal(center.clone()).sub(movie.bite.position)
        assert(Math.abs(d.z) < 1e-5 && Math.abs(d.y) < 1e-5)
        assert(-d.x >= depth - 1e-6)
        depth = -d.x
      }
    }
    if (t > launch.swallow && t < 22.65) assert(!movie.hero.visible && movie.fish.visible)
  }
  console.log('Minimum sightline clearance at port lamp', clearance.toFixed(3), 'm')
  assert(clearance > 0.32)
  assert(depth > 1.38 && steps > 1200 && air >= 28)
  assert(!movie.fish.parent.visible)
  movie.update(0, cam, hull)
  assert(movie.hero.visible && !movie.fish.visible)
  for (const [time, expected] of [...poses].reverse()) {
    const p = launchPose(time)
    hull.position.set(0, p.altitude, p.z)
    movie.update(time, cam, hull)
    snapshot().forEach((point, i) =>
      assert(point.distanceTo(expected[i]) < 1e-7, 'pose changed on seek at ' + time),
    )
  }
  console.log(
    'Closed doors, recording captions, button contact, planted feet, rocking deck, 60 Hz framing, jaw attachment, skip and replay passed.',
  )
} finally {
  await server.close()
}
