import { sequence } from '../core/timing.ts'
import { lensTable } from './lens-table.ts'
import { bearing, tideAt } from '../simulation/gravity-anomaly.ts'
import { sites } from '../gameplay/route.ts'
import * as T from 'three'
const sample = sequence(42)
const data = new Uint8Array(256 * 256)
for (let i = 0; i < data.length; i++) data[i] = sample() * 256
const noise = new T.DataTexture(data, 256, 256, T.RedFormat)
noise.wrapS = noise.wrapT = T.RepeatWrapping
noise.magFilter = noise.minFilter = T.LinearFilter
noise.needsUpdate = true
export function tideOffset(n: T.Vector3) {
  return tideAt(n, u.tidalShape.value.x, u.tidalShape.value.y)
}
export const u = {
  beamMap: { value: lensTable() },
  tidalAxis: { value: new T.Vector3().copy(bearing) },
  tidalShape: { value: new T.Vector2() },
  anomaly: { value: 0 },
  departure: { value: 0 },
  background: { value: null as T.Texture | null },
  refractAmount: { value: 0 },
  texel: { value: new T.Vector2() },
  bounce: { value: 1 },
  hatch: { value: 0 },
  bay: { value: 0 },
  sharkImpact: { value: new T.Vector4() },
  slosh: { value: new T.Vector4() },
  contactPose: { value: new T.Vector4() },
  coolantRun: { value: new T.Vector4() },
  chillFrame: { value: new T.Vector4() },
  chillMap: { value: null as T.DataTexture | null },
  wakeMap: { value: null as T.Texture | null },
  wakeFrame: { value: new T.Vector4() },
  podWave: { value: new T.Vector2() },
  strike: { value: new T.Vector4() },
  predators: { value: Array.from({ length: 3 }, () => new T.Vector4()) },
  oceanProfile: { value: null as T.DataTexture | null },
  meteor: { value: new T.Vector4(0, 0, -2, -10.8) },
  tides: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
  outflow: { value: new T.Vector2() },
  strain: { value: 0 },
  flood: { value: new T.Vector4() },
  push: { value: new T.Vector4() },
  aprons: { value: sites.map((p) => new T.Vector2(p.x, p.z)) },
  pressure: { value: sites.map(() => new T.Vector3()) },
  force: { value: new T.Vector4(0, 0, 0, 0) },
  sea: { value: new T.Vector4() },
  rings: { value: new T.Vector4(-1, -1, -1, -1) },
  boat: { value: new T.Vector4() },
  thrust: { value: 0 },
  waves: { value: 1 },
  splash: { value: 0 },
  spark: { value: new T.Vector3(0, 0, 2) },
  mirror: { value: null as T.Texture | null },
  project: { value: new T.Matrix4() },
  reflection: { value: 0.69 },
  tex: { value: noise },
  time: { value: 0 },
  glow: { value: 1 },
  currentStrength: { value: 1 },
}
