import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { stairs } from '../core/config.ts'
import { V, metal, gold, white, bronze, blue, kit, cyl, box } from './model-kit.ts'

// Left pressure glove. Fingers and thumb close independently, with their
// pivots just above the knuckle plates. All poses are visual, drawn with
// scene depth so the hand can pass behind the bar.
export function deckGlove() {
  const palm = kit(),
    fingers = kit(),
    thumb = kit(),
    sleeve = kit()
  const rubber = metal(0x142333, 0.13, 1),
    canvas = metal(0xe7dfc9, 0.06, 1)
  const pad = (x: number, y: number, z: number, r: number) => new RoundedBoxGeometry(x, y, z, 2, r)
  palm.put(pad(0.167, 0.154, 0.075, 0.031), rubber, 0, -0.032, 0.089)
  palm.put(pad(0.146, 0.098, 0.035, 0.017), white, 0, -0.041, 0.127)
  palm.put(pad(0.132, 0.012, 0.009, 0.004), gold, 0, -0.071, 0.146)
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 0.041,
      h = 0.073 + 0.013 * Math.sin(k)
    palm.put(pad(0.039, 0.054, 0.037, 0.014), bronze, x, 0.018, 0.121)
    palm.put(pad(0.033, 0.04, 0.027, 0.012), white, x, 0.022, 0.132)
    fingers.put(pad(0.04, h, 0.049, 0.016).rotateX(-0.48), rubber, x, h * 0.41, -0.016)
    fingers.put(pad(0.034, h * 0.65, 0.022, 0.009).rotateX(-0.48), white, x, h * 0.49, 0.006)
    fingers.put(pad(0.039, 0.041, 0.095, 0.016), rubber, x, h * 0.79, -0.065)
    fingers.put(pad(0.032, 0.015, 0.057, 0.007), gold, x, h * 0.79 + 0.02, -0.063)
    fingers.put(pad(0.038, 0.084, 0.041, 0.016).rotateX(0.21), rubber, x, h * 0.79 - 0.027, -0.116)
  }
  thumb.put(pad(0.062, 0.068, 0.11, 0.026).rotateX(0.12), rubber, 0.016, 0, -0.035)
  thumb.put(pad(0.061, 0.044, 0.083, 0.016).rotateX(0.12), white, 0.019, -0.019, -0.024)
  thumb.put(pad(0.05, 0.072, 0.051, 0.022).rotateZ(0.37), rubber, 0.009, 0.019, -0.092)
  const hand = palm.build(),
    digits = fingers.build(),
    opposer = thumb.build()
  digits.position.set(0, 0.033, 0.089)
  opposer.position.set(0.062, -0.075, 0.077)
  hand.add(digits, opposer)
  // Local +Y runs from wrist to elbow.
  sleeve.put(cyl(0.078, 0.076, 0.145), rubber, 0, 0.034)
  for (const [y, r, h, m] of [
    [0.021, 0.084, 0.013, blue],
    [0.042, 0.087, 0.016, gold],
    [0.077, 0.092, 0.055, bronze],
    [0.11, 0.092, 0.012, gold],
  ] as const)
    sleeve.put(cyl(r, r, h), m, 0, y)
  sleeve.put(cyl(0.116, 0.089, 0.6), canvas, 0, 0.419)
  for (let i = 0; i < 9; i++)
    sleeve.put(cyl(0.096 + i * 0.003, 0.094 + i * 0.003, 0.053), canvas, 0, 0.154 + i * 0.065)
  sleeve.put(pad(0.115, 0.066, 0.029, 0.009), rubber, 0, 0.073, 0.088)
  for (let i = 0; i < 5; i++)
    sleeve.put(box(0.012, 0.032, 0.007), i === 4 ? gold : blue, 0.019 * (i - 2), 0.073, 0.105)
  const arm = sleeve.build(),
    root = new T.Group()
  root.name = 'Service glove'
  root.add(hand, arm)
  root.visible = false
  const { smoothstep: ramp } = T.MathUtils
  const up = new V(0, 1, 0),
    axis = new V(),
    target = new V(),
    out = new V(),
    wrist = new V(),
    rotation = new T.Quaternion()
  const sideAxis = new V(0, 0, 1),
    stow = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -0.38)
  const grip = new T.Quaternion()
  let hold = 0,
    attached = false
  function pose(
    s: import('../core/simulation.ts').State,
    cam: T.PerspectiveCamera,
    dt: number,
    lever: T.Group,
    reel: T.Group,
  ) {
    root.visible = false
    if (!s.foot || s.ending >= 0) {
      hold = 0
      attached = false
      return
    }
    const connect = s.tethered && s.coolant < 0.72 && s.walk < 2
    if (!connect && s.prime === 0 && hold === 0) return
    root.position.copy(cam.position)
    root.quaternion.copy(cam.quaternion)
    let reach: number, curl: number, angle: number
    if (connect) {
      // Pay out the quick-disconnect into the open palm, then take the
      // coupled line down to the suit. Skip the pickup if already climbing.
      const t = s.coolant * 1.65,
        draw = ramp(t, 0.02, 0.49),
        seat = ramp(t, 0.66, 1.16)
      cam.worldToLocal(reel.localToWorld(target.set(0.28, -0.399, 0.208)))
      if (!attached && (target.z > -0.1 || Math.abs(target.x) > -1.46 * target.z)) return
      attached = true
      target.lerp(out.set(0.099, -0.123 - 0.58 * seat, -0.62 + 0.16 * seat), draw)
      target.y += 0.102 * Math.sin(Math.PI * draw)
      reach = ramp(t, 0.04, 0.47)
      curl = ramp(t, 0.37, 0.56)
      out.set(0.099, -0.123 - 0.58 * seat, -0.62 + 0.16 * seat)
      if (draw > 0.84) out.lerp(target, ramp(draw, 0.84, 1))
      angle = -0.22 + 0.23 * seat
      hand.position.copy(out)
      reel.getWorldQuaternion(rotation).multiply(stow)
      rotation.slerp(grip.setFromAxisAngle(sideAxis, Math.PI / 2 + angle).premultiply(cam.quaternion), draw)
    } else {
      hold = T.MathUtils.clamp(hold + dt * (s.prime > 0 ? 4.4 : -4.7), 0, 1)
      if (!hold || s.walk < stairs.end - 2) {
        hold = 0
        return
      }
      cam.worldToLocal(lever.children[0].localToWorld(target.set(0, 0.381, 0.006)))
      if (target.z > -0.38 || Math.abs(target.x) > -1.38 * target.z) return
      reach = ramp(hold, 0, 0.9)
      curl = ramp(hold, 0.69, 1)
      angle = lever.rotation.z + lever.children[0].rotation.z
      hand.position.copy(target)
    }
    root.visible = true
    hand.position.x -= 0.27 * (1 - reach)
    hand.position.y -= Math.max(0.7, -hand.position.z) * (1 - reach)
    hand.position.z += 0.19 * (1 - reach)
    hand.rotation.set(-0.19 * (1 - reach), 0.08 * (1 - reach), angle * reach - 0.41 * (1 - reach), 'ZXY')
    digits.rotation.x = 1.05 * (1 - curl)
    opposer.rotation.y = -0.76 * (1 - curl)
    wrist.set(0, -0.099, 0.096).applyQuaternion(hand.quaternion).add(hand.position)
    arm.position.copy(wrist)
    // Extend the cuff toward an elbow below the bottom of the frustum.
    // The last section must stay out of view even at full lever travel.
    axis.set(-0.23, -0.59, -0.38).sub(wrist)
    arm.scale.y = Math.max(1, axis.length() / 0.68)
    axis.normalize()
    arm.quaternion.setFromUnitVectors(up, axis)
    if (connect) return { end: cam.localToWorld(target), rotation }
  }
  return { root, pose }
}
