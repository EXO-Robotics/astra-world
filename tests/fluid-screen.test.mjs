import { releaseOnLoss } from '../src/rendering/targets.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { fluidTiles } from '../src/rendering/fluid-tiles.ts'
import { createFluidScreen } from '../src/rendering/fluid-screen.ts'
import { liquidLayer } from '../src/rendering/liquid-layer.ts'
import { tuning } from '../src/core/config.ts'
import { contact, strikeAxis } from '../src/simulation/meteor.ts'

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

function recordingRenderer() {
  const original = new T.WebGLRenderTarget(8, 8)
  const clear = new T.Color(0x123456)
  const draws = [],
    passes = []
  const renderer = {
    domElement: Object.assign(new EventTarget(), { width: 640, height: 640 }),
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
    compileAsync(group) {
      assert.notEqual(this.target, original)
      return Promise.resolve(group)
    },
    render(mesh) {
      const { target } = this
      assert.ok(target.width * target.height <= 400000)
      assert.equal(target.samples, 0)
      assert.equal(target.texture.type, T.HalfFloatType)
      assert.notEqual(mesh.material.uniforms.field?.value, target.texture)
      draws.push(target)
      passes.push({ material: mesh.material, count: mesh.geometry.instanceCount })
    },
  }
  function restored() {
    assert.equal(renderer.autoClear, true)
    assert.equal(renderer.target, original)
    assert.ok(renderer.color.equals(clear))
    assert.equal(renderer.alpha, 0.25)
  }
  return { renderer, draws, passes, original, restored }
}

test('fluid passes bound allocation, avoid texture feedback, and restore the main renderer on failure', () => {
  const { renderer, draws, original, restored } = recordingRenderer()
  const { prepare, surface, dispose } = createFluidScreen(renderer)
  const cam = new T.PerspectiveCamera(60, 16 / 9, 0.055, 1800)
  const draw = (count) => prepare(cam, new Float32Array([0, 0, -300, 3]), count, 3840, 2160)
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

test('GPU burst and rain share both depth and thickness before the two filter draws', async () => {
  const { renderer, draws, passes, restored } = recordingRenderer()
  const screen = createFluidScreen(renderer)
  const cam = new T.PerspectiveCamera(60, 1, 0.055, 1800)
  const pending = screen.warm(cam, true)
  restored()
  const compiled = (await pending).children.flatMap((o) => o.material)
  const frame = {
    previous: new T.Texture(),
    position: new T.Texture(),
    width: 512,
    count: 32768,
    mix: 0.37,
  }
  const center = new T.Vector3(0, 0, -500)
  const bounds = new T.Sphere(new T.Vector3(0, 0, -250), 70)
  const render = (n) =>
    screen.prepare(cam, new Float32Array([0, 0, -300, 1]), n, 640, 640, { frame, center, bounds })
  render(1)
  assert.equal(draws.length, 6)
  assert.ok(draws.slice(0, 4).every((target) => target === draws[0]))
  assert.notEqual(draws[4], draws[0])
  assert.equal(draws[5], draws[0])
  assert.deepEqual(
    passes.slice(0, 4).map((p) => p.material.depthWrite),
    [true, true, false, false],
  )
  assert.ok(passes.every((p) => compiled.includes(p.material)))
  for (const { material, count } of passes.slice(1, 3)) {
    const u = material.uniforms
    assert.equal(count, frame.count)
    assert.equal(u.droplets.value, frame.position)
    assert.equal(u.prior.value, frame.previous)
    assert.equal(u.phase.value, frame.mix)
    assert.equal(u.stride.value, frame.width)
    assert.ok(u.origin.value.equals(center))
  }
  render(0)
  assert.equal(draws.length, 10)
  assert.ok(screen.surface.visible)
  bounds.center.z = 250
  render(0)
  assert.equal(draws.length, 10)
  assert.equal(screen.surface.visible, false)
  restored()
  screen.dispose()
})

test('a failed GPU capability probe retains CPU impacts and mesh fallback', async () => {
  const { renderer, passes } = recordingRenderer()
  let probes = 0
  renderer.getContext = () => ({
    getExtension() {
      probes++
      return null
    },
  })
  const group = new T.Group()
  const spray = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 0)
  const layer = liquidLayer(renderer, group, spray, true, () => {})
  const cam = new T.PerspectiveCamera(60, 1, 0.055, 1800)
  const center = new T.Vector3(...strikeAxis).normalize().multiplyScalar(-250)
  center.z -= 400
  const { gpu, liquid } = tuning
  try {
    tuning.gpu = tuning.liquid = 1
    await layer.warm(cam)
    layer.prepare(cam, center, contact + 0.2, 1)
    assert.equal(probes, 1)
    assert.equal(passes.length, 4)
    assert.ok(passes[0].count > 0 && passes[0].count <= 768)
    assert.equal(spray.visible, false)
    tuning.liquid = 0
    layer.prepare(cam, center, contact + 0.3, 1)
    assert.equal(passes.length, 4)
    assert.equal(spray.visible, true)
  } finally {
    Object.assign(tuning, { gpu, liquid })
    layer.dispose()
  }
  assert.equal(group.children.length, 0)
})

test('Lost contexts retire the old target bindings exactly once and disposed solvers unregister', () => {
  const domElement = new EventTarget()
  let calls = 0
  const target = new T.WebGLRenderTarget(8, 8)
  const listen = () =>
    target.addEventListener('dispose', function retired() {
      calls++
      target.removeEventListener('dispose', retired)
    })
  const off = releaseOnLoss({ domElement }, target)
  listen()
  domElement.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(calls, 1)
  listen()
  target.setSize(32, 32)
  assert.equal(calls, 2)
  off()
  listen()
  domElement.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(calls, 2)
  target.dispose()
  assert.equal(calls, 3)
})
