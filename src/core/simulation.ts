import { advanceAnomaly } from '../simulation/gravity-anomaly.ts'
import { braceStep, deckEvent } from '../gameplay/deck-challenge.ts'
import { launch, ramp, briefingCues } from '../cinematics/launch.ts'
import { rescueStart, finaleClock } from '../cinematics/rescue.ts'
import { finaleSeconds } from '../cinematics/tide.ts'
import { helm } from './helm.ts'
import { State, landing, type Pilot } from './state.ts'
import { advanceStarter, crank } from './starter.ts'
import { contact, convergence, landfall, aftermath } from '../simulation/meteor.ts'
import type { Control, Motion, Command, Action, VoyageEvent } from './commands.ts'
import { pier, course, lengthTo } from '../gameplay/route.ts'
import { seaLevel, tuning, nosDuration, nosRefill, stairs } from './config.ts'
export { State, landing } from './state.ts'
export { strokes, holdSeconds, startingPower } from './starter.ts'
export const start = () => new State()

export { finaleSeconds, tuning, nosDuration, nosRefill, stairs }
export const introDuration = launch.end

export function count(state: State): number {
  let active = 0
  for (const field of state.fields) if (field) active++
  return active
}
export { seaLevel }
export const complete = (state: State) => state.fields.every(Boolean)
export const distance = (state: State, i = state.site) => lengthTo(state, pier(i))
export const docked = (state: State) => distance(state) < 6
export const destination = (state: State) => {
  const i = state.fields.indexOf(false)
  return i === -1 ? state.site : i
}
export const atPort = (state: State) => state.ashore && state.walk <= 4
export const summit = (state: State) => state.ashore && state.walk >= stairs.end - 2
export const heightAt = (step: number) => 1.11 + Math.min(step, stairs.steps) / 6
export const launching = (state: State) => state.phase.kind === 'briefing'

export function getHeatRate(state: State): number {
  const exposed = state.ashore && !atPort(state) && !state.tethered
  return exposed ? tuning.heat : 0
}

export function getRemainingSafeTime(state: State): number {
  const rate = getHeatRate(state)
  return rate === 0 ? Infinity : (100 - state.heat) / rate
}

export function faceStairs(state: State, down: boolean) {
  const pilot = state.phase
  if (pilot.kind !== 'ashore') return
  const landing = Math.min(1, Math.max(0, (pilot.walk - stairs.steps) / 10))
  pilot.footYaw = -pilot.walk * stairs.angle + (down ? -1 : 1) * 1.37
  pilot.footPitch = down ? -0.74 : -0.04 - landing * 0.25
}
export const facingDown = (state: State) =>
  state.phase.kind === 'ashore' && Math.sin(state.phase.footYaw + state.phase.walk * stairs.angle) < 0
// Polar coordinates keep the floor continuous across revolutions. Resolve
// actual view-space movement along and across the tread at every substep.
// A rail blocks only the component going through it. Touch steering keeps
// the current look angle relative to the spiral as the pilot moves.

function walk(state: State, pilot: Pilot, keys: ReadonlySet<Control>, dt: number, pad?: Motion) {
  const axis = (positive: Control, negative: Control) =>
    Number(keys.has(positive)) - Number(keys.has(negative))
  pilot.footYaw += axis('lookLeft', 'lookRight') * dt * 1.55
  pilot.footPitch = Math.min(1.53, Math.max(-1.53, pilot.footPitch + axis('lookUp', 'lookDown') * dt * 1.2))
  const forward = axis('forward', 'reverse') || pad?.drive || 0
  const side = axis('right', 'left') || pad?.steer || 0
  const heading = pilot.footYaw + pilot.walk * stairs.angle
  const stride = Math.hypot(forward, side)
  const { grip, slide } = braceStep(
    state,
    stride,
    dt,
    -pilot.walk * stairs.angle,
    stairs.steps,
    tuning.motion * tuning.waves,
  )
  const distance = (stairs.radius * stairs.angle * stairs.rate * dt) / Math.max(1, stride)
  const tangent = (Math.sin(heading) * forward - Math.cos(heading) * side) * distance * grip
  const radial = (-(Math.cos(heading) * forward + Math.sin(heading) * side) * grip + slide) * distance
  const radius = Math.min(stairs.max, Math.max(stairs.min, pilot.radius + radial))
  const progress = Math.min(
    stairs.end,
    Math.max(0, pilot.walk + tangent / ((pilot.radius + radius) * 0.5 * stairs.angle)),
  )
  pilot.pace += Math.hypot((progress - pilot.walk) * stairs.angle * pilot.radius, radius - pilot.radius)
  pilot.radius = radius
  if (pad?.followStairs) pilot.footYaw -= (progress - pilot.walk) * stairs.angle
  pilot.walk = progress
}

function beginEnding(state: State, events: VoyageEvent[]) {
  state.speed = 0
  state.boost = false
  state.phase = { kind: 'finale', initialRetreat: state.retreat, elapsed: 0 }
  events.push('finaleStarted')
}

function board(state: State, events: VoyageEvent[], reason?: 'overheat' | 'lava') {
  state.speed = 0
  state.boost = false
  state.phase = { kind: 'helm', path: [] }
  state.notice = reason
    ? (reason === 'overheat' ? 'Suit overheated' : 'Lava contact') + ' · Respawned aboard'
    : ''
  state.timer = reason ? 2 : 0
  if (reason) {
    state.heat = 0
    events.push(reason)
  }
  events.push(reason ? 'respawned' : 'boarded')
  if (state.meteor.kind === 'armed') {
    state.meteor = { kind: 'active', site: state.meteor.site, elapsed: 0 }
    events.push('meteorStarted')
  }
  if (!reason && complete(state)) beginEnding(state, events)
}

function advanceMeteor(state: State, dt: number, events: VoyageEvent[]) {
  const meteor = state.meteor
  if (meteor.kind !== 'active' || meteor.elapsed >= aftermath) return
  const from = meteor.elapsed
  const to = (meteor.elapsed = Math.min(aftermath, from + dt))
  if (from < contact && to >= contact) events.push('meteorContact')
  if (from < convergence && to >= convergence) events.push('convergence')
  if (from < landfall && to >= landfall) events.push('landfall')
}

// The rescue holds the cinematic clock for six seconds. Test each cue
// against that clock so a long display frame cannot repeat or lose it.
function advanceFinale(state: State, elapsed: number, events: VoyageEvent[]) {
  const phase = state.phase
  if (phase.kind !== 'finale') return
  const from = finaleClock(phase.elapsed)
  phase.elapsed = Math.min(finaleSeconds, elapsed)
  const to = finaleClock(phase.elapsed)
  if (from < rescueStart && to >= rescueStart) events.push('answer')
  if (from < 8.1 && to >= 8.1) events.push('flare')
  if (from < 20.5 && to >= 20.5) events.push('wave')
  state.retreat = phase.initialRetreat + (1 - phase.initialRetreat) * ramp(phase.elapsed, 0, rescueStart)
  if (phase.elapsed === finaleSeconds) {
    state.phase = { kind: 'finished' }
    events.push('finished')
  }
}

function tick(
  state: State,
  keys: ReadonlySet<Control>,
  dt: number,
  pad: Motion | undefined,
  events: VoyageEvent[],
  watchingField = false,
) {
  const phase = state.phase
  if (phase.kind === 'finished') return
  // Smooth the sea state independently of switch order. Integrating the
  // wave clock avoids phase jumps when a field is activated or released.
  const activeCount = count(state)
  advanceAnomaly(state.anomaly, activeCount, dt, state.retreat)
  state.rough += (activeCount / 4 - state.rough) * (1 - Math.exp(-dt * 1.25))
  if (state.intro >= launch.unlock) state.seaTime += dt * (1 + 0.64 * seaLevel(state))

  if (phase.kind === 'briefing') {
    state.anomaly.elapsed = 0
    briefingCues(phase.elapsed, phase.elapsed + dt, events)
    phase.elapsed += dt
    if (phase.elapsed >= introDuration) {
      state.phase = { kind: 'helm', path: [] }
      events.push('launched')
    }
    return
  }
  const impulse = phase.kind === 'ashore' ? deckEvent(state).impulse : 0
  const impact = state.impact,
    kick = state.kick
  state.atSea += dt
  advanceMeteor(state, dt, events)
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

  if (phase.kind === 'finale') {
    advanceFinale(state, phase.elapsed + dt, events)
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

  if (phase.kind === 'helm') {
    helm(state, phase.path, keys, dt, pad)
    if ((impact < 0.1 && state.impact > 0.32) || (kick < 0.15 && state.kick > 0.22)) events.push('splash')
  }
  if (!state.boost) {
    if (phase.kind === 'ashore') state.boostLock = false
    state.refillDelay = Math.max(0, state.refillDelay - dt)
    if (!state.refillDelay) state.nos = Math.min(1, state.nos + dt / nosRefill)
  }
  if (phase.kind === 'ashore') {
    // Keep the sea, lens and field clocks live. Never charge the pilot
    // for time spent watching the projector with controls unavailable.
    if (watchingField) return
    const pace = phase.pace
    walk(state, phase, keys, dt, pad)
    if (impulse < 0.5 && deckEvent(state).impulse >= 0.5) events.push('jolt')
    if (Math.floor(pace / 1.14) !== Math.floor(phase.pace / 1.14)) events.push('footstep')
    if (summit(state)) advanceStarter(state, phase, keys.has('operate') || !!pad?.operate, dt, events)
    else if (phase.starter.kind !== 'idle') phase.starter = { kind: 'idle' }
    if (phase.tethered) phase.coolant = Math.min(1, phase.coolant + dt / 1.65)
    if (!phase.tethered && !atPort(state)) {
      state.heat += getHeatRate(state) * dt
      if (state.heat >= 100) board(state, events, 'overheat')
      return
    }
  }
  state.heat = Math.max(0, state.heat - tuning.cooling * dt)
}

// All input edges and clock advancement pass through one dispatcher.
// Callers may supply a frame-local event array to batch fixed substeps.
export function transition(state: State, command: Command, events: VoyageEvent[] = []) {
  const phase = state.phase
  if (typeof command === 'object') {
    tick(state, command.held, command.dt, command.motion, events, command.watchingField)
    return events
  }
  if (command === 'restart') {
    Object.assign(state, start())
    events.push('restarted')
    return events
  }
  if (state.inFinale) return events
  switch (command) {
    case 'skip':
      if (phase.kind === 'briefing') {
        state.phase = { kind: 'helm', path: [] }
        events.push('launched')
      }
      break
    case 'finish':
      if (phase.kind === 'helm' && complete(state)) beginEnding(state, events)
      break
    case 'overboard':
      if (phase.kind !== 'briefing') board(state, events, 'lava')
      break
    case 'guide':
      if (phase.kind === 'helm' && !complete(state)) {
        const i = destination(state)
        phase.path = phase.path.length || distance(state, i) < 6 ? [] : course(state, i)
        if (phase.path.length) events.push('guideStarted')
        state.speed = 0
      }
      break
    case 'board':
      if (!docked(state)) break
      if (phase.kind === 'helm') {
        Object.assign(state, pier(state.site, 9.7), { yaw: 0, speed: 0, boost: false, notice: '', timer: 0 })
        state.phase = landing()
        events.push('landed')
      } else if (atPort(state)) board(state, events)
      break
    case 'turnAround':
      if (phase.kind === 'ashore') {
        faceStairs(state, !facingDown(state))
        events.push('turned')
      }
      break
    case 'operate':
      if (phase.kind !== 'ashore') break
      if (atPort(state) && !phase.tethered) {
        phase.tethered = true
        events.push('attached')
      } else if (summit(state)) crank(state, phase, events)
      break
    case 'cancelStarter':
      if (phase.kind === 'ashore') phase.starter = { kind: 'idle' }
      break
  }
  return events
}
export function step(
  state: State,
  held: ReadonlySet<Control>,
  dt: number,
  motion?: Motion,
  events?: VoyageEvent[],
) {
  return transition(state, { kind: 'tick', held, dt, motion }, events)
}
export function action(state: State, command: Action) {
  return transition(state, command)
}
