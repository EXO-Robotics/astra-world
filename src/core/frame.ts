import { screening } from '../cinematics/screening.ts'
import { launch } from '../cinematics/launch.ts'
import { contact, convergence, landfall } from '../simulation/meteor.ts'
import { rescueStart, finaleClock } from '../cinematics/rescue.ts'
import { deckEvent } from '../simulation/buoyancy.ts'
import { neutral } from '../input/controller.ts'
import * as T from 'three'
import { step, tuning, finaleSeconds, launching, type State } from './simulation.ts'
import { type Session } from './session.ts'
import { type Stage } from '../rendering/stage.ts'
import { type Mixer } from '../audio/mixer.ts'
import { type Input } from '../input/controls.ts'
import { el } from '../ui/dom.ts'

export function startLoop(
  state: State,
  session: Session,
  stage: Stage,
  audio: Mixer,
  input: Input,
  hud: () => void,
) {
  const { keys, guide } = session
  const { controls, canvas, world, cam, meter } = stage
  const { interact, gamepad } = input
  const walkthrough = import.meta.env.MODE === 'walkthrough'
  let previous = performance.now()
  const movie = walkthrough
    ? screening(
        canvas,
        () => {
          session.standby = false
          keys.clear()
          if (!audio.on) el('audio').click()
          controls.recenter()
          stage.resetContact()
          session.lastMirror = -1
          return audio.sound!
        },
        () => audio.radio?.stop(),
        state,
        controls,
        world,
        cam,
        keys,
        interact,
      )
    : undefined

  function frame(now: number) {
    // The first rAF timestamp can predate the end of scene construction.
    let dt = T.MathUtils.clamp((now - previous) / 1000, 0, 0.25)
    previous = now
    // Keep sampling during pause and on the final black frame for pad restart.
    if (movie?.idle()) {
      requestAnimationFrame(frame)
      return
    }
    const pad = movie ? neutral : gamepad(dt)
    if (guide.open || (state.ending === finaleSeconds && session.finished)) {
      requestAnimationFrame(frame)
      return
    }
    session.finished = state.ending === finaleSeconds
    // The briefing waits on a still frame. Keep the controller live while the
    // GPU rests, and refresh the image after a resize or a settings change.
    if (!movie && launching(state) && (!session.pageFocused || document.hidden || session.standby)) {
      if (!session.bayDirty && !meter.active()) {
        if (session.standby) hud()
        requestAnimationFrame(frame)
        return
      }
      dt = 0
    }
    session.bayDirty = false
    meter.begin()
    // Opening the lock starts the exterior weather clock. Skipping the
    // briefing still takes the pilot straight to the original launch time.
    if (!launching(state) || state.intro >= launch.unlock) session.time += dt
    const beforeEnd = finaleClock(state.ending),
      beforeStrike = state.meteor,
      wasImpact = state.impact,
      wasKick = state.kick
    const foot = state.foot,
      pace = state.pace,
      arrival = state.intro,
      wasActive = state.fields[state.site],
      priorTaps = state.taps
    const previousImpulse = foot ? deckEvent(state).impulse : 0
    // Substeps avoid tunneling past the dock on slower renderers.
    if (movie) {
      session.time = movie.advance(dt)
      if (session.time < session.lastMirror) session.lastMirror = -1
    } else for (let left = dt; left > 0; left -= 1 / 60) step(state, keys, Math.min(1 / 60, left), pad)
    const end = finaleClock(state.ending)
    const hit = state.foot ? deckEvent(state).impulse : 0
    if (!movie && foot && state.foot && !wasActive && state.fields[state.site]) controls.impact(state)
    if (foot !== state.foot) {
      keys.clear()
      controls.recenter()
      input.suspend()
    }

    const { on, sound, radio, radioSync } = audio
    if (on && sound) {
      if ((wasImpact < 0.1 && state.impact > 0.32) || (wasKick < 0.15 && state.kick > 0.22))
        sound.cue('splash', 0, 0.6)
      if (beforeStrike < contact && state.meteor >= contact) sound.cue('ballast', 0.44, 0.85)
      if (beforeStrike < convergence && state.meteor >= convergence) sound.cue('boil', -0.46, 0.46)
      if (beforeStrike < landfall && state.meteor >= landfall) {
        sound.cue('splash', 0.06, 1)
        sound.cue('ballast', 0, 0.72)
      }
      if (beforeEnd < 8.1 && end >= 8.1) sound.cue('boil', 0, 1)
      if (beforeEnd < 20.5 && end >= 20.5) sound.cue('splash', 0, 0.7)
      if (beforeEnd < rescueStart && end >= rescueStart) sound.cue('answer', 0, 0.85)
      if (previousImpulse < 0.5 && hit >= 0.5) sound.cue('ballast', 0, state.site === 3 ? 0.89 : 0.57)
      if (!movie && foot && state.foot && state.taps > priorTaps) sound.cue('ratchet')
      if (!movie && foot && state.foot && wasActive !== state.fields[state.site]) sound.chime(!wasActive)
      if (movie) sound.levels((tuning.volume / 100) * movie.volume(), tuning.rain / 100, tuning.fire / 100)
      sound.briefing(state.intro)
      radioSync()
      radio?.foley(arrival, state.intro)
      if (!movie && foot && !state.foot) sound.cue('overheat')
      if (state.foot && Math.floor(pace / 1.14) !== Math.floor(state.pace / 1.14)) sound.cue('step', 0, 0.78)
    }

    stage.update(session.time, dt, end, hit, pad, movie?.pose)
    if (!movie) hud()
    stage.draw(session.time, end)
    movie?.draw()
    meter.end()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
