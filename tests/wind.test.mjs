import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
const server = await createModuleServer()
try {
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  }
  const { start, action } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { ignition } = await server.ssrLoadModule('/src/rendering/effects.ts')
  const { ocean, gravityWindGLSL, u } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
  const { floatDeck, contactTime } = await server.ssrLoadModule('/src/simulation/buoyancy.ts')
  const state = start(),
    center = new T.Vector3(122, 302, -245),
    eye = new T.Vector3(0, 20, 8)
  assert.deepEqual(action(state, 'skip'), ['launched'])
  assert(ocean.vertexShader.includes(gravityWindGLSL))
  const sites = state.fields.map((_, id) => {
    const scene = new T.Scene(),
      deck = new T.Group()
    const wind = ignition(scene, id)
    const strands = scene.children.find((o) => o.material.uniforms?.target)
    assert(strands.material.vertexShader.includes(gravityWindGLSL))
    for (const name of ['tides', 'push', 'strain', 'pressure', 'force'])
      assert.equal(strands.material.uniforms[name], u[name])
    return { wind, deck, strands }
  })
  const ages = [0, 0.2, contactTime - 0.001, contactTime, contactTime + 0.11, 1.1, 1.22, 1.94, 3.4, 7, 30]
  for (let i = 0; i < 4; i++) {
    state.fields[i] = true
    for (const age of ages) {
      state.ages[i] = age
      state.seaTime = i * 40 + age
      for (const [j, { wind, deck, strands }] of sites.entries()) {
        floatDeck(deck, state, j)
        wind(state, center, eye, deck)
        const strength = u.force.value.getComponent(j)
        if (!state.fields[j] || state.ages[j] <= contactTime) assert.equal(strength, 0)
        if (state.ages[j] >= contactTime + 0.22) assert.equal(strength, 1)
        if (state.ages[j] === contactTime + 0.11) assert(Math.abs(strength - 0.5) < 1e-6)
        if (!state.fields[j]) continue
        const normal = u.pressure.value[j]
        assert(Math.abs(normal.length() - 1) < 1e-8)
        const { origin, target } = strands.material.uniforms
        assert(normal.dot(center.clone().sub(origin.value).normalize()) < -0.9)
        for (const point of target.value)
          assert(point.dot(normal) > 0.999 && Math.abs(point.length() - 1) < 1e-8)
        assert.equal(u.push.value.getComponent(j), Math.max(0, state.ages[j] - contactTime))
      }
    }
  }
  state.fields.fill(false)
  for (const { wind, deck, strands } of sites) {
    wind(state, center, eye, deck)
    assert(!strands.visible)
  }
  assert.deepEqual(u.force.value.toArray(), [0, 0, 0, 0])
  console.log(
    'Four projectors, shared displacement shader, surface contact timing, three targets per projector and reset passed.',
  )
} finally {
  await server.close()
}
