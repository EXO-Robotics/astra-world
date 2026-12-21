import { comms } from './comms.ts'
import { launch } from '../cinematics/launch.ts'
import * as T from 'three'
import { tuning, type State } from '../core/simulation.ts'
import { ambience } from './sound.ts'
import { type Session } from '../core/session.ts'
import { el } from '../ui/dom.ts'

export function createMixer(state: State, session: Session) {
  const { guide } = session
  let preferSound = true
  let on = false,
    sound: ReturnType<typeof ambience> | undefined
  let radio: ReturnType<typeof comms> | undefined

  function radioSync() {
    radio?.sync(state.intro, on && !session.standby && !guide.open && session.pageFocused && !document.hidden)
  }

  function mix() {
    sound?.levels(tuning.volume / 100, tuning.rain / 100, tuning.fire / 100)
    radio?.width(tuning.width / 100)
  }

  function audioFocus() {
    const paused = guide.open || document.hidden || !session.pageFocused
    sound?.pause(paused)
    radioSync()
  }
  el('audio').onclick = () => {
    sound ??= ambience()
    radio ??= comms(sound)
    on = !on
    preferSound = on
    mix()
    sound.set(on)
    audioFocus()
    el('audio').textContent = on ? 'Sound on' : 'Sound off'
    el('audio').setAttribute('aria-pressed', String(on))
    el('audio').blur()
  }

  function boil(x: number, z: number, level: number, cam: T.PerspectiveCamera) {
    if (!sound || !on || state.intro < launch.touchdown || state.ending >= 0) return
    const m = cam.matrixWorld.elements
    const dx = x - cam.position.x,
      dz = z - cam.position.z
    const pan = (dx * m[0] + dz * m[2]) / Math.max(1, Math.hypot(dx, dz))
    sound.cue('boil', 0.91 * pan, level)
  }

  return {
    mix,
    audioFocus,
    boil,
    radioSync,
    get on() {
      return on
    },
    get preferSound() {
      return preferSound
    },
    get sound() {
      return sound
    },
    get radio() {
      return radio
    },
  }
}
export type Mixer = ReturnType<typeof createMixer>
