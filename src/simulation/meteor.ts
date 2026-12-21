// An activation arms a single encounter. Wait for the pilot to get back
// aboard before starting the clock, even on an unusually long descent.
export const dormant = -2,
  inbound = -1
export const contact = 1.8,
  convergence = 5.3,
  landfall = 8.8,
  aftermath = 17
export const strikeAxis = [0.86, -0.42, 0.29] as const
// Each strike clears the basalt, vents and piers. The anchor stays fixed
// in world space even if the pilot immediately takes the next crossing.
export const impactSites = [
  { x: 33, z: 3 },
  { x: 98, z: -46 },
  { x: 52, z: -102 },
  { x: -24, z: -35 },
]

const waveSpeed = 23,
  initialRadius = 6,
  amplitude = 4.6
export function impactFront(x: number, z: number, site: number, clock: number, harbor: number) {
  const origin = impactSites[site]
  return breakerAt(x - origin.x, z - origin.z, clock - landfall, harbor)
}
export function breakerAt(dx: number, dz: number, age: number, harbor: number) {
  if (age < 0 || age >= 6) return 0
  const q = (Math.hypot(dx, dz) - initialRadius - waveSpeed * age) / (4 + 1.4 * age)
  const decay = Math.max(0, (age - 1) / 5)
  const envelope = 1 - decay * decay * (3 - 2 * decay)
  return (
    amplitude * (0.48 + 0.52 * harbor) * envelope * (Math.exp(-q * q) - 0.54 * Math.exp(-((q + 1.8) ** 2)))
  )
}

// Same travelling crest and trailing trough for all seven hull probes and
// the sea mesh. Supply age relative to landfall in the fourth component.
export const impactFrontGLSL = `
uniform vec4 meteor;
float strikeHeight(vec2 point,float harbor){
 float age=meteor.w;
 if(age<0.||age>=6.)return 0.;
 float q=(length(point-meteor.xy)-${initialRadius.toFixed(1)}-${waveSpeed.toFixed(1)}*age)/(4.+1.4*age);
 return ${amplitude}*(.48+.52*harbor)*(1.-smoothstep(1.,6.,age))*(exp(-q*q)-.54*exp(-(q+1.8)*(q+1.8)));
}
`
