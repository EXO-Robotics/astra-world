import * as T from 'three'
import { bearing } from '../simulation/gravity-anomaly.ts'
import { tuning } from '../core/config.ts'
const V = T.Vector3
import { liquidFraction } from '../simulation/boiling.ts'
// Vent, ocean contact, diameter fraction, period and cycle offset.
export const funnels = [
  [-89, -181, -85, -188, 1, 14, -0.14],
  [132, -200, 192, -59, 0.76, 16, 0.27],
  [-278, -228, -62, -397, 0.64, 18, 0.066],
  [278, 65, 266, -86, 0.94, 20, 0.79],
  [-190, 177, -27, -60, 0.52, 15, 0.33],
  [145, 290, 155, -20, 0.85, 17, 0.94],
]
export function createFalls(home: T.Vector3, getSupply: () => number) {
  return funnels.map(([x, z, sx, sz, span, period, offset], i) => {
    const foot = new V(x, 0, z)
    const normal = new V(sx - home.x, 0, sz - home.z)
    normal.y = -Math.sqrt(250 ** 2 - normal.lengthSq())
    const root = new V()
    let tide = 0
    const phase = (t: number) => (((t / period + offset) % 1) + 1) % 1
    // The vortex converges at the foot and lashes back and forth above it.
    // Falling water retains more inertia than the ascending wisps.
    function spine(h: number, t: number, out: T.Vector3, inertia = 1) {
      const a = 8 * h - 1.36 * t + i * 1.75
      const bend = (17 + 22 * h) * Math.sin(h * Math.PI) * inertia
      out.lerpVectors(foot, root, h ** 1.57)
      out.y = root.y * h
      const pull = 4 * h * (1 - h) * tide
      out.x += pull * bearing.x
      out.z += pull * bearing.z
      out.x += bend * (Math.sin(a) + 0.32 * Math.sin(2.4 * a + 1.37 * t))
      out.z += bend * (Math.cos(a) + 0.28 * Math.cos(2.6 * a + 0.94 * t))
      return out
    }
    function falling(t: number, out: T.Vector3) {
      const progress = Math.min(1, phase(t) / 0.84)
      const h = 1 - progress * (0.31 + 0.69 * progress)
      spine(h, t, out, 0.23)
      // Nominal maximum radius is 45 m at 150 ft. The surface loss
      // accelerates dramatically as the mass enters the superheated layer.
      const r = liquidFraction(out.y, root.y)
      return tuning.drop * 0.5 * span * r * getSupply()
    }
    return {
      setTide(amount: number) {
        tide = amount
      },
      root,
      normal,
      phase,
      spine,
      falling,
      period,
      foot,
      span,
      previous: -10,
      delta: 0,
      speed: 0,
      halfG: 0,
    }
  })
}
