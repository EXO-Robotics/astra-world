// The embedded stereo mix, deck, door switch and jaws share this clock.
export const launch = {
  voice: 1.18,
  unlock: 18.86,
  open: 20.11,
  skid: 20.13,
  wave: 20.32,
  trip: 20.68,
  fall: 20.85,
  bite: 21.32,
  swallow: 21.84,
  dive: 22.16,
  touchdown: 22.65,
  end: 24,
} as const
export const lines: [number, number, string][] = [
  [1.18, 3.63, 'This is what you’ve been training for, soldier.'],
  [3.74, 6.95, 'The Sun’s surface is 10,000 degrees Fahrenheit.'],
  [7.02, 7.99, 'Don’t worry, though.'],
  [8.01, 9.77, 'The Space Force dropped cooling stations'],
  [9.77, 11.65, 'at the gravity beacons for us.'],
  [11.74, 13.21, 'Whatever happens out there,'],
  [13.21, 15.06, 'we have to stop that water planet'],
  [15.06, 16.73, 'from extinguishing the Sun.'],
  [16.79, 18.78, 'The whole Earth is counting on you.'],
]
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const fraction = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
export function ramp(t: number, a: number, b: number) {
  const f = fraction(t, a, b)
  return f * f * (3 - 2 * f)
}
export function switchLift(t: number) {
  return ramp(t, 11.94, 13.19) * (1 - ramp(t, 19.49, 20.18))
}
export function launchPose(t: number) {
  const opening = ramp(t, launch.unlock, launch.open)
  const boarding = ramp(t, 19.25, 21.1)
  const drift = ramp(t, 21.02, launch.end)
  const z = 93 - 13 * boarding - 4 * drift
  const hit = t - launch.wave
  // An oblique impact lifts the nose, rolls the deck to port and rebounds.
  const kick = ramp(t, launch.skid, launch.wave + 0.06) * (1 - ramp(hit, 0.08, 0.52))
  const rebound = ramp(hit, 0.07, 0.48) * (1 - ramp(hit, 0.49, 1.29))
  const pitch = 0.118 * kick - 0.059 * rebound
  const roll = 0.157 * kick - 0.093 * rebound
  const altitude = 1.25 + 18 * (1 - ramp(t, 0.5, 17.3)) + 0.41 * kick - 0.13 * rebound
  const drop = ramp(t, 21.52, launch.touchdown)
  const walk = ramp(t, 0, 1.88),
    turn = ramp(t, 11.78, 13.66)
  const slide = ramp(t, launch.skid, launch.trip)
  const air = fraction(t, launch.fall, launch.bite)
  const caught = ramp(t, launch.bite, launch.swallow)
  const gape = ramp(t, 20.41, 21.22) * (1 - ramp(t, 21.4, 21.82))
  return { opening, z, altitude, drop, walk, turn, pitch, roll, slide, air, caught, gape }
}
export type LaunchPose = ReturnType<typeof launchPose>
export function captionAt(t: number) {
  return lines.find(([a, b]) => t >= a && t < b)?.[2] ?? ''
}

export type BriefingEvent = 'captainStep' | 'radioCheck' | 'hatchOpen' | 'stumble' | 'touchdown'
const cues: [number, BriefingEvent][] = [
  [0.32, 'captainStep'],
  [0.78, 'captainStep'],
  [1.02, 'radioCheck'],
  [1.23, 'captainStep'],
  [1.71, 'captainStep'],
  [12.41, 'captainStep'],
  [13.14, 'captainStep'],
  [launch.unlock, 'hatchOpen'],
  [20.49, 'stumble'],
  [launch.touchdown, 'touchdown'],
]
// Seeking past the briefing bypasses this clock. Continuous playback
// delivers every crossing once, including multiple cues in a long frame.
export function briefingCues(from: number, to: number, out: { push(event: BriefingEvent): void }) {
  for (const [time, event] of cues) if (from < time && time <= to) out.push(event)
}
