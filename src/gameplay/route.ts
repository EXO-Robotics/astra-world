import { footprint, passageGyre } from '../simulation/solar.ts'

// Projector centers in metres. Docks and gallery entrances face local +Z.
export const sites = [
  { x: 0, z: 0 },
  { x: 66, z: -22 },
  { x: 18, z: -82 },
  { x: -62, z: -32 },
]
// The throat of the first passage is wide enough for the skiff.
// Later passages force a turn around solid blocks of cooling crust.
export const shoals = [
  { x: -18.3, z: 60.9, r: 3.65, h: 8.8 },
  { x: 10, z: 35, r: 5.8, h: 11 },
  { x: 31, z: -18, r: 5.1, h: 9.2 },
  { x: 43, z: 20, r: 6, h: 13.5 },
  { x: 34, z: -31, r: 6.3, h: 12 },
  { x: 69, z: -62, r: 7.3, h: 15.4 },
  { x: -11, z: -34, r: 6.4, h: 14.8 },
  { x: -38, z: -73, r: 6.1, h: 10.3 },
  { x: -40, z: -6, r: 7, h: 9.9 },
  { x: -54, z: 23, r: 6.8, h: 11.6 },
  { x: 12, z: -33, r: 5.5, h: 11.7 },
]
// Two vents straddle the 02 → 03 approach. Their plumes lean inwards
// over the crossing. The second breaks a beat after the first.
export const jetGate = { x: 24.4, z: -58.2 }
const delay = 0.24
export const vents = [
  { x: 0, z: 37, phase: 0.11 },
  { x: jetGate.x - 2.9, z: jetGate.z + 2.6, phase: 0, lag: 0 },
  { x: jetGate.x + 2.9, z: jetGate.z - 2.6, phase: 0, lag: delay },
  { x: -26, z: -54, phase: 0.82 },
  { x: -34, z: 6, phase: 0.28 },
]
// Shared pressure clock for the ribbons, spatial sound, HUD, deck and
// helm. Sample before zero as well, for the oldest parcels still aloft.
export function passageJet(seconds: number, rough: number) {
  const period = 7.2
  const age = seconds - period * Math.floor(seconds / period)
  const duration = 2.45 + 0.55 * rough
  const burst = age < duration ? Math.sin((Math.PI * age) / duration) : 0
  return {
    warning: age >= period - 1.9,
    power: burst * burst * (1 + 0.38 * rough),
    next: period - age,
    active: age < duration + delay,
  }
}
export function jetAt(i: number, seconds: number, rough: number) {
  const vent = vents[i]
  if (vent.lag !== undefined) {
    const { warning, power } = passageJet(seconds - vent.lag, rough)
    return { warning, power, radius: 8.4, drag: 4.6 }
  }
  const q = (seconds / 5.8 + vent.phase) % 1
  // Precursor, eruption and receding spray. The pressure shares this clock.
  const burst = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (q - 0.34) / (0.42 + 0.13 * rough)))))
  return { warning: q > 0.13 && q < 0.4, power: burst * burst * (1 + 0.38 * rough), radius: 5.8, drag: 2.35 }
}
type Point = { x: number; z: number }
export const lengthTo = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.z - p.z)
export const pier = (i: number, offset = 6) => ({ x: sites[i].x, z: sites[i].z + offset })

type Boat = Point & { yaw: number; atSea: number; seaTime: number; path?: Point[] }
type Cue = { site: 1 | 2; phase: string; hint: string; warning: boolean }
// Only flag an obstacle ahead of the bow or one already under the hull.
// The two crossings work even when the pilot visits in a different order.
export function crossingCue(s: Boat, rough: number, strength: number): Cue | null {
  const dx = Math.sin(s.yaw),
    dz = -Math.cos(s.yaw)
  const ahead = (p: Point, width: number) => {
    // On assist, use the planned line. Turning toward a waypoint can
    // briefly aim straight through a hazard the next leg actually avoids.
    if (s.path?.length) {
      let from: Point = s
      for (const to of s.path) {
        const ax = to.x - from.x,
          az = to.z - from.z
        const t = ((p.x - from.x) * ax + (p.z - from.z) * az) / (ax * ax + az * az || 1)
        const q = Math.min(1, Math.max(0, t))
        if (Math.hypot(p.x - from.x - ax * q, p.z - from.z - az * q) < width) return true
        if (lengthTo(s, to) > 36) break
        from = to
      }
      return false
    }
    const x = p.x - s.x,
      z = p.z - s.z
    return x * dx + z * dz > 0 && Math.abs(z * dx - x * dz) < width
  }
  if (strength > 0 && lengthTo(s, passageGyre) < 31) {
    const g = footprint(passageGyre, s.seaTime)
    // Ignore the feathered edge grazed while leaving port 02 for 03.
    const inside = lengthTo(s, g) < 0.96 * g.r
    if (inside || ahead(g, 0.92 * g.r))
      return {
        site: 1,
        warning: inside,
        phase: inside ? '02 · Crosscurrent' : '02 · Whirlpool ahead',
        hint: inside ? 'Keep throttle up to break free' : 'Boost through or skirt the rim',
      }
  }
  const d = lengthTo(s, jetGate)
  if (d < 8 || (d < 32 && ahead(jetGate, 12))) {
    const jet = passageJet(s.atSea, rough)
    const warning = jet.warning || jet.active
    const phase = jet.active
      ? 'Jets erupting'
      : jet.warning
        ? 'Jets in ' + (Math.ceil(jet.next * 10) * 0.1).toFixed(1) + ' s'
        : 'Jets clear'
    const hint = warning && d > 12 ? 'Ease off or steer wide' : 'Push through the gap'
    return { site: 2, warning, phase: '03 · ' + phase, hint }
  }
  return null
}

// Only planned on request. A small visibility graph keeps the assisted
// course clear of the aprons, even from the far side of an island.
export function course(from: Point, site: number): Point[] {
  const start = { x: from.x, z: from.z },
    approach = pier(site, 17)
  const blocks = [...sites.map((p) => ({ ...p, r: 12 })), ...shoals.map((p) => ({ ...p, r: p.r + 2.4 }))]
  const points = [
    start,
    approach,
    ...blocks.flatMap(({ x, z, r }) =>
      Array.from({ length: 8 }, (_, i) => ({
        x: x + (1.14 * r + 1.1) * Math.sin((i * Math.PI) / 4),
        z: z + (1.14 * r + 1.1) * Math.cos((i * Math.PI) / 4),
      })),
    ),
  ]
  function clear(a: Point, b: Point) {
    const dx = b.x - a.x,
      dz = b.z - a.z
    for (const c of blocks) {
      const f = Math.min(1, Math.max(0, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
      const gap = Math.hypot(a.x + dx * f - c.x, a.z + dz * f - c.z)
      if (gap < Math.min(c.r, lengthTo(a, c) - 0.001)) return false
    }
    return true
  }
  const costs = points.map(() => Infinity),
    previous = points.map(() => -1)
  const used = new Set<number>()
  costs[0] = 0
  while (!used.has(1)) {
    let i = -1
    for (let j = 0; j < points.length; j++)
      if (!used.has(j) && costs[j] < (i < 0 ? Infinity : costs[i])) i = j
    if (i < 0) return []
    used.add(i)
    for (let j = 1; j < points.length; j++) {
      if (used.has(j)) continue
      const cost = costs[i] + lengthTo(points[i], points[j])
      if (cost < costs[j] && clear(points[i], points[j])) {
        costs[j] = cost
        previous[j] = i
      }
    }
  }
  const path = [pier(site, 10)]
  for (let i = 1; i > 0; i = previous[i]) path.unshift(points[i])
  return path
}
