import { smooth } from '../simulation/sea.ts'
import { seaLevel, tuning } from '../core/config.ts'
import type { State } from '../core/state.ts'
import { passageJet } from './route.ts'

export const stationNames = ['Haven', 'Gyre', 'Flare', 'Rift']

// A pair of failing ballast cells on Rift. One takes on water, drops and
// catches on its stop, then rebounds. Alternating cells load opposite rails.
// This clock drives both the render transform and the pilot's footing.
export function rift(s: State) {
  const t = s.atSea % 6.4
  const side = Math.floor(s.atSea / 6.4) % 2 ? 1 : -1
  const free = 1 - smooth(s.ages[3], 0.12, 1.9)
  const impulse = free * smooth(t, 2.1, 2.47) * (1 - smooth(t, 2.54, 3.19))
  const lift = free * smooth(t, 2.82, 3.43) * (1 - smooth(t, 3.43, 4.5))
  return { side, free, impulse, lift, warning: !s.fields[3] && t >= 0.64 && t < 2.1 }
}

// A planted foot keeps its grip. A full stride during the jolt flexes
// the knees and shortens the step. Only the downhill component across
// the tread can push the pilot sideways. Never drive the camera or yaw.
export function braceStep(
  s: State,
  stride: number,
  dt: number,
  angle: number,
  end: number,
  strength: number,
) {
  const pilot = s.phase
  if (pilot.kind !== 'ashore') return { grip: 1, slide: 0 }
  if (s.site !== 3 || strength <= 0 || pilot.walk <= 4 || pilot.walk >= end) {
    pilot.brace = 0
    return { grip: 1, slide: 0 }
  }
  const { side, impulse } = rift(s)
  const lane = smooth(pilot.walk, 4, 9) * (1 - smooth(pilot.walk, end - 7, end))
  const slip = impulse * lane * smooth(stride, 0.45, 0.94) * Math.min(1, strength)
  pilot.brace += (slip - pilot.brace) * (1 - Math.exp(-dt * (slip > pilot.brace ? 16 : 8)))
  const slope = 0.6 * Math.cos(angle) - side * 0.8 * Math.sin(angle)
  return { grip: 1 - 0.6 * slip, slide: 0.14 * slope * slip }
}
// One warning clock feeds the deck, rail, sound and pilot instruments.
export function deckEvent(s: State, i = s.site) {
  const strength = Math.min(1, tuning.motion * tuning.waves)
  if (i === 2 && strength) {
    const rough = seaLevel(s),
      pulse = passageJet(s.atSea, rough)
    return { warning: pulse.warning, impulse: (strength * pulse.power) / (1 + 0.38 * rough), brace: 0 }
  }
  if (i === 3 && strength) {
    const { warning, impulse } = rift(s)
    return { warning, impulse: strength * impulse, brace: s.ashore && s.site === 3 ? s.brace : 0 }
  }
  return { warning: false, impulse: 0, brace: 0 }
}
