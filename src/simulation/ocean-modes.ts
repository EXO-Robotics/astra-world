import { contact } from './meteor.ts'

export const oceanSamples = 512,
  oceanDuration = 6

// Effective depth and gravity set a long-wave speed of 250 m/s on the
// 250 m globe. Shorter ripples lag behind and dissipate more rapidly.
const radius = 250,
  depth = 9,
  gravity = 250 ** 2 / depth,
  viscosity = 6.8,
  compression = 0.12,
  fade = 1.8

export function oceanModes(count = 96) {
  const basis = new Float32Array(count * oceanSamples)
  const amplitude = new Float64Array(count)
  const step = Math.PI / (2 * (oceanSamples - 1))

  // Project the excavated bowl and collar onto P_l(cos θ). The signed
  // source is proportional to d(q exp(-q²/2))/dq, with q linear in cos θ.
  // Drop l=0 to enforce zero area mean. Simpson midpoints are only needed
  // for projection. Keep P_l and its angular derivative at each texel.
  // The source is exponentially small beyond the equator.
  const intervals = oceanSamples - 2
  for (let i = 0; i <= intervals; i++) {
    const mu = Math.cos(i * step)
    const sin = Math.sin(i * step)
    const q = (1 - mu) / 0.16 ** 2
    const crater = 110 * (q * q - 1) * Math.exp(-0.5 * q * q)
    const factor = i === 0 || i === intervals ? 1 : i % 2 ? 4 : 2
    const weight = (crater * sin * step * factor) / 3
    let prev = 0,
      p = 1
    for (let l = 1; l <= count; l++) {
      const next = ((2 * l - 1) * mu * p - (l - 1) * prev) / l
      amplitude[l - 1] += (l + 0.5) * weight * next
      if (i % 2 === 0) {
        const j = i * count + 2 * (l - 1)
        basis[j] = next
        basis[j + 1] = sin ? (l * (mu * next - p)) / sin : 0
      }
      prev = p
      p = next
    }
  }

  const modes = Array.from(amplitude, (a, i) => {
    const l = i + 1
    const k2 = (l * (l + 1)) / (radius * radius)
    const k = Math.sqrt(k2)
    const omega2 = gravity * k * Math.tanh(k * depth)
    const drag = 0.04 + 2 * viscosity * k2
    const frequency = Math.sqrt(omega2 - drag * drag)
    return { a, k2, omega2, drag, frequency }
  })
  const height = new Float64Array(count),
    curvature = new Float64Array(count),
    speed = new Float64Array(count)
  // RGBA = height (m), dheight/dθ (m/rad), -Δheight (1/m), rise (m/s).
  const profile = new Float32Array(4 * oceanSamples)
  let previous = -1

  function update(clock: number) {
    const age = clock - contact
    if (!(age > 0 && age < oceanDuration)) {
      if (previous !== -1) profile.fill(0)
      previous = -1
      return false
    }
    if (previous === clock) return false
    previous = clock

    // Compress, then release from rest. The exact damped oscillator
    // solution is independent of frame rate and supports arbitrary seeks.
    // Taper residual motion before the reflected wave returns to the source.
    const t = Math.max(0, age - compression)
    const x = Math.min(1, age / compression, (oceanDuration - age) / fade)
    const gain = x * x * (3 - 2 * x)
    const rate = (6 * x * (1 - x)) / (age < compression ? compression : -fade)
    for (let i = 0; i < count; i++) {
      const { a, k2, omega2, drag, frequency } = modes[i]
      const s = Math.sin(t * frequency) / frequency
      const scale = a * Math.exp(-t * drag)
      const h = scale * (Math.cos(t * frequency) + drag * s)
      height[i] = gain * h
      curvature[i] = k2 * height[i]
      speed[i] = rate * h - gain * scale * omega2 * s
    }

    // P_l(-μ) = (-1)^l P_l(μ). Synthesise the two hemispheres
    // together, reversing the angular derivative under reflection.
    let j = 0
    for (let i = 0; i < profile.length / 2; i += 4) {
      let h = 0,
        slope = 0,
        bend = 0,
        rise = 0,
        oddH = 0,
        oddSlope = 0,
        oddBend = 0,
        oddRise = 0
      for (let m = 0; m < count; m++) {
        const p = basis[j++]
        const derivative = basis[j++]
        if (m % 2 === 0) {
          oddH += p * height[m]
          oddSlope += derivative * height[m]
          oddBend += p * curvature[m]
          oddRise += p * speed[m]
        } else {
          h += p * height[m]
          slope += derivative * height[m]
          bend += p * curvature[m]
          rise += p * speed[m]
        }
      }
      profile[i] = h + oddH
      profile[i + 1] = slope + oddSlope
      profile[i + 2] = bend + oddBend
      profile[i + 3] = rise + oddRise
      const back = profile.length - i - 4
      profile[back] = h - oddH
      profile[back + 1] = oddSlope - slope
      profile[back + 2] = bend - oddBend
      profile[back + 3] = rise - oddRise
    }
    return true
  }
  return { profile, update }
}

// Angular interpolation is the CPU equivalent of the globe texture read.
// Use pressure and vertical speed in quadrature so a passing oscillation
// produces one avoidance maneuver instead of a twitch at every zero.
export function sampleSurge(
  profile: Float32Array,
  cosine: number,
  result: { height: number; alarm: number },
) {
  const position = (Math.acos(Math.max(-1, Math.min(1, cosine))) * (oceanSamples - 1)) / Math.PI
  const i = Math.min(oceanSamples - 2, Math.floor(position))
  const a = position - i
  const j = i * 4
  result.height = profile[j] + a * (profile[j + 4] - profile[j])
  const velocity = profile[j + 3] + a * (profile[j + 7] - profile[j + 3])
  const energy = (result.height / 10) ** 2 + (velocity / 85) ** 2
  result.alarm = energy / (1 + energy)
}
