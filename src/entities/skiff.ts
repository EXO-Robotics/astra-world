import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glowSprite } from '../world/weather.ts'
import { water } from '../rendering/surfaces.ts'
import { V, metal, gold, white, dark, bronze, light, blue, kit, cyl, box } from './model-kit.ts'

export function boat() {
  const { put, tube, build } = kit()
  function rim(y: number, s: number) {
    return Array.from({ length: 101 }, (_, i) => {
      const a = (i * Math.PI) / 50
      return new V(1.28 * Math.sin(a) * s, y + 0.22 * Math.cos(a) ** 4, -3 * Math.cos(a) * s)
    })
  }
  // The coolant surface meets the liner below the gunwale. A submerged
  // heat exchanger and intake ribs give the refracted image a depth cue.
  for (let i = -10; i <= 10; i++) {
    const z = i * 0.17
    put(box(1.55 - 0.11 * z * z, 0.026, 0.037), bronze, 0, 0.34, z)
  }
  for (const s of [-1, 1]) {
    for (const x of [0.29, 0.68]) {
      put(box(0.06, 0.046, 3.63), dark, x * s, 0.357, 0)
      put(box(0.024, 0.014, 3.58), blue, x * s, 0.384, 0)
    }
    put(cyl(0.081, 0.095, 0.19), gold, 1.148 * s, 0.856, -0.67)
    put(cyl(0.06, 0.081, 0.023), dark, 1.148 * s, 0.957, -0.67)
    tube(
      [
        new V(1.16 * s, 0.869, -0.67),
        new V(0.94 * s, 0.9, -0.67),
        new V(0.77 * s, 0.989, -0.67),
        new V(0.3 * s, 0.989, -0.67),
      ],
      0.043,
      bronze,
    )
    for (const x of [0.33, 0.63, 0.69, 0.71, 0.77])
      put(cyl(0.057, 0.057, 0.017).rotateZ(1.571), gold, x * s, 0.989, -0.67)
  }
  for (const r of [0.147, 0.19, 0.23]) {
    put(new T.TorusGeometry(r, 0.016, 6, 32).rotateX(Math.PI / 2), r === 0.19 ? blue : gold, 0, 0.385, -0.98)
  }
  put(cyl(1, 0.78, 0.74).scale(1.32, 1, 3.07), dark, 0, -0.05)
  const liner = metal(0x16404a, 0.48)
  liner.side = T.DoubleSide
  put(new T.CylinderGeometry(1, 0.84, 0.66, 72, 1, true).scale(1.24, 1, 2.9), liner, 0, 0.46)
  put(cyl(1, 1, 0.09).scale(1.17, 1, 2.75), liner, 0, 0.28)
  put(new T.RingGeometry(0, 1, 84, 27).rotateX(-Math.PI / 2).scale(1.23, 1, 2.88), water, 0, 0.59)
  tube(rim(0.61, 0.925), 0.025, gold)
  tube(rim(0.64, 0.93), 0.012, blue)
  tube(rim(0.44, 1), 0.16, dark)
  tube(rim(0.77, 1), 0.15, white)
  tube(rim(0.89, 1), 0.057, gold)
  tube(rim(0.735, 0.89), 0.019, blue)
  for (const p of rim(0.8, 1).filter((_, i) => i % 4 === 0)) {
    const a = Math.atan2(p.x * 2.35, p.z)
    put(new RoundedBoxGeometry(0.091, 0.34, 0.35, 1, 0.043), bronze, p.x, p.y, p.z, a)
    put(new RoundedBoxGeometry(0.101, 0.075, 0.365, 1, 0.03), gold, p.x, p.y + 0.136, p.z, a)
    put(cyl(0.036, 0.038, 0.022), dark, p.x, p.y + 0.183, p.z)
    put(box(0.044, 0.006, 0.009), bronze, p.x, p.y + 0.194, p.z, a)
  }
  for (const sign of [-1, 1]) {
    const line = []
    for (let i = 0; i <= 24; i++) {
      const a = 0.14 + i * 0.036
      line.push(new V(sign * 1.28 * Math.sin(a), 1.1 + 0.26 * Math.sin((i * Math.PI) / 24), -3 * Math.cos(a)))
    }
    tube(line, 0.029, gold)
    for (const p of [line[0], line[12], line[24]])
      put(cyl(0.035, 0.05, p.y - 0.78), dark, p.x, (p.y + 0.78) / 2, p.z)
  }
  // Recessed bow light, louvered bronze housing and two guard lamps.
  put(new RoundedBoxGeometry(0.52, 0.36, 0.42, 2, 0.04), dark, 0, 1, -2.87)
  put(new RoundedBoxGeometry(0.56, 0.036, 0.46, 1, 0.018), gold, 0, 1.18, -2.87)
  put(box(0.41, 0.11, 0.032), blue, 0, 1.065, -2.65)
  for (let i = -5; i <= 5; i++) put(box(0.012, 0.145, 0.022), bronze, 0.038 * i, 1.06, -2.625)
  for (let i = 0; i < 4; i++) put(box(0.4, 0.012, 0.018), gold, 0, 0.87 + i * 0.03, -2.65)
  for (const sign of [-1, 1]) {
    const x = sign * 0.7
    put(cyl(0.076, 0.112, 0.45), bronze, x, 1.12, -2.51)
    put(cyl(0.078, 0.078, 0.18), light, x, 1.4, -2.51)
    put(cyl(0.052, 0.113, 0.072), gold, x, 1.52, -2.51)
    for (let i = 0; i < 4; i++) put(cyl(0.087, 0.087, 0.009), dark, x, 1.31 + i * 0.06, -2.51)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      put(cyl(0.006, 0.006, 0.19), bronze, x + 0.082 * Math.sin(a), 1.4, -2.51 + 0.082 * Math.cos(a))
    }
    tube(
      [
        new V(sign * 0.28, 1, -2.8),
        new V(sign * 0.48, 0.98, -2.46),
        new V(sign * 0.8, 0.82, -1.73),
        new V(sign * 0.88, 0.6, -1.45),
      ],
      0.046,
      dark,
    )
  }
  // Sealed outboard with a shielded impeller and paired coolant returns.
  // Reuse hull materials so only the rotating impeller needs a new draw.
  const casing = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r)
  put(casing(0.83, 0.64, 0.74, 0.117), dark, 0, 0.796, 2.85)
  put(casing(0.97, 0.6, 0.824, 0.142), white, 0, 1.165, 2.85)
  put(casing(1.012, 0.434, 0.852, 0.106), bronze, 0, 1.154, 2.836)
  put(casing(1.013, 0.39, 0.864, 0.097), dark, 0, 1.154, 2.833)
  put(casing(0.79, 0.109, 0.58, 0.054), gold, 0, 1.444, 2.851)
  put(casing(0.76, 0.108, 0.55, 0.052), dark, 0, 1.464, 2.851)
  for (let i = -4; i <= 4; i++) put(casing(0.034, 0.041, 0.39, 0.016), bronze, 0.073 * i, 1.516, 2.855)
  for (const sign of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      put(box(0.146, 0.019, 0.046).rotateX(-0.46), bronze, sign * 0.348, 1.154 + 0.043 * i, 2.389)
      put(box(0.128, 0.015, 0.008), i === 0 ? blue : gold, sign * 0.348, 1.161 + 0.043 * i, 2.373)
    }
    put(casing(0.068, 0.68, 0.116, 0.028), gold, sign * 0.249, 1.117, 2.442)
    for (const y of [0.868, 1.392]) {
      put(cyl(0.025, 0.025, 0.02).rotateX(Math.PI / 2), dark, sign * 0.249, y, 2.378)
      put(box(0.029, 0.005, 0.005).rotateZ(0.74), bronze, sign * 0.249, y, 2.366)
    }
    tube(
      [
        new V(sign * 0.314, 0.842, 2.58),
        new V(sign * 0.379, 0.784, 2.28),
        new V(sign * 0.48, 0.525, 2),
        new V(sign * 0.609, 0.351, 1.7),
      ],
      0.047,
      dark,
    )
    for (let i = 0; i < 4; i++)
      put(
        cyl(0.06, 0.06, 0.025).rotateX(1.06),
        i === 2 ? blue : gold,
        sign * 0.327,
        0.831 - 0.015 * i,
        2.472 - 0.03 * i,
      )
    put(casing(0.142, 0.39, 0.134, 0.046), bronze, sign * 0.371, 0.641, 2.605)
  }
  put(cyl(0.239, 0.241, 0.074).rotateX(Math.PI / 2), dark, 0, 1.151, 2.385)
  for (const [r, size, m] of [
    [0.224, 0.017, gold],
    [0.192, 0.006, blue],
    [0.166, 0.012, bronze],
  ] as const)
    put(new T.TorusGeometry(r, size, 6, 40), m, 0, 1.151, 2.349)
  put(cyl(0.056, 0.045, 0.062).rotateX(Math.PI / 2), gold, 0, 1.151, 2.326)
  put(cyl(0.025, 0.024, 0.013).rotateX(Math.PI / 2), blue, 0, 1.151, 2.291)
  const group = build()
  const vanes = Array.from({ length: 9 }, (_, i) =>
    box(0.039, 0.125, 0.009)
      .rotateY(0.37)
      .translate(0.011, 0.098, 0)
      .rotateZ((i * Math.PI * 2) / 9),
  )
  const rotor = new T.Mesh(mergeGeometries(vanes), gold)
  rotor.name = 'Coolant impeller'
  rotor.position.set(0, 1.151, 2.336)
  group.add(rotor)
  for (const m of group.children) m.receiveShadow = true
  for (const sign of [-1, 1]) {
    const lamp = glowSprite(0xffab48, 1.22)
    lamp.position.set(sign * 0.7, 1.41, -2.395)
    group.add(lamp)
    const pool = new T.PointLight(0xffab58, 0.76, 2.1)
    pool.position.copy(lamp.position)
    group.add(pool)
  }
  return group
}
