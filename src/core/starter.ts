import type { Pilot, State } from './state.ts'
import type { VoyageEvent } from './commands.ts'
import { tuning } from './config.ts'
export const strokes = 6,
  holdSeconds = 1.2
export const startingPower = (state: State) => state.prime * 0.42 + (state.taps / strokes) * 0.58

// Both manual taps and sustained assist use this same final tooth.
export function crank(state: State, pilot: Pilot, events: VoyageEvent[]) {
  const drive = pilot.starter
  if (drive.kind !== 'ratcheting' || state.fields[state.site]) return
  drive.pause = 0
  if (++drive.taps < strokes) {
    events.push('ratchet')
    return
  }
  pilot.starter = { kind: 'latched' }
  state.fields[state.site] = true
  state.ages[state.site] = 0
  events.push('fieldOn')
  if (state.meteor.kind === 'dormant' && state.fields.filter(Boolean).length === 3) {
    state.meteor = { kind: 'armed', site: state.site }
    events.push('meteorArmed')
  }
}

export function advanceStarter(state: State, pilot: Pilot, held: boolean, dt: number, events: VoyageEvent[]) {
  const drive = pilot.starter
  switch (drive.kind) {
    case 'latched':
      if (!held) pilot.starter = { kind: 'idle' }
      return
    case 'idle':
    case 'priming': {
      if (!held) {
        if (drive.kind === 'priming') pilot.starter = { kind: 'idle' }
        return
      }
      const progress = (drive.kind === 'priming' ? drive.progress : 0) + dt / holdSeconds
      if (progress < 1) {
        if (drive.kind === 'priming') drive.progress = progress
        else pilot.starter = { kind: 'priming', progress }
      } else if (state.fields[state.site]) {
        state.fields[state.site] = false
        state.ages[state.site] = 0
        pilot.starter = { kind: 'latched' }
        events.push('fieldOff')
      } else pilot.starter = { kind: 'ratcheting', taps: 0, held: 0, pause: 0 }
      return
    }
    case 'ratcheting':
      if (tuning.hold && held) {
        drive.held += dt
        if (drive.held >= 0.28) {
          drive.held -= 0.28
          crank(state, pilot, events)
        }
      } else {
        drive.held = 0
        drive.pause += dt
        if (drive.pause > 3.5) {
          drive.pause = 2.62
          if (drive.taps) drive.taps--
          else pilot.starter = { kind: 'idle' }
        }
      }
  }
}
