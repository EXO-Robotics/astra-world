import { MathUtils, Quaternion, Vector3, type Group, type PerspectiveCamera } from 'three'
import { tideAt } from '../simulation/gravity-anomaly.ts'
import { fieldAxis } from '../gameplay/field-axis.ts'
import { summit, tuning, type State } from '../core/simulation.ts'
import type { Pilot } from '../core/state.ts'
import { contactTime } from '../simulation/buoyancy.ts'
import { ramp } from './launch.ts'

export const releaseAt = 3.7
const returnAt = 3
const { lerp } = MathUtils

// A shot belongs to one activation on one visit. Re-entering the gallery
// or toggling motion later cannot re-arm a completed shot.
export function fieldShot() {
  let pilot: Pilot | undefined
  let turn = 0
  const axis = fieldAxis()
  const source = new Vector3(),
    target = new Vector3(),
    normal = new Vector3()
  const inverse = new Quaternion()
  function stop() {
    pilot = undefined
  }
  function begin(s: State) {
    pilot = s.phase.kind === 'ashore' && tuning.motion > 0 ? s.phase : undefined
    turn = 0
  }
  function active(s: State) {
    if (!pilot) return false
    if (pilot !== s.phase || !s.fields[s.site] || !summit(s) || s.ages[s.site] >= releaseAt || !tuning.motion)
      stop()
    return !!pilot
  }
  function weight(age: number) {
    return ramp(age, 0.04, contactTime) * (1 - ramp(age, returnAt, releaseAt))
  }

  // Frame the rising wind first. As the first crest opens, ease in on
  // the depression. The eye stays on the deck throughout the shot.
  function aim(s: State, deck: Group, world: Vector3, camera: PerspectiveCamera) {
    if (!pilot) return
    const age = s.ages[s.site]
    source.set(0, 23, 0).applyMatrix4(deck.matrixWorld)
    axis.aim(s.site, age, world, source, normal)
    target
      .copy(world)
      .addScaledVector(
        normal,
        250 +
          tideAt(normal, s.anomaly.amplitude, s.anomaly.correction) -
          24 * ramp(age, contactTime, contactTime + 0.35),
      )
    source.sub(camera.position).normalize()
    target.sub(camera.position).normalize()
    inverse.copy(deck.quaternion).invert()
    source
      .lerp(target, 0.75 + 0.19 * ramp(age, 0.45, 1.84))
      .normalize()
      .applyQuaternion(inverse)
    const delta = Math.atan2(-source.x, -source.z) - pilot.footYaw - turn
    // Unwrap across ±pi, including the Flare shot near the zenith.
    turn += Math.atan2(Math.sin(delta), Math.cos(delta))
    const follow = weight(age)
    camera.rotation.y += turn * follow
    camera.rotation.x = lerp(camera.rotation.x, Math.atan2(source.y, Math.hypot(source.x, source.z)), follow)
  }
  return { begin, stop, active, weight, aim }
}
