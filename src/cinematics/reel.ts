import type { Action, Control, VoyageEvent } from '../core/commands.ts'
// The private walkthrough is an edit of the actual game. Between hard
// cuts all propulsion, glove, cable and lever actions use the player inputs.
// The establishing shot, wildlife, quench and gyre use detached lenses.
import type * as T from 'three'
import type { voyage } from './voyage.ts'
import { start, landing, step, stairs, type State } from '../core/simulation.ts'
import { passageGyre } from '../simulation/solar.ts'
import { pier } from '../gameplay/route.ts'
import { launch, ramp } from './launch.ts'

import { trackStrike } from '../world/meteor.ts'
export const duration = 97
const strikeStart = 56,
  strikeLength = 12
const tracking = (t: number) => t >= strikeStart && t < strikeStart + strikeLength

function title(t: number) {
  if (tracking(t)) return t < strikeStart + 3 ? 'Third field online   /   Asteroid inbound' : ''
  if (t >= strikeStart + strikeLength) t -= strikeLength
  if (t >= 82) return 'Nautilus'
  if (t >= 25.6 && t < 29.65) return 'Spilled coolant turns lava to black glass'
  if (t >= 34 && t < 38) return '01   Haven   /   Connect the coolant line'
  if (t >= 42.6 && t < 45.4) return 'Prime the drive and crank the turbine'
  if (t >= 48.15 && t < 51.8) return '02   Gyre   /   Fight the current'
  if (t >= 52.15 && t < 55.8) return '03   Flare   /   Time the crossing'
  if (t >= 56.15 && t < 59.5) return '04   Rift   /   Brace for the roll'
  if (t >= 65.2 && t < 68.8) return 'Four projectors online'
  if (t >= 71.8 && t < 75.8) return 'The ocean is clear of the Sun'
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
  function crank(n: number) {
    if (n >= 0 && n < 79) keys.add('operate')
    // The ratchet responds to edges. The last stroke fires the real
    // projector, including its sound, recoil and delayed contact pulse.
    if (n === 0 || (n >= 84 && n <= 144 && (n - 84) % 12 === 0)) interact('operate')
  }
  function tick(n: number) {
    keys.clear()
    if (n === 0) location(0, 0)
    else {
      const events = step(s, held, 1 / 60)
      if (events.length) respond?.(events)
    }
    // Insert a continuous take between the Flare crossing and Rift.
    // Keep scene time continuous, but retain the existing cue sheet below.
    if (tracking(n / 60)) {
      if (n === strikeStart * 60) {
        location(3, 54)
        Object.assign(s, pier(2, 9.7), { site: 2, meteor: { kind: 'active', site: 2, elapsed: 0 } })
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
    if (n === 47 * 60) controls.changeView(s, world.position)
    if (n === 48 * 60) {
      location(1, 31)
      Object.assign(s, { x: passageGyre.x - 10, z: passageGyre.z + 2.5, yaw: 1.24, speed: 9 })
    }
    if (t >= 51 && t < 52) {
      keys.add('forward')
      keys.add('boost')
    }
    if (n === 52 * 60) {
      location(2, 35.4)
      Object.assign(s, { x: 39, z: -41.5, yaw: -0.74, speed: 10 })
    }
    if ((t >= 52 && t < 52.55) || (t >= 54.55 && t < 56)) keys.add('forward')
    if (n === 56 * 60) {
      location(3, 39.0)
      Object.assign(s, pier(3, 9.7), { phase: { ...landing(), tethered: true, coolant: 1, walk: 42 } })
    }
    if (t >= 56 && t < 59.5) {
      keys.add('forward')
      pilot().footYaw = 1.57 - s.walk * stairs.angle
      pilot().footPitch = 0.08
    }
    if (n === 59.5 * 60) summit()
    if (t >= 59.5 && t < 62.5) crank(n - 59.5 * 60)
    if (n === 63.5 * 60) controls.changeView(s, world.position)
    if (n === 64 * 60) {
      // Cut from the last ignition to reboarding after the descent.
      pilot().walk = 0
      s.rough = 1
      s.retreat = 0.32
      s.ages = s.ages.map((v) => v + 18)
      interact('board')
    }
    if (n === 79 * 60 && s.phase.kind === 'finale') s.phase.elapsed = 22.8 // Cut from the flare to the returning wave.
    held.clear()
    for (const key of keys) held.add(key)
  }
  // Run the same sequence of 60 Hz input samples at any capture rate.
  // The outer renderer may run slower or faster than the simulation.
  const held = new Set<Control>()
  function advance(t: number) {
    const to = Math.floor(t * 60 + 1e-6)
    if (to < frame) {
      frame = -1
      held.clear()
    }
    while (frame < to) tick(++frame)
    return t < 8 ? t : Math.max(0, t - 8 + 11.65 - launch.unlock)
  }
  function pose(t: number) {
    if (tracking(t)) return trackStrike(cam, world.position, s.meteorSite, s.strikeTime)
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
    } else if (t >= 48 && t < 52) {
      const g = passageGyre,
        p = t - 48
      cam.position.set(g.x - 15 + 3.6 * p, 18.8 - 1.6 * p, g.z + 16 + 0.8 * p)
      cam.lookAt(g.x * 0.71 + s.x * 0.29, 0.1, g.z * 0.71 + s.z * 0.29)
    } else if (t >= 52 && t < 56) {
      cam.rotation.x += 0.22 * ramp(t, 52.1, 53.5) * (1 - ramp(t, 54, 55.7))
    } else return
    cam.updateMatrixWorld()
  }
  return { advance, pose, title }
}
