import * as T from 'three'
import {
  breakup,
  conversion,
  boilingLayer,
  foamFront,
  releasePoint,
  dragTime,
  plumePulse,
} from './boiling.ts'
import { u } from '../rendering/surfaces.ts'
import { tuning } from '../core/config.ts'

const { smoothstep: ease } = T.MathUtils
type Fall = {
  period: number
  span: number
  root: T.Vector3
  delta: number
  speed: number
  halfG: number
  phase: (t: number) => number
  falling: (t: number, out: T.Vector3) => number
  spine: (h: number, t: number, out: T.Vector3) => T.Vector3
}
type Satellite = (j: number, t: number, out: T.Vector3) => number

// Sample a material point, holding the radius, heating and latitude fixed.
// The inward motion of a vaporization front isn't the velocity of the water.
// p already contains the centre at release. The caller supplies both vectors.
export function shed(
  f: Fall,
  i: number,
  t: number,
  r: number,
  heat: number,
  angle: number,
  y: number,
  p: T.Vector3,
  velocity: T.Vector3,
) {
  const dt = 1 / 60
  f.falling(t - dt, velocity)
  releasePoint(velocity, i, t - dt, f.phase(t - dt), r, heat, angle, y)
  releasePoint(p, i, t, f.phase(t), r, heat, angle, y)
  velocity.subVectors(p, velocity).multiplyScalar(1 / dt)
}

// Newly released vapor falls briefly with the water before drag reverses
// its motion. Buoyant steam approaches the same rise speed as the funnel.
export function advectMist(
  p: T.Vector3,
  velocity: T.Vector3,
  seconds: number,
  updraft: number,
  response: number,
) {
  const carry = dragTime(seconds, response)
  p.x += carry * velocity.x
  p.z += carry * velocity.z
  p.y = Math.max(1, Math.max(2, p.y) + carry * velocity.y + (seconds - carry) * updraft)
}

// The three rotating arms use the same phase, axis and travelling pressure
// front as cyclone.ts. Released water takes time to reach the updraft.
export function entrain(
  f: Fall,
  i: number,
  arm: number,
  t: number,
  h: number,
  p: T.Vector3,
  out: T.Vector3,
  join: number,
) {
  if (join <= 0) return
  f.spine(h, t, out)
  const theta = (i % 2 ? 1 : -1) * (19 * h + 2.25 * t + 1.34 * Math.sin(9 * h - 1.47 * t)) + i + arm * 2.0944
  const since = f.delta - h / 0.17
  const lag = since - f.period * Math.round(since / f.period)
  const power = (0.24 + (0.76 * f.span * tuning.drop) / 90) * plumePulse(lag, f.speed, f.halfG)
  const coil = 0.86 + 0.22 * Math.sin(17 * h - 2.1 * t + i) + 0.14 * Math.sin(33 * h - 3.6 * t)
  const radius = (1.7 + 10 * h + power * (11 + 31 * h ** 1.4 + 19 * Math.exp(-18 * h))) * coil
  out.x += radius * Math.sin(theta)
  out.z += radius * Math.cos(theta)
  // Turn into the wind along a curved path. A straight interpolation
  // would carry a parcel on the far side through the eye of the vortex.
  const dx = out.x - p.x,
    dz = out.z - p.z
  const turn = (i % 2 ? -1 : 1) * join * (1 - join) * 1.12
  p.x += dx * join + dz * turn
  p.z += dz * join - dx * turn
}

// The liquid is translucent and does not write depth. Thin only the wisps
// projected onto the middle of its silhouette, preserving the boiling rim.
export function coreVisibility(p: T.Vector3, eye: T.Vector3, drop: T.Vector3, r: number) {
  if (r < 1) return 1
  const x = p.x - eye.x,
    y = p.y - eye.y,
    z = p.z - eye.z
  const dx = drop.x - eye.x,
    dy = drop.y - eye.y,
    dz = drop.z - eye.z
  const along = Math.max(0, (x * dx + y * dy + z * dz) / Math.max(0.01, x * x + y * y + z * z))
  const gap = Math.hypot(dx - along * x, dy - along * y, dz - along * z)
  return 0.29 + 0.71 * ease(gap / r, 0.43, 1.06)
}

// Sample each emitter back in time. Each segment of a wake is a soft,
// overlapping billow, so it can fold back on itself without a hard crease.
// The tip continues climbing after its drop disappears, even at a low FPS.
export function evaporation(group: T.Group, falls: Fall[], satellite: Satellite, satellites: number) {
  const lanes = 6,
    steps = 36,
    smallSteps = 18
  const capacity = falls.length * lanes * steps + satellites * smallSteps
  const geo = new T.InstancedBufferGeometry()
  const dynamic = (n: number) =>
    new T.InstancedBufferAttribute(new Float32Array(capacity * n), n).setUsage(T.DynamicDrawUsage)
  const start = dynamic(3),
    end = dynamic(3),
    flow = dynamic(4)
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('sourcePoint', start)
  geo.setAttribute('nextPoint', end)
  geo.setAttribute('flow', flow)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tex: u.tex, time: u.time, bounce: u.bounce, density: { value: 1 } },
    vertexShader: `
    attribute vec3 sourcePoint,nextPoint;
    attribute vec4 flow;
    uniform float time;
    varying vec4 st;
    varying vec3 light;
    void main(){
      vec4 eye=modelViewMatrix*vec4(.5*(sourcePoint+nextPoint),1.);
      vec2 d=(mat3(modelViewMatrix)*(nextPoint-sourcePoint)).xy;
      float size=flow.x;
      float dist=length(d);
      vec2 axis=dist>.001?d/dist:vec2(0.,1.);
      float extent=.78*dist+.64*size;
      vec2 q=position.xy;
      vec2 shift=vec2(axis.y,-axis.x)*(q.x*size)+axis*(q.y*extent);
      eye.xy+=shift;
      // Compensate for overlapping samples in tight turns. The leading
      // edge keeps its contrast without filling the core with white.
      float cover=clamp(dist/extent,.13,1.);
      float alpha=flow.z*cover*smoothstep(10.,35.,-eye.z);
      light=vec3(alpha,.5*(sourcePoint.y+nextPoint.y),shift.y/size);
      float age=flow.y+.1*q.y*min(2.,extent/max(.01,dist));
      st=vec4(q,vec2(q.x*3.6+flow.w*21.,(age-time)*6.7));
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    uniform sampler2D tex;
    uniform float density,bounce,time;
    varying vec4 st;
    varying vec3 light;
    float n(vec2 p){return texture2D(tex,p/256.).r;}
    void main(){
      float rr=dot(st.xy,st.xy);
      if(rr>=1.)discard;
      vec2 uv=st.zw;
      float a=n(uv+vec2(time*.53,0.));
      float b=n(uv*2.3+vec2(a*2.2,time*.85));
      float c=n(uv*5.4+vec2(b*2.,a));
      float cloud=.49*a+.31*b+.2*c;
      float body=smoothstep(.16,.77,cloud+.26-.74*rr)*(1.-smoothstep(.61,1.,rr));
      float lit=smoothstep(.26,.86,cloud+.22*light.z-.17*st.x);
      vec3 color=mix(vec3(.078,.15,.23),vec3(1.12,1.43,1.64),lit*lit);
      color+=vec3(1.76,.6,.16)*bounce*exp(-.039*max(0.,light.y))*(cloud+.51);
      gl_FragColor=vec4(color,min(.84,body*light.x*density));
    }`,
  })
  const mesh = new T.Mesh(geo, material)
  mesh.name = 'Steam trails'
  mesh.frustumCulled = false
  mesh.renderOrder = 2.5
  group.add(mesh)
  const velocity = new T.Vector3(),
    p = new T.Vector3(),
    wind = new T.Vector3(),
    previous = new T.Vector3()
  let count = 0,
    connected = false,
    lastAge = 0,
    lastWidth = 0,
    lastAlpha = 0
  function knot(seconds: number, seed: number, width: number, alpha: number) {
    if (alpha < 0.002) {
      connected = false
      return
    }
    if (connected) {
      start.setXYZ(count, previous.x, previous.y, previous.z)
      end.setXYZ(count, p.x, p.y, p.z)
      flow.setXYZW(count, (lastWidth + width) * 0.5, lastAge, (alpha + lastAlpha) * 0.5, seed)
      count++
    }
    previous.copy(p)
    lastAge = seconds
    lastWidth = width
    lastAlpha = alpha
    connected = true
  }
  return (t: number, supply: number, clarity: number, eye: T.Vector3, drops: T.Mesh[]) => {
    count = 0
    material.uniforms.density.value = tuning.steam * tuning.evaporation * supply * clarity
    mesh.visible = material.uniforms.density.value > 0.001
    geo.instanceCount = 0
    if (!mesh.visible) return
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i],
        top = f.root.y,
        sign = i % 2 ? 1 : -1
      for (let lane = 0; lane < lanes; lane++) {
        connected = false
        const seed = i * lanes + lane
        const life = 3.2 + 0.38 * Math.sin(seed * 7)
        for (let step = 0; step <= steps; step++) {
          const age = step / steps,
            seconds = life * age,
            birth = t - seconds
          const phase = f.phase(birth)
          if (phase < 0.23 || phase > 0.84) {
            connected = false
            continue
          }
          const r = f.falling(birth, p),
            alt = p.y
          if (r < 0.25) {
            connected = false
            continue
          }
          const heat = breakup(alt, r),
            flash = conversion(alt, top, f.period)
          const boil =
            ease(phase, 0.23, 0.52) * (0.27 + 0.33 * ease(phase, 0.34, 0.67) + 0.41 * heat + 0.37 * flash)
          // Six irregular emission sites follow the climbing foam line.
          // Steam flares out around the cold blue core before spiralling in.
          const y = Math.min(
            0.85,
            Math.max(-0.64, foamFront(heat)) + 0.19 + 0.23 * Math.sin(seed * 4.7 + birth * 1.26),
          )
          const base = (lane * Math.PI) / 3 + i + 0.24 * Math.sin(birth * 1.15 + seed)
          shed(f, i, birth, r, heat, base, y, p, velocity)
          advectMist(
            p,
            velocity,
            seconds,
            top * 0.17 * (0.74 + 0.31 * heat + 0.09 * Math.sin(seed)),
            0.26 - 0.12 * heat,
          )
          if (p.y > top) {
            connected = false
            continue
          }
          const h = p.y / top
          const flare = (9 + 0.4 * r + 11 * flash) * (1 - Math.exp(-seconds * 2.7))
          const theta = base + sign * (seconds * 0.72 + seconds * seconds * 0.38)
          const radius = flare + 2.1 * Math.sin(6 * seconds + seed) * ease(seconds, 0, 0.35)
          p.x += Math.sin(theta) * radius
          p.z += Math.cos(theta) * radius
          entrain(f, i, lane % 3, t, h, p, wind, ease(age, 0.17, 0.81))
          const size = (0.42 + 0.58 * Math.min(1, r / 30)) * Math.sqrt(tuning.drop / 90)
          const width =
            size * (6.6 + 14 * Math.sqrt(age) + 4 * flash) * (1 + 0.16 * Math.sin(seconds * 6 + seed))
          const alpha =
            boil *
            (0.47 + 0.2 * Math.sin(seed * 3.7 + birth * 1.8)) *
            (1 - ease(age, 0.69, 1)) *
            (1 - ease(h, 0.8, 0.99)) *
            ease(r, 0.25, 5) *
            ease(seconds, -0.1, 0.13)
          knot(seconds, seed, width, alpha * coreVisibility(p, eye, drops[i].position, drops[i].scale.x))
        }
      }
    }
    // The free droplets carry narrower wakes along their own trajectories.
    // Sample before testing for a live emitter, so the entire wake doesn't
    // blink out when the last bit of the droplet evaporates.
    for (let j = 0; j < satellites; j++) {
      connected = false
      const i = j % falls.length,
        f = falls[i],
        top = f.root.y
      for (let k = 0; k <= smallSteps; k++) {
        const age = k / smallSteps,
          seconds = age * 1.95
        const r = satellite(j, t - seconds, p)
        if (r < 0.18) {
          connected = false
          continue
        }
        const heat = 1 - ease(p.y, 6, boilingLayer + 30)
        satellite(j, t - seconds - 1 / 60, velocity)
        velocity.subVectors(p, velocity).multiplyScalar(60)
        p.y += 0.25 * r
        advectMist(p, velocity, seconds, top * 0.17 * (0.51 + 0.41 * heat), 0.16 + 0.012 * r)
        const h = p.y / top
        if (h > 0.98) {
          connected = false
          continue
        }
        const curl = j + (i % 2 ? 1 : -1) * (1.2 * seconds + seconds * seconds)
        p.x += seconds * 3 * Math.sin(curl)
        p.z += seconds * 3 * Math.cos(curl)
        entrain(f, i, Math.floor(j / falls.length) % 3, t, h, p, wind, ease(age, 0.2, 0.88))
        const width = 0.7 + 0.54 * r + age * (4 + 4 * heat)
        const alpha =
          (0.39 + 0.39 * heat) * ease(r, 0.18, 2.7) * (1 - ease(h, 0.58, 0.96)) * (1 - ease(age, 0.54, 1))
        knot(seconds, j + 52, width, alpha * coreVisibility(p, eye, drops[i].position, drops[i].scale.x))
      }
    }
    geo.instanceCount = count
    mesh.visible = count > 0
    start.needsUpdate = end.needsUpdate = flow.needsUpdate = true
  }
}
