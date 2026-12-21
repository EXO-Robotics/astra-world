import { spectralCells, spectralPropagator, spectralStep } from './spectral-wake.ts'

// Lengths in metres, local +X starboard and +Z aft. The water is shallow
// above a ribbed heat exchanger. Retain the lowest odd mode on each axis
// and a shorter returning wave. Odd modes redistribute rather than add water.
export interface Load {
  roll: number
  pitch: number
  accel: number
  lateral: number
  slam: number
}
const clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x))
const g = 9.81
function mode(span: number, harmonic: number) {
  const k = (harmonic * Math.PI) / span
  return { h: 0, v: 0, w2: g * k * Math.tanh(k * 0.265) }
}
export function reservoir() {
  const modes = [mode(2.39, 1), mode(5.61, 1), mode(2.39, 3), mode(5.61, 3)]
  const field = new Float32Array(4)
  let impact = 0
  function reset() {
    modes.forEach((m) => {
      m.h = m.v = 0
    })
    impact = 0
    field.fill(0)
  }
  function advance(load: Load, dt: number) {
    const { roll, pitch, lateral, accel, slam } = load
    const dtN = Math.max(1, Math.ceil(dt * 90)),
      h = dt / dtN
    // Positive forward acceleration drives a surge towards the transom.
    // Heel, trim and lateral acceleration all act in the accelerating tank.
    const side = -g * Math.sin(roll) - lateral
    const aft = g * Math.sin(pitch) + accel
    const knock = Math.max(0, slam - impact)
    impact = slam
    modes[3].v -= 0.24 * knock
    modes[1].v += 0.17 * knock
    for (let j = 0; j < dtN; j++) {
      for (let i = 0; i < 4; i++) {
        const m = modes[i],
          q = m.h / (i < 2 ? 0.096 : 0.022)
        // Projection of a uniform slope onto no-flow wall modes. The liner
        // and submerged ribs dissipate the steepest run-up nonlinearly.
        const force = ((i % 2 ? aft : side) * (i % 2 ? 2.27 : 0.97) * (i < 2 ? 1 : -1 / 9)) / g
        // Preserve the early acceleration impulse. A stiff end stop and
        // increased damping near the liner arrest the moving liquid.
        const scale = i < 2 ? 1.62 : 0.094
        const drive = scale * Math.tanh(force / scale)
        const stop = q * q * q * q
        const restoring = m.w2 * (drive - m.h * (1 + 0.79 * q * q + 6 * stop * stop))
        m.v += h * (restoring - ((i < 2 ? 0.86 : 1.48) + 6 * stop) * m.v - 3.3 * m.v * Math.abs(m.v))
        m.h += h * m.v
      }
    }
    const excursion =
      Math.hypot(modes[0].h, modes[1].h) * Math.SQRT2 + Math.abs(modes[2].h) + Math.abs(modes[3].h)
    const safe = 0.136 / Math.max(0.136, excursion)
    let action = 0
    modes.forEach((m, i) => {
      field[i] = m.h * safe
      action += Math.abs(m.v)
    })
    return Math.min(1, action * 1.6 + impact * 0.7)
  }
  return { advance, field, reset }
}

// A moving 56 m window of world-space viscous surface disturbance. Red is
// displacement, green is the hot scar where cooled crust has been broken.
// Snap the origin to cells so changing course never rotates the old waves.
export const cells = 112,
  cell = 0.5,
  width = cells * cell
export interface Keel {
  x: number
  z: number
  yaw: number
  speed: number
  slam: number
}
export function wakeField({ spectral = false } = {}) {
  return movingWake(spectral ? spectralCells : cells, spectral)
}

function movingWake(cells: number, spectral: boolean) {
  const cell = width / cells,
    size = cells * cells
  const propagate = spectral ? spectralPropagator(width) : undefined
  const height = new Float32Array(size),
    rate = new Float32Array(size),
    heat = new Float32Array(size)
  const next = new Float32Array(spectral ? 0 : size)
  // Scratch space for a pressure footprint up to 20 by 20 cells.
  const keel = new Int32Array(400),
    suction = new Float32Array(400)
  const pixels = new Uint8Array(size * 2)
  // Keep kicks in world coordinates until the next solver tick. Multiple
  // emitters can write between ticks without touching the render texture.
  const kicks = new Float64Array(256 * 4)
  let queued = 0,
    remainder = 0,
    slam = 0
  let cx = 0,
    cz = 0,
    previous: Keel | undefined,
    life = 0
  const border = Float32Array.from({ length: cells }, (_, j) => Math.min(1, j * 0.14, (cells - 1 - j) * 0.14))
  function reset() {
    height.fill(0)
    rate.fill(0)
    heat.fill(0)
    queued = remainder = slam = 0
    previous = undefined
    life = 0
  }
  function shift(dx: number, dz: number) {
    if (Math.abs(dx) >= cells || Math.abs(dz) >= cells) {
      reset()
      return
    }
    for (const f of [height, rate, heat]) {
      if (dz > 0) {
        f.copyWithin(0, dz * cells)
        f.fill(0, size - dz * cells)
      }
      if (dz < 0) {
        f.copyWithin(-dz * cells, 0)
        f.fill(0, 0, -dz * cells)
      }
      if (dx > 0) {
        f.copyWithin(0, dx)
        for (let i = cells; i <= size; i += cells) f.fill(0, i - dx, i)
      }
      if (dx < 0) {
        f.copyWithin(-dx, 0)
        for (let i = 0; i < size; i += cells) f.fill(0, i, i - dx)
      }
    }
  }
  function center(x: number, z: number) {
    const nx = Math.round(x / cell),
      nz = Math.round(z / cell)
    if (life && (nx !== cx || nz !== cz)) shift(nx - cx, nz - cz)
    cx = nx
    cz = nz
  }

  // Peak vertical velocity in m/s, footprint radius in metres.
  function impulse(x: number, z: number, strength: number, radius: number) {
    if (!Number.isFinite(x + z + strength + radius) || !strength || radius <= 0 || queued >= kicks.length)
      return
    kicks[queued++] = x
    kicks[queued++] = z
    kicks[queued++] = clamp(strength, 12)
    kicks[queued++] = Math.max(2.5, Math.min(radius / cell, cells / 4))
  }

  function applyKicks() {
    for (let k = 0; k < queued; k += 4) {
      const x = kicks[k] / cell - cx + cells / 2,
        z = kicks[k + 1] / cell - cz + cells / 2
      const strength = kicks[k + 2],
        radius = kicks[k + 3]
      const left = Math.max(1, Math.ceil(x - radius)),
        right = Math.min(cells - 2, Math.floor(x + radius))
      const top = Math.max(1, Math.ceil(z - radius)),
        bottom = Math.min(cells - 2, Math.floor(z + radius))
      if (left > right || top > bottom) continue
      // A compact central splash with an opposing annulus. Balance the
      // actual samples, including fractional-cell offsets and clipped rims.
      const scale = 1 / (radius * radius)
      let area = 0,
        moment = 0
      for (let j = top; j <= bottom; j++)
        for (let i = left; i <= right; i++) {
          const q = ((i - x) ** 2 + (j - z) ** 2) * scale
          const weight = Math.max(0, 1 - q) ** 2
          area += weight
          moment += weight * q
        }
      if (moment < 1e-6) continue
      const balance = area / moment
      for (let j = top; j <= bottom; j++)
        for (let i = left; i <= right; i++) {
          const q = ((i - x) ** 2 + (j - z) ** 2) * scale
          if (q >= 1) continue
          const n = j * cells + i
          rate[n] += strength * (1 - q) ** 2 * (1 - balance * q)
        }
      life = 5
    }
    queued = 0
  }

  function press(x: number, z: number, a: number, speed: number, h: number) {
    const co = Math.cos(a),
      si = Math.sin(a)
    const power = clamp(Math.abs(speed) / 14, 1.42)
    // The slower short waves stay under the fins longer. Reduce the forcing
    // to keep normal cruising wakes within the displacement range.
    const drive = h * (spectral ? 0.48 : 1)
    let hits = 0,
      positive = 0,
      negative = 0
    for (let j = Math.floor(z) - 9; j <= Math.ceil(z) + 9; j++)
      for (let i = Math.floor(x) - 9; i <= Math.ceil(x) + 9; i++) {
        if (i <= 0 || i >= cells - 1 || j <= 0 || j >= cells - 1) continue
        const side = Math.abs((i - x) * co + (j - z) * si) * cell
        const aft = ((j - z) * co - (i - x) * si) * cell * (speed < 0 ? -1 : 1)
        if (side > 2.6 || Math.abs(aft) > 4.1) continue
        const n = j * cells + i
        const bow = Math.max(0, 1 - ((aft + 1.83) / 1.52) ** 2)
        const fin = Math.max(0, 1 - ((side - 1.42) / 0.76) ** 2)
        const trough = Math.max(0, 1 - (side / 0.98) ** 2)
        const prop = Math.max(0, 1 - ((aft - 2.77) / 1.24) ** 2)
        const pressure = drive * ((power * power * 29 + slam * 42) * bow + power * 14 * prop)
        if (!pressure) continue
        // Balance the actual sampled source rather than the continuous
        // areas. A slanting or sub-cell keel then cannot pump up the grid.
        positive += fin * pressure
        rate[n] += fin * pressure
        if (trough > 0) {
          keel[hits] = n
          suction[hits++] = pressure * trough
          negative += pressure * trough
        }
        heat[n] = Math.max(heat[n], Math.min(1, power * (bow * fin + prop * (0.48 * fin + 0.79 * trough))))
      }
    const balance = negative > 0 ? positive / negative : 0
    for (let i = 0; i < hits; i++) rate[keel[i]] -= suction[i] * balance
  }

  function evolve(h: number) {
    const cool = Math.exp(-1.04 * h)
    if (propagate) {
      propagate(height, rate)
      // Sponge on both fields prevents a periodic FFT seam. Limit the
      // response to repeated impacts before packing to signed RG bytes.
      for (let j = 0; j < cells; j++)
        for (let i = 0, n = j * cells; i < cells; i++, n++) {
          const absorb = border[i] * border[j]
          rate[n] = clamp(rate[n] * absorb, 9)
          height[n] = clamp(height[n] * absorb, 0.68)
          heat[n] *= cool
        }
      return
    }
    const c2 = 4.4 ** 2 / (cell * cell),
      drag = Math.exp(-1.09 * h)
    // Damped wave equation with a velocity Laplacian and absorbing rim.
    for (let j = 1; j < cells - 1; j++)
      for (let i = 1, n = j * cells + 1; i < cells - 1; i++, n++) {
        const lap = height[n - cells] + height[n + cells] + height[n - 1] + height[n + 1] - 4 * height[n]
        const visc = rate[n - cells] + rate[n + cells] + rate[n - 1] + rate[n + 1] - 4 * rate[n]
        next[n] = (rate[n] + h * (c2 * lap + 2.8 * visc)) * drag * border[i] * border[j]
      }
    for (let n = cells; n < size - cells; n++) {
      rate[n] = next[n]
      height[n] = clamp(height[n] + h * rate[n], 0.68)
      heat[n] *= cool
    }
  }

  function advance(boat: Keel, dt: number) {
    // Bound catch-up cost after a suspended tab. A survey jump must not
    // drag a streak across the map.
    dt = Math.min(dt, 0.25)
    if (previous && Math.hypot(boat.x - previous.x, boat.z - previous.z) > 2 + 60 * dt) reset()
    const last = previous || boat
    previous = { ...boat }
    if (!life) center(boat.x, boat.z)
    if (!(dt > 0)) return false
    slam = Math.max(slam, boat.slam)
    const driven = Math.abs(boat.speed) > 0.3 || slam > 0.015
    if (!life && !driven && !queued) return false

    const turn = Math.atan2(Math.sin(boat.yaw - last.yaw), Math.cos(boat.yaw - last.yaw))
    const carry = remainder
    const count = propagate
      ? Math.floor((carry + dt) / spectralStep + 1e-8)
      : Math.ceil(Math.max(dt * 36, Math.hypot(boat.x - last.x, boat.z - last.z) / 0.55))
    if (propagate) remainder = Math.max(0, carry + dt - count * spectralStep)
    if (!count) return false
    const h = propagate ? spectralStep : dt / count
    if (!propagate) center(boat.x, boat.z)
    if (driven) life = 5
    for (let k = 1; k <= count; k++) {
      const f = (k * h - carry) / dt
      const x = last.x + (boat.x - last.x) * f
      const z = last.z + (boat.z - last.z) * f
      if (propagate) center(x, z)
      if (queued) applyKicks()
      if (!life) return false
      life -= h
      if (life < 1e-8) {
        reset()
        return true
      }
      const speed = last.speed + (boat.speed - last.speed) * f
      if (speed || slam)
        press(x / cell - cx + cells / 2, z / cell - cz + cells / 2, last.yaw + turn * f, speed, h)
      evolve(h)
    }
    slam = 0
    return true
  }
  function pack() {
    for (let i = 0; i < size; i++) {
      pixels[2 * i] = 128 + Math.round(height[i] * 180)
      pixels[2 * i + 1] = Math.round(255 * Math.min(1, heat[i] + Math.abs(rate[i]) * 0.078))
    }
    return pixels
  }
  return {
    cells,
    cell,
    width,
    reset,
    impulse,
    advance,
    pack,
    height,
    heat,
    pixels,
    get x() {
      return cx * cell
    },
    get z() {
      return cz * cell
    },
    get active() {
      return life > 0
    },
  }
}
