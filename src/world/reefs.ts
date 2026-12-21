import * as T from 'three'
import { submerged } from '../entities/submerged.ts'

const tau = Math.PI * 2
const V = T.Vector3

// A section describes radius, height and brightness. Running the radius
// back inwards at the lip makes a real bowl or chimney with a shadowed well.
type Section = [number, number, number]

export function barrierReefs() {
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    finish: number[] = []
  let state = 2041
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const pick = (palette: number[]) => palette[Math.floor(rand() * palette.length)]
  const stone = [0x0c4859, 0x115569, 0x207776, 0x0d6671]
  const plate = [0x32e6ad, 0xf36b52, 0xffb730, 0x42ece4, 0xea4c91]
  const fans = [0xff6933, 0xff3961, 0xffae32, 0xad64f2, 0xff5caa]
  const tint = new T.Color()
  function vertex(x: number, y: number, z: number, light: number, glow: number) {
    points.push(x, y, z)
    colors.push(tint.r * light, tint.g * light, tint.b * light)
    finish.push(glow > 0 ? 0.47 : 0.83, 0.015, glow)
  }
  // Adjacent rings share vertices; radial and longitudinal normals follow
  // the actual displacement, including undersides and internal cavity walls.
  function join(start: number, n: number) {
    for (let j = 0; j < n; j++) {
      const a = start + j,
        b = start + ((j + 1) % n)
      indices.push(a, b, a + n, b, b + n, a + n)
    }
  }
  function form(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    tone: number,
    profile: Section[],
    n: number,
    crag = false,
  ) {
    const phase = rand() * tau,
      bend = rand() - 0.5,
      lean = rand() - 0.5
    tint.setHex(tone)
    profile.forEach(([r, h, value], i) => {
      const start = points.length / 3
      for (let j = 0; j < n; j++) {
        const angle = (tau * j) / n
        const rough = Math.cos(3 * angle + phase + h * 0.64) + 0.7 * Math.sin(5 * angle + h * 2)
        const radius = r * (1 + (crag ? 0.14 : 0.08) * rough)
        const px = Math.sin(angle) * radius,
          pz = Math.cos(angle) * radius
        const ripple = crag ? 0.07 * Math.cos(5 * angle + phase) : 0.12 * Math.cos(4 * angle + phase)
        vertex(
          x + rx * (px + 0.44 * bend * h),
          y + ry * (h + r * ripple + 0.13 * lean * px),
          z + rz * (pz + 0.4 * lean * h),
          value * (1 + 0.1 * rough),
          crag ? 0 : 0.19,
        )
      }
      if (i) join(start - n, n)
    })
  }
  const cliff: Section[] = [
    [0, -1, 0.23],
    [0.52, -0.89, 0.42],
    [0.96, -0.34, 0.55],
    [0.82, 0.17, 0.69],
    [1, 0.42, 0.56],
    [0.91, 0.72, 0.84],
    [0.67, 0.91, 1],
    [0, 1, 1],
  ]
  const cup: Section[] = [
    [0, -0.78, 0.34],
    [0.48, -0.49, 0.62],
    [1, 0.48, 1],
    [0.98, 0.8, 1.7],
    [0.76, 0.55, 1.12],
    [0.28, 0.04, 0.54],
    [0, 0, 0.32],
  ]
  const sponge: Section[] = [
    [0, -0.12, 0.28],
    [0.66, 0, 0.45],
    [0.98, 0.72, 0.9],
    [1, 1, 1.55],
    [0.64, 1, 1.85],
    [0.51, 0.73, 0.35],
    [0, 0.5, 0.08],
  ]
  function rock(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    form(x, y, z, rx, ry, rz, pick(stone), cliff, 11, true)
  }
  function shelves(x: number, y: number, z: number, r: number) {
    const tone = pick(plate)
    for (let k = 0; k < 3; k++) {
      const w = r * (1 - 0.17 * k)
      form(x + rand() * r * 0.4, y + 0.36 * r * k, z + k * r * 0.19, w, w * 0.32, w * 0.83, tone, cup, 12)
    }
  }
  function chimneys(x: number, y: number, z: number, r: number) {
    const tone = pick(fans)
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4,
        spread = r * Math.sqrt(k)
      const w = r * (0.58 + 0.48 * rand())
      form(
        x + Math.cos(a) * spread,
        y,
        z + Math.sin(a) * spread,
        w,
        w * (1.9 + rand() * 2.6),
        w,
        tone,
        sponge,
        8,
      )
    }
  }
  // Antler branches have tapered round cross-sections perpendicular to their
  // growth direction. Forks rotate out of plane and tips close to pale buds.
  function antler(base: T.Vector3, axis: T.Vector3, length: number, r: number, level: number, tone: number) {
    const xAxis = new V(0, 0, 1).cross(axis).normalize()
    const zAxis = xAxis.clone().cross(axis)
    const end = base.clone().addScaledVector(axis, length)
    const start = points.length / 3,
      n = 5
    tint.setHex(tone)
    const light = 1.28 - 0.25 * level
    for (let i = 0; i < (level ? 2 : 3); i++) {
      for (let j = 0; j < n; j++) {
        const angle = (j * tau) / n,
          w = i === 0 ? r : i === 1 ? r * 0.73 : 0
        const p = i === 0 ? base.clone().addScaledVector(axis, -r * 0.58) : end.clone()
        if (i === 2) p.addScaledVector(axis, r)
        p.addScaledVector(xAxis, w * Math.sin(angle)).addScaledVector(zAxis, w * Math.cos(angle))
        vertex(p.x, p.y, p.z, light + i * 0.35, 0.22)
      }
      if (i) join(start + (i - 1) * n, n)
    }
    if (level) {
      for (const side of [-1, 1]) {
        const dir = axis
          .clone()
          .addScaledVector(xAxis, side * (0.46 + rand() * 0.66))
          .addScaledVector(zAxis, rand() * 0.96 - 0.48)
        dir.y += 0.33
        antler(end, dir.normalize(), length * (0.59 + rand() * 0.23), r * 0.74, level - 1, tone)
      }
    }
  }
  function coral(x: number, y: number, z: number, size: number) {
    const axis = new V(rand() - 0.5, 1, rand() * 0.48 - 0.24).normalize()
    antler(new V(x, y, z), axis, size, 0.19 * size, 3, pick(fans))
  }
  // The two ridges wind behind the skyline and back out towards the near
  // hemisphere. Split each into crags, projecting ledges and natural stacks.
  // Leave a channel below the rock roots for the reef shark patrol.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 15; i++) {
      const f = i / 14,
        a = side * 0.72 + f * 8
      const x = side * (62 + 109 * f + 4 * Math.sin(a * 2))
      const crest = -75 + 33 * f + 14 * Math.sin(a) + rand() * 11
      const z = 61 + 34 * Math.cos(a) - 53 * f
      const h = 10 + 11 * Math.sin(f * Math.PI) + rand() * 7
      rock(x, crest - h * 0.67, z, 19, h, 22)
      rock(x + side * 5, crest - h * 0.25, z + 14, 12, 0.73 * h, 12)
      const ledge = crest - h * 0.08
      shelves(x, ledge, z + 22, 6 + rand() * 5)
      if (i % 2) {
        coral(x + side * 5, crest + h * 0.2, z + 14, 6 + rand() * 5)
        chimneys(x - side * 5, crest - 4, z + 20, 2.35)
      } else {
        chimneys(x + side * 6, crest + h * 0.16, z + 16, 2.9)
        coral(x - side * 3, ledge - 1, z + 22, 5 + rand() * 3)
      }
    }
    // Detached sea stacks beyond the lagoon. Lower contrast at distance,
    // with clear water gaps between each crown and the foreground gardens.
    for (let i = 0; i < 6; i++) {
      const x = side * (76 + 17 * i),
        z = -63 + 20 * Math.sin(i * 1.7 + side)
      const h = 18 + rand() * 22,
        y = -64 + rand() * 28
      rock(x, y, z, 17, h, 19)
      shelves(x, y + h * 0.49, z + 13, 9)
      coral(x, y + h * 0.78, z + 6, 8)
    }
    // Foreground fingers extend towards the viewer on either side, clear
    // of the palace gate and the shark channel beneath the breakwater.
    for (let i = 0; i < 4; i++) {
      const x = side * (68 + i * 11),
        z = 97 + i * 9,
        y = -83 + 6 * i + side * 4
      rock(x, y, z, 13, 12, 15)
      shelves(x, y + 2, z + 11, 7)
      if (i % 2) coral(x, y + 8, z + 4, 8)
      else chimneys(x, y + 7, z + 4, 2.7)
    }
  }
  // Tapered bedrock under the crown, including the near edge of the quay.
  for (let i = 0; i < 19; i++) {
    const a = (tau * i) / 19
    const x = 51 * Math.sin(a),
      z = 61 + 51 * Math.cos(a)
    rock(x, -88, z, 15, 9 + rand() * 6, 14)
    if (i % 2 === 0) shelves(x, -91, z + 9, 4)
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('albedo', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('finish', new T.Float32BufferAttribute(finish, 3))
  geometry.computeVertexNormals()
  const reef = submerged(geometry, 480)
  reef.name = 'Coral gardens'
  return reef
}
