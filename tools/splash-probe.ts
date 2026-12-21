// This QA entry point alone reads back the solver. The game consumes its
// floating-point textures directly in the fluid impostor vertex shader.
import * as T from 'three'
import { createGpuSplash } from '../src/rendering/gpu-splash.ts'
import { contact, strikeAxis } from '../src/simulation/meteor.ts'

export function testSplash() {
  const renderer = new T.WebGLRenderer()
  const gl = renderer.getContext()
  const draw = renderer.render.bind(renderer)
  let scratch: T.WebGLRenderTarget | undefined
  renderer.render = (scene, camera) => {
    const target = renderer.getRenderTarget()
    if (target?.textures.length === 1) scratch = target
    draw(scene, camera)
  }
  function read(texture: T.Texture) {
    const target = texture.renderTarget as T.WebGLRenderTarget
    const data = new Float32Array(target.width * target.height * 4)
    renderer.readRenderTargetPixels(
      target,
      0,
      0,
      target.width,
      target.height,
      data,
      undefined,
      target.textures.indexOf(texture),
    )
    if (!data.every(Number.isFinite)) throw Error('Non-finite splash state')
    return data
  }
  const solver = createGpuSplash(renderer)
  try {
    if (!solver) throw Error('Required RGBA32F targets unavailable')
    solver.warmup()
    if (!scratch) throw Error('No pressure pass')
    const proposal = read(scratch.texture)
    const first = solver.update(contact)!
    const projected = read(first.position)
    let compressed = 0,
      tensile = 0,
      corrected = 0
    const impulse = new T.Vector3()
    for (let i = 0; i < proposal.length; i += 4) {
      if (proposal[i + 3] < 0) compressed++
      if (proposal[i + 3] > 0) tensile++
      const dx = projected[i] - proposal[i],
        dy = projected[i + 1] - proposal[i + 1],
        dz = projected[i + 2] - proposal[i + 2]
      if (Math.hypot(dx, dy, dz) > 0.001) corrected++
      impulse.x += dx
      impulse.y += dy
      impulse.z += dz
    }

    const site = new T.Vector3(...strikeAxis).normalize().multiplyScalar(250)
    const samples = []
    let saved: Float32Array | undefined
    for (const tick of [0, 1, 5, 12, 22, 36, 45, 60, 70, 75]) {
      const state = solver.update(contact + Math.max(0, tick - 0.5) / 30)!
      const points = read(tick === 0 ? state.previous : state.position)
      if (tick === 12) saved = points
      let active = 0,
        peak = 0,
        span = 0
      for (let i = 0; i < points.length; i += 4) {
        const x = points[i],
          y = points[i + 1],
          z = points[i + 2],
          r = points[i + 3]
        if (r === 0) continue
        const h = Math.hypot(x, y, z) - 250
        if (h < -0.001 || r < 0 || r > 1) throw Error('Invalid surface crossing or radius')
        peak = Math.max(peak, h)
        span = Math.max(span, Math.hypot(x - site.x, y - site.y, z - site.z) + r)
        active++
      }
      samples.push({ tick, active, peak, span })
    }
    const replay = read(solver.update(contact + 11.5 / 30)!.position)
    return {
      count: first.count,
      compressed,
      tensile,
      corrected,
      drift: impulse.length() / first.count,
      samples,
      replay: saved?.every((v, i) => v === replay[i]),
      error: gl.getError(),
    }
  } finally {
    solver?.dispose()
    renderer.dispose()
  }
}
