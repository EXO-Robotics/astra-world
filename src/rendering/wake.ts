// Bind one local pressure solver to the sea and to the coolant contact probes.
// The large analytic fronts remain visible beyond the moving 56-metre patch.
import * as T from 'three'
import { launching, seaLevel, tuning, type State } from '../core/simulation.ts'
import { jetAt, sites, vents } from '../gameplay/route.ts'
import { wakeField } from '../simulation/liquid.ts'
import { harborFactor } from '../simulation/sea.ts'
import { impactFront, impactSites, landfall } from '../simulation/meteor.ts'
import { u } from './uniforms.ts'

type Field = ReturnType<typeof wakeField>

function texture(field: Field) {
  const map = new T.DataTexture(field.pack(), field.cells, field.cells, T.RGFormat, T.UnsignedByteType)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  u.wakeMap.value = map
  return map
}

export function localWake() {
  let spectral = Boolean(tuning.dispersion)
  let field = wakeField({ spectral })
  let map = texture(field)
  function reset() {
    field.reset()
    u.wakeFrame.value.w = 0
  }
  let dormant = false
  function drive(state: State, dt: number, slam: number) {
    if (spectral !== Boolean(tuning.dispersion)) {
      spectral = Boolean(tuning.dispersion)
      map.dispose()
      field = wakeField({ spectral })
      map = texture(field)
    }
    if (launching(state) || state.ending >= 0) {
      if (!dormant) reset()
      dormant = true
      return field
    }
    dormant = false
    const { x, z, yaw, speed } = state
    if (dt > 0) {
      // Only forcing inside the local window is sampled. Long-range
      // weather, projector and impact travel still use the shared clocks.
      const reach = field.width / 2
      for (let i = 0; i < vents.length; i++) {
        const p = vents[i]
        if (Math.abs(p.x - x) > reach || Math.abs(p.z - z) > reach) continue
        const jet = jetAt(i, state.atSea, seaLevel(state))
        if (jet.power > 0.02) field.impulse(p.x, p.z, jet.power * dt * 5.6, 4.2)
      }
      for (const fish of u.predators.value) {
        if (fish.z > 0.05 && Math.abs(fish.x - x) < reach && Math.abs(fish.y - z) < reach)
          field.impulse(fish.x, fish.y, fish.z * dt * 1.38, 2.7)
      }
      const hit = u.sharkImpact.value
      if (hit.w > 0 && hit.z >= 0 && hit.z < dt) field.impulse(hit.x, hit.y, hit.w * 7.4, 3.5)
      for (let i = 0; i < sites.length; i++) {
        const age = state.ages[i]
        if (age > 0 && age <= dt + 1e-8) field.impulse(sites[i].x, sites[i].z, 2.75, 8)
      }
      const age = state.meteor - landfall
      if (age >= 0 && age < 6) {
        const p = impactSites[state.meteorSite]
        if (age < dt) field.impulse(p.x, p.z, 4.2, 9)
        // Landfall is often outside the moving grid. Where its travelling
        // breaker hits each rail, scatter shorter waves into the local solve.
        const co = Math.cos(yaw),
          si = Math.sin(yaw)
        for (let side = -1; side <= 1; side += 2) {
          const px = x + 1.8 * side * co,
            pz = z + 1.8 * side * si
          const front = impactFront(px, pz, state.meteorSite, state.meteor, harborFactor(px, pz))
          if (Math.abs(front) > 0.03) field.impulse(px, pz, front * dt * 1.7 * tuning.waves, 3.4)
        }
      }
    }
    if (field.advance({ x, z, yaw, speed, slam }, dt) && field.active) {
      field.pack()
      map.needsUpdate = true
    }
    u.wakeFrame.value.set(field.x, field.z, 1 / field.width, field.active ? 1 : 0)
    return field
  }
  function boil(x: number, z: number, level: number) {
    if (!dormant) field.impulse(x, z, 2.8 * level, 6.8)
  }
  return {
    drive,
    reset,
    boil,
    get field() {
      return field
    },
  }
}
