import { dormant, inbound, aftermath } from '../simulation/meteor.ts'
import { braceStep } from '../gameplay/deck-challenge.ts'
import { launch, ramp } from '../cinematics/launch.ts'
import { rescueStart } from '../cinematics/rescue.ts'
import { finaleSeconds } from '../cinematics/tide.ts'
import { currentAt } from '../simulation/solar.ts'
import type { Motion } from '../input/controller.ts'
import { sites, pier, course, lengthTo, shoals, vents, jetAt } from '../gameplay/route.ts'
import { tuning, nosDuration, nosRefill, stairs } from './config.ts'

export { finaleSeconds, tuning, nosDuration, nosRefill, stairs }
export const introDuration = launch.end

export function start() {
  return {
    x: 0,
    z: 76,
    yaw: 0,
    speed: 0,
    heat: 0,
    brace: 0,
    tethered: false,
    retreat: 0,
    launchRetreat: 0,
    boilOffset: 0,
    coolant: 0,
    prime: 0,
    taps: 0,
    ratchet: 0,
    pauseTime: 0,
    release: false,
    meteor: dormant,
    meteorSite: 0,
    atSea: 0,
    kick: 0,
    impact: 0,
    alert: false,
    nos: 1,
    boost: false,
    boostLock: false,
    refillDelay: 0,
    rough: 0,
    seaTime: 0,
    notice: '',
    timer: 0,
    intro: 0,
    foot: false,
    walk: 0,
    site: 0,
    footYaw: 1.14,
    footPitch: -0.04,
    radius: stairs.radius,
    pace: 0,
    fields: sites.map(() => false),
    ages: sites.map(() => 0),
    path: [] as ReturnType<typeof course>,
    ending: -1,
  }
}
export type State = ReturnType<typeof start>

export function count(state: State): number {
  let active = 0
  for (const field of state.fields) if (field) active++
  return active
}
export const seaLevel = (state: State) => (tuning.preview < 0 ? state.rough : tuning.preview / 4)
export const complete = (state: State) => state.fields.every(Boolean)
export const distance = (state: State, i = state.site) => lengthTo(state, pier(i))
export const docked = (state: State) => distance(state) < 6
export const destination = (state: State) => {
  const i = state.fields.indexOf(false)
  return i === -1 ? state.site : i
}
export const atPort = (state: State) => state.foot && state.walk <= 4
export const summit = (state: State) => state.foot && state.walk >= stairs.end - 2
export const heightAt = (step: number) => 1.11 + Math.min(step, stairs.steps) / 6
export const launching = (state: State) => state.intro < introDuration

export function getHeatRate(state: State): number {
  const exposed = state.foot && !atPort(state) && !state.tethered
  return exposed ? tuning.heat : 0
}

export function getRemainingSafeTime(state: State): number {
  const rate = getHeatRate(state)
  return rate === 0 ? Infinity : (100 - state.heat) / rate
}

export function faceStairs(state: State, down: boolean) {
  const landing = Math.min(1, Math.max(0, (state.walk - stairs.steps) / 10))
  state.footYaw = -state.walk * stairs.angle + (down ? -1 : 1) * 1.37
  state.footPitch = down ? -0.74 : -0.04 - landing * 0.25
}
export const facingDown = (state: State) => Math.sin(state.footYaw + state.walk * stairs.angle) < 0
// Polar coordinates keep the floor continuous across revolutions. Resolve
// actual view-space movement along and across the tread at every substep.
// A rail blocks only the component going through it. Never rotate the view.

function walk(state: State, keys: Set<string>, dt: number, pad?: Motion) {
  const axis = (positive: string, negative: string) => Number(keys.has(positive)) - Number(keys.has(negative))
  state.footYaw += axis('ArrowLeft', 'ArrowRight') * dt * 1.55
  state.footPitch = Math.min(1.53, Math.max(-1.53, state.footPitch + axis('ArrowUp', 'ArrowDown') * dt * 1.2))
  const forward = axis('KeyW', 'KeyS') || pad?.drive || 0
  const side = axis('KeyD', 'KeyA') || pad?.steer || 0
  const heading = state.footYaw + state.walk * stairs.angle
  const stride = Math.hypot(forward, side)
  const { grip, slide } = braceStep(
    state,
    stride,
    dt,
    -state.walk * stairs.angle,
    stairs.steps,
    tuning.motion * tuning.waves,
  )
  const distance = (stairs.radius * stairs.angle * stairs.rate * dt) / Math.max(1, stride)
  const tangent = (Math.sin(heading) * forward - Math.cos(heading) * side) * distance * grip
  const radial = (-(Math.cos(heading) * forward + Math.sin(heading) * side) * grip + slide) * distance
  const radius = Math.min(stairs.max, Math.max(stairs.min, state.radius + radial))
  const progress = Math.min(
    stairs.end,
    Math.max(0, state.walk + tangent / ((state.radius + radius) * 0.5 * stairs.angle)),
  )
  state.pace += Math.hypot((progress - state.walk) * stairs.angle * state.radius, radius - state.radius)
  state.radius = radius
  state.walk = progress
}

export const strokes = 6,
  holdSeconds = 1.2
export const startingPower = (state: State) => state.prime * 0.42 + (state.taps / strokes) * 0.58

export function resetStarter(state: State) {
  state.prime = state.taps = state.ratchet = state.pauseTime = 0
  state.release = false
}

function starter(state: State, held: boolean, dt: number) {
  if (!summit(state)) {
    resetStarter(state)
    return
  }
  const active = state.fields[state.site]
  if (state.release) {
    if (!held) state.release = false
    return
  }
  if (!active && state.prime === 1) {
    // Optional sustained input runs the same pawl through all six teeth.
    // The final stroke latches until release, even if E stays held for minutes.
    if (tuning.hold && held) {
      state.ratchet += dt
      if (state.ratchet >= 0.28) {
        state.ratchet -= 0.28
        action(state, 'KeyE')
      }
      return
    }
    state.ratchet = 0
    // In manual mode, only rising edges advance the ratchet.
    state.pauseTime += dt
    if (state.pauseTime > 3.5) {
      state.pauseTime = 2.62
      if (state.taps) state.taps--
      else resetStarter(state)
    }
    return
  }
  state.prime = held ? Math.min(1, state.prime + dt / holdSeconds) : 0
  if (active && state.prime === 1) {
    state.fields[state.site] = false
    state.ages[state.site] = 0
    resetStarter(state)
    state.release = true
  }
}

function beginEnding(state: State) {
  state.speed = 0
  state.boost = false
  state.launchRetreat = state.retreat
  state.ending = 0
}

function board(state: State, reason = '') {
  resetStarter(state)
  Object.assign(state, {
    speed: 0,
    boost: false,
    brace: 0,
    coolant: 0,
    tethered: false,
    foot: false,
    walk: 0,
    path: [],
    notice: reason ? reason + ' · Respawned aboard' : '',
    timer: reason ? 2 : 0,
  })
  if (state.meteor === inbound) state.meteor = 0
  if (reason) state.heat = 0
  // A respawn preserves the four switches. Only a deliberate return
  // commits the final shot. A respawned pilot can confirm it from the helm.
  if (!reason && complete(state)) beginEnding(state)
}

function helm(state: State, keys: Set<string>, dt: number, pad?: Motion) {
  const axis = (positive: string, negative: string) => Number(keys.has(positive)) - Number(keys.has(negative))
  const turnInput = axis('KeyD', 'KeyA') || pad?.steer || 0
  const drive = axis('KeyW', 'KeyS') || pad?.drive || 0
  const held = !!(keys.has('ShiftLeft') || keys.has('ShiftRight') || pad?.boost)
  if (!held) state.boostLock = false
  let target = drive * (drive < 0 ? Math.min(8, tuning.speed) : tuning.speed)
  let limit = Infinity
  if (Math.abs(turnInput) > 0.26 || target < 0) state.path.length = 0
  if (state.path.length) {
    const point = state.path[0],
      gap = lengthTo(state, point)
    const turn = Math.atan2(point.x - state.x, state.z - point.z) - state.yaw
    const error = Math.atan2(Math.sin(turn), Math.cos(turn))
    state.yaw += Math.max(-1.48 * dt, Math.min(1.48 * dt, error))
    // Ease into each waypoint. Turning in place consumes no nitrous.
    limit = gap * 1.65
    target *= Math.max(0, 1 - Math.abs(error) * 1.75)
    if (gap < 1.05) {
      state.path.shift()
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
    state.path.length ? state.speed : undefined,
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
      if (!state.path.length) {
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
    if (radius < 9.65) {
      state.x = p.x + ((state.x - p.x) * 9.65) / radius
      state.z = p.z + ((state.z - p.z) * 9.65) / radius
      state.speed = 0
    }
    if (radius < lengthTo(state, sites[state.site])) state.site = i
  }
}

export function step(state: State, keys: Set<string>, dt: number, pad?: Motion) {
  // Smooth the sea state independently of switch order. Integrating the
  // wave clock avoids phase jumps when a field is activated or released.
  const activeCount = count(state)
  state.rough += (activeCount / 4 - state.rough) * (1 - Math.exp(-dt * 1.25))
  if (state.intro >= launch.unlock) state.seaTime += dt * (1 + 0.64 * seaLevel(state))
  if (launching(state)) {
    state.intro = Math.min(introDuration, state.intro + dt)
    return
  }
  state.atSea += dt
  if (state.meteor >= 0) state.meteor = Math.min(aftermath, state.meteor + dt)
  state.kick *= Math.exp(-dt * 3.7)
  state.impact *= Math.exp(-dt * 4)
  let youngestField = Infinity
  for (let i = 0; i < state.fields.length; i++) {
    if (state.fields[i]) {
      state.ages[i] += dt
      youngestField = Math.min(youngestField, state.ages[i])
    } else {
      state.ages[i] = 0
    }
  }
  // Retain every push, even if a lever is released. Reserve the large
  // displacement for the completed array so the storm survives the trip.
  if (state.ending >= 0) {
    state.ending = Math.min(finaleSeconds, state.ending + dt)
    // The last recoil must finish before cutting to the palace, even
    // after an immediate overboard respawn with four fields latched.
    state.retreat = state.launchRetreat + (1 - state.launchRetreat) * ramp(state.ending, 0, rescueStart)
    state.heat = Math.max(0, state.heat - tuning.cooling * dt)
    return
  }
  const allActive = activeCount === state.fields.length
  const limit = allActive ? 0.32 : activeCount * 0.043
  // The newest pressure front needs 600 ms to reach the ocean. Reuse
  // the minimum computed above, without allocating a filtered array.
  if (state.retreat < limit && youngestField > 0.6) {
    const acceleration = Math.min(1, (youngestField - 0.6) * 0.87)
    const rate = allActive ? 0.038 : 0.013
    const brake = 0.18 + 0.82 * Math.min(1, (limit - state.retreat) / (rate * 1.7))
    state.retreat = Math.min(limit, state.retreat + rate * acceleration * brake * dt)
  }
  // Integrate the extra heat near the failing ballast. The drops, their
  // vapor trails and the cyclone all advance on one continuous clock.
  if (!state.fields[3]) state.boilOffset += dt * 0.32 * (1 - ramp(distance(state, 3), 10, 49))
  state.timer = Math.max(0, state.timer - dt)
  state.boost = false
  if (!state.foot) helm(state, keys, dt, pad)
  if (!state.boost) {
    if (state.foot) state.boostLock = false
    state.refillDelay = Math.max(0, state.refillDelay - dt)
    if (!state.refillDelay) state.nos = Math.min(1, state.nos + dt / nosRefill)
  }
  if (state.foot) {
    walk(state, keys, dt, pad)
    starter(state, keys.has('KeyE') || keys.has('Lever') || !!pad?.operate, dt)
    // The seal is immediate. The gauge follows the pressure rising in the line.
    if (state.tethered) state.coolant = Math.min(1, state.coolant + dt / 1.65)
    if (!state.tethered && !atPort(state)) {
      state.heat += getHeatRate(state) * dt
      if (state.heat >= 100) board(state, 'Suit overheated')
      return
    }
  }
  state.heat = Math.max(0, state.heat - tuning.cooling * dt)
}

export function action(state: State, key: string) {
  if (key === 'KeyR') {
    Object.assign(state, start())
    return
  }
  if (state.ending >= 0) return
  if (launching(state)) {
    if (['Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(key)) state.intro = introDuration
    return
  }
  if (key === 'KeyX') board(state, 'Lava contact')
  if (!state.foot && key === 'Enter' && complete(state)) beginEnding(state)
  if (!state.foot && key === 'KeyG' && !complete(state)) {
    const i = destination(state)
    state.path = state.path.length || distance(state, i) < 6 ? [] : course(state, i)
    state.speed = 0
  }
  if (key === 'KeyF' && docked(state)) {
    if (!state.foot) {
      Object.assign(state, pier(state.site, 9.7), {
        yaw: 0,
        speed: 0,
        boost: false,
        foot: true,
        walk: 0,
        tethered: false,
        footYaw: 1.14,
        footPitch: -0.04,
        radius: stairs.radius,
        pace: 0,
        path: [],
        notice: '',
        timer: 0,
      })
    } else if (atPort(state)) board(state)
  }
  if (key === 'KeyQ' && state.foot) faceStairs(state, !facingDown(state))
  if (key === 'KeyE' && atPort(state)) state.tethered = true
  if (key === 'KeyE' && summit(state) && !state.fields[state.site] && state.prime === 1 && !state.release) {
    state.pauseTime = 0
    if (++state.taps >= strokes) {
      state.fields[state.site] = true
      if (count(state) === 3 && state.meteor === dormant) {
        state.meteor = inbound
        state.meteorSite = state.site
      }
      state.ages[state.site] = 0
      resetStarter(state)
      state.release = true
    }
  }
}
