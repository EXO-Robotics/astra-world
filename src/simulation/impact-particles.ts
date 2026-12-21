import { contact, strikeAxis } from './meteor.ts'

const sectors = 24,
  columns = sectors * 4,
  rows = 8,
  count = columns * rows,
  globe = 250,
  hz = 30,
  step = 1 / hz,
  breakup = 12

// Globe-centred local frame. X points along the incoming trail, Z out of the water.
const [ax, ay, az] = strikeAxis,
  length = Math.hypot(ax, ay, az),
  nx = ax / length,
  ny = ay / length,
  nz = az / length,
  tx = -ay / Math.hypot(ax, ay),
  ty = ax / Math.hypot(ax, ay)

// One Jacobi projection of the PBF density constraints for a thin sheet.
// Binning in the tangent plane keeps the grid small. Distances and gradients
// are fully 3D, including between columns that straddle the azimuth seam.
export function impactProjection() {
  const h = 5.5,
    invH2 = 1 / (h * h),
    rest = 3.25
  // Each pair contributes equal and opposite gradients. Cache these during
  // the density pass to avoid a second grid traversal for the correction.
  const head = new Int16Array(4096),
    next = new Int16Array(count),
    density = new Float32Array(count),
    norm = new Float32Array(count),
    lambda = new Float32Array(count),
    pairs = new Int16Array(count * 16),
    weight = new Float32Array(count * 8)
  return (predicted: Float32Array, corrected: Float32Array) => {
    const n = predicted.length / 3
    head.fill(-1)
    density.fill(1)
    norm.fill(0)
    corrected.fill(0)
    let edges = 0
    for (let i = 0; i < n; i++) {
      const k = 3 * i,
        x = predicted[k],
        y = predicted[k + 1],
        z = predicted[k + 2]
      const cell = (Math.floor(x / h) + 64 * Math.floor(y / h)) & 4095
      for (let row = cell - 64; row <= cell + 64; row += 64) {
        for (let c = row - 1; c <= row + 1; c++) {
          for (let j = head[c & 4095]; j >= 0; j = next[j]) {
            const l = 3 * j,
              dx = x - predicted[l],
              dy = y - predicted[l + 1],
              dz = z - predicted[l + 2]
            const r2 = dx * dx + dy * dy + dz * dz
            const q = 1 - r2 * invH2
            if (q <= 0 || edges === weight.length) continue
            // Poly6 W=(1-r²/h²)³. Mass and kernel normalization cancel.
            const grad = -6 * invH2 * q * q
            density[i] += q * q * q
            density[j] += q * q * q
            norm[i] += grad * grad * r2
            norm[j] += grad * grad * r2
            corrected[k] += grad * dx
            corrected[k + 1] += grad * dy
            corrected[k + 2] += grad * dz
            corrected[l] -= grad * dx
            corrected[l + 1] -= grad * dy
            corrected[l + 2] -= grad * dz
            pairs[2 * edges] = i
            pairs[2 * edges + 1] = j
            weight[edges++] = grad
          }
        }
      }
      next[i] = head[cell]
      head[cell] = i
    }
    for (let i = 0; i < n; i++) {
      const k = 3 * i
      // Sum squared neighbor gradients plus the self term. Limit
      // tension at free surfaces so isolated pairs can separate.
      const sq = corrected[k] ** 2 + corrected[k + 1] ** 2 + corrected[k + 2] ** 2
      lambda[i] = Math.min(0.014, (rest - density[i]) / (norm[i] + sq + 0.9))
    }
    corrected.set(predicted)
    for (let e = 0; e < edges; e++) {
      const i = pairs[2 * e],
        j = pairs[2 * e + 1]
      const scale = weight[e] * (lambda[i] + lambda[j])
      for (let d = 0; d < 3; d++) {
        const k = 3 * i + d,
          l = 3 * j + d
        const delta = scale * (predicted[k] - predicted[l])
        corrected[k] += delta
        corrected[l] -= delta
      }
    }
    return edges
  }
}

export function createImpactParticles() {
  const p = new Float32Array(3 * count),
    previous = new Float32Array(p.length),
    predicted = new Float32Array(p.length),
    radius = new Float32Array(count),
    project = impactProjection(),
    detached = new Float32Array(p.length),
    prior = new Float32Array(p.length)
  let tick = -1,
    checkpoint = false

  function launch() {
    tick = 0
    let seed = 73
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < count; i++) {
      const column = i % columns,
        row = Math.floor(i / columns),
        lift = 1 - row / (rows - 1),
        sector = Math.floor(column / 4),
        angle = ((column + 0.5 * (row % 2) + 0.24 * random()) * 2 * Math.PI) / columns,
        co = Math.cos(angle),
        si = Math.sin(angle),
        r = 24 + row * 2.9 + 0.5 * random()
      // Faster sectors pull fingers out of the rim. The oblique impact
      // imparts a little more tangential momentum downrange.
      const finger = Math.sin(sector * 5.1) + 0.6 * Math.cos(sector * 9.3),
        up = 51 + lift * (122 + 29 * finger) + 9 * random(),
        out = 42 + 25 * (1 - lift) + 12 * Math.sin(sector * 2.7) + 8 * random()
      const k = i * 3
      p[k] = r * co
      p[k + 1] = r * si
      p[k + 2] = Math.sqrt(globe * globe - r * r) + 0.6 * random()
      previous[k] = p[k] - (co * out - 16) * step
      previous[k + 1] = p[k + 1] - si * out * step
      previous[k + 2] = p[k + 2] - up * step
      radius[i] = 1.35 + 2.45 * random()
    }
  }

  function advance() {
    // Verlet retains pressure impulses in the velocity. Once the crown
    // has atomized, only drag and radial gravity act on the droplets.
    for (let i = 0; i < count; i++) {
      const k = 3 * i,
        x = p[k],
        y = p[k + 1],
        z = p[k + 2]
      const distance = Math.sqrt(x * x + y * y + z * z)
      // Re-entered particles stay below the interface. The prediction
      // buffer already contains their final position after breakup.
      if (distance < globe && tick >= breakup) continue
      const gravity = (185 * step * step) / distance
      predicted[k] = x + (x - previous[k]) * 0.996 - gravity * x
      predicted[k + 1] = y + (y - previous[k + 1]) * 0.996 - gravity * y
      predicted[k + 2] = z + (z - previous[k + 2]) * 0.996 - gravity * z
    }
    previous.set(p)
    if (tick < breakup) project(predicted, p)
    else p.set(predicted)
    tick++
    if (tick === breakup) {
      detached.set(p)
      prior.set(previous)
      checkpoint = true
    }
  }

  function write(
    out: Float32Array,
    offset: number,
    center: { x: number; y: number; z: number },
    clock: number,
  ) {
    const age = clock - contact
    const capacity = Math.min(4096, Math.floor(out.length / 4))
    if (!(age >= 0 && age < 2.5) || offset >= capacity) return offset
    const frame = age * hz,
      target = Math.min(75, Math.floor(frame + 1e-7) + 1),
      f = Math.max(0, frame - target + 1)
    // Seeking the reel repeatedly can reuse the exact state at breakup.
    // Even a cold seek needs at most 12 neighbor passes and 63 free-flight steps.
    if (checkpoint && target >= breakup && (target < tick || tick < breakup - 1)) {
      p.set(detached)
      previous.set(prior)
      tick = breakup
    } else if (tick < 0 || target < tick) launch()
    while (tick < target) advance()

    const scale = 1 - 0.46 * Math.min(1, age)
    for (let i = 0; i < count && offset < capacity; i++) {
      const k = 3 * i,
        x = previous[k] + (p[k] - previous[k]) * f,
        y = previous[k + 1] + (p[k + 1] - previous[k + 1]) * f,
        z = previous[k + 2] + (p[k + 2] - previous[k + 2]) * f
      // Absorb each returning parcel at the curved water surface.
      const height = Math.sqrt(x * x + y * y + z * z) - globe
      if (height <= 0) continue
      const j = offset++ * 4
      out[j] = center.x + tx * x - nz * ty * y + nx * z
      out[j + 1] = center.y + ty * x + nz * tx * y + ny * z
      out[j + 2] = center.z + (nx * ty - ny * tx) * y + nz * z
      out[j + 3] = radius[i] * scale * Math.min(1, height / 5)
    }
    return offset
  }
  return { write }
}
