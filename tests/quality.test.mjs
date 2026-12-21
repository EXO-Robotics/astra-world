import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { start, tuning } from '../src/core/simulation.ts'
import { chooseSamples } from '../src/rendering/scene-target.ts'
import { localWake } from '../src/rendering/wake.ts'
import { u } from '../src/rendering/uniforms.ts'
import { appendRain } from '../src/rendering/liquid-layer.ts'
import { landfall, impactSites } from '../src/simulation/meteor.ts'
import { restorePreferences } from '../src/ui/preferences.ts'

test('Scene AA respects supported sample counts, pixel budget and the user switch', () => {
  assert.equal(chooseSamples([8, 4, 2], 1280 * 720, true), 4)
  assert.equal(chooseSamples([4, 2], 1920 * 1080, true), 2)
  assert.equal(chooseSamples([4], 1920 * 1080, true), 0)
  assert.equal(chooseSamples([], 640 * 480, true), 0)
  assert.equal(chooseSamples([4], 640 * 480, false), 0)
  assert.equal(chooseSamples([4, 2], 0, true), 0)
})

test('Saved graphics toggles accept only zero or one', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const prefs = { ...tuning }
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => JSON.stringify({ dispersion: 0, msaa: 1, liquid: 0.5, heat: 8 }) },
    })
    restorePreferences(prefs)
    assert.deepEqual(prefs, { ...tuning, dispersion: 0, msaa: 1 })
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved)
    else delete globalThis.localStorage
  }
})

test('Elongated storm beads preserve direction, do not overwrite the splash, and fit whole or skip', () => {
  const g = new T.BufferGeometry()
  g.setAttribute('droplet', new T.InstancedBufferAttribute(new Float32Array([4, 1, 8, 0]), 2))
  const spray = new T.InstancedMesh(g, new T.MeshBasicMaterial(), 2)
  const matrix = new T.Matrix4()
    .makeRotationZ(Math.PI / 2)
    .scale(new T.Vector3(1, 3, 1))
    .setPosition(7, 2, 3)
  spray.setMatrixAt(0, matrix)
  spray.setMatrixAt(1, matrix)
  const packed = new Float32Array(40).fill(-1)
  assert.equal(appendRain(packed, 1, spray, 1), 6)
  assert.deepEqual([...packed.slice(0, 4)], [-1, -1, -1, -1])
  assert.deepEqual([...packed.slice(12, 16)], [7, 2, 3, 1])
  assert.equal(packed[4], 9)
  assert.equal(packed[20], 5)
  assert.equal(appendRain(new Float32Array(16), 0, spray, 1), 0)
  assert.equal(appendRain(packed, 0, spray, 0), 0)
})

test('World emitters excite the wake at rest, changing quality replaces the grid and launch clears it', () => {
  const dt = 1 / 30
  const wake = localWake()
  const state = Object.assign(start(), { phase: { kind: 'helm', path: [] } })
  const run = (x, z, extra = {}) => {
    wake.reset()
    const boat = Object.assign(start(), state, { x, z }, extra)
    const field = wake.drive(boat, dt, 0)
    assert.equal(field.active, true)
    assert(field.height.some((x) => Math.abs(x) > 1e-6))
    assert.equal(u.wakeMap.value.image.data, field.pixels)
  }
  try {
    assert(!wake.drive(state, dt, 0).active)
    u.predators.value[0].set(0, 76, 0.5, 0)
    run(0, 76)
    u.predators.value[0].z = 0
    u.sharkImpact.value.set(1, 75, 0.01, 0.4)
    run(0, 76)
    u.sharkImpact.value.w = 0
    run(0, 6, { ages: [0.01, 0, 0, 0] })
    run(24, -58, { atSea: 1.2 })
    const { x, z } = impactSites[0]
    run(x, z, { meteor: { kind: 'active', site: 0, elapsed: landfall + 0.01 } })
    run(x + 52, z, { meteor: { kind: 'active', site: 0, elapsed: landfall + 2 } })
    assert.equal(wake.field.cells, 64)
    tuning.dispersion = 0
    assert.equal(wake.drive(state, dt, 0).cells, 112)
    assert.equal(u.wakeMap.value.image.width, 112)
    wake.boil(0, 76, 1)
    assert(wake.drive(state, dt, 0).active)
    wake.drive(start(), dt, 0)
    assert.equal(u.wakeFrame.value.w, 0)
    assert(!wake.field.active)
  } finally {
    tuning.dispersion = 1
  }
})
