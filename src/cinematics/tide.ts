import { rescueDelay } from './rescue.ts'
// The last passage uses the same sea displacement and pitch at the bow
// and under the camera. The clock only runs after returning to the boat.
export const finaleSeconds = 36 + rescueDelay
export const cut = 6.5
export const escapeCut = 32.4
const ramp = (t: number, a: number, b: number) => {
  const f = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return f * f * (3 - 2 * f)
}
export function surge(t: number) {
  const lift = ramp(t, 13, 21.8) * (1 - ramp(t, 23, 32))
  // Retreat of the surface precedes the compression front. The crust
  // streams past the slower hull, then reverses as the wall breaks.
  const ebb = ramp(t, 8.5, 14.5),
    back = ramp(t, 14.5, 21.8)
  const rush = ramp(t, 8.6, 11.9) * (1 - ramp(t, 12.8, 15.2))
  const trough = ramp(t, 8.9, 13.8) * (1 - ramp(t, 14, 17.6))
  return {
    z: 87 + 69 * ebb - 33 * back + 17 * ramp(t, 23, 34),
    rush,
    drift: 136 * ebb - 114 * back,
    pitch: 0.48 * ramp(t, 12, 20.9) * (1 - ramp(t, 22, 29)),
    lift: lift * 27 - 7.8 * trough,
    flare: ramp(t, 6.6, 9.85) * (1 - ramp(t, 11.5, 16.75)),
    wave: ramp(t, 9.2, 15.8) * (1 - ramp(t, 24, 29)),
    reach: 19 + 158 * (1 - ramp(t, 9.1, 21.75)),
    curl: ramp(t, 16, 22.5),
    pull: ramp(t, 21.2, 28.4),
    shadow: ramp(t, 15.3, 17.5),
  }
}
// The projected sink in the wave shot also drives the lensing pass.
export function sink(t: number) {
  const q = ramp(t, 16, 32)
  return { x: 0.397 + 0.103 * q, y: 0.856 - 0.351 * q }
}
export const lensTime = (t: number) => (t < 15 ? -1 : 1.5 + (t - 15) * 0.45 + 0.985 * Math.max(0, t - 26))
export const seaLiftGLSL = `
if(abs(flood.x)>.0){
 float offset=v.z-boat.y;
 float envelope=exp(-.00034*offset*offset);
 v.y+=envelope*(flood.x+offset*flood.y);
}
`
