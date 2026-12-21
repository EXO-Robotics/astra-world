import { landing } from '../src/core/state.ts'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createModuleServer } from './modules.mjs'

// Real spring transforms, without a canvas or GPU. Keep the four
// moorings distinguishable even at the same underlying swell.
const server = await createModuleServer()
try {
  const { start, step, stairs, tuning, action } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { stationNames } = await server.ssrLoadModule('/src/gameplay/deck-challenge.ts')
  const { floatDeck, deckEvent } = await server.ssrLoadModule('/src/simulation/buoyancy.ts')
  const { passageJet } = await server.ssrLoadModule('/src/gameplay/route.ts')
  const dt = 1 / 60,
    rough = 0.75,
    n = 60 * 45
  function sample(site, active = false) {
    const deck = new T.Group(),
      s = Object.assign(start(), { site, rough })
    s.fields[site] = active
    let pitch = 0,
      roll = 0,
      y = 0,
      peak = 0,
      hits = 0,
      previous = 0,
      warned = false
    for (let i = 0; i < n; i++) {
      s.atSea = i * dt
      s.seaTime = s.atSea * (1 + 0.64 * rough)
      s.ages[site] = active ? 10 + s.atSea : 0
      floatDeck(deck, s, site)
      const { x: p, z: r } = deck.rotation
      pitch += p * p
      roll += r * r
      y += deck.position.y ** 2
      const travel = stairs.outer * Math.hypot(p, r) + Math.abs(deck.position.y)
      assert(travel <= 0.86 + 1e-12)
      peak = Math.max(peak, travel)
      const { impulse, warning } = deckEvent(s)
      assert(impulse >= 0 && impulse <= 1)
      warned ||= warning
      if (site === 2) {
        const jet = passageJet(s.atSea, rough)
        assert.equal(warning, jet.warning)
        assert.equal(impulse, jet.power / (1 + 0.38 * rough))
      }
      if (impulse > 0.5 && previous <= 0.5) {
        if (hits > 0) assert(warned)
        warned = false
        hits++
      }
      previous = impulse
    }
    const rms = (v) => Math.sqrt(v / n)
    const tilt = T.MathUtils.radToDeg(rms(pitch + roll))
    console.log(
      stationNames[site],
      active ? 'online' : 'idle',
      'RMS',
      tilt.toFixed(2),
      'deg · max travel',
      peak.toFixed(3),
      'm · pulses',
      hits,
    )
    return { pitch: rms(pitch), roll: rms(roll), heave: rms(y), tilt, hits }
  }
  const [haven, gyre, flare, rift] = stationNames.map((_, i) => sample(i))
  const restored = sample(3, true)
  assert(gyre.roll > 1.6 * gyre.pitch)
  assert(flare.pitch > 1.5 * flare.roll && flare.heave > haven.heave)
  assert(haven.tilt < Math.min(gyre.tilt, flare.tilt, rift.tilt) * 0.75)
  assert(rift.tilt > restored.tilt * 1.2)
  assert(flare.hits >= 6 && rift.hits === 7 && !restored.hits && !gyre.hits && !haven.hits)

  function climb(time, tread = 48) {
    const s = start()
    action(s, 'skip')
    Object.assign(s, {
      site: 3,
      atSea: time,
      phase: {
        ...landing(),
        tethered: true,
        walk: tread,

        footYaw: -tread * stairs.angle + Math.PI / 2,
        footPitch: -0.33,
      },
    })
    return s
  }
  const forward = new Set(['forward']),
    stop = new Set()
  for (const t of [2.25, 8.65]) {
    const pilot = climb(t),
      planted = climb(t),
      careful = climb(t)
    const { footYaw, footPitch } = pilot.phase
    for (let i = 0; i < 16; i++) {
      step(pilot, forward, dt)
      step(planted, stop, dt)
      step(careful, stop, dt, { drive: 0.4, steer: 0 })
      assert(pilot.radius >= stairs.min && pilot.radius <= stairs.max)
      assert.equal(pilot.phase.footYaw, footYaw)
      assert.equal(pilot.phase.footPitch, footPitch)
      assert.equal(pilot.heat, 0)
    }
    assert(deckEvent(pilot).brace > 0.85 && pilot.walk > 48.5 && pilot.walk < 50)
    assert(!planted.brace && !careful.brace && planted.walk === 48 && planted.radius === stairs.radius)
    const { walk, radius } = pilot
    for (let i = 0; i < 60; i++) step(pilot, stop, dt)
    assert(pilot.brace < 0.001 && pilot.walk === walk && pilot.radius === radius)
  }
  for (const tread of [0, stairs.steps, stairs.end]) {
    const landing = climb(2.46, tread)
    step(landing, forward, dt)
    assert.equal(landing.brace, 0)
  }
  // During the drop, even the weakest stick deflection and backwards
  // movement still go in the direction requested, in world space.
  const position = (s) =>
    new T.Vector2(Math.sin(-s.walk * stairs.angle), Math.cos(-s.walk * stairs.angle)).multiplyScalar(s.radius)
  for (const t of [2.47, 8.87])
    for (let j = 0; j < 16; j++)
      for (const drive of [-1, -0.6, 0.06, 0.6, 1]) {
        const p = climb(t)
        const yaw = (p.phase.footYaw = (j * Math.PI) / 8),
          before = position(p)
        step(p, stop, dt, { drive, steer: 0 })
        const after = position(p).sub(before)
        assert(after.dot(new T.Vector2(-Math.sin(yaw), -Math.cos(yaw))) * drive > 0)
      }
  tuning.waves = 1.5
  tuning.motion = 1.25
  sample(3)
  tuning.motion = 0
  const quiet = climb(2.46)
  step(quiet, forward, dt)
  assert.deepEqual(deckEvent(quiet), { warning: false, impulse: 0, brace: 0 })
  assert.equal(quiet.radius, stairs.radius)
  assert.equal(quiet.walk, 48 + dt * stairs.rate)
  assert.equal(sample(3).tilt, 0)
  console.log('Warning clocks, ballast recovery, planted feet, stick directions and zero motion passed.')
} finally {
  await server.close()
}
