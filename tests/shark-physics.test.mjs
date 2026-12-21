import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
const server = await createModuleServer()
try {
  const { lavaLife, takeoff, flight, patrol } = await server.ssrLoadModule('/src/world/lava-life.ts')
  const { start, action } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { u } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
  const { elevation } = await server.ssrLoadModule('/src/simulation/sea.ts')
  const { bowlAt } = await server.ssrLoadModule('/src/simulation/solar.ts')
  const apex = takeoff + flight / 2
  const dt = 0.01
  for (let t = apex - 0.77; t < apex + 0.77; t += dt) {
    const a = patrol(t - dt),
      b = patrol(t),
      c = patrol(t + dt)
    for (const key of ['x', 'z', 'lift']) {
      const acceleration = (a[key] - 2 * b[key] + c[key]) / (dt * dt)
      assert(Math.abs(acceleration + (key === 'lift' ? 9.81 : 0)) < 1e-8)
    }
    assert(Math.abs(b.pitch - Math.atan2(c.lift - a.lift, c.x - a.x)) < 1e-8)
  }
  function crossing(hz, pixels, offset) {
    const s = start(),
      scene = new T.Scene(),
      advance = lavaLife(scene)
    action(s, 'Space')
    const fish = scene.getObjectByName('Cinder shark 1')
    const spray = scene.children.find((o) => o.isPoints)
    const contacts = []
    for (let n = 1; n <= 6 * hz; n++) {
      s.atSea = n / hz
      s.seaTime = s.atSea + offset
      advance(s, 1 / hz, pixels, (_, entry) => {
        const { origin, velocity } = spray.material.uniforms
        const { x, y, z } = origin.value
        const event = u.sharkImpact.value
        assert.equal(event.x, x)
        assert.equal(event.y, z)
        assert(event.w > 0 && velocity.value.x > 0 && velocity.value.y > 0)
        contacts.push({ entry, x, y, z })
      })
      if (contacts.length && !contacts.at(-1).time) {
        const event = contacts.at(-1)
        event.time = s.atSea - u.sharkImpact.value.z
        const clock = event.time + offset
        const water = elevation(event.x, event.z, clock, 0) + bowlAt(event.x, event.z, 0, clock)
        assert(Math.abs(water - event.y) < 0.005)
      }
      if (Math.abs(s.atSea - apex) < 1e-6) {
        assert(fish.position.y > 3)
        assert.equal(u.predators.value[0].z, 0)
      }
    }
    assert.deepEqual(
      contacts.map((c) => c.entry),
      [false, true],
    )
    assert.equal(u.sharkImpact.value.w, 0)
    assert(!spray.visible)
    return contacts
  }
  const base = crossing(60, 720, 0),
    low = crossing(30, 400, 0)
  assert.deepEqual(base, crossing(60, 1440, 0))
  const phase = crossing(60, 720, 3.6)
  for (const [i, c] of base.entries()) assert(Math.abs(c.time - low[i].time) < 0.001)
  assert(Math.abs(base[0].time - phase[0].time) > 0.01)
  console.log('Ballistic arc, wave crossings, pressure decay, frame rate and viewport independence passed.')
} finally {
  await server.close()
}
