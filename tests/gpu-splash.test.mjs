import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { createGpuSplash } from '../src/rendering/gpu-splash.ts'
import { contact } from '../src/simulation/meteor.ts'

// Command-level tests use real Three targets, textures and materials. No
// pixel transfer, browser or native GL dependency is needed by the CI suite.
function device({ extension = true, complete = true } = {}) {
  const main = new T.WebGLRenderTarget(8, 8)
  const targets = new Set(),
    released = new Set(),
    draws = []
  const gl = {
    FRAMEBUFFER_COMPLETE: 1,
    getExtension(name) {
      assert.equal(name, 'EXT_color_buffer_float')
      return extension
    },
    checkFramebufferStatus() {
      return complete ? 1 : 0
    },
  }
  const renderer = {
    domElement: new EventTarget(),
    autoClear: true,
    target: main,
    face: 2,
    level: 1,
    getContext: () => gl,
    getRenderTarget() {
      return this.target
    },
    getActiveCubeFace() {
      return this.face
    },
    getActiveMipmapLevel() {
      return this.level
    },
    setRenderTarget(t, face = 0, level = 0) {
      this.target = t
      this.face = face
      this.level = level
      if (t !== main && !targets.has(t)) {
        targets.add(t)
        t.addEventListener('dispose', () => released.add(t))
      }
    },
    render({ material }) {
      const { target } = this
      assert.equal(this.autoClear, false)
      assert.notEqual(target, main)
      assert.equal(target.width, 512)
      assert.equal(target.height, 64)
      assert.equal(target.depthBuffer, false)
      assert.equal(material.glslVersion, T.GLSL3)
      for (const t of target.textures) {
        assert.equal(t.type, T.FloatType)
        assert.equal(t.minFilter, T.NearestFilter)
        assert.equal(t.magFilter, T.NearestFilter)
        for (const input of Object.values(material.uniforms))
          assert.notEqual(input.value, t, 'texture feedback')
      }
      const { nowMap, oldMap, constraints, tick, flight } = material.uniforms
      draws.push({
        target,
        now: nowMap.value,
        old: oldMap.value,
        pressure: constraints?.value,
        tick: tick?.value,
        flight: flight?.value,
      })
    },
  }
  function restored() {
    assert.equal(renderer.target, main)
    assert.equal(renderer.face, 2)
    assert.equal(renderer.level, 1)
    assert.equal(renderer.autoClear, true)
  }
  return { renderer, targets, released, draws, restored }
}

test('missing float support or incomplete MRT lets the caller choose CPU spray', () => {
  for (const options of [{ extension: false }, { complete: false }]) {
    const { renderer, targets, released, draws, restored } = device(options)
    assert.equal(createGpuSplash(renderer), undefined)
    restored()
    assert.equal(released.size, targets.size)
    assert.equal(draws.length, 0)
  }
})

test('one warmup feeds pressure into integration, interpolates both outputs and survives context restoration', () => {
  const { renderer, draws, targets, released, restored } = device()
  const sim = createGpuSplash(renderer)
  assert.equal(targets.size, 3)
  restored()
  for (const clock of [-2, contact - 1e-5, contact + 2.5, 17, NaN]) assert.equal(sim.update(clock), undefined)
  assert.equal(draws.length, 0)
  sim.warmup()
  sim.warmup()
  const state = sim.update(contact + 1 / 60)
  assert.equal(draws.length, 3)
  const [launch, pressure, project] = draws
  assert.equal(launch.tick, 0)
  assert.equal(pressure.target.textures.length, 1)
  assert.equal(pressure.now, launch.target.textures[0])
  assert.equal(pressure.old, launch.target.textures[1])
  assert.equal(project.tick, 1)
  assert.equal(project.pressure, pressure.target.texture)
  assert.equal(project.target.textures.length, 2)
  assert.equal(state.position, project.target.textures[0])
  assert.equal(state.previous, project.target.textures[1])
  assert.equal(state.width, 512)
  assert.equal(state.count, 32768)
  assert(Math.abs(state.mix - 0.5) < 1e-6)
  sim.update(contact + 1 / 60)
  assert.equal(draws.length, 3)
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
  sim.update(contact + 1 / 60)
  assert.equal(draws.length, 6)
  restored()
  sim.dispose()
  assert.equal(released.size, 3)
})

test('skips run at most twelve pressure iterations and one free-flight draw, rewinds replay fixed steps', () => {
  const { renderer, draws, restored } = device()
  const sim = createGpuSplash(renderer)
  sim.update(contact + 2.49)
  assert.equal(draws.length, 26)
  for (let k = 1; k <= 12; k++) {
    const prev = draws[2 * k - 2],
      pressure = draws[2 * k - 1],
      update = draws[2 * k]
    assert.equal(pressure.now, prev.target.texture)
    assert.equal(update.pressure, pressure.target.texture)
    assert.equal(update.tick, k)
    assert.equal(update.flight, 0)
  }
  const end = draws.at(-1)
  assert.equal(end.tick, 75)
  assert.equal(end.flight, 63)
  sim.update(contact + 0.05)
  assert.deepEqual(
    draws.slice(-5).map((d) => d.tick),
    [0, undefined, 1, undefined, 2],
  )
  sim.warmup()
  assert.equal(draws.length, 31)
  renderer.render = () => {
    throw Error('draw failed')
  }
  assert.throws(() => sim.update(contact + 0.1), /draw failed/)
  restored()
  sim.dispose()
})
