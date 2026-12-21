// Check the private edit against the game camera and actuators. A slow
// renderer may miss individual frames, but never an input edge or a cut.
import assert from 'node:assert/strict'
import * as T from 'three'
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
  const { director, duration, departure } = await server.ssrLoadModule('/src/cinematics/reel.ts')
  assert.equal(duration, 99)
  assert.equal(duration - departure, 5)
  const { start, action, count, docked, stairs } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { voyage } = await server.ssrLoadModule('/src/cinematics/voyage.ts')
  const { consoleSwitch } = await server.ssrLoadModule('/src/entities/models.ts')
  const { sites } = await server.ssrLoadModule('/src/gameplay/route.ts')
  const { passageGyre } = await server.ssrLoadModule('/src/simulation/solar.ts')
  const { captionAt } = await server.ssrLoadModule('/src/cinematics/launch.ts')
  const { finaleClock } = await server.ssrLoadModule('/src/cinematics/rescue.ts')
  const { surge, escapeCut } = await server.ssrLoadModule('/src/cinematics/tide.ts')
  const { stand } = consoleSwitch()
  const world = new T.Mesh(),
    cam = new T.PerspectiveCamera(68, 16 / 9, 0.055, 1800)
  const scene = new T.Scene(),
    hull = new T.Group(),
    deck = new T.Group()
  const keys = new Set()
  const controls = voyage(scene, hull, cam, stand, world.position)
  const s = start(),
    events = []
  const reel = director(
    s,
    controls,
    world,
    cam,
    keys,
    (key) => {
      const prior = count(s)
      action(s, key)
      if (count(s) > prior) {
        controls.impact(s)
        events.push(s.site)
      }
    },
    (cues) => {
      if (cues.includes('fieldOn')) {
        controls.impact(s)
        events.push(s.site)
      }
    },
  )
  function framed(p) {
    const q = p.clone().project(cam)
    return Math.max(Math.abs(q.x), Math.abs(q.y)) < 1 && Math.abs(q.z) < 1
  }
  const origin = new T.Vector3(0, 23, 0)
  let reference
  for (const rate of [4, 24, 60]) {
    events.length = 0
    const track = []
    for (let i = 0; i <= duration * rate; i++) {
      const t = i / rate,
        dt = 1 / rate
      const clock = reel.advance(t)
      const site = sites[s.site]
      world.position.set(122, 302, -245).lerp(origin, 0.062 * Math.min(1, clock / 65) - s.retreat * 0.79)
      deck.position.set(site.x, 0, site.z)
      deck.updateMatrixWorld()
      controls.update(s, clock, dt, keys, deck)
      reel.pose(t)
      assert(cam.matrixWorld.elements.every(Number.isFinite))
      if (Number.isInteger(t))
        track.push([s.site, s.x, s.z, s.atSea, s.walk, s.speed, s.ending, s.heat, s.fields.join()])
      if (t < 8) assert(framed(world.position), 'suspended ocean out of shot')
      if (t === 9) assert.match(captionAt(s.intro), /Whatever/)
      if (t === 17.75) assert(Math.abs(s.intro - 21.4) < 0.01)
      if (t === 25) assert(s.boost && s.speed > 24)
      if (t === 28) assert(framed(new T.Vector3(-1.9, 0, 15)), 'quench out of shot')
      if (t === 33) assert(docked(s))
      if (t === 35) assert(s.ashore && s.tethered && s.coolant > 0)
      if (t === 38) assert(s.walk > 10 && s.walk < stairs.steps)
      if (t === 44 || t === 73) {
        assert(s.prime > 0.7 && s.tethered)
        assert(
          framed(
            stand.position
              .clone()
              .add(deck.position)
              .add(new T.Vector3(0, 1.1, 0)),
          ),
        )
      }
      if (t >= 48 && t < 49)
        assert(framed(hull.position) && framed(new T.Vector3(passageGyre.x, 0, passageGyre.z)))
      if (t === 50) assert.equal(s.starter.kind, 'alignment')
      if (t === 44.75) assert.equal(s.starter.kind, 'ratcheting')
      if (t === 55) assert.equal(s.starter.kind, 'valve')
      if (t === 73) assert.equal(s.starter.kind, 'synchronizing')
      if (t >= 50.5 && t < 52)
        assert(framed(new T.Vector3(-437, 301, -714)) && framed(new T.Vector3(-466, 548, -697)))
      if (t === 54) assert(framed(new T.Vector3(24.4, 0, -58.2)))
      if (t >= 56 && t < 68) assert(count(s) === 3 && !s.ashore && Math.abs(t - 56 - s.strikeTime) < 0.02)
      if (t === 70) assert(s.brace > 0.5 && s.ashore)
      if (t === 74) assert(count(s) === 4 && s.ashore)
      if (t === 47 || t === 75) assert(controls.trackingField(s))
      if (t === 86) assert.equal(reel.title(t), 'You saved Nautilus from a solar disaster.')
      if (t === 76) assert(s.ending === 0 && !s.ashore)
      if (t === 84) assert(s.retreat === 1 && finaleClock(s.ending) === 6)
      if (t === 92) assert(surge(finaleClock(s.ending)).wave > 0.9)
      if (t >= departure) {
        assert.equal(reel.title(t), 'Nautilus')
        assert(finaleClock(s.ending) >= escapeCut - 1e-6)
        assert.equal(s.phase.kind, t < duration ? 'finale' : 'finished')
      }
    }
    assert.deepEqual(events, [0, 1, 2, 3])
    if (reference) assert.deepEqual(track, reference)
    else reference = track
  }
  console.log(
    '99-second edit passed at 4, 24 and 60 updates/s. Identical controls, crossings, field starts, finale and title on replay.',
  )
} finally {
  await server.close()
}
