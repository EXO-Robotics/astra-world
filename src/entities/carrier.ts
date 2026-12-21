import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { V, gold, white, dark, bronze, filament, light, blue, bayFinish, kit, cyl, box } from './model-kit.ts'

// The skiff launches through a pressure tunnel under a swept twin prow.
export function carrier() {
  const { put, tube, build } = kit()
  const alloy = bayFinish(0xc9d0cd, 0.38, 0.88),
    steel = bayFinish(0x62748a, 0.67, 0.72),
    recess = bayFinish(0x1c252e, 0.32, 1)
  const strut = bayFinish(0xb97c45, 0.77, 0.57),
    paint = bayFinish(0xe9bb78, 0.15, 0.96)
  const glow = filament(0xffb864, 5.1),
    blue = filament(0x44d6ff, 2.3)
  const red = bayFinish(0xbf3e28, 0.31, 0.93),
    ice = filament(0xbcf4ff, 3.6)
  const amber = filament(0xff6324, 3.8)
  const mid = 2.38
  function arc(r: number, width: number, z: number, depth: number, a: number, b: number, m: T.Material) {
    const s = new T.Shape()
    s.absarc(0, 0, r + width, a, b, false)
    s.absarc(0, 0, r, b, a, true)
    s.closePath()
    put(
      new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 }).scale(1, 0.88, 1),
      m,
      0,
      mid,
      z,
    )
  }
  function lug(r: number, a: number, z: number, w: number, h: number, d: number, m: T.Material) {
    put(box(h, w, d).rotateZ(a), m, r * Math.cos(a), mid + r * 0.88 * Math.sin(a), z)
  }
  put(box(10.7, 0.29, 16.5), recess, 0, -0.62)
  // Ribbed pressure hull. Hundreds of little pieces are baked by finish.
  for (let j = 0; j < 6; j++) {
    const z = -8.14 + 2.69 * j
    arc(5.32, 0.16, z, 2.72, -0.76, Math.PI + 0.76, recess)
    arc(4.73, 0.6, z, 0.27, -0.76, Math.PI + 0.76, steel)
    arc(4.9, 0.1, z + 0.27, 0.04, -0.76, Math.PI + 0.76, alloy)
    arc(4.79, 0.031, z + 0.266, 0.078, -0.76, Math.PI + 0.76, strut)
    arc(4.73, 0.04, z + 0.019, 0.028, -0.76, Math.PI + 0.76, paint)
    for (const sign of [-1, 1]) {
      // Repeating pressure joints. The copper band seats the two shells.
      for (const h of [0, 1, 2]) {
        const angle = 0.282 + h * 0.157
        lug(4.68, sign === 1 ? angle : Math.PI - angle, z + 0.14, 0.39, 0.24, 0.38, steel)
        lug(4.53, sign === 1 ? angle : Math.PI - angle, z + 0.14, 0.26, 0.09, 0.25, strut)
      }
      for (let i = 0; i < 4; i++) {
        const a = 0.25 + i * 0.063
        lug(5.06, sign === 1 ? a : Math.PI - a, z + 1.51, 0.08, 0.17, 2.45, i === 2 ? strut : recess)
      }
    }
    for (let k = -3; k < 19; k++) {
      const a = (k * Math.PI) / 16
      if (k < 0 || k > 16 || k % 4 !== 0)
        arc(5.19, 0.11, z + 0.41, 2.13, a + 0.008, a + 0.189, k % 3 ? steel : alloy)
      if (k % 2 === 0) lug(4.75, a, z + 0.18, 0.16, 0.1, 0.42, alloy)
      if (k === 1 || k === 15 || k === 6 || k === 10 || k === 0 || k === 16) {
        lug(4.82, a, z + 1.4, 0.55, 0.45, 2.64, recess)
        for (let b = 0; b < 3; b++) {
          const center = z + 0.57 + b * 0.75
          lug(4.58, a, center, 0.319, 0.096, 0.708, steel)
          lug(4.51, a, center, 0.25, 0.067, 0.652, recess)
          lug(4.46, a, center, k % 2 ? 0.14 : 0.092, 0.055, 0.57, k % 2 ? ice : blue)
          for (const d of [-1, 1]) lug(4.44, a + d * 0.029, center, 0.021, 0.041, 0.66, strut)
        }
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    put(box(10, 0.086, 0.91), i % 2 ? recess : steel, 0, -0.45, -7.5 + i)
    for (const side of [-1, 1]) {
      put(box(1.53, 0.06, 0.79), recess, 3.07 * side, -0.38, -7.5 + i)
      for (let k = 0; k < 6; k++)
        put(box(1.52, 0.05, 0.044), steel, 3.07 * side, -0.344, -7.82 + i + k * 0.12)
      put(
        box(0.29, 0.042, 0.7).rotateY(-side * 0.5),
        i % 3 === 0 ? amber : ice,
        1.99 * side,
        -0.355,
        -7.52 + i,
      )
    }
  }
  // Triple-lipped iris with inset lamps, removable tiles and locking dogs.
  arc(3.97, 1.45, -8.34, 0.56, -0.85, Math.PI + 0.85, recess)
  arc(3.92, 0.09, -7.74, 0.08, -0.85, Math.PI + 0.85, blue)
  arc(4.23, 0.11, -7.7, 0.08, -0.85, Math.PI + 0.85, steel)
  for (let i = -4; i < 24; i++) {
    const a = (i * Math.PI) / 20
    arc(4.37, 0.64, -7.74, 0.22, a + 0.008, a + 0.15, i % 7 === 0 ? red : alloy)
    arc(4.43, 0.066, -7.51, 0.04, a + 0.016, a + 0.142, steel)
    lug(4.115, a, -7.64, 0.34, 0.08, 0.12, i % 2 ? ice : steel)
    if (i % 4 === 2) {
      lug(4.7, a, -7.43, 0.42, 0.88, 0.3, steel)
      for (let j = -2; j <= 2; j++)
        lug(4.69 + j * 0.107, a, -7.26, 0.32, 0.057, 0.08, j === 2 ? amber : recess)
    }
  }
  for (const side of [-1, 1]) {
    put(box(0.21, 0.14, 16.2), steel, side * 1.56, -0.34)
    put(box(0.06, 0.04, 16.2), blue, side * 1.56, -0.257)
    for (let k = 0; k < 3; k++) {
      const x = side * (4.13 + 0.17 * k)
      tube(
        [new V(x, 1.1, -7.4), new V(x, 1.5, -6), new V(x, 1.3, -3), new V(x, 0.93, 1), new V(x, 1, 6)],
        0.088,
        k === 2 ? alloy : steel,
      )
    }
    for (let i = 0; i < 5; i++) {
      const z = -5.95 + 2.69 * i
      put(new RoundedBoxGeometry(0.61, 1.44, 1.86, 2, 0.12), alloy, side * 4.03, 0.34, z)
      // Foot, heat shield, latches and a removable grille on each pump.
      put(new RoundedBoxGeometry(0.82, 0.23, 2.04, 1, 0.069), steel, side * 4.04, -0.31, z)
      put(new RoundedBoxGeometry(0.73, 0.074, 1.78, 1, 0.022), strut, side * 4.01, 1.075, z)
      for (const end of [-1, 1]) {
        put(box(0.16, 1.09, 0.079), steel, side * 3.7, 0.34, z + end * 0.799)
        for (const rise of [-0.09, 0.76])
          put(
            new T.CylinderGeometry(0.039, 0.039, 0.073, 6).rotateZ(Math.PI / 2),
            strut,
            side * 3.613,
            rise,
            z + end * 0.8,
          )
        put(box(0.19, 0.28, 0.114), recess, side * 3.639, 0.63, z + end * 0.65)
      }
      put(new RoundedBoxGeometry(0.21, 0.24, 1.37, 1, 0.05), recess, side * 3.64, 0.796, z)
      put(box(0.123, 0.091, 1.14), glow, side * 3.556, 0.8, z)
      for (let j = -3; j <= 3; j++) put(box(0.086, 0.189, 0.024), strut, side * 3.49, 0.796, z + j * 0.164)
      for (let j = 0; j < 5; j++)
        put(box(0.046, 0.095, 0.054).rotateX(0.47), paint, side * 3.69, -0.231, z + 0.41 + j * 0.068)
      put(box(0.086, 0.98, 1.51), recess, side * 3.72, 0.34, z)
      for (let k = 0; k < 6; k++) {
        put(box(0.123, 0.055, 1.31).rotateZ(side * 0.16), steel, side * 3.68, -0.07 + k * 0.117, z)
      }
    }
    // Swept external stabilizers and armored engines extend past the hatch.
    put(box(11, 0.94, 15).rotateY(side * 0.44), steel, side * 13.64, 2.88, -1)
    put(box(6, 0.56, 16).rotateY(side * 0.41), alloy, side * 11.5, 3.41, -1)
    put(cyl(1.42, 1.96, 21).rotateX(-Math.PI / 2), alloy, side * 6.55, 1.65, -3.4)
    for (let j = 0; j < 6; j++) {
      put(
        cyl(1.59, 1.61, 0.24).rotateX(-Math.PI / 2),
        j === 3 ? blue : steel,
        side * 6.55,
        1.65,
        -12.8 + j * 0.56,
      )
    }
  }
  // Raised service identification painted onto the pressure wall.
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0f1e28'
  ctx.fillRect(0, 0, 768, 256)
  ctx.fillStyle = '#e7a349'
  ctx.fillRect(21, 18, 8, 220)
  ctx.font = 'bold 184px sans-serif'
  ctx.fillText('07', 52, 199)
  ctx.fillStyle = '#bbced2'
  ctx.font = 'bold 61px sans-serif'
  ctx.fillText('L A U N C H', 334, 108)
  ctx.font = 'bold 31px sans-serif'
  ctx.fillText('ASTRA    /    SKIFF  BAY', 336, 177)
  for (let j = 0; j < 11; j++) ctx.fillRect(337 + j * 32, 208, 19, 9)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const plaque = new T.MeshBasicMaterial({ map })
  for (const side of [-1, 1]) {
    for (const z of [-4.45, 0.93]) {
      put(new RoundedBoxGeometry(0.18, 0.68, 1.98, 1, 0.049), steel, side * 4.64, 1.77, z)
      put(new T.PlaneGeometry(1.86, 0.62), plaque, side * 4.538, 1.77, z, (-side * Math.PI) / 2)
    }
    for (let i = 0; i < 5; i++) {
      const z = -7.15 + i * 2.69
      put(box(0.38, 1.85, 0.17), steel, side * 4.42, 0.59, z)
      put(new T.CylinderGeometry(0.16, 0.16, 0.14, 18).rotateZ(Math.PI / 2), strut, side * 4.19, 1.25, z)
      put(box(0.109, 1.13, 0.073), amber, side * 4.196, 0.36, z)
    }
  }
  const ship = build()
  const seal = new T.MeshBasicMaterial({ color: 0x63faff })
  const doors = [-1, 1].map((side) => {
    const d = kit()
    d.put(box(5.43, 8.5, 0.33), recess, side * 2.72, mid)
    for (let i = -3; i <= 3; i++) {
      d.put(new RoundedBoxGeometry(4.83, 1.025, 0.19, 2, 0.082), steel, side * 2.82, mid + i * 1.09, 0.24)
      d.put(box(4.61, 0.052, 0.046), alloy, side * 2.83, mid + i * 1.09 + 0.344, 0.33)
      for (let k = 0; k < 7; k++)
        d.put(
          box(0.085, 0.45, 0.03).rotateZ(-side * 0.52),
          i % 3 ? recess : red,
          side * (2.2 + 0.19 * k),
          mid + i * 1.09,
          0.353,
        )
    }
    d.put(box(0.37, 7.9, 0.23), alloy, side * 0.21, mid, 0.32)
    d.put(box(0.053, 7.95, 0.09), seal, side * 0.082, mid, 0.445)
    for (const [r, w, m] of [
      [1.33, 0.16, recess],
      [1.24, 0.06, ice],
      [1.04, 0.16, alloy],
      [0.89, 0.1, red],
      [0.68, 0.19, recess],
      [0.61, 0.044, seal],
    ] as const) {
      d.put(
        new T.RingGeometry(r, r + w, 40, 1, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI),
        m,
        side * 0.055,
        mid,
        0.53,
      )
    }
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * Math.PI) / 12 - Math.PI / 2
      const x = side * (0.055 + 1.426 * Math.cos(a)),
        y = mid + 1.426 * Math.sin(a)
      d.put(new T.CylinderGeometry(0.039, 0.048, 0.035, 6).rotateX(Math.PI / 2), strut, x, y, 0.55)
      d.put(
        box(0.19, 0.029, 0.07).rotateZ(a * side),
        i % 3 ? steel : glow,
        side * (0.055 + 1.17 * Math.cos(a)),
        mid + 1.17 * Math.sin(a),
        0.552,
      )
    }
    d.put(new T.CylinderGeometry(0.27, 0.27, 0.13, 32).rotateX(Math.PI / 2), strut, side * 0.36, mid, 0.531)
    d.put(
      new T.CylinderGeometry(0.208, 0.208, 0.15, 32).rotateX(Math.PI / 2),
      recess,
      side * 0.36,
      mid,
      0.541,
    )
    for (let k = -1; k <= 1; k++) d.put(box(0.211, 0.035, 0.035), glow, side * 0.36, mid + 0.077 * k, 0.625)
    const door = d.build()
    ship.add(door)
    return door
  })
  return { ship, doors, seal }
}

// The brass-tipped runner travels on the port rail, alongside the skiff.
// The leading pad gives the flight lead a real surface to jump from.
export function boardingSled() {
  const { put, build } = kit()
  for (let j = 0; j < 8; j++) {
    const z = -(0.15 + j * 0.7)
    put(new RoundedBoxGeometry(1.27, 0.16, 0.69, 1, 0.035), dark, 0, -0.095, z)
    put(box(1.17, 0.026, 0.62), bronze, 0, -0.017, z)
    for (let k = 0; k < 7; k++) put(box(0.94, 0.026, 0.06), dark, 0, -0.009, z - 0.261 + k * 0.085)
    for (const s of [-1, 1]) {
      put(box(0.054, 0.021, 0.61), j === 7 ? light : blue, s * 0.564, -0.001, z)
      put(cyl(0.036, 0.035, 0.035), white, s * 0.49, -0.003, z + 0.28)
    }
    if (j > 5)
      for (let k = -2; k <= 2; k++) put(box(0.077, 0.011, 0.27).rotateY(-0.53), gold, 0.172 * k, 0.005, z)
  }
  for (const s of [-1, 1]) {
    put(box(0.098, 0.21, 5.62), white, s * 0.557, -0.218, -2.59)
    put(box(0.062, 0.04, 5.44), gold, s * 0.608, -0.184, -2.59)
    for (let i = 0; i < 4; i++) {
      put(box(0.17, 0.41, 0.38), dark, s * 0.46, -0.413, -0.65 - 1.33 * i)
      put(box(0.21, 0.054, 0.4), light, s * 0.46, -0.61, -0.65 - 1.33 * i)
    }
  }
  return build()
}
