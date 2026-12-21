import * as T from 'three'
import { ramp, type LaunchPose } from '../cinematics/launch.ts'
import { buildCaptainRig } from './captain-rig.ts'
const { sin, cos, PI } = Math,
  V = T.Vector3
export function flightLead() {
  const { root, limbs, pelvis, body, head } = buildCaptainRig()

  // All clips can be sampled out of sequence. Angles are in radians. Arm
  // pitches measure forward elevation from straight down, independent of
  // the elbow, so the raised glove can hold steady while the shoulder moves.
  type Arm = [
    pitch: number,
    yaw: number,
    forePitch: number,
    foreYaw: number,
    roll: number,
    wrist: number,
    grip: number,
  ]
  type Leg = [flex: number, knee: number, toe: number, spread: number]
  const idle: Leg = [0.12, 0.24, 0, 0.115]
  const blend = <A extends number[]>(a: A, b: A, t: number) => a.map((v, i) => v + (b[i] - v) * t) as A
  const orientation = (pitch: number, yaw: number, twist: number) =>
    new T.Quaternion()
      .setFromEuler(new T.Euler(-pitch, yaw, 0, 'YXZ'))
      .multiply(new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), twist))
  // Place the leading knuckles on the moving switch. Solve the elbow in
  // suit space, then express both bones in their respective parent frames.
  const knuckle = new T.Object3D()
  knuckle.position.y = -0.142
  limbs[0].hand.add(knuckle)
  function reach(target: T.Vector3, amount: number) {
    const { upper, fore, hand } = limbs[0]
    const origin = upper.position
      .clone()
      .applyQuaternion(body.quaternion)
      .add(body.position)
      .add(pelvis.position)
    const push = new V(0.45, 0, -0.89).normalize().applyQuaternion(root.quaternion.clone().invert())
    const delta = target.clone().addScaledVector(push, -0.142).sub(origin)
    const d = T.MathUtils.clamp(delta.length(), 0.07, 0.589)
    delta.normalize()
    const elbow = new V(-0.74, -1, 0.16)
    elbow.addScaledVector(delta, -elbow.dot(delta)).normalize()
    const along = (d * d + 0.318 ** 2 - 0.272 ** 2) / (2 * d)
    elbow.multiplyScalar(Math.sqrt(0.318 ** 2 - along ** 2)).addScaledVector(delta, along)
    const down = new V(0, -1, 0)
    const orient = (v: T.Vector3) => new T.Quaternion().setFromUnitVectors(down, v.normalize())
    const lower = orient(delta.multiplyScalar(d).sub(elbow))
    const arm = orient(elbow)
    upper.quaternion.slerp(body.quaternion.clone().invert().multiply(arm), amount)
    fore.quaternion.slerp(arm.invert().multiply(lower), amount)
    hand.quaternion.slerp(lower.invert().multiply(orient(push)), amount)
  }
  function pose(t: number, p: LaunchPose, target: T.Vector3) {
    const { turn, caught } = p
    const walk = 1 - ramp(t, 1.19, 1.88),
      stride = PI * (t / 0.457 + 0.31)
    const explain = ramp(t, 7.14, 8.32) * (1 - ramp(t, 10.96, 12.06))
    const reassure = ramp(t, 6.76, 7.15) * (1 - ramp(t, 7.36, 8.13))
    const emphasize = ramp(t, 1.72, 2.33) * (1 - ramp(t, 3.17, 3.99))
    const lastLook = ramp(t, 15.78, 16.93) * (1 - ramp(t, 17.96, 18.51))
    const press = ramp(t, 17.89, 18.73) * (1 - ramp(t, 19.03, 19.53))
    const brace = ramp(t, 20.17, 20.56),
      fall = ramp(t, 20.57, 21.27)
    const nod = 0.072 * sin(5.8 * t) * sin(2.3 * t)
    body.rotation.set(
      0.047 + 0.021 * sin(2.84 * t) + 0.096 * press - 0.26 * brace + 0.47 * fall + 0.31 * caught,
      0.031 * sin(1.53 * t) +
        0.106 * walk * cos(stride) +
        0.19 * explain -
        0.224 * lastLook +
        0.2 * press -
        0.28 * fall,
      -0.024 + 0.051 * walk * sin(stride) + 0.19 * brace - 0.29 * fall,
      'YXZ',
    )
    body.position.y = 0.1 + 0.005 * sin(2.84 * t)
    // Helmet leads the turn, looks back to the pilot for the final line,
    // then follows the hand and the opening iris.
    const glance = ramp(t, 11.43, 12.44)
    head.rotation.set(
      nod -
        0.075 +
        0.18 * explain +
        0.39 * glance -
        0.27 * lastLook -
        0.38 * ramp(t, 18.95, 19.62) -
        0.29 * brace +
        0.84 * caught,
      -0.72 * walk +
        0.03 * sin(t * 1.4) +
        0.75 * explain +
        1.15 * glance -
        1.15 * turn -
        0.98 * lastLook +
        0.88 * ramp(t, 18.91, 19.63) -
        0.77 * fall,
      -0.034 - 0.085 * emphasize + 0.08 * reassure + 0.17 * fall,
      'YXZ',
    )
    head.quaternion.premultiply(body.quaternion.clone().invert())
    let support = 0
    for (const { s, hip, shin, boot, upper, fore, hand, fingers } of limbs) {
      const right = s < 0,
        sway = sin(t * 2.15 + s)
      const calm: Arm = [0.25 + 0.016 * sway, 1.37, 0.41 + 0.06 * sway, 0.11, 1.46, 0.03, 0.57]
      const u = s * cos(stride),
        lift = Math.max(0, -s * sin(stride))
      let leg = blend(
        idle,
        [0.19 + 0.46 * u + 0.11 * lift, 0.34 + 0.76 * lift, 0.36 * lift * Math.max(0, -u), 0.095],
        walk,
      )
      const pivot = Math.sin(PI * ramp(t, right ? 12.68 : 11.78, right ? 13.66 : 12.68))
      leg = blend(leg, [0.35, 0.65, 0.12, 0.17], pivot)
      leg = blend(leg, right ? [0.87, 1.42, 0.17, 0.22] : [0.28, 0.92, 0, 0.22], brace)
      leg = blend(leg, right ? [-0.38, 0.46, 0.62, 0.18] : [1.1, 1.02, 0.03, 0.26], fall)
      leg = blend(leg, [1.53, 2.15, 0.59, 0.23], caught)
      let arm = blend(calm, [0.23 - 0.53 * u, 0.17, 1.02 - 0.51 * u, 0.09, 1.43, 0.011, 0.84], walk)
      if (right) {
        arm = blend(arm, [0.34, 0.71, 1.64, 0.19, 2.64, 0.04, 0.33], emphasize)
        arm = blend(arm, [0.32, 0.66, 1.45, 0.31, 2.52, 0.05, 0.12], reassure)
        arm = blend(arm, [0.37, 0.46, 1.32, 0.086, 1.31, 0.03, 0.92], turn)
        arm[6] += (1 - arm[6]) * press
      } else {
        arm = blend(arm, [1.49, 1.27, 1.98, 1.29 + 0.12 * sin(4 * t), 1.52, 0.02, 0.93], explain)
      }
      arm = blend(
        arm,
        right ? [1.83, 1.21, 2.04, 1.28, 0.19, 0.24, 0.03] : [1.3, 1.09, 1.46, 1.17, 0.84, 0.12, 0.16],
        brace,
      )
      arm = blend(
        arm,
        right ? [2.31, 0.74, 2.54, 0.69, 0.19, 0.32, 0] : [1.81, 0.44, 2.23, 0.31, 0.78, -0.09, 0.21],
        fall,
      )
      arm = blend(arm, [0.64, 0.69, 1.82, -0.89, 1.32, 0.14, 0.89], caught)
      const [flex, knee, toe, spread] = leg
      hip.rotation.set(-flex, 0, s * spread, 'ZXY')
      shin.rotation.x = knee
      boot.rotation.set(toe, s * 0.076, 0)
      const shank = hip.quaternion.clone().multiply(shin.quaternion)
      boot.quaternion.premultiply(shank.invert())
      const length = (0.407 * cos(flex) + 0.409 * cos(knee - flex)) * cos(spread)
      support = Math.max(support, length + 0.14 * cos(toe) + 0.217 * sin(toe))
      const [a, y, b, h, roll, wrist, fist] = arm
      upper.quaternion.copy(orientation(a, s * y, -s * y))
      const elbow = orientation(b, s * h, s * roll)
      fore.quaternion.copy(upper.quaternion).invert().multiply(elbow)
      hand.quaternion
        .copy(elbow)
        .invert()
        .multiply(orientation(b + wrist, s * h, s * roll))
      fingers.forEach(({ base, end }, i) => {
        const thumb = i === 4
        const grip = !right && i === 0 ? fist * (1 - explain) : fist
        const fan = thumb ? -s * (0.94 - 1.61 * grip) : s * (i - 1.5) * (0.189 - 0.17 * grip)
        base.rotation.set((thumb ? 0.27 : 0.028) + (thumb ? 0.72 : 1.44) * grip, 0, fan, 'ZXY')
        end.rotation.x = 0.066 + (thumb ? 0.31 : 1.41) * grip
      })
    }
    const floating = ramp(t, 20.8, 21.12)
    pelvis.position.y = support * (1 - floating) + 0.947 * floating
    if (press > 0) reach(target, press)
  }
  return { root, pose, knuckle }
}
