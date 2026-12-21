import { Vector3 } from 'three'

// Offsets in the plane perpendicular to each projector's line to the ocean.
// The camera and the strand batch use the same moving contact patch.
const patches = [
  [-0.11, -0.22],
  [0.28, -0.084],
  [0.15, 0.24],
  [-0.29, 0.126],
] as const

export function fieldAxis() {
  const forward = new Vector3()
  const vertical = new Vector3(0, 1, 0)
  const right = new Vector3(),
    up = new Vector3()
  function aim(index: number, age: number, center: Vector3, origin: Vector3, normal: Vector3) {
    const [dx, dy] = patches[index]
    forward.subVectors(center, origin).normalize()
    right.crossVectors(forward, vertical).normalize()
    up.crossVectors(right, forward)
    const x = dx + 0.025 * Math.cos(age * 0.78 + index * 3)
    const y = dy + 0.023 * Math.sin(age * 0.67 + index * 2)
    return normal
      .copy(forward)
      .multiplyScalar(-Math.sqrt(1 - x * x - y * y))
      .addScaledVector(right, x)
      .addScaledVector(up, y)
  }
  return { right, up, aim }
}
