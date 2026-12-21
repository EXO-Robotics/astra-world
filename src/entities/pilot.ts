import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { V, metal, gold, white, dark, bronze, blue, kit, cyl, box } from './model-kit.ts'

// The pilot is attached to the helm, never left in the empty skiff.
export function pilot() {
  const { put, tube, build } = kit()
  put(new RoundedBoxGeometry(0.65, 0.66, 0.42, 2, 0.14), dark, 0, 1.235, 0.865)
  put(new RoundedBoxGeometry(0.57, 0.19, 0.41, 2, 0.08), white, 0, 1.49, 0.842)
  const glove = metal(0x202535, 0.08, 1)
  const fabric = metal(0xf0e3ce, 0.035, 1)
  for (const s of [-1, 1]) {
    const x = 0.49 * s
    const sleeve = (z: number, r: number, h: number, m: T.Material) => {
      put(cyl(r, r * 0.97, h).rotateX(-Math.PI / 2), m, x, 1.01, z)
    }
    // Padded elbow and upper arm curve into the seat under the camera.
    tube(
      [new V(x, 1.01, 0.25), new V(x, 1.02, 0.46), new V(0.415 * s, 1.16, 0.65), new V(0.284 * s, 1.48, 0.8)],
      0.142,
      fabric,
    )
    tube(
      [new V(0.36 * s, 1.072, 0.42), new V(0.286 * s, 1.19, 0.58), new V(0.205 * s, 1.49, 0.664)],
      0.024,
      dark,
    )
    put(new T.SphereGeometry(0.161, 16, 12), bronze, x, 1.017, 0.397)
    sleeve(0.352, 0.156, 0.045, gold)
    sleeve(0.307, 0.147, 0.025, glove)
    sleeve(-0.09, 0.128, 0.85, fabric)
    for (let i = 0; i < 9; i++) {
      const z = 0.3 - i * 0.081
      sleeve(z, 0.137, 0.065, fabric)
      sleeve(z - 0.04, 0.13, 0.009, bronze)
    }
    sleeve(-0.394, 0.142, 0.129, bronze)
    for (const z of [-0.452, -0.376, -0.341]) sleeve(z, 0.145, 0.018, gold)
    sleeve(-0.485, 0.113, 0.09, glove)
    sleeve(-0.52, 0.111, 0.018, blue)
    tube(
      [
        new V(0.36 * s, 1.072, 0.44),
        new V(0.339 * s, 1.085, -0.05),
        new V(0.351 * s, 1.083, -0.29),
        new V(0.401 * s, 1.077, -0.39),
      ],
      0.024,
      dark,
    )
    put(new RoundedBoxGeometry(0.14, 0.054, 0.105, 2, 0.02), dark, x, 1.153, -0.393)
    for (let j = 0; j < 5; j++)
      put(box(0.014, 0.005, 0.05), j === 4 ? gold : blue, x + (j - 2) * 0.021, 1.181, -0.393)
    put(new RoundedBoxGeometry(0.195, 0.156, 0.223, 2, 0.065), glove, x, 1.024, -0.617)
    put(new RoundedBoxGeometry(0.15, 0.046, 0.095, 1, 0.023), white, x, 1.095, -0.6)
    for (let i = 0; i < 4; i++) {
      const fx = x + (i - 1.5) * 0.045
      put(new RoundedBoxGeometry(0.044, 0.132, 0.097, 2, 0.02), glove, fx, 1.007, -0.712)
      put(new RoundedBoxGeometry(0.036, 0.019, 0.042, 1, 0.009), bronze, fx, 1.074, -0.711)
    }
    put(
      new T.SphereGeometry(0.046, 10, 8).scale(1, 1, 1.81).rotateY(-s * 0.38),
      glove,
      x - s * 0.096,
      0.982,
      -0.63,
    )
  }
  return build()
}
