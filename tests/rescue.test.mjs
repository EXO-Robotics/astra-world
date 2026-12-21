import { landing } from '../src/core/state.ts'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createModuleServer } from './modules.mjs'
import {
  finaleClock,
  rescueStart,
  rescueDelay,
  rescueEnd,
  palaceX,
  palaceZ,
  signalGLSL,
} from '../src/cinematics/rescue.ts'
import { surge, finaleSeconds, cut } from '../src/cinematics/tide.ts'
import { start, action, step } from '../src/core/simulation.ts'
import { sites, pier } from '../src/gameplay/route.ts'

// Reboarding starts the rescue. The passage after the hard cut must still
// receive each of its original frames once, with the same rise and fall.
const state = start()
action(state, 'skip')
Object.assign(state, pier(3, 9.7), { site: 3, phase: landing(), retreat: 0.32 })
state.fields.fill(true)
state.ages.fill(30)
action(state, 'board')
assert.equal(state.ending, 0)
assert.equal(finaleClock(-1), -1)
assert.equal(finaleClock(finaleSeconds), 36)
for (let n = 0; n <= 36 * 60; n++) {
  const t = n / 60
  const elapsed = finaleClock(t + (t >= rescueStart ? rescueDelay : 0))
  assert(Math.abs(t - elapsed) < 1e-10)
}
for (let n = 0; n < 60 * rescueEnd; n++) {
  step(state, new Set(), 1 / 60)
  assert(!surge(finaleClock(state.ending)).flare)
}
assert.equal(state.retreat, 1)
assert.equal(finaleClock(rescueEnd), rescueStart)

const server = await createModuleServer()
try {
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        save() {},
        restore() {},
        translate() {},
        scale() {},
        beginPath() {},
        lineTo() {},
        closePath() {},
        fill() {},
        fillRect() {},
        setTransform() {},
        fillText() {},
        createRadialGradient: () => ({ addColorStop() {} }),
      }),
    }),
  }
  const { cosmos } = await server.ssrLoadModule('/src/world/cosmos.ts')
  const { voyage } = await server.ssrLoadModule('/src/cinematics/voyage.ts')
  const { ocean, u } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
  const { tuning } = await server.ssrLoadModule('/src/core/simulation.ts')
  const world = new T.Mesh(new T.SphereGeometry(250), ocean)
  const scene = new T.Scene(),
    hull = new T.Group(),
    deck = new T.Group()
  scene.add(world, hull, deck)
  const sky = cosmos(scene, world)
  const cam = new T.PerspectiveCamera(68, 1.6, 0.055, 1800)
  const controls = voyage(scene, hull, cam, new T.Group(), world.position)
  const city = world.getObjectByName('Atlantis')
  const lights = city.getObjectByName('Rising lanterns')
  assert(city.geometry.attributes.uv.array.some((v) => v >= 2))
  assert(city.material.fragmentShader.includes(signalGLSL))
  assert(lights.material.vertexShader.includes(signalGLSL))
  const signal = city.material.uniforms.rescueAge
  assert.equal(lights.material.uniforms.rescueAge, signal)
  function view(t) {
    state.phase = t < 0 ? { kind: 'helm', path: [] } : { kind: 'finale', elapsed: t, initialRetreat: 0 }
    world.position.set(208 + t, 502 + t, -426 - t)
    sky(130 + t, t)
    controls.update(state, 130 + t, 1 / 60, new Set(), deck)
    scene.updateMatrixWorld()
  }
  const visible = (p) => {
    p.project(cam)
    return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1
  }
  const cutBack = cut + rescueDelay
  for (const aspect of [16 / 9, 4 / 3, 1]) {
    cam.aspect = aspect
    cam.updateProjectionMatrix()
    for (let n = 0; n < rescueStart * 10; n++) {
      view(n / 10)
      for (const { x, z } of sites) assert(visible(new T.Vector3(x, 23, z)))
      assert(!lights.visible)
    }
    let prev
    for (let n = 0; n < (cutBack - rescueStart) * 10; n++) {
      const age = n / 10
      view(age + rescueStart)
      assert.equal(cam.near, 1.25)
      assert(lights.visible && Math.abs(signal.value - age) < 1e-10)
      const eye = city.worldToLocal(cam.position.clone())
      assert(eye.length() < 193 && eye.z > 170)
      if (prev) assert(prev.distanceTo(eye) < 1.2)
      prev = eye
      // Keep the crown and both wings of the gate clear of the frame edge.
      for (const coords of [
        [palaceX, 32, palaceZ],
        [-47, -37, 82],
        [47, -37, 92],
        [0, -72, 82],
      ]) {
        assert(visible(city.localToWorld(new T.Vector3(...coords))))
      }
    }
  }
  tuning.motion = 0
  view(rescueStart)
  const still = city.worldToLocal(cam.position.clone())
  view(rescueEnd)
  assert(still.distanceTo(city.worldToLocal(cam.position.clone())) < 1e-5)
  view(cutBack)
  assert(!lights.visible)
  assert.equal(cam.near, 0.055)
  assert.equal(hull.position.z, surge(cut).z)
  view(13 + rescueDelay)
  assert.equal(hull.position.z, surge(13).z)
  assert.equal(u.flood.value.z, surge(13).flare)
  view(-1)
  assert(!lights.visible && signal.value < 0)
  assert.equal(cam.fov, 68)
  console.log(
    'Rescue clock, four lenses, city composition, shared lantern pulse, motion reduction, return to the skiff and reset passed.',
  )
} finally {
  await server.close()
}
