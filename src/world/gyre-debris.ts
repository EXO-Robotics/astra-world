import * as T from 'three'
import { gyres, currentAt, bowlAt, footprint } from '../simulation/solar.ts'
import { seaLevel, tuning, type State } from '../core/simulation.ts'
import { elevation, smooth } from '../simulation/sea.ts'

// Floating pieces of crust share the helm's drift until a burst throws them
// clear. In flight they retain their tangent velocity and fall under gravity.
// All five pools share one instanced draw, including the hot fracture faces.
export function gyreDebris(scene: T.Scene) {
  const perPool = 19
  const pieces = gyres.flatMap((g, index) =>
    Array.from({ length: perPool }, (_, i) => {
      const k = index * perPool + i + 1
      return {
        g,
        k,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        air: false,
        age: 0,
        size: 0.14 + 0.38 * ((k * 0.7161) % 1) ** 2,
        cycle: 3.9 + 2.1 * ((k * 0.322) % 1),
      }
    }),
  )
  const shape = new T.DodecahedronGeometry(1)
  const faces = shape.getAttribute('position')
  const colors = []
  for (let i = 0; i < faces.count; i++) {
    const j = Math.floor(i / 3)
    const s = 0.91 + 0.13 * Math.sin(3 * faces.getX(i) + 2 * faces.getZ(i))
    faces.setXYZ(i, faces.getX(i) * s, faces.getY(i) * s, faces.getZ(i) * s)
    if (j % 9 === 2) colors.push(4.9, 0.69, 0.018)
    else if (j % 5 === 1) colors.push(1.3, 0.082, 0.004)
    else colors.push(0.048 + 0.018 * Math.sin(j), 0.013, 0.019)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const rocks = new T.InstancedMesh(shape, new T.MeshBasicMaterial({ vertexColors: true }), pieces.length)
  rocks.name = 'Gyre • tumbling crust'
  rocks.frustumCulled = false
  rocks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(rocks)
  const model = new T.Object3D()
  let previous = -1
  return (s: State) => {
    const t = s.seaTime,
      rough = seaLevel(s)
    const reset = previous < 0 || t < previous
    const dt = reset ? 0 : Math.min(0.25, (t - previous) / (1 + 0.64 * rough))
    previous = t
    const surface = (x: number, z: number) =>
      tuning.waves * (elevation(x, z, t, rough) + bowlAt(x, z, rough, t))
    let count = 0
    for (const p of pieces) {
      const { k, g } = p
      const c = footprint(g, t)
      if (reset) {
        const a = k * 2.39996,
          r = c.r * (0.34 + 0.48 * ((k * 0.3462) % 1))
        p.x = c.x + r * Math.cos(a)
        p.z = c.z + r * Math.sin(a)
        p.age = p.cycle * ((k * 0.618) % 1)
        p.air = false
      }
      p.age += dt
      if (p.age >= p.cycle) {
        const angle = k * 2.39996 + g.spin * 0.73 * t
        p.x = c.x + 0.83 * c.r * Math.cos(angle)
        p.z = c.z + 0.83 * c.r * Math.sin(angle)
        p.age %= p.cycle
        p.air = false
      }
      const d = Math.hypot(p.x - c.x, p.z - c.z)
      if (!p.air) {
        const flow = currentAt(p.x, p.z, rough, tuning.current, t)
        p.x += dt * flow.x
        p.z += dt * flow.z
        p.y = surface(p.x, p.z)
        if (p.age > p.cycle - 1.62 && d < 0.56 * c.r && tuning.current > 0.05) {
          const kick = 5.6 / Math.max(0.1, d)
          p.vx = 0.8 * flow.x + kick * (p.x - c.x)
          p.vz = 0.8 * flow.z + kick * (p.z - c.z)
          p.vy = 8.7 + 3.1 * ((k * 0.741) % 1) + rough * 1.6
          p.air = true
        }
      } else {
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.y += dt * (p.vy - 8 * dt)
        p.vy -= 16 * dt
      }
      const gap = Math.hypot(p.x - s.x, p.z - s.z)
      const size =
        p.size *
        smooth(gap, 2.95, 4.5) *
        smooth(p.age, 0, 0.32) *
        (1 - smooth(p.age, p.cycle - 0.34, p.cycle))
      if (size <= 0.001) continue
      model.position.set(p.x, p.y + 0.17 * size, p.z)
      const roll = t * g.spin + (p.air ? 4.7 * (p.age - p.cycle + 1.62) : 0)
      model.rotation.set(k + 0.83 * roll, 2.4 * k + roll, 0.35 * k + 1.6 * roll)
      model.scale.set(size * 1.43, size * 0.64, size)
      model.updateMatrix()
      rocks.setMatrixAt(count++, model.matrix)
    }
    rocks.count = count
    rocks.instanceMatrix.needsUpdate = true
  }
}
