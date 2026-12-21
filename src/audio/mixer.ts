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
  const button = el('audio')
  const label = el('audioState')
  function status() {
    const live = on && sound?.ctx.state === 'running'
    label.textContent = live ? 'Sound on' : on ? 'Tap for sound' : 'Sound off'
    button.classList.toggle('interrupted', on && !live)
    button.setAttribute('aria-pressed', String(live))
  }

  // On mobile, request media playback while the game is audible. The
  // optional Audio Session API may be unavailable or restricted.
  function playback(active: boolean) {
    try {
      const api = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      if (api && navigator.maxTouchPoints) api.type = active ? 'playback' : 'auto'
    } catch {
      // Keep using the browser's default route.
    }
  }

  function radioSync() {
    radio?.sync(state.intro, on && !session.standby && !guide.open && session.pageFocused && !document.hidden)
  }

  function mix() {
    sound?.levels(tuning.volume / 100, tuning.rain / 100, tuning.fire / 100)
    radio?.width(tuning.width / 100)
  }

  function audioFocus() {
    const paused = guide.open || document.hidden || !session.pageFocused
    if (on) playback(!paused)
    sound?.pause(paused)
    radioSync()
    status()
  }
  function enable() {
    playback(true)
    if (!sound || sound.ctx.state === 'closed') {
      const ctx = new AudioContext()
      // Resume within the trusted gesture, before building the graph or
      // decoding the captain's recording.
      void ctx.resume().catch(status)
      ctx.addEventListener('statechange', status)
      sound = ambience(ctx)
      radio = comms(sound)
    }
    on = preferSound = true
    mix()
    sound.set(true)
    audioFocus()
    return sound
  }
  function startSound() {
    if (preferSound) enable()
  }
  button.onclick = () => {
    if (on && sound?.ctx.state === 'running') {
      on = preferSound = false
      sound.set(false)
      playback(false)
      audioFocus()
    } else enable()
    session.bayDirty = true
    button.blur()
  }
  // Retry an interrupted context on the next gesture, but never reverse
  // an intentional mute or double-toggle the sound button.
  function retry(e: Event) {
    if (!on || sound?.ctx.state === 'running' || button.contains(e.target as Node)) return
    if (!guide.open && !document.hidden && session.pageFocused) enable()
  }
  document.addEventListener('pointerup', retry, true)
  document.addEventListener('keydown', retry, true)
  window.addEventListener('pageshow', audioFocus)

  function boil(x: number, z: number, level: number, cam: T.PerspectiveCamera) {
    if (!sound || !on || state.intro < launch.touchdown || state.inFinale) return
    const m = cam.matrixWorld.elements
    const dx = x - cam.position.x,
      dz = z - cam.position.z
    const pan = (dx * m[0] + dz * m[2]) / Math.max(1, Math.hypot(dx, dz))
    sound.cue('boil', 0.91 * pan, level)
  }

  return {
    mix,
    enable,
    startSound,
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
