// Private QA entry for deterministic turnarounds without shipping camera hooks.
import { createStage } from '../src/rendering/stage.ts'
import { createSession } from '../src/core/session.ts'
import { start, landing, stairs, tuning } from '../src/core/simulation.ts'
import { neutral } from '../src/input/controller.ts'
import { createMixer } from '../src/audio/mixer.ts'
import { trackStrike } from '../src/world/meteor.ts'
import { sites } from '../src/gameplay/route.ts'

const state = start()
const session = createSession()
const stage = createStage(state, session, createMixer(state, session))
const { cam } = stage
session.standby = false
tuning.reflections = 0
document.querySelector('main')!.hidden = true

Object.assign(window, {
  photo(
    site: number,
    meteor = -2,
    clock = meteor,
    liquid = 1,
    msaa = 0,
    weatherTime = 12,
    gpu = 0,
    activation?: number,
  ) {
    tuning.gpu = gpu
    tuning.liquid = liquid
    tuning.msaa = msaa
    const point = sites[site]
    Object.assign(state, start(), {
      phase: { kind: 'helm', path: [] },
      site,
      atSea: 12,
      seaTime: 12,
      x: point.x,
      z: point.z + 39,
    })
    if (clock >= 0)
      Object.assign(state, {
        x: 18,
        z: -72.3,
        meteor: meteor >= 0 ? { kind: 'active', site: 2, elapsed: meteor } : { kind: 'dormant' },
        fields: [true, true, true, false],
        ages: [45, 36, 22, 0],
        retreat: 0.129,
        rough: 0.75,
      })
    if (activation !== undefined) {
      state.phase = { ...landing(), walk: stairs.end, tethered: true, coolant: 1 }
      state.rough = site / 4
      state.retreat = site * 0.043
      for (let i = 0; i <= site; i++) {
        state.fields[i] = true
        state.ages[i] = i === site ? activation : 25
      }
      stage.controls.recenter(state)
      stage.controls.impact(state)
    }
    stage.update(weatherTime, 0, -1, 0, neutral, () => {
      if (activation !== undefined) return
      if (clock >= 0) return trackStrike(cam, stage.world.position, 2, clock)
      cam.fov = 52
      cam.position.set(point.x - 11, 4.5, point.z + 36)
      cam.lookAt(point.x, 14.35, point.z)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    })
    stage.draw(weatherTime, -1)
    return stage.samples(stage.canvas.width, stage.canvas.height)
  },
})
