import assert from 'node:assert/strict'
import * as T from 'three'
import { createModuleServer } from './modules.mjs'

const server = await createModuleServer()
try {
  // Planet texture generation is unrelated to the geometry samples.
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        save() {},
        restore() {},
        translate() {},
        scale() {},
        beginPath() {},
        lineTo() {},
        closePath() {},
        fill() {},
        fillRect() {},
        setTransform() {},
        createRadialGradient: () => ({ addColorStop() {} }),
      }),
    }),
  }
  const { cosmos } = await server.ssrLoadModule('/src/world/cosmos.ts')
  const { ocean } = await server.ssrLoadModule('/src/rendering/surfaces.ts')
  const world = new T.Mesh(new T.SphereGeometry(250), ocean)
  const update = cosmos(new T.Scene(), world)
  const octopus = world.getObjectByName('Copper reef octopus')
  const tuna = world.getObjectByName('Yellowfin tuna')
  const cuda = world.getObjectByName('Great barracuda')
  assert.equal(octopus.parent, tuna.parent)
  assert.equal(tuna.parent, cuda.parent)
  assert(tuna.parent.userData.omitInMirror)
  assert.equal(tuna.count, 8)
  assert.equal(cuda.count, 2)
  const parts = octopus.geometry.attributes.part
  assert.deepEqual([...new Set(parts.array)], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])

  // Conservative occupancy of the city and coral triangles in ocean-local
  // coordinates. The static city mesh shares the orientation of oceanFrame.
  const blocks = new Uint8Array(256 * 192 * 128)
  const grid = (x, y, z) =>
    Math.floor(x / 2) + 128 + (Math.floor(y / 2) + 96) * 256 + Math.floor(z / 2) * 256 * 192
  const v = new T.Vector3(),
    m = new T.Matrix4(),
    bounds = new T.Box3()
  for (const name of ['Coral gardens', 'Atlantis']) {
    const geo = world.getObjectByName(name).geometry,
      p = geo.attributes.position
    for (let i = 0; i < geo.index.count; i += 3) {
      bounds.makeEmpty()
      for (let k = 0; k < 3; k++) bounds.expandByPoint(v.fromBufferAttribute(p, geo.index.getX(i + k)))
      const a = bounds.min,
        b = bounds.max
      if (b.z <= 0) continue
      for (let z = Math.floor(Math.max(0, a.z) / 2); z <= Math.floor(b.z / 2); z++)
        for (let y = Math.floor(a.y / 2); y <= Math.floor(b.y / 2); y++)
          blocks.fill(1, grid(a.x, 2 * y, 2 * z), grid(b.x, 2 * y, 2 * z) + 1)
    }
  }

  // Include the material's curling arm, mantle and tail displacement in
  // addition to the rigid transforms. Sample three minutes at 4 Hz.
  function deform(mesh, j, t, i) {
    v.fromBufferAttribute(mesh.geometry.attributes.position, j)
    if (mesh === octopus) {
      const part = parts.getX(j)
      if (part > 1.5) {
        const s = mesh.geometry.attributes.uv.getX(j)
        const a = t * 1.43 - s * 4.5 + part * 2.38
        const bend = s * (0.216 * Math.sin(a) + 0.13 * Math.sin(t * 1.02 - s * 2.7))
        const twist = s * (0.28 * Math.cos(a * 0.81) + 0.14 * Math.sin(t * 0.53 + part))
        const x = v.x * Math.cos(bend) - (v.y + 4) * Math.sin(bend)
        const y = v.x * Math.sin(bend) + (v.y + 4) * Math.cos(bend)
        v.set(x, y * Math.cos(twist) - v.z * Math.sin(twist) - 4, y * Math.sin(twist) + v.z * Math.cos(twist))
      } else if (!part) {
        const b = Math.sin(t * 1.02) * T.MathUtils.smoothstep(v.y, 9, 24)
        v.set(v.x * (1 + 0.073 * b), v.y - 1.25 * b, v.z * (1 + 0.073 * b))
      }
    } else {
      const k = 2.37 * i,
        b = 0.91 * t + 0.7 - 0.16 * k
      const amp =
        mesh === tuna
          ? 0.82 * Math.max(0, 0.018 - v.x) ** 3
          : (0.1 + 0.21 * (0.5 + 0.5 * Math.cos(b)) ** 4) * Math.max(0, 0.135 - v.x) ** 2
      const phase = mesh === tuna ? t * (6.3 + 0.44 * Math.cos(k)) : t * 3.7 + 2.6 * Math.sin(b)
      v.z += amp * Math.sin(phase + k + v.x * 7)
    }
  }
  for (const mesh of [octopus, tuna, cuda]) {
    let radius = 0,
      contacts = 0,
      first
    const prev = new T.Vector3(),
      forward = new T.Vector3()
    for (let n = 0; n <= 720; n++) {
      const t = n / 4
      update(t)
      mesh.updateMatrix()
      for (let i = 0; i < (mesh.count ?? 1); i++) {
        if (mesh.isInstancedMesh) mesh.getMatrixAt(i, m)
        else m.copy(mesh.matrix)
        if (mesh.isInstancedMesh && i === 0) {
          v.setFromMatrixPosition(m)
          forward.setFromMatrixColumn(m, 0).normalize()
          if (n) assert(forward.dot(v.clone().sub(prev).normalize()) > 0.86, 'fish swimming backwards')
          prev.copy(v)
        }
        for (let j = 0; j < mesh.geometry.attributes.position.count; j++) {
          deform(mesh, j, t, i)
          v.applyMatrix4(m)
          radius = Math.max(radius, v.length())
          if (blocks[grid(v.x, v.y, v.z)]) {
            contacts++
            first ??= [t, i, v.toArray()]
          }
        }
      }
    }
    console.log(mesh.name, 'max radius', radius.toFixed(2), 'm, occupied samples', contacts, first ?? '')
    assert(radius < 235)
    assert.equal(contacts, 0)
  }
} finally {
  await server.close()
}
