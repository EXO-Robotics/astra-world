import * as T from 'three'

const capacity = 4096
const columns = 32,
  rows = 24

function instances(count: number) {
  return new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
}
function quads(bounds: T.InstancedBufferAttribute) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('bounds', bounds)
  geometry.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  return geometry
}

function upload(attribute: T.InstancedBufferAttribute, count: number) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, 4 * count)
  attribute.needsUpdate = true
}

// The two impostor passes visit individual spheres. The filters and final
// composite visit the union of their tiles, exactly once per pixel even for
// dense splashes. All coordinates are in bottom-left screen UV space.
export function fluidTiles() {
  const sphere = instances(capacity),
    bounds = instances(capacity),
    tiles = instances(columns * rows)
  const particles = quads(bounds).setAttribute('sphere', sphere)
  const occupied = quads(tiles)
  const mask = new Uint32Array(rows)
  const center = new T.Vector3()

  function project(cam: T.PerspectiveCamera, xyzr: Float32Array, count: number, w: number, h: number) {
    const p = cam.projectionMatrix.elements
    const sx = 0.5 * p[0],
      sy = 0.5 * p[5],
      ox = 0.5 - 0.5 * p[8],
      oy = 0.5 - 0.5 * p[9]
    const end = Math.min(count * 4, capacity * 4, xyzr.length)
    let n = 0
    mask.fill(0)
    for (let i = 0; i < end; i += 4) {
      const r = xyzr[i + 3]
      if (!(r > 0)) continue
      center.fromArray(xyzr, i).applyMatrix4(cam.matrixWorldInverse)
      const { x, y, z } = center
      if (-z + r <= cam.near || -z - r >= cam.far || center.lengthSq() <= r * r) continue
      // Project the view-aligned box conservatively. Corners on opposite
      // sides of the optical axis can have different extremal depths.
      const near = 1 / Math.max(cam.near, -z - r),
        far = 1 / (-z + r)
      const left = Math.max(0, ox + sx * (x - r) * (x < r ? near : far))
      const right = Math.min(1, ox + sx * (x + r) * (x > -r ? near : far))
      const bottom = Math.max(0, oy + sy * (y - r) * (y < r ? near : far))
      const top = Math.min(1, oy + sy * (y + r) * (y > -r ? near : far))
      if (right <= left || top <= bottom) continue
      sphere.setXYZW(n, x, y, z, r)
      bounds.setXYZW(n++, left, bottom, right, top)

      // Pad by one filter pixel for bilinear coverage on the final pass.
      const x0 = Math.max(0, Math.floor((left - 1 / w) * columns))
      const x1 = Math.min(columns, Math.ceil((right + 1 / w) * columns))
      const y0 = Math.max(0, Math.floor((bottom - 1 / h) * rows))
      const y1 = Math.min(rows, Math.ceil((top + 1 / h) * rows))
      const bits = (-1 << x0) & (-1 >>> (columns - x1))
      for (let row = y0; row < y1; row++) mask[row] |= bits
    }
    particles.instanceCount = n
    let spans = 0
    for (let row = 0; row < rows; row++) {
      if (!mask[row]) continue
      for (let x = 0; x < columns; x++) {
        if (!(mask[row] & (1 << x))) continue
        const start = x
        while (x < columns && mask[row] & (1 << x)) x++
        tiles.setXYZW(spans++, start / columns, row / rows, x / columns, (row + 1) / rows)
      }
    }
    occupied.instanceCount = spans
    if (!n) return false
    upload(sphere, n)
    upload(bounds, n)
    upload(tiles, spans)
    return true
  }
  return { particles, occupied, project }
}
