// Private, separate Vite entry. Only the photographic build selects a fixed pose.
import { createStage } from '../src/rendering/stage.ts'
import { createSession } from '../src/core/session.ts'
import { start, tuning } from '../src/core/simulation.ts'
import { neutral } from '../src/input/controller.ts'
import { createMixer } from '../src/audio/mixer.ts'

const [x, y, z, yaw, pitch, fov, clock] = import.meta.env.VITE_SHOT as number[]
const state = start()
const session = createSession()
const stage = createStage(state, session, createMixer(state, session))
const { cam } = stage
session.standby = false
state.phase = { kind: 'helm', path: [] }
state.atSea = state.seaTime = clock
tuning.reflections = 0.65
document.querySelector('main')!.hidden = true
requestAnimationFrame(() => {
  stage.update(clock, 0, -1, 0, neutral, () => {
    cam.fov = fov
    cam.position.set(x, y, z)
    cam.rotation.set(pitch, yaw, 0, 'YXZ')
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  })
  stage.network.forEach(({ badge }) => {
    badge.visible = false
  })
  stage.draw(clock, -1)
  document.documentElement.dataset.printed = 'true'
})
