import * as T from 'three'

// Inverse radius u in Schwarzschild units. Incoming rays start at infinity.
// Sample more densely on both sides of b=1 (critical impact parameter).
const width = 513,
  halfTurn = 192
export const impactParameter = (index: number) => {
  const q = (2 * index) / (width - 1) - 1
  return 1 + q * Math.abs(q) * (q < 0 ? 1 : 7)
}
export function traceBeam(b: number) {
  const step = Math.PI / halfTurn
  const beam = new Float64Array(2 * halfTurn + 1)
  let u = 0,
    speed = 1 / (Math.max(0.0001, b) * 1.5 * Math.sqrt(3))
  let deflection = 0,
    captured = false
  // Velocity Verlet, including a short continuation after the second
  // crossing for escaping rays that spend time near the photon orbit.
  for (let i = 1; i <= halfTurn * 6; i++) {
    const old = u
    speed += 0.5 * step * u * (1.5 * u - 1)
    u += step * speed
    if (u >= 1) {
      captured = true
      beam.fill(1, i)
      break
    }
    if (u < 0) {
      deflection = step * (i - 1 + old / (old - u)) - Math.PI
      break
    }
    if (i < beam.length) beam[i] = u
    speed += 0.5 * step * u * (1.5 * u - 1)
  }
  return { beam, deflection, captured }
}

// Single, read-only linearly filtered WebGL2 texture. Construct once,
// never stream tables or allocate a render target for the lens.
export function lensTable() {
  const pixels = new Uint16Array(4 * width * (halfTurn + 1))
  for (let x = 0; x < width; x++) {
    const { beam, deflection, captured } = traceBeam(impactParameter(x))
    const turn = T.DataUtils.toHalfFloat(deflection)
    for (let y = 0; y <= halfTurn; y++) {
      const j = 4 * (x + y * width)
      pixels[j] = T.DataUtils.toHalfFloat(beam[y])
      pixels[j + 1] = T.DataUtils.toHalfFloat(beam[y + halfTurn])
      pixels[j + 2] = turn
      pixels[j + 3] = captured ? 0x3c00 : 0
    }
  }
  const map = new T.DataTexture(pixels, width, halfTurn + 1, T.RGBAFormat, T.HalfFloatType)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
export const lensGLSL = `
 uniform highp sampler2D beamMap;
 vec4 traceDisk(float b,float angle){
   float s=b-1.;
   float q=sign(s)*sqrt(abs(s)/(s<0.?1.:7.));
   vec2 uv=vec2(.5+.5*q,angle/3.14159265);
   vec2 intervals=vec2(${width - 1}.,${halfTurn}.);
   vec4 hit=texture2D(beamMap,(uv*intervals+.5)/(intervals+1.));
   return vec4(1./max(hit.xy,vec2(.05)),hit.zw);
 }
`
