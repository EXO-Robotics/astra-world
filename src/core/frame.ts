import { screening } from '../cinematics/screening.ts'
import { launch } from '../cinematics/launch.ts'
import type { VoyageEvent } from './commands.ts'
import { finaleClock } from '../cinematics/rescue.ts'
import { deckEvent } from '../simulation/buoyancy.ts'
import { neutral } from '../input/controller.ts'
import * as T from 'three'
import { transition, tuning, launching, type State } from './simulation.ts'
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
        input.respond,
      )
    : undefined

  const events: VoyageEvent[] = []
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
    const hiddenShot = !movie && (!session.pageFocused || document.hidden) && controls.trackingField(state)
    if (guide.open || hiddenShot || state.phase.kind === 'finished') {
      requestAnimationFrame(frame)
      return
    }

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
    if (movie) {
      session.time = movie.advance(dt)
      if (session.time < session.lastMirror) session.lastMirror = -1
    } else {
      for (let left = dt; left > 0; left -= 1 / 60) {
        events.length = 0
        transition(
          state,
          {
            kind: 'tick',
            held: keys,
            dt: Math.min(1 / 60, left),
            motion: pad,
            watchingField: controls.trackingField(state),
          },
          events,
        )
        // Hold-to-crank may fire half way through a slow display frame.
        if (events.length) input.respond(events)
      }
    }
    // The effects pipeline reserves negative time for an inactive sequence.
    const end = state.ending === null ? -1 : finaleClock(state.ending)
    const hit = state.ashore ? deckEvent(state).impulse : 0
    const { on, sound, radioSync } = audio
    if (on && sound) {
      if (movie) sound.levels((tuning.volume / 100) * movie.volume(), tuning.rain / 100, tuning.fire / 100)
      sound.briefing(state.intro)
      radioSync()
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
