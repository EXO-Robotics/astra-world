import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
const server = await createModuleServer()
try {
  const { lavaLife } = await server.ssrLoadModule('/src/world/lava-life.ts')
  const { start, action, tuning } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { u } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
  const dt = 1 / 60
  function launch() {
    const pilot = start(),
      scene = new T.Scene(),
      update = lavaLife(scene)
    assert.deepEqual(action(pilot, 'skip'), ['launched'])
    const fish = scene.children.filter((o) => o.name.startsWith('Cinder shark'))
    function advance(current = 1) {
      tuning.current = current
      pilot.atSea += dt
      pilot.seaTime += dt
      update(pilot, dt, 720, () => {})
      return fish.map((o, i) => [
        ...o.position.toArray(),
        ...o.rotation.toArray(),
        ...u.predators.value[i].toArray(),
      ])
    }
    return { pilot, fish, advance }
  }
  // Matching position histories yield identical meshes and wakes, even
  // when one pilot spins the helm. Turning only pans the splash sound.
  const idle = launch(),
    turn = launch(),
    calm = launch(),
    moving = launch()
  const { gyres } = await server.ssrLoadModule('/src/simulation/solar.ts')
  const g = gyres[0]
  let separation = 0,
    bank = 0,
    angle = 0,
    inside = false,
    escaped = false
  let last
  for (let n = 1; n <= 1200; n++) {
    turn.pilot.yaw = n * dt * 1.2
    const reference = idle.advance()
    assert.deepEqual(turn.advance(), reference)
    calm.advance(0)
    if (n > 120) moving.pilot.x += dt * 13
    moving.advance()
    if (n === 130) {
      for (const [i, f] of moving.fish.entries()) {
        assert.equal(f.position.x, idle.fish[i].position.x, 'skiff dragged a swimming shark')
      }
    }
    if (n > 120 && n < 230) {
      const f = moving.fish[0],
        p = idle.fish[0]
      assert.equal(f.position.x, p.position.x, 'skiff dragged a breaching shark')
      assert.equal(f.position.z, p.position.z)
    }
    const f = idle.fish[2],
      p = f.position
    const x = p.x - g.x,
      z = p.z - g.z,
      r = Math.hypot(x, z)
    if (r < g.r * 0.8) {
      inside = true
      if (last) angle += Math.atan2(last.x * z - last.z * x, last.x * x + last.z * z) * g.spin
      last = { x, z }
      bank = Math.max(bank, Math.abs(f.rotation.x))
      separation = Math.max(separation, p.distanceTo(calm.fish[2].position))
    } else {
      if (inside && r > g.r + 1) escaped = true
      last = undefined
    }
  }
  assert(
    angle > Math.PI * 1.5 && bank > 0.6 && separation > 6 && escaped,
    JSON.stringify({ angle, bank, separation, escaped }),
  )
  assert.deepEqual(action(turn.pilot, 'restart'), ['restarted'])
  assert.deepEqual(action(turn.pilot, 'skip'), ['launched'])
  assert.deepEqual(turn.advance(), launch().advance(), 'restart retained shark motion')
  console.log('World-space shark patrols, independent jumps, vortex capture, escape and restart passed.')
} finally {
  await server.close()
}
