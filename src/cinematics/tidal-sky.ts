import * as T from 'three'
import { earthCenter } from '../world/lunar.ts'
import { cut, sink } from './tide.ts'

// The edit back to the skiff puts us under a different part of the sky.
// Centre the group around Earth in this shot. The normal ephemeris runs
// throughout and is never overwritten, even when replay interrupts the cut.
const staging: [string, number, number, number, number, number][] = [
  // body, x, y, z, start of infall, crossing
  ['Earth', 283, 426, 736, 15.6, 23.85],
  ['Moon', 283, 426, 736, 14.7, 21.2],
  ['Mercury', -145, 257, 842, 14.2, 20.2],
  ['Venus', 543, 235, 730, 15.6, 24.5],
  ['Mars', -563, 188, 733, 16, 23.1],
  ['Saturn', -393, 452, 789, 16.3, 26.75],
  ['Uranus', 728, 428, 509, 17.4, 26.4],
  ['Neptune', -772, 359, 550, 17, 25.75],
  ['Jupiter', -588, 680, 386, 17.9, 28.1],
]
export function tidalSky(scene: T.Scene) {
  const bodies = staging.map(([name, x, y, z, begin, end]) => {
    const body = scene.getObjectByName(name)!
    return { body, origin: new T.Vector3(x, y, z), begin, end }
  })
  const target = new T.Vector3(),
    start = new T.Vector3(),
    d = new T.Vector3()
  const axis = new T.Vector3(0, 0, 1),
    point = new T.Vector3(),
    spin = new T.Quaternion()
  const basis = new T.Matrix4(),
    tide = new T.Matrix4(),
    scale = new T.Matrix4()
  const flip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI)
  const smooth = T.MathUtils.smoothstep
  let staged = false
  return (time: number, camera: T.Camera) => {
    if (time < cut) {
      if (staged)
        for (const { body } of bodies) {
          body.matrixAutoUpdate = true
          body.visible = true
          body.updateMatrix()
        }
      staged = false
      return
    }
    staged = true
    const centre = sink(time)
    target
      .set(centre.x * 2 - 1, centre.y * 2 - 1, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
      .multiplyScalar(694)
      .add(camera.position)
    for (const { body, origin, begin, end } of bodies) {
      body.visible = time < end
      if (!body.visible) continue
      const f = smooth(time, begin, end)
      start.copy(origin)
      if (body.name === 'Moon') start.add(d.subVectors(body.position, earthCenter).applyQuaternion(flip))
      d.subVectors(start, target)
      // Accelerate in an arc, then shear the *whole* mesh, including rings,
      // along the vector into the same moving sink used by the lens pass.
      const turn = f * (0.48 + 0.43 * f)
      const x = d.x * Math.cos(turn) - d.y * Math.sin(turn)
      const y = d.y * Math.cos(turn) + d.x * Math.sin(turn)
      d.set(x, y, d.z)
      point.copy(target).addScaledVector(d, 1 - f)
      spin.setFromUnitVectors(axis, d.normalize())
      basis.makeRotationFromQuaternion(spin)
      const mass = 1 - 0.99 * smooth(f, 0.45, 1)
      const stretch = 1 + 2.8 * f * f
      const w = mass / Math.sqrt(stretch)
      tide
        .copy(basis)
        .multiply(scale.makeScale(w, w, stretch * mass))
        .multiply(basis.transpose())
      body.matrixAutoUpdate = false
      body.matrix
        .makeRotationFromQuaternion(flip)
        .multiply(basis.makeRotationFromQuaternion(body.quaternion))
        .scale(body.scale)
        .premultiply(tide)
        .setPosition(point)
      body.matrixWorldNeedsUpdate = true
    }
  }
}
