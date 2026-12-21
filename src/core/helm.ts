import type { Motion, Control } from './commands.ts'
import type { State } from './state.ts'
import { seaLevel, tuning, nosDuration } from './config.ts'
import { sites, type course, lengthTo, shoals, vents, jetAt } from '../gameplay/route.ts'
import { currentAt } from '../simulation/solar.ts'
export function helm(
  state: State,
  path: ReturnType<typeof course>,
  keys: ReadonlySet<Control>,
  dt: number,
  pad?: Motion,
) {
  const axis = (positive: Control, negative: Control) =>
    Number(keys.has(positive)) - Number(keys.has(negative))
  const turnInput = axis('right', 'left') || pad?.steer || 0
  const drive = axis('forward', 'reverse') || pad?.drive || 0
  const held = !!(keys.has('boost') || pad?.boost)
  if (!held) state.boostLock = false
  let target = drive * (drive < 0 ? Math.min(8, tuning.speed) : tuning.speed)
  let limit = Infinity
  if (Math.abs(turnInput) > 0.26 || target < 0) path.length = 0
  if (path.length) {
    const point = path[0],
      gap = lengthTo(state, point)
    const turn = Math.atan2(point.x - state.x, state.z - point.z) - state.yaw
    const error = Math.atan2(Math.sin(turn), Math.cos(turn))
    state.yaw += Math.max(-1.48 * dt, Math.min(1.48 * dt, error))
    // Ease into each waypoint. Turning in place consumes no nitrous.
    limit = gap * 1.65
    target *= Math.max(0, 1 - Math.abs(error) * 1.75)
    if (gap < 1.05) {
      path.shift()
      state.speed = target = 0
    }
  } else state.yaw += turnInput * dt * 1.2
  const dx = Math.sin(state.yaw),
    dz = -Math.cos(state.yaw)
  // Shorten the stopping distance only when heading into an apron.
  // Steering away from the same dock immediately releases the limiter.
  for (const p of sites) {
    const x = p.x - state.x,
      z = p.z - state.z
    if (x * dx + z * dz > 0 && Math.abs(z * dx - x * dz) < 11)
      limit = Math.min(limit, Math.max(1.5, (Math.hypot(x, z) - 9.65) * 2))
  }
  if (state.x * dx + state.z * dz > 0)
    limit = Math.min(limit, Math.max(1, (148 - Math.hypot(state.x, state.z)) * 2))
  const cruise = Math.min(target, limit)
  state.boost =
    held && !state.boostLock && state.nos > 0 && target > tuning.speed * 0.35 && limit > target + 0.1
  if (state.boost) {
    target = Math.min(limit, target * tuning.boostFactor)
    state.nos = Math.max(0, state.nos - dt / nosDuration)
    state.refillDelay = 0.55
    if (state.nos < 1e-6) {
      state.nos = 0
      state.boostLock = true
    }
  } else target = cruise
  const response = state.boost ? 4.7 : state.speed > tuning.speed + 0.1 ? 4 : 3.35
  state.speed = target + (state.speed - target) * Math.exp(-dt * response)
  // The guide checks drift with thrusters. Manual steering stays independent
  // of drift: the current can translate the skiff but never rotates the view.
  // While planing, less hull is carried by the surface. Even at minimum
  // cruise, full throttle gives enough authority to escape the roughest eye.
  const planing = Math.abs(state.speed) / tuning.speed
  const grip = Math.min(1, tuning.speed * 0.045)
  const drift = 1 - (1 - grip) * Math.min(1, planing)
  const flow = currentAt(
    state.x,
    state.z,
    seaLevel(state),
    tuning.current * drift,
    state.seaTime,
    path.length ? state.speed : undefined,
  )
  state.x += (dx * state.speed + flow.x) * dt
  state.z += (dz * state.speed + flow.z) * dt
  state.alert = false
  for (const [i, p] of vents.entries()) {
    const gap = lengthTo(state, p)
    if (gap > 20) continue
    const jet = jetAt(i, state.atSea, seaLevel(state))
    if ((jet.warning || jet.power > 0.12) && gap < 18 && (p.x - state.x) * dx + (state.z - p.z) * dz > 0)
      state.alert = true
    if (gap >= jet.radius || !jet.power) continue
    const impulse = jet.power * (1 - gap / jet.radius)
    state.kick = Math.max(state.kick, impulse)
    state.speed *= Math.exp(-dt * jet.drag * impulse)
  }
  for (const p of shoals) {
    const gap = lengthTo(state, p)
    if (gap >= p.r + 1.65) continue
    const nx = gap > 0.001 ? (state.x - p.x) / gap : 1,
      nz = gap > 0.001 ? (state.z - p.z) / gap : 0
    state.x = p.x + nx * (p.r + 1.65)
    state.z = p.z + nz * (p.r + 1.65)
    const into = -(nx * dx + nz * dz) * state.speed
    if (into > 0) {
      state.impact = Math.max(state.impact, Math.min(1, into / 9))
      state.speed *= Math.exp(-dt * 22)
      state.boost = false
      if (!path.length) {
        state.notice = 'Basalt shoal · Reverse or steer clear'
        state.timer = 1.25
      }
    }
  }
  const r = Math.hypot(state.x, state.z)
  if (r > 148) {
    state.x *= 148 / r
    state.z *= 148 / r
    state.speed = 0
  }
  for (const [i, p] of sites.entries()) {
    const radius = lengthTo(state, p)
    if (radius === 0) {
      state.z = p.z + 9.65
      state.speed = 0
    } else if (radius < 9.65) {
      state.x = p.x + ((state.x - p.x) * 9.65) / radius
      state.z = p.z + ((state.z - p.z) * 9.65) / radius
      state.speed = 0
    }
    if (radius < lengthTo(state, sites[state.site])) state.site = i
  }
}
