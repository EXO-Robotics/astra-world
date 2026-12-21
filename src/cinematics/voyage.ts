import { launchPose, launch } from './launch.ts'
import { interception } from './interception.ts'
import { driveGain, contactTime } from '../simulation/buoyancy.ts'
import { hullMotion } from '../simulation/hydrodynamics.ts'
import { cut, surge } from './tide.ts'
import { finaleClock, rescueStart, rescueDelay } from './rescue.ts'
import { oceanOrientation } from '../entities/ocean-life.ts'
import { earthCenter } from '../world/lunar.ts'
import { bowlAt, nearestGyre } from '../simulation/solar.ts'
import * as T from 'three'
import { carrier } from '../entities/models.ts'
import { u } from '../rendering/surfaces.ts'
import { elevation } from '../simulation/sea.ts'
import {
  tuning,
  seaLevel,
  stairs,
  faceStairs,
  summit,
  heightAt,
  launching,
  type State,
} from '../core/simulation.ts'

const { smoothstep: blend, lerp, clamp } = T.MathUtils
export function voyage(
  scene: T.Scene,
  hull: T.Group,
  cam: T.PerspectiveCamera,
  stand: T.Group,
  world = new T.Vector3(122, 302, -245),
) {
  const { ship, doors, seal } = carrier()
  scene.add(ship)
  const sequence = interception(scene)
  const footPos = new T.Vector3()
  const seaFrame = new T.Quaternion().setFromEuler(oceanOrientation)
  const nearPlane = cam.near
  const hydro = hullMotion()
  let spool = 0,
    heave = 0,
    roll = 0,
    trim = 0
  let survey = 0
  let look = 0,
    tilt = 0,
    flow = false,
    savedYaw = 0,
    savedPitch = 0
  // This layer is visual only. Never feed a camera impulse into steering.
  let kickSite = -1
  function impact(s: State) {
    kickSite = s.site
  }
  function recenter(s?: State) {
    kickSite = -1
    look = tilt = survey = 0
    flow = false
    if (s?.phase.kind !== 'ashore') return
    faceStairs(s, s.fields[s.site])
    if (summit(s) && !s.fields[s.site]) {
      // On an explicit recenter, aim from the actual lane, not the centreline.
      const a = -s.walk * stairs.angle
      const dx = s.radius * Math.sin(a) - stand.position.x,
        dz = s.radius * Math.cos(a) - stand.position.z
      s.phase.footYaw = Math.atan2(dx, dz)
      s.phase.footPitch = -Math.atan2(0.49, Math.hypot(dx, dz))
    }
  }
  function observe() {
    flow = false
    survey = (survey + 1) % 3
  }
  function drag(x: number, y: number, s: State) {
    kickSite = -1
    survey = 0
    flow = false
    if (s.phase.kind === 'ashore') {
      s.phase.footYaw -= x * 0.004
      s.phase.footPitch = clamp(s.phase.footPitch - y * 0.004, -1.53, 1.53)
    } else {
      look -= x * 0.004
      tilt = clamp(tilt - y * 0.004, -1.53, 1.53)
    }
  }
  function changeView(s: State, world: T.Vector3) {
    kickSite = -1
    survey = 0
    if (flow) {
      if (s.phase.kind === 'ashore') {
        s.phase.footYaw = savedYaw
        s.phase.footPitch = savedPitch
      }
      recenter()
      return
    }
    flow = true
    if (s.phase.kind === 'ashore') {
      savedYaw = s.phase.footYaw
      savedPitch = s.phase.footPitch
      s.phase.footYaw = 0.225
      s.phase.footPitch = 0.65
      return
    }
    const x = world.x - cam.position.x,
      z = world.z - cam.position.z
    look = s.yaw - Math.atan2(x, -z)
    tilt = 0.028 + Math.atan2(world.y - 64 - cam.position.y, Math.hypot(x, z))
  }
  function update(s: State, t: number, dt: number, keys: Set<string>, deck: T.Group, steer = 0, drive = 0) {
    if (
      s.ashore ||
      s.inFinale ||
      steer ||
      drive ||
      keys.has('forward') ||
      keys.has('left') ||
      keys.has('reverse') ||
      keys.has('right')
    )
      survey = 0
    // The carrier descends, opens the bay and releases the skiff over the sea.
    const intro = launching(s),
      clock = s.intro
    const cue = launchPose(clock)
    const { opening: hatch, drop, altitude } = cue
    u.bay.value = 1 - blend(clock, 19.25, 20.86)
    u.bounce.value = tuning.glow * tuning.bounce
    u.hatch.value = hatch
    ship.visible = intro && clock < 22.4
    if (intro) {
      ship.position.set(0, altitude + 25 * blend(clock, 20.93, 22.4), 91)
      ship.rotation.set(cue.pitch, 0, cue.roll, 'YXZ')
      ship.position.y += (cue.z - 91) * Math.sin(cue.pitch)
      seal.color.setHex(clock < launch.unlock ? 0xff5419 : 0x64ffff)
      doors.forEach((door, i) =>
        door.position.set((i ? 1 : -1) * hatch * 5.42, 0, -7.38 + 0.23 * blend(clock, launch.unlock, 19.14)),
      )
    }
    const splash = clock < launch.touchdown ? 0 : 1 - blend(clock, launch.touchdown, 24)
    const elapsed = finaleClock(s.ending)
    const ride = elapsed >= cut
    const shot = surge(elapsed)
    const closeup = !ride && s.ending >= rescueStart
    const reveal = blend(elapsed, 0, rescueStart)
    const z = ride ? shot.z : intro ? cue.z : s.z
    const x0 = ride ? 0 : s.x,
      heading = ride ? Math.PI : s.yaw
    u.outflow.value.set(shot.drift, shot.rush)
    u.flood.value.set(shot.lift, Math.tan(shot.pitch), shot.flare, shot.pull)
    const thrust = ride
      ? 0.74
      : intro
        ? drop * 0.72 * (1 - blend(clock, launch.touchdown, 24))
        : clamp(s.speed / tuning.speed, -1, 1)
    const rough = seaLevel(s),
      co = Math.cos(heading),
      si = Math.sin(heading)
    const scripted = intro || s.inFinale
    if (scripted) {
      // Keep the carrier handoff and the final surge on their shot clocks.
      const sample = (right: number, forward: number) => {
        const x = x0 + right * co + forward * si,
          depth = z + right * si - forward * co
        return (
          (elevation(x, depth - shot.drift * 0.68, s.seaTime, rough) * (1 - 0.72 * shot.rush) +
            bowlAt(x, depth, rough, s.seaTime)) *
          tuning.waves
        )
      }
      const bow = sample(0, 2.25),
        stern = sample(0, -2.25)
      const following = 1 - Math.exp(-dt * 9)
      const center = 0.55 * sample(0, 0) + 0.225 * (bow + stern)
      const well = bowlAt(x0, z, rough, s.seaTime) * tuning.waves
      heave = lerp(heave, 1.54 * Math.tanh((center - well) * 0.58) + well * 0.81, following)
      roll = lerp(roll, 0.16 * Math.tanh((sample(1.18, 0) - sample(-1.18, 0)) * 1.52), following)
      trim = lerp(trim, 0.128 * Math.tanh((bow - stern) * 0.86), following)
      if (clock === 0) spool = heave = roll = trim = 0
      hydro.reset(s, heave, trim, roll)
    } else {
      hydro.advance(s, dt, u.sharkImpact.value)
      heave = hydro.y
      trim = hydro.trim
      roll = hydro.roll
    }
    spool = lerp(spool, s.boost && !s.ashore && !s.inFinale ? 1 : 0, 1 - Math.exp(-dt * 6))
    cam.layers.set(survey === 2 ? 1 : 0)
    const age = s.ages[s.site]
    if (
      kickSite >= 0 &&
      (!s.ashore ||
        !summit(s) ||
        !s.fields[kickSite] ||
        age > 3.15 ||
        drive ||
        steer ||
        ['left', 'reverse', 'right', 'forward', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'].some((k) =>
          keys.has(k),
        ))
    )
      kickSite = -1
    const kick = kickSite === s.site ? tuning.motion : 0
    const recoil = kick * driveGain(s)
    const brace = blend(age, 0, 0.21) * (1 - blend(age, 0.24, 1.23))
    const follow = blend(age, 0.11, 0.85) * (1 - blend(age, 1.85, 3.15))
    const fov = closeup
      ? 66 + clamp(1.1 - cam.aspect, 0, 0.7) * 44
      : s.inFinale && !ride
        ? 68 + 10 * reveal
        : intro
          ? lerp(47 + Math.max(0, 1.26 - cam.aspect) * 28, 68, blend(clock, 18.5, 20.5)) +
            6 * blend(clock, 20.56, 21.32) * (1 - blend(clock, 21.65, 23.9))
          : survey === 2
            ? 37
            : survey === 1
              ? 60
              : 68 + 5 * spool + recoil * (3.9 * brace + 2 * follow) + shot.rush * 6
    // The water-world shot contains no cockpit. Spend its depth precision
    // on the small gaps between pilasters and windows across the lagoon.
    const near = closeup ? 1.25 : nearPlane
    if (Math.abs(cam.fov - fov) > 0.005 || cam.near !== near) {
      cam.near = near
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    const wash = ride ? 0.29 : 1
    const jolt = ride ? 0 : s.kick * 0.76 + s.impact * 0.24
    hull.position.set(
      x0,
      lerp(altitude, heave * wash + shot.lift + jolt, drop) -
        0.14 * splash * Math.sin(12 * (clock - launch.touchdown)),
      z,
    )
    const launchTrim = scripted ? 0.034 * Math.abs(thrust) + 0.022 * spool : 0
    hull.rotation.set(
      cue.pitch +
        launchTrim +
        trim * drop * wash +
        shot.pitch +
        0.095 * jolt -
        0.055 * Math.sin(drop * Math.PI),
      -heading,
      cue.roll + roll * drop * wash + 0.044 * jolt * Math.sin(t * 11),
      'YXZ',
    )
    u.boat.value.set(x0, z, co, si)
    u.sea.value.set(s.seaTime, rough, heave * wash + jolt - hydro.lift, spool)
    u.rings.value.fromArray(s.ages)
    u.thrust.value = thrust
    u.splash.value = splash
    u.waves.value = tuning.waves
    cam.position.set(0, 2.04, 0.66).applyQuaternion(hull.quaternion).add(hull.position)
    let yaw = -s.yaw + look,
      pitch = -0.028 + tilt + 0.24 * trim * drop,
      bank = hull.rotation.z * (scripted ? 0.34 : 0.27)
    if (s.phase.kind === 'ashore') {
      const a = -s.walk * stairs.angle
      const y = heightAt(s.walk) + 1.59 - 0.15 * s.brace
      const back = 0.26 * brace * recoil
      footPos
        .set(
          s.radius * Math.sin(a) + back * Math.sin(s.phase.footYaw),
          y - 0.72 * back,
          s.radius * Math.cos(a) + back * Math.cos(s.phase.footYaw),
        )
        .applyMatrix4(deck.matrixWorld)
      cam.position.copy(footPos)
      yaw = s.phase.footYaw
      pitch = s.phase.footPitch
      bank = 0
      if (kick) {
        const shock = (t: number) => (t < 0 ? 0 : Math.sin(t * 42) * Math.exp(-t * 6.1))
        const jolt = recoil * (shock(age) + 0.69 * shock(age - contactTime))
        const track = Math.min(1, kick) * follow
        const turn = 0.225 - yaw
        yaw += track * Math.atan2(Math.sin(turn), Math.cos(turn)) + 0.015 * jolt
        pitch = lerp(pitch, 0.65, track) + 0.039 * jolt + 0.058 * brace * recoil
        bank = 0.026 * jolt - 0.029 * brace * recoil
      }
    }
    cam.rotation.set(clamp(pitch, -1.53, 1.53), yaw, bank, 'YXZ')
    // Keep the viewer attached to the treads without ever taking over yaw.
    if (s.ashore) cam.quaternion.premultiply(deck.quaternion)
    if (survey === 1) {
      const g = nearestGyre(s.x, s.z)
      // A nearby overhead survey. Leave the vessel and its saved look alone.
      const scale = g.r / 9
      const offset = g === nearestGyre(0, 76) ? 9.4 : 2
      cam.position.set(g.x - offset * scale, 24 * scale, g.z + 18 * scale)
      cam.lookAt(g.x - offset * scale, 0, g.z + scale)
    } else if (survey === 2) {
      // A remote telescope above the spouts, aligned with the launch bearing.
      cam.position.copy(earthCenter).multiplyScalar(0.49)
      cam.lookAt(earthCenter)
    }
    // Once the pilot is safely back aboard, cut to an establishing shot.
    // Travel in gameplay never triggers this camera.
    if (ride) {
      // Ride with the hull, looking a little above the oncoming lip.
      const pitch = 0.097 + 0.19 * blend(elapsed, 7, 10) - 0.13 * shot.rush + 0.68 * shot.pitch
      cam.rotation.set(
        pitch + 0.13 * trim + tuning.motion * (0.008 * shot.flare + 0.011 * shot.rush) * Math.sin(24 * t),
        -heading,
        hull.rotation.z * 0.61 + 0.045 * shot.rush * Math.sin(3 * t) * tuning.motion,
        'YXZ',
      )
    } else if (closeup) {
      // Cut inside the sea and track its centre. A rising arc above the
      // breakwater gives the viaducts parallax as the signal reaches them.
      const progress = blend(s.ending, rescueStart - 1, cut + rescueDelay + 1)
      const arc = 0.5 + (progress - 0.5) * Math.min(1, tuning.motion)
      cam.position.set(21 - 54 * arc, -23 + 16 * arc, 184 - 4 * arc)
      cam.lookAt(0, -30, 61)
      cam.quaternion.premultiply(seaFrame)
      cam.position.applyQuaternion(seaFrame).add(world)
    } else if (s.inFinale) {
      // Widen the frame to reveal the top limb as the last vapor clears.
      cam.position.set(21 + 3 * reveal, 8 + 2 * reveal, 83 + 12 * reveal + Math.max(0, 1.4 - cam.aspect) * 85)
      cam.rotation.set(0.29 + 0.194 * reveal, 0.075 - 0.04 * reveal, 0, 'YXZ')
    }
    sequence.update(clock, cam, hull)
    cam.updateMatrixWorld()
  }
  return {
    update,
    hydro,
    impact,
    drag,
    recenter,
    changeView,
    observe,
    survey: () => survey,
    viewingFlow: () => flow,
  }
}
