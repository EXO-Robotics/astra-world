import { releaseOnLoss } from './targets.ts'
import * as T from 'three'
import { u } from './surfaces.ts'
import { tuning } from '../core/config.ts'

// One dominant plane. While seated prioritize the skiff's waterline (also
// during launch). From the stairs align it with the sea. Distort in the
// receiving materials. The shadow caster pass still runs only once.
export function reflectionPass(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  hidden: T.Object3D[],
  hdr: boolean,
) {
  const target = new T.WebGLRenderTarget(480, 270, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    colorSpace: T.LinearSRGBColorSpace,
  })
  releaseOnLoss(renderer, target)
  const mirror = new T.PerspectiveCamera()
  const direction = new T.Vector3()
  const clip = [new T.Plane(new T.Vector3(0, 1, 0), 0)]
  u.mirror.value = target.texture
  return (level: number) => {
    const w = tuning.resolution < 0.76 || u.bay.value > 0.1 ? 288 : 480
    target.setSize(
      Math.max(1, Math.round(w * Math.min(1, camera.aspect))),
      Math.max(1, Math.round(w / Math.max(1, camera.aspect))),
    )
    mirror.copy(camera)
    mirror.position.y = 2 * level - camera.position.y
    camera.getWorldDirection(direction)
    direction.y *= -1
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    mirror.up.y *= -1
    mirror.lookAt(direction.add(mirror.position))
    mirror.updateMatrixWorld()
    u.project.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const visibility = hidden.map((o) => o.visible)
    const previous = renderer.clippingPlanes
    clip[0].constant = -level - 0.01
    renderer.clippingPlanes = clip
    hidden.forEach((o) => (o.visible = false))
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.clippingPlanes = previous
    hidden.forEach((o, i) => (o.visible = visibility[i]))
  }
}
