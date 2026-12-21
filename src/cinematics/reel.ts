import { advanceAnomaly } from '../simulation/gravity-anomaly.ts'
import { rescueDelay, rescueMessage } from './rescue.ts'
import { escapeCut, finaleSeconds } from './tide.ts'
import type { Action, Control, VoyageEvent } from '../core/commands.ts'
// The walkthrough is an edit of the actual game. Between hard
// cuts all propulsion, glove, cable and lever actions use the player inputs.
// The establishing shot, wildlife, quench and gyre use detached lenses.
import type * as T from 'three'
import type { voyage } from './voyage.ts'
import { start, landing, step, stairs, type State } from '../core/simulation.ts'
import { passageGyre } from '../simulation/solar.ts'
import { pier } from '../gameplay/route.ts'
import { launch, ramp } from './launch.ts'

import { trackStrike } from '../world/meteor.ts'
export const departure = 94
export const duration = departure + 5
const strikeStart = 56,
  strikeLength = 12
const tracking = (t: number) => t >= strikeStart && t < strikeStart + strikeLength

function title(t: number) {
  if (t >= 4.3 && t < 7.9) return 'Atlantis is evacuating. Its ocean is falling into the Sun.'
  if (t >= 45.7 && t < 48) return 'An unknown mass is pulling on Nautilus.'
  if (t >= 48.1 && t < 50.45) return '02   Gyre   /   Align the field'
  if (t >= 50.5 && t < 52.6) return 'Starlight is bending above Earth.'
  if (tracking(t)) return t < strikeStart + 3.7 ? 'The same pull has diverted an asteroid.' : ''
  if (t >= departure) return 'Nautilus'
  if (t >= strikeStart + strikeLength) t -= strikeLength
  if (t >= 25.6 && t < 29.65) return 'Spilled coolant turns lava to black glass'
  if (t >= 34 && t < 38) return '01   Haven   /   Connect the coolant line'
  if (t >= 42.6 && t < 45.4) return 'Prime the drive and crank the turbine'
  if (t >= 52.75 && t < 55.8) return '03   Flare   /   Balance coolant pressure'
  if (t >= 56.15 && t < 58.8) return '04   Rift   /   Brace for the roll'
  if (t >= 58.9 && t < 61.55) return 'Synchronize the four gravity fields'
  if (t >= 64.35 && t < 67.9) return 'A black hole pulled Nautilus out of orbit.'
  if (t >= 68 && t < 71.3) return 'All four fields locked. Nautilus is breaking free.'
  if (t >= 76.6 && t < 81.4) return 'I’ll hold the field. Get them clear.'
  if (t >= 71.8 && t < 75.8) return rescueMessage
  return ''
}

export function director(
  s: State,
  controls: ReturnType<typeof voyage>,
  world: T.Mesh,
  cam: T.PerspectiveCamera,
  keys: Set<Control>,
  interact: (key: Action) => void,
  respond?: (events: VoyageEvent[]) => void,
) {
  let frame = -1
  // Cut past the travel between stations without fast-forwarding the
  // shader clocks, shader-driven fish, ambient sound or gravity winds.
  function location(site: number, atSea: number) {
    Object.assign(s, start(), {
      phase: { kind: 'helm', path: [] },
      site,
      atSea,
      seaTime: atSea * (1 + 0.16 * site),
      retreat: 0.043 * site,
      rough: site / 4,
    })
    for (let i = 0; i < site; i++) {
      s.fields[i] = true
      s.ages[i] = 22 + 45 * (site - i)
    }
    advanceAnomaly(s.anomaly, site, 10, s.retreat)
    controls.recenter()
  }
  function pilot() {
    if (s.phase.kind !== 'ashore') throw Error('Expected an ashore take')
    return s.phase
  }
  function summit() {
    pilot().walk = stairs.end
    pilot().radius = stairs.radius
    pilot().brace = 0
    controls.recenter(s)
  }
  function advanceTick(input: ReadonlySet<Control>, dt = 1 / 60) {
    const events = step(s, input, dt)
    if (events.length) respond?.(events)
  }
  // Cut out the repeated walk and prime. The actual servo and valve
  // still run to completion and send the same cues as the player's.
  function primedSummit() {
    Object.assign(s, pier(s.site, 9.7), {
      phase: { ...landing(), tethered: true, coolant: 1 },
      speed: 0,
      yaw: 0,
    })
    summit()
    const prime = new Set<Control>(['operate'])
    for (let i = 0; i < 73; i++) advanceTick(prime)
  }
  function crank(n: number) {
    if (n >= 0 && n < 79) keys.add('operate')
    // The ratchet responds to edges. The last stroke fires the real
    // projector, including its sound, recoil and delayed contact pulse.
    if (n === 0 || (n >= 84 && n <= 144 && (n - 84) % 12 === 0)) interact('operate')
  }
  function tick(n: number) {
    keys.clear()
    // Stretch only the escape shot. Keep the ocean moving through the last
    // transmission and reach the actual end of the voyage on the final frame.
    if (n > departure * 60 && s.phase.kind === 'finale') {
      const ticksLeft = duration * 60 - n + 1
      advanceTick(keys, (finaleSeconds - s.phase.elapsed) / ticksLeft)
      return
    }
    if (n === 0) location(0, 0)
    else advanceTick(held)
    // Insert a continuous take between the Flare crossing and Rift.
    // Keep scene time continuous, but retain the existing cue sheet below.
    if (tracking(n / 60)) {
      if (n === strikeStart * 60) {
        for (let i = 0; i < 100 && !s.fields[2]; i++) advanceTick(keys)
        pilot().walk = 0
        s.rough = 0.75
        s.retreat = 0.129
        s.ages = s.ages.map((v) => v + 18)
        advanceAnomaly(s.anomaly, 3, 10, s.retreat)
        interact('board')
      }
      held.clear()
      return
    }
    if (n >= (strikeStart + strikeLength) * 60) n -= strikeLength * 60
    const t = n / 60
    if (n === 4 * 60) controls.changeView(s, world.position)
    if (n === 8 * 60) {
      Object.assign(s, start(), { phase: { kind: 'briefing', elapsed: 11.65 } })
      controls.recenter()
    }
    // End the captain's last sentence before the hatch opens. Keep the
    // landing and the shark's first deliberate crossing in the same take.
    if (t >= 8 && t <= 20.35 && s.phase.kind === 'briefing') {
      s.phase.elapsed = 11.65 + t - 8
      if (s.phase.elapsed >= launch.end) s.phase = { kind: 'helm', path: [] }
    }
    if (t >= 24.2 && t < 26.05) {
      keys.add('forward')
      keys.add('boost')
    }
    if (t >= 30.5 && t < 33.5) keys.add('forward')
    if (n === 34 * 60) interact('board')
    if (n === 34.5 * 60) interact('operate')
    if (t >= 36 && t < 40) {
      keys.add('forward')
      pilot().footYaw = 1.14 + 0.43 * ramp(t, 36, 36.4) - s.walk * stairs.angle
      pilot().footPitch = -0.04 + 0.21 * ramp(t, 36, 36.9)
    }
    if (n === 40 * 60) pilot().walk = stairs.end - 16
    if (t >= 40 && t < 42.25) {
      keys.add('forward')
      pilot().footYaw = 1.57 - s.walk * stairs.angle
      pilot().footPitch = -0.04 - 0.25 * ramp(t, 40, 42.25)
    }
    if (n === 42.25 * 60) summit()
    if (t >= 43 && t < 46) crank(n - 43 * 60)
    if (n === 48 * 60) {
      location(1, 31)
      Object.assign(s, { x: passageGyre.x - 10, z: passageGyre.z + 2.5, yaw: 1.24, speed: 9 })
    }
    if (n === 49 * 60) primedSummit()
    if (t >= 49 && t < 50.1) keys.add('operate')
    if (n === 52 * 60) {
      location(2, 35.4)
      Object.assign(s, { x: 39, z: -41.5, yaw: -0.74, speed: 10 })
    }
    if (t >= 52 && t < 52.55) keys.add('forward')
    const valveTick = n - 54.25 * 60
    if (valveTick === 0) primedSummit()
    if (valveTick >= 0 && valveTick <= 36 && valveTick % 12 === 0) interact('operate')
    if (n === 56 * 60) {
      location(3, 39.0)
      Object.assign(s, pier(3, 9.7), { phase: { ...landing(), tethered: true, coolant: 1, walk: 42 } })
    }
    if (t >= 56 && t < 58.8) {
      keys.add('forward')
      pilot().footYaw = 1.57 - s.walk * stairs.angle
      pilot().footPitch = 0.08
    }
    if (n === 58.8 * 60) summit()
    if (t >= 58.8 && t < 62.25) keys.add('operate')
    if (n === 64 * 60) {
      // Cut from the last ignition to reboarding after the descent.
      pilot().walk = 0
      s.rough = 1
      s.retreat = 0.32
      s.ages = s.ages.map((v) => v + 18)
      interact('board')
    }
    // Compress the plunge after the wave. Leave the pilot in darkness
    // for a beat before cutting to the ocean beyond the lens.
    if (t >= 79 && s.phase.kind === 'finale') {
      const seconds = t - 79
      const target =
        seconds < 1.5
          ? 22.8 + seconds * 2
          : seconds < 3
            ? 25.8 + (seconds - 1.5) * 8.4
            : escapeCut + rescueDelay
      // Run through each sound threshold even in the accelerated cut.
      while (s.phase.kind === 'finale' && s.phase.elapsed < target - 1e-7)
        advanceTick(keys, Math.min(1 / 60, target - s.phase.elapsed))
    }
    held.clear()
    for (const key of keys) held.add(key)
  }
  // Run the same sequence of 60 Hz input samples at any capture rate.
  // The outer renderer may run slower or faster than the simulation.
  const held = new Set<Control>()
  function advance(t: number) {
    const to = Math.floor(Math.min(duration, t) * 60 + 1e-6)
    if (to < frame) {
      frame = -1
      held.clear()
    }
    while (frame < to) tick(++frame)
    return t < 8 ? t : Math.max(0, t - 8 + 11.65 - launch.unlock)
  }
  function pose(t: number) {
    if (tracking(t) && s.meteor.kind === 'active')
      return trackStrike(cam, world.position, s.meteor.site, s.meteor.elapsed)
    if (t >= strikeStart + strikeLength) t -= strikeLength
    if (t < 4) {
      // A slow pass over the bow. Let the tower move across the face
      // of the suspended sea, with Earth still in the left of frame.
      cam.position.set(14 - 3.7 * t, 8.7 + 0.64 * t, 99 - 5.2 * t)
      cam.rotation.set(0.33 + 0.026 * t, -0.08 - 0.022 * t, 0, 'YXZ')
    } else if (t < 8) {
      const p = (t - 4) / 4,
        c = world.position
      cam.position.set(-11 + 17 * p, 9 + 7 * p, 84 - 14 * p)
      cam.lookAt(c.x - 15 + 16 * p, c.y - 19 - 19 * p, c.z)
      cam.fov = 52 - 5 * p
      cam.updateProjectionMatrix()
    } else if (t >= 26.55 && t < 30.5) {
      // The spray retains forward momentum even after the hull stops.
      // Follow its landing site, just short of the apron at Haven.
      const p = (t - 26.55) / 3.95
      cam.position.set(-6.7 - 1.4 * p, 5.7 - 1.5 * p, 21.8 - 5.2 * p)
      cam.lookAt(-1.2, -0.3, 15.4 - 1.6 * p)
      cam.fov = 55
      cam.updateProjectionMatrix()
    } else if (t >= 20.35 && t < 34) {
      cam.rotation.x +=
        0.15 * ramp(t, 21.5, 22.8) * (1 - ramp(t, 23.6, 24.8)) -
        0.46 * ramp(t, 25, 26.2) * (1 - ramp(t, 26.6, 30)) +
        0.27 * ramp(t, 30.5, 32.4) * (1 - ramp(t, 32.7, 33.9))
    } else if (t >= 50.5 && t < 52) {
      cam.position.set(-121, 105, -165)
      cam.lookAt(-450, 423, -706)
      cam.fov = 35 - 3 * (t - 50.5)
      cam.updateProjectionMatrix()
    } else if (t >= 48 && t < 49) {
      const g = passageGyre,
        p = t - 48
      cam.position.set(g.x - 15 + 3.6 * p, 18.8 - 1.6 * p, g.z + 16 + 0.8 * p)
      cam.lookAt(g.x * 0.71 + s.x * 0.29, 0.1, g.z * 0.71 + s.z * 0.29)
    } else if (t >= 52 && t < 54.25) {
      cam.rotation.x += 0.22 * ramp(t, 52.1, 53.5) * (1 - ramp(t, 54, 55.7))
    } else return
    cam.updateMatrixWorld()
  }
  return { advance, pose, title }
}
