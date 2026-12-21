import { sites } from '../gameplay/route.ts'

// X and Z wave numbers, angular frequency, phase, base height and added
// storm height. One spectrum drives the sea mesh, skiff and ejected slag.
const bands = [
  [0.093, 0.185, 0.89, 0.38, 0.43, 1.37],
  [-0.284, 0.178, 1.24, 2.3, 0.25, 0.91],
  [0.464, 0.233, -1.69, 1.7, 0.16, 0.58],
  [-0.31, 0.792, 2.04, 4.1, 0.09, 0.29],
  [1.123, -0.45, 2.31, 0.08, 0.05, 0.13],
]
export function smooth(x: number, a: number, b: number) {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
export function elevation(x: number, z: number, t: number, rough: number) {
  let h = 0
  for (const [kx, kz, rate, phase, base, gain] of bands) {
    const v = Math.sin(x * kx + z * kz + t * rate + phase)
    h += (base + rough * gain) * (v + (0.18 + 0.31 * rough) * (v * v - 0.5))
  }
  return h * harborFactor(x, z)
}
export function harborFactor(x: number, z: number) {
  let gap = 1e6
  for (const p of sites) gap = Math.min(gap, (p.x - x) ** 2 + (p.z - z) ** 2)
  // Smooth approaches to keep the steps, coolant valve and waterline clear.
  return smooth(Math.sqrt(gap), 7, 19)
}
const terms = bands.map(
  ([x, z, rate, phase, a, b]) =>
    'makeSwell(dot(v.xz,vec2(' +
    x +
    ',' +
    z +
    '))+sea.x*(' +
    rate +
    ')+' +
    phase +
    ',' +
    a +
    '+' +
    b +
    '*sea.y)',
)
export const swellGLSL = terms.join('+\n')

// Near the camera, the lava shader also needs the orbital velocity and
// negative Laplacian of these same bands. Bake the direction coefficients
// here so sampling the additional quantities needs no new phase evaluations.
export const swellMotionGLSL = bands
  .map(([x, z, rate, phase, base, gain]) => {
    const speed = -rate / Math.hypot(x, z)
    return `sampleSwell(dot(v.xz,vec2(${x},${z}))+sea.x*(${rate})+${phase},${base}+${gain}*sea.y,
      vec3(${x * speed},${z * speed},${x * x + z * z}),swell,crustMotion);`
  })
  .join('\n')

// The same expanding crest and trailing trough as the lava material.
// Samples use event age so pressure reaches the nearer rail first.
export interface Entry {
  x: number
  y: number
  z: number
  w: number
}
export function impactHeight(x: number, z: number, entry?: Entry, lag = 0) {
  if (!entry || entry.w <= 0) return 0
  const age = entry.z - lag
  if (age < 0 || age >= 1.98) return 0
  const s = (Math.hypot(x - entry.x, z - entry.y) - 0.68 - 4.35 * age) / (0.59 + 0.26 * age)
  return (
    ((entry.w * (1 - smooth(age, 0.22, 1.98))) / (1 + 0.52 * age)) *
    (Math.exp(-s * s) - 0.49 * Math.exp(-0.78 * (s + 1.8) ** 2))
  )
}
