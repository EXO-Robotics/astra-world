// One bearing in the exterior sky, just above Earth's lunar orbit. The
// final reverse angle uses the staged Earth system in tidal-sky instead.
const x = -0.466,
  y = 0.548
export const bearing = { x, y, z: -Math.sqrt(1 - x * x - y * y) }
export const oceanRadius = 250
const heights = [0.5, 2, 5, 10, 22] as const
const stages = ['latent', 'detected', 'distorting', 'critical', 'escape'] as const
export function anomaly() {
  return { peak: 0, elapsed: 0, amplitude: 0.5, correction: volumeBias(0.5), intensity: 0.025, relief: 0 }
}
export type Anomaly = ReturnType<typeof anomaly>
export function detect(a: Anomaly, fields: number) {
  if (fields <= a.peak) return
  a.peak = fields
  a.elapsed = 0
}
export function anomalyPhase(a: Anomaly) {
  return stages[a.peak]
}
// <P2> = 0, <P2²> = 1/5 and <P2³> = 2/35. Solve for a base
// radius whose displaced sphere has exactly the original mean cube.
export function volumeBias(h: number) {
  let r = oceanRadius
  for (let i = 0; i < 2; i++)
    r -= (r ** 3 + 0.6 * r * h * h + (2 * h ** 3) / 35 - oceanRadius ** 3) / (3 * r * r + 0.6 * h * h)
  return r - oceanRadius
}
export function advanceAnomaly(a: Anomaly, fields: number, dt: number, retreat: number) {
  detect(a, fields)
  a.elapsed += dt
  // Field switches are clues to the threat. Turning one off cannot rewind it.
  const t = Math.min(1, Math.max(0, (retreat - 0.32) / 0.68))
  a.relief = t * t * (3 - 2 * t)
  const target = heights[a.peak] * (1 - a.relief)
  a.amplitude += (target - a.amplitude) * -Math.expm1(-dt * 1.65)
  a.correction = volumeBias(a.amplitude)
  a.intensity += ([0.025, 0.22, 0.52, 0.81, 1][a.peak] - a.intensity) * -Math.expm1(-dt * 1.3)
}
// Unit radial vector in the same frame as the globe vertex shader.
export function tideAt(n: { x: number; y: number; z: number }, amplitude: number, correction: number) {
  const mu = n.x * bearing.x + n.y * bearing.y + n.z * bearing.z
  return correction + amplitude * (1.5 * mu * mu - 0.5)
}
export const tideGLSL = `
uniform vec3 tidalAxis;
uniform vec2 tidalShape;
float tidalHeight(float mu){
 return tidalShape.y+tidalShape.x*(1.5*mu*mu-.5);
}
`
