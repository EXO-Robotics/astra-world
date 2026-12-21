import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stairs, heightAt } from '../core/simulation.ts'

// The silhouette and the repair work stay attached when the scene swaps
// between the distant model and the one shared climbable stair assembly.
// One opaque vertex-coloured batch per island. No extra lights or textures.
const brass = 0xe6a34e,
  steel = 0x373541,
  salt = 0x3cb4a3,
  copper = 0x994628
const porcelain = 0xffeac7,
  burnt = 0x371f1e,
  rust = 0xbd5327
const tau = 2 * Math.PI
const V = T.Vector3
const finish = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.52 })

const polar = (a: number, r: number, y: number) => new V(Math.sin(a) * r, y, Math.cos(a) * r)
export function spireDetails(site: number) {
  const pieces: T.BufferGeometry[] = []
  function part(shape: T.BufferGeometry, color: number, where: T.Vector3) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.translate(where.x, where.y, where.z)
    const positions = g.getAttribute('position')
    const rgb = new Float32Array(positions.count * 3)
    const pigment = new T.Color(color)
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i),
        x = positions.getX(i),
        z = positions.getZ(i)
      // A deposit line and heat-darkened undersides on the metalwork.
      const exposure = 0.84 + 0.14 * Math.sin(2.2 * y + 3.6 * x + z) + 0.18 * g.attributes.normal.getY(i)
      pigment.toArray(rgb, i * 3)
      for (let c = 0; c < 3; c++) rgb[i * 3 + c] *= exposure
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    pieces.push(g)
  }
  function strut(a: T.Vector3, b: T.Vector3, r: number, color: number, top = r) {
    const axis = b.clone().sub(a)
    const geometry = new T.CylinderGeometry(top, r, axis.length(), 7)
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis.normalize()))
    part(geometry, color, a.clone().lerp(b, 0.5))
  }
  function cable(path: T.Vector3[], r: number, color: number) {
    part(new T.TubeGeometry(new T.CatmullRomCurve3(path), 16, r, 5), color, new V())
  }
  if (site === 0) {
    // Haven's intact porcelain lotus cradles the central orrery.
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      const p = polar(a, 1.67, 21),
        q = polar(a + 0.34, 3.36, 22.65),
        tip = polar(a + 0.69, 3.12, 24.25)
      strut(p, q, 0.44, porcelain, 0.26)
      strut(q, tip, 0.27, porcelain, 0.018)
      cable([p, polar(a + 0.22, 3.05, 21.8), q, tip], 0.08, brass)
    }
  } else if (site === 1) {
    // Gyre's tilted copper tide wheel, pitched paddles and salt-green hubs.
    const wheel = new T.Quaternion().setFromEuler(new T.Euler(-0.74, 0.42, 0.14, 'YXZ'))
    const hub = new V(0, 25.25, 0)
    const at = (a: number, r: number) =>
      new V(r * Math.cos(a), r * Math.sin(a), 0).applyQuaternion(wheel).add(hub)
    for (const [r, w, c] of [
      [5.35, 0.175, brass],
      [4.86, 0.31, salt],
      [3.03, 0.16, copper],
    ]) {
      part(new T.TorusGeometry(r, w, 7, 68).applyQuaternion(wheel), c, hub)
    }
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24
      const paddle = new T.BoxGeometry(1.92, 0.62, 0.22)
        .rotateX(0.61)
        .rotateZ(a - 0.32)
        .applyQuaternion(wheel)
      part(paddle, i % 4 === 0 ? brass : salt, at(a, 3.98))
      strut(at(a, 4.9), at(a, 5.54), 0.085, steel)
      if (i % 4 === 0) strut(at(a, 3.07), polar(-a + 1.44, 1.86, 21.23), 0.12, brass)
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const a = side * (1.2 + 0.51 * j)
        part(new T.CylinderGeometry(0.82, 0.94, 2, 12), salt, polar(a, 6.37, 0.21))
        for (const y of [0.48, 1.17])
          part(new T.CylinderGeometry(0.925, 0.925, 0.12, 12), brass, polar(a, 6.37, y))
      }
    }
  } else if (site === 2) {
    // Flare's blackened radiator. The starboard bank has lost two chimneys.
    for (const sign of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const a = sign * (1.05 + 0.39 * i)
        const base = polar(a, 1.96, 20.96)
        const length = sign > 0 && i < 2 ? 1.45 + i * 0.93 : 5.6 + 3.74 * Math.sin(0.77 * i)
        const end = polar(a, 2.7 + 0.34 * length, 21 + length)
        const along = (t: number) => base.clone().lerp(end, t)
        strut(base, end, 0.59, burnt, 0.29)
        strut(along(0.21), along(0.81), 0.57, rust, 0.385)
        for (let j = 1; j < 9; j++) {
          const t = j * 0.094
          strut(along(t), along(t + 0.027), 0.77 - 0.34 * t, j % 3 === 0 ? brass : steel)
        }
        strut(along(0.88), end, 0.38, steel, 0.43)
        strut(along(0.965), along(0.994), 0.45, rust)
        strut(end, along(1.01), 0.32, 0x180e11)
      }
  } else {
    // Rift. A fractured two-rail arch. Ending the rails at different teeth
    // and leaving wires under tension keeps the break visible in silhouette.
    const at = (a: number, r: number) =>
      new V(r * Math.cos(a), 24.7 + r * Math.sin(a), -1.16 + 0.31 * r * Math.cos(a))
    for (let i = -3; i <= 16; i++) {
      const a = i * 0.145,
        b = a + 0.145
      if (i !== 16) strut(at(a, 5.73), at(b, 5.73), 0.24, i % 4 ? rust : steel)
      if (i !== -3) strut(at(a, 4.74), at(b, 4.74), 0.16, brass)
      strut(at(a, 4.74), at(b, 5.73), 0.098, steel)
      if (i % 3 === 0) strut(at(a, 4.56), at(a, 5.88), 0.15, rust)
    }
    for (const sign of [-1, 1]) {
      const p = at(sign === 1 ? -0.41 : 2.29, 5.25)
      strut(p, polar(sign * 2.11, 2.1, 21.1), 0.24, steel)
      const anchor = new V(sign * 6.94, 18.66, -2.63)
      cable(
        [
          p,
          new V(sign * 6.34, 23.46, -2.95),
          anchor,
          new V(sign * 7.02, 12, -2.76),
          new V(sign * 6.78, 10.71, -2.18),
        ],
        0.095,
        steel,
      )
      cable([p, new V(sign * 5.65, 22.62, -2.63), anchor], 0.064, rust)
    }
    for (let i = 0; i < 4; i++) {
      const a = 2.34 + i * 0.27
      const top = polar(a, 6.94, 9 + 3.42 * i)
      strut(polar(a, 6.92, 0.22), top, 0.22, i % 2 ? rust : steel, 0.16)
      strut(top, polar(a + 0.2, 7.58, top.y + 0.66), 0.18, rust, 0.061)
    }
  }

  // The wear repeats under the outer lip, away from the player's feet.
  for (let i = 3; i < stairs.steps; i += 6) {
    const a = -i * stairs.angle,
      y = heightAt(i)
    const color = [brass, salt, burnt, rust][site]
    if (site === 3 && i % 5 === 0) continue
    part(new T.BoxGeometry(0.2, 0.46, 1.55).rotateX(-0.26).rotateY(a), color, polar(a, 6.6, y - 0.31))
    for (const da of [-0.078, 0.078]) {
      part(
        new T.CylinderGeometry(0.056, 0.056, 0.14, 6).rotateX(Math.PI / 2).rotateY(a + da),
        brass,
        polar(a + da, 6.7, y - 0.31 + da * 1.86),
      )
    }
    if (site === 3 && i % 4 === 1) {
      cable(
        [polar(a, 6.72, y - 0.38), polar(a - 0.26, 7, y - 2.97), polar(a - 0.51, 6.77, y + 0.52)],
        0.064,
        steel,
      )
    }
  }
  const mesh = new T.Mesh(mergeGeometries(pieces), finish)
  mesh.name = ['Porcelain cradle', 'Tide wheel', 'Scorched radiators', 'Sheared crown'][site]
  return mesh
}
