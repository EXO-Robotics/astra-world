import { Euler, Quaternion, type Vector3 } from 'three'
import { launch, ramp } from '../cinematics/launch.ts'
import type { buildCaptainRig } from './captain-rig.ts'

// Unit step of a damped angular spring, evaluated directly from the movie
// clock. A dropped frame, seek or restart cannot change the next pose.
function swing(age: number, frequency: number, decay: number) {
  if (age <= 0) return 0
  const a = frequency * age
  return 1 - Math.exp(-decay * age) * (Math.cos(a) + (decay / frequency) * Math.sin(a))
}

export function looseSuit({ pelvis, body, head, limbs }: ReturnType<typeof buildCaptainRig>) {
  const desired = new Quaternion(),
    angles = new Euler()
  // Position of the front tread in the captain's root frame. The foot
  // rolls onto this point as the departing sled takes his weight.
  function sole(index: number, z: number, out: Vector3) {
    const { boot, shin, hip } = limbs[index]
    out.set(0, -0.14, z)
    for (const joint of [boot, shin, hip, pelvis]) out.applyQuaternion(joint.quaternion).add(joint.position)
    return out
  }
  function pose(t: number) {
    const weight = ramp(t, 20.37, launch.trip)
    if (!weight) return
    const rotate = (joint: Quaternion, x: number, y = 0, z = 0, order: Euler['order'] = 'XYZ') => {
      desired.setFromEuler(angles.set(x, y, z, order))
      joint.slerp(desired, weight)
    }
    const snag = t - launch.trip,
      flight = t - launch.fall,
      bite = t - launch.bite
    const fold = swing(bite, 12, 8)
    const buckle = swing(snag + 0.035, 16, 9)
    const lift = swing(flight, 13, 7)
    // The pack carries the shoulders over the planted foot. The heavy
    // helmet lags behind the shoulders, then nods on the jaw impulse.
    rotate(
      body.quaternion,
      0.07 + 0.34 * buckle - 0.48 * lift + 0.39 * fold,
      -0.31 + 0.53 * buckle - 0.45 * lift,
      0.16 - 0.34 * buckle + 0.29 * lift,
    )
    rotate(
      head.quaternion,
      -0.29 +
        0.49 * swing(snag - 0.05, 17, 7) -
        0.43 * swing(flight - 0.09, 13, 6) +
        0.51 * swing(bite - 0.055, 19, 9),
      0.37 - 0.8 * buckle + 0.53 * lift,
      -0.13 + 0.24 * buckle - 0.16 * fold,
    )
    pelvis.position.y += (0.947 - pelvis.position.y) * weight
    for (const { s, hip, shin, boot, upper, fore, hand } of limbs) {
      const near = s < 0
      // The far boot kicks free first. The snagged knee takes the load,
      // straightens on release and keeps swinging past the other leg.
      const kick = swing(flight + (near ? -0.045 : 0.13), 12, 5.8)
      const scissor = swing(flight - (near ? 0.23 : 0.17), 11, 6)
      const tuck = swing(bite - (near ? 0.02 : 0.067), 13, 8)
      const extend = ramp(flight, -0.115, 0.053)
      const flex = near
        ? 0.91 - 0.28 * buckle + 0.1 * extend - 0.89 * kick + 0.68 * scissor
        : -0.14 - 0.42 * kick + 1.74 * scissor
      const knee = near
        ? 1.02 + 0.41 * buckle - 0.72 * extend - 0.32 * kick + 0.53 * scissor
        : 1.07 + 0.57 * kick - 0.93 * scissor
      rotate(
        hip.quaternion,
        -(flex * (1 - tuck) + (near ? 1.38 : 1.12) * tuck),
        0,
        s * (0.14 + 0.24 * lift) * (1 - 0.63 * tuck),
        'ZXY',
      )
      rotate(shin.quaternion, knee * (1 - tuck) + (near ? 2.04 : 1.86) * tuck)
      // Set sole pitch relative to the pelvis while planted, then let
      // the ankle trail the shin with a small damped flick.
      const free = ramp(flight, near ? 0 : -0.19, near ? 0.19 : 0.05)
      const foot = near ? 0.04 + 0.29 * buckle : 0.63
      const ankle =
        (foot + flex - knee) * (1 - free) +
        (0.31 + 0.24 * swing(flight - 0.04, 18, 6) - 0.34 * scissor) * free
      rotate(boot.quaternion, ankle, s * 0.08)

      // One arm reaches for the rail, the other windmills behind the
      // shoulder. Elbows and loose gloves follow on separate delays.
      const flail = swing(snag + (near ? 0.025 : -0.025), 11, 5.6)
      const reach = swing(flight - (near ? 0.13 : 0.02), 10, 5)
      const shoulder = near ? 1.76 - 2.09 * flail + 1.84 * reach : 1.22 + 1.31 * flail - 0.97 * reach
      const spread = near ? 1.18 - 0.68 * flail + 0.34 * reach : 0.81 - 0.52 * flail + 0.26 * reach
      rotate(
        upper.quaternion,
        -(shoulder * (1 - fold) + 0.49 * fold),
        s * 0.12,
        s * spread * (1 - 0.6 * fold),
      )
      const elbow = swing(flight - (near ? 0.07 : -0.04), 15, 7)
      rotate(fore.quaternion, -(0.31 + (near ? 0.78 : 0.29) * flail * (1 - elbow) + 1.05 * tuck))
      rotate(
        hand.quaternion,
        0.4 - 0.76 * swing(snag - 0.075, 16, 6) + 0.65 * swing(flight - 0.13, 17, 7) - 0.38 * tuck,
        0,
        s * 0.18,
      )
    }
  }
  return { pose, sole }
}
