import type { VoyageEvent } from './commands.ts'
import type { State } from './state.ts'
import type { Stage } from '../rendering/stage.ts'
import type { Mixer } from '../audio/mixer.ts'

// Direct actions, assisted cranking and the director deliver identical
// feedback. A switch edge never has to be inferred from two frame samples.
export function feedback(event: VoyageEvent, state: State, stage: Stage, audio: Mixer) {
  const { controls } = stage
  const sound = audio.on ? audio.sound : undefined
  switch (event) {
    case 'captainStep':
    case 'radioCheck':
    case 'hatchOpen':
    case 'stumble':
    case 'touchdown':
      if (audio.on) audio.radio?.foley(event)
      break
    case 'launched':
      audio.radio?.stop()
      break
    case 'restarted':
    case 'guideStarted':
    case 'respawned':
    case 'turned':
      controls.recenter()
      break
    case 'landed':
    case 'boarded':
      controls.recenter()
      sound?.cue('splash', 0, 0.32)
      break
    case 'attached':
      sound?.cue('attach')
      break
    case 'ratchet':
      sound?.cue('ratchet')
      break
    case 'fieldOn':
      controls.impact(state)
      sound?.chime(true)
      break
    case 'fieldOff':
      sound?.chime(false)
      break
    case 'overheat':
      sound?.cue('overheat')
      break
    case 'lava':
      sound?.cue('splash', 0, 0.82)
      break
    case 'splash':
      sound?.cue('splash', 0, 0.6)
      break
    case 'meteorContact':
      sound?.cue('ballast', 0.44, 0.85)
      break
    case 'convergence':
      sound?.cue('boil', -0.46, 0.46)
      break
    case 'landfall':
      sound?.cue('splash', 0.06, 1)
      sound?.cue('ballast', 0, 0.72)
      break
    case 'answer':
      sound?.cue('answer', 0, 0.85)
      break
    case 'flare':
      sound?.cue('boil', 0, 1)
      break
    case 'wave':
      sound?.cue('splash', 0, 0.7)
      break
    case 'jolt':
      sound?.cue('ballast', 0, state.site === 3 ? 0.89 : 0.57)
      break
    case 'footstep':
      sound?.cue('step', 0, 0.78)
      break
    case 'meteorArmed':
    case 'meteorStarted':
    case 'finaleStarted':
    case 'finished':
      break
  }
}
