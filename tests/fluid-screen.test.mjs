import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { fluidTiles } from '../src/rendering/fluid-tiles.ts'
import { createFluidScreen } from '../src/rendering/fluid-screen.ts'

test('projection keeps clipped spheres and merges overlapping screen regions once', () => {
  const { project, particles, occupied } = fluidTiles()
  const camera = new T.PerspectiveCamera(90, 1, 0.1, 100)
  camera.position.set(5, 0, 0)
  camera.lookAt(-1, 0, 0)
  camera.updateMatrixWorld()
  const xyzr = new Float32Array(
    [
      [-5, 0, 10.1, 0.4], // touches one screen edge
      [-5, 0, -10.1, 0.4], // and the opposite edge
      [-5, 0, 0, 0.4],
      [-5, 0, 0, 0.4],
      [-5, 0, 30, 1], // outside
      [12, 0, 0, 1], // behind
      [-150, 0, 0, 1], // beyond far plane
      [5, 0, 0, 1], // eye inside
      [-5, 0, 0, 0], // inactive
    ].flat(),
  )
  assert.ok(project(camera, xyzr, xyzr.length / 4, 640, 640))
  assert.equal(particles.instanceCount, 4)
  const bounds = occupied.getAttribute('bounds')
  function coverage(x, y) {
    let visits = 0
    for (let i = 0; i < occupied.instanceCount; i++) {
      if (bounds.getX(i) <= x && x < bounds.getZ(i) && bounds.getY(i) <= y && y < bounds.getW(i)) visits++
    }
    return visits
  }
  assert.equal(coverage(0.001, 0.5), 1)
  assert.equal(coverage(0.999, 0.5), 1)
  assert.equal(coverage(0.5, 0.5), 1)
  assert.equal(coverage(0.75, 0.5), 0)
  assert.equal(coverage(0.5, 0.9), 0)
  assert.equal(project(camera, xyzr.subarray(16), 5, 640, 640), false)
  assert.equal(occupied.instanceCount, 0)
})

test('fluid passes bound allocation, avoid texture feedback, and restore the main renderer on failure', () => {
  const original = new T.WebGLRenderTarget(8, 8)
  const clear = new T.Color(0x123456)
  const draws = []
  const renderer = {
    target: original,
    autoClear: true,
    color: clear.clone(),
    alpha: 0.25,
    getRenderTarget() {
      return this.target
    },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor(out) {
      return out.copy(this.color)
    },
    getClearAlpha() {
      return this.alpha
    },
    setClearColor(value, alpha) {
      this.color.set(value)
      this.alpha = alpha
    },
    setRenderTarget(target) {
      this.target = target
    },
    clear() {},
    render(mesh) {
      const { target } = this
      assert.ok(target.width * target.height <= 400000)
      assert.equal(target.samples, 0)
      assert.equal(target.texture.type, T.HalfFloatType)
      assert.notEqual(mesh.material.uniforms.field?.value, target.texture)
      draws.push(target)
    },
  }
  const { prepare, surface, dispose } = createFluidScreen(renderer)
  const cam = new T.PerspectiveCamera(60, 16 / 9, 0.055, 1800)
  const draw = (count) => prepare(cam, new Float32Array([0, 0, -300, 3]), count, 3840, 2160)
  function restored() {
    assert.equal(renderer.autoClear, true)
    assert.equal(renderer.target, original)
    assert.ok(renderer.color.equals(clear))
    assert.equal(renderer.alpha, 0.25)
  }
  draw(1)
  assert.equal(draws.length, 4)
  assert.equal(draws[0], draws[1])
  assert.equal(draws[0], draws[3])
  assert.notEqual(draws[0], draws[2])
  assert.equal(surface.material.uniforms.field.value, draws[3].texture)
  assert.equal(surface.visible, true)
  assert.equal(surface.material.depthWrite, false)
  assert.equal(surface.material.depthTest, true)
  restored()
  draw(0)
  assert.equal(draws.length, 4)
  assert.equal(surface.visible, false)
  renderer.render = () => {
    throw Error('draw failed')
  }
  assert.throws(() => draw(1), /draw failed/)
  assert.equal(surface.visible, false)
  restored()
  dispose()
  original.dispose()
})
