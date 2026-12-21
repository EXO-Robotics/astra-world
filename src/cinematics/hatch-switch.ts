import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { launch, ramp, switchLift } from './launch.ts'

// The pedestal retracts below the runner once the lock releases.
export function hatchSwitch(sled: T.Object3D) {
  const post = new T.Group()
  sled.add(post)
  post.rotation.y = -0.22
  const frame = new T.MeshStandardMaterial({ color: 0x222c3b, roughness: 0.38, metalness: 0.58 })
  const gold = new T.MeshStandardMaterial({ color: 0xffae45, roughness: 0.28, metalness: 0.65 })
  const lamp = new T.MeshBasicMaterial()
  const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => {
    const obj = new T.Mesh(g, m)
    post.add(obj)
    obj.position.set(x, y, z)
    return obj
  }
  const block = (w: number, h: number, d: number, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, r)
  add(block(0.145, 1.19, 0.125), frame, -0.02, 0.54, 0)
  add(block(0.048, 0.93, 0.012), gold, -0.02, 0.56, 0.063)
  add(block(0.444, 0.49, 0.139, 0.034), gold, 0, 1.37, 0)
  add(block(0.428, 0.468, 0.099, 0.03), frame, 0, 1.37, 0.04)
  const label = document.createElement('canvas')
  label.width = 512
  label.height = 112
  const ctx = label.getContext('2d')!
  ctx.fillStyle = '#08101e'
  ctx.fillRect(0, 0, 512, 112)
  ctx.font = 'bold 83px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff4d4'
  ctx.fillText('OPEN DOOR', 256, 84, 492)
  const texture = new T.CanvasTexture(label)
  texture.colorSpace = T.SRGBColorSpace
  add(new T.PlaneGeometry(0.404, 0.091), new T.MeshBasicMaterial({ map: texture }), 0, 1.531, 0.091)
  const disk = (r: number, d: number) => new T.CylinderGeometry(r, r, d, 36).rotateX(Math.PI / 2)
  add(disk(0.145, 0.034), gold, 0, 1.315, 0.101)
  add(disk(0.124, 0.032), frame, 0, 1.315, 0.109)
  const cap = add(disk(0.099, 0.061), lamp, 0, 1.315, 0.15)
  const contact = new T.Object3D()
  contact.position.z = 0.0305
  cap.add(contact)
  for (const s of [-1, 1]) {
    const arrow = new T.Mesh(block(0.012, 0.057, 0.004, 0.002), frame)
    arrow.position.set(0.051 * s, 0, 0.032)
    cap.add(arrow)
    for (const side of [-1, 1]) {
      const line = new T.Mesh(block(0.045, 0.012, 0.004, 0.002), frame)
      line.position.set(0.018 * s, 0.012 * side, 0.032)
      line.rotation.z = -0.65 * side * s
      cap.add(line)
    }
  }
  function update(t: number) {
    const lift = switchLift(t)
    post.visible = lift > 0
    post.position.set(0.677, -1.65 * (1 - lift), -2.007)
    cap.position.z = 0.15 - 0.039 * ramp(t, 18.73, launch.unlock)
    const released = t >= launch.unlock
    if (released) lamp.color.setRGB(0.1, 2.7, 2.6)
    else lamp.color.setRGB(3.1, 0.31, 0.016)
  }
  return { update, contact }
}
