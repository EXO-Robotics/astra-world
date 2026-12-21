import type { Starter } from '../core/state.ts'

export type Instrument =
  | { kind: 'alignment'; error: number; sweep: number; stable: number }
  | { kind: 'valve'; pressure: number; temperature: number; stable: number; cadence: number }
  | {
      kind: 'synchronizing'
      angles: number[]
      coherence: number
      stable: number
      array: boolean
      automatic: boolean
    }

export function synchronize(array: boolean, automatic: boolean): Instrument {
  return {
    kind: 'synchronizing',
    angles: [-1.66, -0.48, 0.47, 1.69],
    coherence: 0.4,
    stable: 0,
    array,
    automatic,
  }
}

// A single actuator advances the emitter through a slow repeating sweep.
// Releasing inside the capture cone engages the fine servo.
export function align(
  d: Extract<Instrument, { kind: 'alignment' }>,
  dt: number,
  held: boolean,
  assist: boolean,
) {
  const captured = Math.abs(d.error) <= 4 && (assist ? held : !held)
  if (captured) {
    d.error *= Math.exp(-dt * 10)
    if (10 * Math.abs(d.error) < 3) d.stable += dt
  } else {
    d.stable = 0
    if (held) {
      d.error += dt * 14 * d.sweep
      if (Math.abs(d.error) > 18) d.sweep = -Math.sign(d.error)
    }
  }
  return d.stable >= 0.6
}

// Each pump stroke adds pressure. The relief valve bleeds an overfill
// quickly. A check valve holds a usable charge while the radiator cools.
export function pump(d: Extract<Instrument, { kind: 'valve' }>) {
  d.pressure = Math.min(1, d.pressure + 0.195)
  if (d.pressure > 0.85) d.stable = 0
}
export function cool(d: Extract<Instrument, { kind: 'valve' }>, dt: number, time: number) {
  d.pressure = Math.max(0, d.pressure - dt * (d.pressure > 0.85 ? 0.32 : 0.013))
  const load = 0.18 + 0.044 * Math.cos(time * 2.3)
  d.temperature = Math.min(1, d.temperature + dt * (load - 1.55 * d.pressure * (d.temperature - 0.16)))
  const safe = d.pressure >= 0.65 && d.pressure <= 0.85 && d.temperature < 0.75
  d.stable = safe ? d.stable + dt : 0
  return d.stable >= 1.5
}

// Kuramoto mean-field coupling in the frame of the reference frequency.
// All four phases see the same old mean, independent of integration order.
export function couple(d: Extract<Instrument, { kind: 'synchronizing' }>, dt: number, held: boolean) {
  let x = 0,
    y = 0
  for (const phase of d.angles) {
    x += Math.cos(phase) * 0.25
    y += Math.sin(phase) * 0.25
  }
  const engaged = held || d.automatic
  const coupling = engaged ? 5.2 : 0
  d.coherence = Math.hypot(x, y)
  for (let i = 0; i < 4; i++) {
    const p = d.angles[i]
    d.angles[i] += dt * ((i - 1.5) * 0.39 + coupling * (y * Math.cos(p) - x * Math.sin(p)))
  }
  d.stable = engaged && d.coherence > 0.97 ? d.stable + dt : 0
  return d.stable >= 1
}

export function instrument(d: Starter) {
  switch (d.kind) {
    case 'alignment':
      return {
        label: 'Azimuth',
        value: d.error.toFixed(1) + '°',
        level: (18 + d.error) / 36,
        target: Math.abs(d.error) <= 4,
        lock: d.stable / 0.6,
      }
    case 'valve':
      return {
        label: 'Pressure',
        value: Math.floor(100 * d.pressure) + '%',
        level: d.pressure,
        target: d.pressure >= 0.65 && d.pressure <= 0.85,
        lock: d.stable / 1.5,
      }
    case 'synchronizing':
      return {
        label: d.array ? 'Array' : 'Phase',
        value: Math.floor(100 * d.coherence) + '%',
        level: d.coherence,
        target: d.coherence > 0.97,
        lock: d.stable,
      }
    case 'idle':
    case 'latched':
    case 'priming':
    case 'ratcheting':
      return
  }
}
