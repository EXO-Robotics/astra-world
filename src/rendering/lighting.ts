import { sequence } from '../core/timing.ts'
import { launch, switchLift, ramp } from '../cinematics/launch.ts'
import { localGlow } from '../simulation/solar.ts'
import * as T from 'three'
import { u } from './surfaces.ts'

export function finish(scene: T.Scene, hdr: boolean) {
  const sample = sequence(98597)
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  ;['#0097cb', '#80bed2', '#0c1823', '#ffc481', '#af4512', '#21080b', '#ea6928'].forEach((c, i) =>
    grad.addColorStop(i / 6, c),
  )
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#fff'
  for (let i = 0; i < 20; i++) ctx.fillRect(sample() * 512, 65, sample() * 8, 80)
  scene.environment = new T.CanvasTexture(canvas)
  scene.environment.colorSpace = T.SRGBColorSpace
  scene.environmentIntensity = 0.49
  scene.environment.mapping = T.EquirectangularReflectionMapping
  // Three's PMREM convolution needs a floating point target too.
  if (!hdr) {
    scene.environment.dispose()
    scene.environment = null
    const rim = new T.DirectionalLight(0xffb469, 0.87)
    rim.position.set(2, 1, -2)
    scene.add(rim)
  }
  scene.add(new T.HemisphereLight(0x99defd, 0xe9622c, hdr ? 0.58 : 0.97))
  const sun = new T.DirectionalLight(0xbde6ff, 1.72)
  sun.position.set(-19, 32, 16)
  sun.target.position.y = 11
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 65 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00015
  scene.add(sun, sun.target)
  // Move the cached shadow projection with the rigid stair assembly.
  const prior = new T.Matrix4(),
    inverse = new T.Matrix4()
  return (deck: T.Group, changed: boolean) => {
    const x = deck.position.x,
      z = deck.position.z
    if (changed) {
      sun.position.set(x - 19, 32, z + 16)
      sun.target.position.set(x, 11, z)
    } else sun.shadow.matrix.multiply(prior).multiply(inverse.copy(deck.matrixWorld).invert())
    prior.copy(deck.matrixWorld)
  }
}
// Two small pools of indirect light stand in for the otherwise unbounded
// emitter. Keep them unshadowed. The deck and skiff have local occlusion.
export function lavaLighting(scene: T.Scene, hull: T.Group) {
  const port = new T.PointLight(0xff6b23, 0, 6.4, 2)
  const apron = new T.PointLight(0xff792e, 0, 13, 2)
  hull.add(port)
  scene.add(apron)
  apron.position.set(3.7, 0.58, 7.15)
  const sky = scene.children.find((o) => o instanceof T.HemisphereLight) as T.HemisphereLight
  const ground = new T.Color(0xeb632a)
  return (t: number, x: number, z: number, intro: number) => {
    apron.position.set(x + 3.7, 0.58, z + 7.15)
    const fill = u.bounce.value
    const wave =
      1 + 0.13 * Math.sin(t * 1.4 + hull.position.z * 0.52) + 0.08 * Math.sin(t * 2.71 + hull.position.x)
    const outside = 1 - u.bay.value * (1 - u.hatch.value * 0.22)
    // Reuse the hull bounce light inside the sealed bay. Changing the
    // light count midway through the strike would recompile the materials.
    if (intro < 19.54) {
      const lift = switchLift(intro)
      port.position.set(-1.53, 1.755 - 1.65 * (1 - lift), -1.754)
      port.intensity = 0.38 * lift * (1 - ramp(intro, 19.06, 19.54))
      port.color.setHex(intro < launch.unlock ? 0xff500e : 0x4efaff)
      port.distance = 0.94
    } else {
      port.color.setHex(0xff6b23)
      port.distance = 6.4
      port.position.set(-1.68, 0.85 + 0.11 * Math.sin(t), -1.42 + 0.45 * Math.sin(t * 0.7))
      port.intensity =
        4.6 * wave * outside * fill * localGlow(hull.position.x, hull.position.z, u.sea.value.x)
    }
    apron.intensity = (19 + 3 * Math.cos(t * 1.14)) * fill
    sky.groundColor.copy(ground).multiplyScalar(0.22 + 0.88 * outside * fill)
  }
}
