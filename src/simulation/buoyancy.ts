import * as T from 'three'
import { sites, passageJet } from '../gameplay/route.ts'
import { rift } from '../gameplay/deck-challenge.ts'
import { footprint, passageGyre } from './solar.ts'
import { count, seaLevel, stairs, startingPower, tuning, type State } from '../core/simulation.ts'
import { elevation } from './sea.ts'
import { spring } from './hydrodynamics.ts'
import { u } from '../rendering/surfaces.ts'

export const driveGain = (s: State) => 1 + 0.25 * Math.max(0, count(s) - 1)
export const contactTime = 0.86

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
    return { warning, impulse: strength * impulse, brace: s.foot && s.site === 3 ? s.brace : 0 }
  }
  return { warning: false, impulse: 0, brace: 0 }
}

// Eight points on the swell outside the sheltered apron. The mean drives
// heave and opposite pairs give the restoring moments about the two axes.
function deckLoads(s: State, i: number) {
  const site = sites[i],
    rough = seaLevel(s)
  const sample = (x: number, z: number) => elevation(site.x + x, site.z + z, s.seaTime, rough)
  const l = sample(-17, 0),
    r = sample(17, 0),
    a = sample(0, -17),
    b = sample(0, 17)
  const al = sample(-12, -12),
    ar = sample(12, -12),
    bl = sample(-12, 12),
    br = sample(12, 12)
  const along = a - b + Math.SQRT1_2 * (al + ar - bl - br)
  const across = r - l + Math.SQRT1_2 * (ar + br - al - bl)
  // The pilot's weight moves around both axes of the spiral.
  const load = s.foot && s.site === i ? (0.01 * s.radius) / stairs.radius : 0
  const tilt = 0.08 + 0.009 * rough
  const y = 0.38 * Math.tanh(((l + r + a + b + al + ar + bl + br) * 0.48) / (1 + rough))
  const pitch = tilt * Math.tanh((0.58 * along) / (1 + 0.85 * rough)) + load * Math.cos(s.walk * stairs.angle)
  const roll = tilt * Math.tanh((0.58 * across) / (1 + 0.85 * rough)) + load * Math.sin(s.walk * stairs.angle)
  if (i === 0) return { y: y * 0.58, pitch: pitch * 0.58, roll: roll * 0.58 }
  if (i === 1) {
    // Mooring load follows the gyre's tangential current in solar.ts.
    const eddy = footprint(passageGyre, s.seaTime)
    const pull = tuning.current * (0.04 + 0.012 * rough) * Math.sin(2 * eddy.phase)
    return { y: y * 0.65, pitch: pitch * 0.56, roll: roll * 0.9 + pull }
  }
  if (i === 2) return { y: y * 0.76, pitch: pitch * 0.89, roll: roll * 0.68 }
  // Recovering the fourth projector brings its ballast pumps back online.
  const gain = 0.66 + 0.54 * rift(s).free
  return { y: y * gain, pitch: pitch * gain, roll: roll * gain }
}
function ballast() {
  return { time: -1, heave: spring(), pitch: spring(), roll: spring() }
}
const decks = new WeakMap<T.Group, ReturnType<typeof ballast>>()

export function deckPose(s: State, i: number, body?: ReturnType<typeof ballast>) {
  const target = deckLoads(s, i)
  if (body) {
    // Follow the game clock even when rendering is paused. The ballasted
    // tower rolls more slowly than it rises. Rewind clears stored momentum.
    const dt = (s.seaTime - body.time) / (1 + 0.64 * seaLevel(s))
    if (body.time < 0 || dt < 0 || dt > 0.3) {
      body.heave.reset(target.y)
      body.pitch.reset(target.pitch)
      body.roll.reset(target.roll)
    } else {
      const steps = Math.ceil(dt * 60 - 1e-6)
      for (let j = 0; j < steps; j++) {
        body.heave.step(target.y, 3.95, 0.8, dt / steps)
        body.pitch.step(target.pitch, 3.14, 0.73, dt / steps)
        body.roll.step(target.roll, 3.14, 0.73, dt / steps)
      }
    }
    body.time = s.seaTime
    target.y = body.heave.value
    target.pitch = body.pitch.value
    target.roll = body.roll.value
  }
  // Sudden local forces act after the slow hull response. Both share
  // the same limits, including during ignition at peak list.
  if (i === 2) {
    const crest = passageJet(s.atSea, seaLevel(s)).power
    target.y += 0.32 * crest
    target.pitch -= 0.086 * crest
    target.roll += 0.021 * crest
  } else if (i === 3) {
    const { side, impulse, lift } = rift(s)
    const drop = impulse - 0.34 * lift
    target.y -= 0.37 * drop
    target.pitch += 0.069 * drop
    target.roll += side * 0.092 * drop
  }
  // The starter and the two recoil pulses already have their own time
  // responses. Keep these in phase with the switch and beam contact.
  const strain = s.foot && s.site === i && !s.fields[i] ? startingPower(s) : 0
  const t = s.atSea
  const age = s.ages[i],
    echo = Math.max(0, age - contactTime)
  const kick = s.fields[i]
    ? driveGain(s) *
      (Math.sin(age * 7.55) * Math.exp(-age * 1.54) + 0.48 * Math.sin(echo * 7.8) * Math.exp(-echo * 1.95))
    : 0
  const y = tuning.waves * target.y - 0.34 * kick + 0.024 * strain * Math.sin(t * 17)
  const pitch = tuning.waves * target.pitch + 0.064 * kick + 0.004 * strain * Math.cos(t * 12)
  const roll = tuning.waves * target.roll + 0.058 * kick + 0.005 * strain * Math.sin(t * 14)
  // Ease into the 86 cm travel limit so the outer pontoons stay immersed
  // without clipping the tops of the rocking motion into a sudden stop.
  const travel = tuning.motion * (Math.abs(y) + stairs.outer * Math.hypot(pitch, roll))
  const scale =
    travel > 0.66 ? (tuning.motion * (0.66 + 0.2 * Math.tanh((travel - 0.66) / 0.2))) / travel : tuning.motion
  return { y: y * scale, pitch: pitch * scale, roll: roll * scale }
}
export function floatDeck(deck: T.Group, s: State, i: number) {
  let body = decks.get(deck)
  if (!body) {
    body = ballast()
    decks.set(deck, body)
  }
  const p = deckPose(s, i, body),
    site = sites[i]
  deck.position.set(site.x, p.y, site.z)
  deck.rotation.set(p.pitch, 0, p.roll)
  deck.updateMatrixWorld(true)
  u.aprons.value[i].set(site.x, site.z)
}
