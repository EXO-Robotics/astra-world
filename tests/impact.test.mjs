import { landing } from '../src/core/state.ts'
// Test the animation on top of player movement, separately from live WebGL.
import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
const server = await createModuleServer()
try {
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
        fillText() {},
      }),
    }),
  }
  const { start, stairs, action, tuning, transition } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { voyage } = await server.ssrLoadModule('/src/cinematics/voyage.ts')
  const { tidalSky } = await server.ssrLoadModule('/src/cinematics/tidal-sky.ts')
  const { earthCenter, orbit } = await server.ssrLoadModule('/src/world/lunar.ts')
  const camera = new T.PerspectiveCamera(68, 1.6, 0.055, 1800)
  const scene = new T.Scene(),
    deck = new T.Group(),
    hull = new T.Group()
  const world = new T.Vector3(122, 302, -245)
  const { sites } = await server.ssrLoadModule('/src/gameplay/route.ts')
  const { fieldAxis } = await server.ssrLoadModule('/src/gameplay/field-axis.ts')
  const { releaseAt } = await server.ssrLoadModule('/src/cinematics/field-shot.ts')
  const controls = voyage(scene, hull, camera, new T.Group(), world)
  const state = start()
  action(state, 'skip')
  state.phase = { ...landing(), walk: stairs.end, footYaw: 1.405, footPitch: -0.16 }
  state.fields[0] = true
  function view(t, keys = [], steer = 0, drive = 0) {
    state.ages[state.site] = t
    controls.update(state, t, 1 / 60, new Set(keys), deck, steer, drive)
    return camera.position.clone()
  }
  const atRest = view(0),
    aim = camera.quaternion.clone()
  let initial
  for (let i = 0; i < 4; i++) {
    state.fields[i] = true
    controls.impact(state)
    const setback = atRest.distanceTo(view(0.18))
    if (!i) initial = setback
    assert(Math.abs(setback / initial - (1 + 0.25 * i)) < 1e-6)
    view(0.86)
    assert(camera.getWorldDirection(new T.Vector3()).y > 0)
    assert.equal(state.phase.footYaw, 1.405)
    assert.equal(state.phase.footPitch, -0.16)
    assert.equal(state.walk, stairs.end)
    assert.equal(view(releaseAt).distanceTo(atRest), 0)
    assert(camera.quaternion.angleTo(aim) < 1e-6)
  }
  const axis = fieldAxis()
  for (const [i, site] of sites.entries()) {
    state.site = i
    deck.position.set(site.x, 0, site.z)
    for (const rate of [4, 24, 60]) {
      state.phase = { ...landing(), walk: stairs.end, footYaw: -10.41, footPitch: -0.16 }
      deck.rotation.set(0, 0, 0)
      deck.updateMatrixWorld()
      view(0)
      const entry = camera.quaternion.clone()
      const previous = entry.clone()
      controls.impact(state)
      for (let frame = 0; frame / rate < releaseAt; frame++) {
        const t = frame / rate
        deck.rotation.set(0.05 * Math.sin(t * 2), 0, 0.08 * Math.sin(t * 3))
        deck.updateMatrixWorld()
        view(t, ['reverse', 'lookRight'], 0.8, -0.7)
        controls.drag(250, 140, state)
        controls.recenter(state)
        controls.changeView(state, world)
        assert(controls.trackingField(state))
        assert.equal(state.phase.footYaw, -10.41)
        assert.equal(state.phase.footPitch, -0.16)
        assert.equal(state.walk, stairs.end)
        assert(camera.quaternion.angleTo(previous) < 9 / rate, 'sudden camera cut at ' + i + ' / ' + t)
        previous.copy(camera.quaternion)
        if (t >= 1 && t <= 3) {
          const lens = new T.Vector3(0, 23, 0).applyMatrix4(deck.matrixWorld)
          const normal = axis.aim(i, t, world, lens, new T.Vector3())
          for (const radius of [226, 250]) {
            const p = world.clone().addScaledVector(normal, radius).project(camera)
            assert(
              Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.6 && Math.abs(p.z) < 1,
              'lost the pressure front at ' + i + ' / ' + t,
            )
          }
        }
      }
      deck.rotation.set(0, 0, 0)
      deck.updateMatrixWorld()
      view(releaseAt)
      assert(!controls.trackingField(state))
      assert(camera.quaternion.angleTo(entry) < 1e-6)
      assert(Math.abs(camera.fov - 68) < 0.01)
      controls.drag(23, 22, state)
      view(4)
      assert(camera.quaternion.angleTo(entry) > 0.08)
    }
  }
  state.site = 0
  deck.position.set(0, 0, 0)
  deck.updateMatrixWorld()
  // Even a pilot who skipped the coolant hookup gets the full shot.
  state.heat = 99.99
  state.ages[0] = 0
  controls.impact(state)
  const held = new Set(['reverse', 'operate', 'lookRight'])
  const pilot = state.phase
  for (let frame = 0; frame < 222; frame++) {
    transition(state, { kind: 'tick', dt: 1 / 60, held, watchingField: controls.trackingField(state) })
  }
  assert.equal(state.phase, pilot)
  assert.equal(state.walk, stairs.end)
  assert.equal(state.heat, 99.99)
  assert(state.ages[0] > 3.69)
  transition(state, { kind: 'tick', dt: 1 / 60, held: new Set() })
  assert.equal(state.phase.kind, 'helm')
  state.phase = pilot
  tuning.motion = 0
  controls.impact(state)
  assert.equal(view(0.2).distanceTo(atRest), 0)
  assert.equal(controls.trackingField(state), false)
  assert.equal(camera.fov, 68)
  console.log(
    'All four recoil levels and contact patches, protected look, exact return and zero motion passed.',
  )
  const planets = ['Earth', 'Moon', 'Mercury', 'Venus', 'Mars', 'Saturn', 'Uranus', 'Neptune', 'Jupiter'].map(
    (name, i) => {
      const planet = new T.Group()
      planet.name = name
      planet.position.set(i, 200, -180)
      if (name === 'Earth') planet.position.copy(earthCenter)
      planet.scale.setScalar(19 + i)
      scene.add(planet)
      return planet
    },
  )
  const pull = tidalSky(scene)
  const position = (p) => new T.Vector3().setFromMatrixPosition(p.matrix)

  const track = (t) => {
    state.phase = t < 0 ? { kind: 'helm', path: [] } : { kind: 'finale', elapsed: t, initialRetreat: 0 }
    view(t)
    orbit(planets[1], t)
    pull(t, camera)
    scene.updateMatrixWorld()
    for (const p of planets) assert(p.matrix.elements.every(Number.isFinite))
  }
  for (let pass = 0; pass < 2; pass++) {
    track(10)
    const first = planets.map(position)
    track(19)
    for (const [i, p] of planets.entries()) {
      assert(first[i].distanceTo(position(p)) > 1)
      assert(p.visible)
      assert(p.matrix.determinant() > 0)
    }
    track(22)
    assert(!planets[1].visible && planets[0].visible)
    track(29)
    assert(planets.every((p) => !p.visible))
    track(-1)
    for (const p of planets) {
      assert(p.visible && p.matrixAutoUpdate)
      assert.equal(position(p).distanceTo(p.position), 0)
    }
  }
  console.log('Planet and Moon movement, staggered infall, reset and replay passed.')
} finally {
  await server.close()
}
