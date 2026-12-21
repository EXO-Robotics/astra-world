import { tideOffset } from './uniforms.ts'
import { contact, strikeAxis } from '../simulation/meteor.ts'
import * as T from 'three'
import { tuning } from '../core/config.ts'
import { createImpactParticles } from '../simulation/impact-particles.ts'
import { createFluidScreen } from './fluid-screen.ts'
import { createGpuSplash, type GpuSplashFrame } from './gpu-splash.ts'

// The existing evaporation paths give an axis, length and width to every
// detached bead. Sample stretched ones along their own velocity. A single
// sphere at each centroid would lose the slender liquid bridge as it tears.
export function appendRain(out: Float32Array, start: number, spray: T.InstancedMesh, clarity: number) {
  const transforms = spray.instanceMatrix.array
  const visibility = spray.geometry.getAttribute('droplet')
  const limit = out.length / 4
  let n = start
  for (let i = 0; i < spray.count; i++) {
    const j = i * 16
    const width = Math.sqrt(transforms[j] ** 2 + transforms[j + 1] ** 2 + transforms[j + 2] ** 2)
    const radius = width * Math.sqrt(Math.min(1, visibility.getY(i) * clarity))
    if (radius < 0.055) continue
    const dx = transforms[j + 4],
      dy = transforms[j + 5],
      dz = transforms[j + 6]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const extent = Math.max(0, 1 - width / Math.max(length, 0.001))
    const pieces = extent < 0.22 ? 1 : Math.min(7, 1 + Math.ceil((2 * extent * length) / width))
    if (n + pieces > limit) break
    for (let k = 0; k < pieces; k++) {
      const f = pieces === 1 ? 0 : (2 * k) / (pieces - 1) - 1
      const a = f * extent
      const offset = n++ * 4
      out[offset] = transforms[j + 12] + a * dx
      out[offset + 1] = transforms[j + 13] + a * dy
      out[offset + 2] = transforms[j + 14] + a * dz
      out[offset + 3] = radius * (1 - 0.16 * Math.abs(f))
    }
  }
  return n
}

export function liquidLayer(
  renderer: T.WebGLRenderer,
  vapor: T.Group,
  spray: T.InstancedMesh,
  hdr: boolean,
  capture: () => void,
) {
  const screen = hdr ? createFluidScreen(renderer) : undefined
  const particles = new Float32Array(4096 * 4)
  let impact: ReturnType<typeof createImpactParticles> | undefined
  const pole = new T.Vector3(...strikeAxis).normalize()
  const source = new T.Vector3()
  const bounds = new T.Sphere()
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  let solver: ReturnType<typeof createGpuSplash> | null
  if (screen) {
    screen.surface.onBeforeRender = capture
    vapor.add(screen.surface)
  }
  const enabled = () => Boolean(screen && tuning.liquid && vapor.visible)
  function gpu() {
    if (!tuning.gpu) return
    // HDR can be available even when RGBA32F simulation targets are not.
    // Probe once on demand and cache an unsupported device as null.
    if (solver === undefined) solver = createGpuSplash(renderer) ?? null
    return solver
  }
  async function warm(cam: T.PerspectiveCamera) {
    if (!screen || !tuning.liquid) return
    const splash = gpu()
    splash?.warmup()
    await screen.warm(cam, Boolean(splash))
  }
  function prepare(cam: T.PerspectiveCamera, center: T.Vector3, clock: number, clarity: number) {
    spray.visible = !enabled()
    if (!screen) return
    screen.surface.visible = false
    if (spray.visible) return
    let count = 0
    let frame: GpuSplashFrame | undefined
    if (clock >= contact && clock < contact + 2.5) {
      // The solver constrains the burst to this envelope. Skip the entire
      // simulation when it misses the view. A later seek rebuilds its state.
      source.copy(center).addScaledVector(pole, tideOffset(pole))
      bounds.center.copy(source).addScaledVector(pole, 250)
      bounds.radius = Math.min(275, 65 + 265 * (clock - contact))
      cam.updateMatrixWorld()
      frustum.setFromProjectionMatrix(
        projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      )
      if (frustum.intersectsSphere(bounds)) {
        frame = gpu()?.update(clock)
        if (!frame) {
          impact ??= createImpactParticles()
          count = impact.write(particles, 0, source, clock)
        }
      }
    }
    count = appendRain(particles, count, spray, clarity)
    const { width, height } = renderer.domElement
    screen.prepare(
      cam,
      particles,
      count,
      width,
      height,
      frame ? { frame, center: source, bounds } : undefined,
    )
  }
  function dispose() {
    screen?.surface.removeFromParent()
    screen?.dispose()
    solver?.dispose()
    spray.visible = true
  }
  return { enabled, prepare, warm, dispose }
}
