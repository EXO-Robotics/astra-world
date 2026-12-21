// Overflow is local to a lip of the tank until it leaves the rail. From
// then on every parcel moves in world space, even if the helm turns away.
import { smooth } from './sea.ts'
export const cols = 10,
  rows = 86,
  step = 1 / 50
export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
  roll: number
  pitch: number
  speed: number
  accel: number
  lateral: number
  slam: number
  side: number
  aft: number
  motion: number
  amount: number
}
export interface Parcel {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  size: number
  id: number
  bank: number
}
export type Surface = (x: number, z: number) => number
export const sideTex = 224,
  pixel = 0.25,
  span = sideTex * pixel
const mix = (a: number, b: number, k: number) => a + (b - a) * k

// One byte represents remaining cooling time. Snap the window by whole
// texels so a patch stays at the impact coordinates as the player turns.
export function crustField() {
  const n = sideTex,
    mid = n / 2
  const pixels = new Uint8Array(n * n),
    tmp = new Uint8Array(n * n)
  let cx = 0,
    cz = 0,
    tick = 0,
    life = 0,
    dirty = false
  const index = (x: number, z: number) =>
    Math.round((x - cx) / pixel) + mid + n * (Math.round((z - cz) / pixel) + mid)
  function reset() {
    life = tick = 0
    pixels.fill(0)
    dirty = true
  }
  function advance(x: number, z: number, dt: number) {
    const ox = Math.round(x / pixel) * pixel,
      oz = Math.round(z / pixel) * pixel
    const dx = (ox - cx) / pixel,
      dz = (oz - cz) / pixel
    cx = ox
    cz = oz
    if (life <= 0) return
    if (Math.abs(dx) >= n || Math.abs(dz) >= n) {
      reset()
      return
    }
    if (dx || dz) {
      tmp.fill(0)
      const a = Math.max(0, dx),
        b = n + Math.min(0, dx)
      for (let j = Math.max(0, dz); j < n + Math.min(0, dz); j++)
        tmp.set(pixels.subarray(j * n + a, j * n + b), (j - dz) * n + a - dx)
      pixels.set(tmp)
      dirty = true
    }
    tick += dt * 27
    const elapsed = Math.floor(tick)
    if (elapsed) {
      tick -= elapsed
      life = Math.max(0, life - elapsed)
      for (let j = 0; j < pixels.length; j++) if (pixels[j]) pixels[j] = Math.max(0, pixels[j] - elapsed)
      dirty = true
    }
  }
  function stamp(x: number, z: number, r: number) {
    const a = (x - cx) / pixel + mid,
      b = (z - cz) / pixel + mid,
      radius = r / pixel
    // Overlapping impacts coalesce and hold a thicker skin for longer.
    for (let j = Math.max(0, Math.floor(b - radius)); j <= Math.min(n - 1, b + radius); j++)
      for (let i = Math.max(0, Math.floor(a - radius)); i <= Math.min(n - 1, a + radius); i++) {
        const h = 1 - ((a - i) ** 2 + (j - b) ** 2) / (radius * radius)
        if (h <= 0) continue
        const k = j * n + i
        pixels[k] = Math.min(255, Math.max(pixels[k], 138 * h) + h * 29)
        life = Math.max(life, pixels[k])
        dirty = true
      }
  }
  return {
    stamp,
    reset,
    advance,
    pixels,
    index,
    get x() {
      return cx
    },
    get z() {
      return cz
    },
    get active() {
      return life > 0
    },
    changed() {
      const d = dirty
      dirty = false
      return d
    },
  }
}
export function overflow() {
  const crust = crustField()
  const drops: Parcel[] = Array.from({ length: cols * rows * 2 }, (_, i) => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: -1,
    size: 0,
    id: -1,
    bank: i < rows * cols ? -1 : 1,
  }))
  const jets = [-1, 1].map((bank) => ({
    bank,
    id: 0,
    age: 1,
    cool: 0,
    power: 0,
    angle: 0,
    lift: 0,
    head: 0,
    braking: false,
  }))
  let then: Pose | undefined,
    clock = 0,
    loss = 0,
    delay = 0,
    pending = 0,
    active = 0,
    peak = 0
  let seed = 45
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function reset() {
    then = undefined
    clock = loss = delay = pending = active = peak = 0
    seed = 45
    crust.reset()
    for (const d of drops) d.age = -1
    for (const j of jets)
      Object.assign(j, { age: 1, cool: 0, power: 0, angle: 0, lift: 0, head: 0, braking: false, id: 0 })
  }
  function advance(p: Pose, dt: number, surface: Surface, hit: (drop: Parcel) => void) {
    if (then && Math.hypot(p.x - then.x, p.z - then.z) > 2 + 60 * dt) reset()
    const last = then ?? p
    then = { ...p }
    crust.advance(p.x, p.z, dt)
    if (dt <= 0) return
    const turn = Math.atan2(Math.sin(p.yaw - last.yaw), Math.cos(p.yaw - last.yaw))
    pending += dt
    while (pending >= step - 1e-8) {
      pending -= step
      clock += step
      const f = Math.max(0, Math.min(1, 1 - pending / dt))
      const a = last.yaw + turn * f,
        co = Math.cos(a),
        si = Math.sin(a)
      const x = mix(last.x, p.x, f),
        y = mix(last.y, p.y, f),
        z = mix(last.z, p.z, f)
      const speed = mix(last.speed, p.speed, f)
      const slam = mix(last.slam, p.slam, f)
      const punch = Math.max(0, slam - peak)
      peak = Math.max(peak * 0.92, slam)
      delay -= step
      if (delay <= 0) loss = Math.max(0, loss - step * 0.014)
      for (const j of jets) {
        j.age += step
        j.cool -= step
        const sign = j.bank
        // Run-up against the outside rail, pitching over the bow under
        // braking and symmetrical spray on re-entry. Resolve loads over
        // time so changing direction doesn't teleport a sheet between rails.
        const turnLoad = smooth(-sign * p.lateral, 3.5, 16) * smooth(sign * p.side, 0.005, 0.055)
        const brake = smooth(-p.accel, 6, 29) * (0.52 + 0.48 * smooth(-p.aft, -0.04, 0.055))
        const plane = smooth(p.accel, 9, 46) * smooth(speed, 2.5, 14) * (0.6 + p.motion * 0.31)
        const strike = smooth(slam + punch * 2, 0.21, 0.92)
        const drive = Math.max(turnLoad, brake, plane, strike)
        j.head += (drive - j.head) * (drive > j.head ? 0.42 : 0.15)
        // A throttle cut can throw the returning surge over the bow
        // before this rail has fully settled after acceleration.
        const rebound = brake > 0.48 && !j.braking && j.age > 0.37
        j.braking = brake > 0.36
        if ((rebound || (j.cool <= 0 && j.head > 0.26)) && loss < 0.049 && p.amount > 0) {
          j.age = 0
          j.id++
          j.power = Math.min(1.23, (0.32 + 0.72 * Math.max(drive, j.head)) * p.amount)
          j.cool = 0.87 + 0.33 * random()
          j.angle = (turnLoad > 0.3 ? 0.82 : brake > 0.2 ? 0.49 : 0.65) + 0.1 * (random() - 0.5)
        }
        const time = j.age / (0.165 + 0.155 * j.power)
        const flow = time < 1 ? Math.sqrt(Math.max(0, Math.sin(Math.PI * time))) * j.power : 0
        j.lift = flow
        if (flow < 0.04) continue
        loss = Math.min(0.052, loss + step * flow * 0.05)
        delay = 0.38
        const offset = (sign > 0 ? rows * cols : 0) + (Math.round(clock / step) % rows) * cols
        for (let k = 0; k < cols; k++) {
          const d = drops[offset + k]
          const strip = k / (cols - 1) - 0.5,
            theta = j.angle + strip * 0.41 + 0.025 * Math.sin(21 * j.age + k)
          const sx = sign * Math.sin(theta),
            sz = -Math.cos(theta)
          const right = 0.99 * sx,
            back = 2.33 * sz
          // Include the tangential speed of a turning rail.
          const omega = Math.max(-1.6, Math.min(1.6, turn / dt))
          const crest = Math.sin(23 * j.age + strip * 6 + 1.9 * j.id + sign)
          const outward = 1.8 + 1.49 * flow + 0.28 * crest + 0.46 * random()
          const vx = sx * outward - omega * back
          const vz = sz * (outward + 0.62) + omega * right - speed
          if (d.age < 0) active++
          d.id = j.id
          d.age = 0
          d.x = x + co * right - si * back
          d.z = z + si * right + co * back
          d.y = y + 0.61 + p.roll * right - p.pitch * back + p.side * sx + p.aft * sz - loss
          d.vx = vx * co - vz * si
          d.vz = vx * si + vz * co
          d.vy =
            3.22 +
            1.49 * flow +
            0.57 * crest +
            0.18 * Math.sin(14 * j.age + k * 0.83) +
            0.62 * random() -
            0.71 * Math.abs(strip)
          d.size = (0.009 + 0.03 * random() ** 2) * (0.72 + 0.59 * flow)
        }
      }
      if (active)
        for (const d of drops) {
          if (d.age < 0) continue
          d.age += step
          const drag = 1 - step * (0.105 + 0.002 / d.size)
          d.vx *= drag
          d.vz *= drag
          d.x += step * d.vx
          d.z += step * d.vz
          d.y += step * (d.vy - 4.905 * step)
          d.vy -= step * 9.81
          if (d.vy < 0) {
            const h = surface(d.x, d.z)
            if (d.y <= h) {
              d.y = h
              const dx = d.x - x,
                dz = d.z - z
              const gap = ((dx * co + dz * si) / 1.34) ** 2 + ((dz * co - dx * si) / 3.09) ** 2
              if (gap > 1) {
                crust.stamp(d.x, d.z, 0.28 + d.size * 10)
                hit(d)
              }
              d.age = -1
              active--
              continue
            }
          }
          if (d.age > 1.65) {
            d.age = -1
            active--
          }
        }
    }
  }
  return {
    reset,
    advance,
    drops,
    jets,
    crust,
    get active() {
      return active
    },
    get loss() {
      return loss
    },
  }
}
