// Offline QA only. The game never reads the half-float state back from GL.
import * as T from 'three'
import { start, tuning } from '../src/core/simulation.ts'
import { localWake } from '../src/rendering/wake.ts'
import { u } from '../src/rendering/uniforms.ts'
import { sceneTarget } from '../src/rendering/scene-target.ts'

export function testWake() {
  const renderer = new T.WebGLRenderer()
  const gl = renderer.getContext()
  const { hdr } = sceneTarget(renderer)
  renderer.info.autoReset = false
  const saved = new T.WebGLRenderTarget(2, 2)
  renderer.setRenderTarget(saved)
  const state = start()
  state.phase = { kind: 'helm', path: [] }
  state.z = 77
  const dt = 1 / 30
  tuning.gpu = tuning.dispersion = 1
  const wake = localWake(renderer, hdr)
  wake.warm()
  const programs = renderer.info.programs?.length
  wake.warm()
  const cached = programs === renderer.info.programs?.length
  wake.drive(state, dt, 0)
  const idle = renderer.info.render.calls
  const fire = () => {
    wake.field.impulse(0, 77, 2, 3)
    wake.drive(state, dt / 2, 0)
    wake.drive(state, dt / 2, 0)
  }
  fire()
  const calls = renderer.info.render.calls
  const size = u.wakeMap.value?.image.width
  const target = u.wakeMap.value?.renderTarget
  const probe = () => {
    if (!(target instanceof T.WebGLRenderTarget)) return new Uint16Array()
    const pixels = new Uint16Array(256 * 256 * 4)
    renderer.readRenderTargetPixels(target, 0, 0, 256, 256, pixels)
    return pixels
  }
  const startFrame = probe()
  const h = (frame: Uint16Array, dx: number) =>
    T.DataUtils.fromHalfFloat(frame[4 * (128 * 256 + 128 + dx) + 2])
  const center = hdr ? h(startFrame, 0) : 0
  const displayed = hdr ? (255 * T.DataUtils.fromHalfFloat(startFrame[4 * (128 * 256 + 128)]) - 128) / 180 : 0
  let travel = 0,
    initial = 0,
    repeat = false,
    finite = false
  if (hdr && startFrame.length) {
    initial = h(startFrame, 20)
    // Eight GPU cells of camera translation must leave the old wave in place.
    state.x = 1.75
    for (let i = 1; i < 30; i++) wake.drive(state, dt, 0)
    const later = probe()
    finite = later.every((v) => Number.isFinite(T.DataUtils.fromHalfFloat(v)))
    travel = h(later, 12)
    state.x = 0
    wake.reset()
    fire()
    const replay = probe()
    repeat = startFrame.every((v, i) => v === replay[i])
  }
  const restored = renderer.autoClear && renderer.getRenderTarget() === saved
  tuning.gpu = 0
  wake.drive(state, dt, 0)
  const fallback = u.wakeMap.value?.image.width
  const error = gl.getError()
  renderer.setRenderTarget(null)
  saved.dispose()
  renderer.dispose()
  return {
    hdr,
    programs,
    cached,
    idle,
    calls,
    size,
    center,
    displayed,
    initial,
    travel,
    repeat,
    finite,
    restored,
    fallback,
    error,
  }
}
