import { sites } from '../gameplay/route.ts'
import * as T from 'three'
import { glowSprite } from '../world/weather.ts'
import { startingPower, tuning, type State } from '../core/simulation.ts'
import { elevation } from '../simulation/sea.ts'
import { bowlAt } from '../simulation/solar.ts'
import { contactTime, driveGain } from '../simulation/buoyancy.ts'
import { u, lava, gravityWindGLSL } from './surfaces.ts'

const V = T.Vector3,
  smooth = T.MathUtils.smoothstep
// Concentrate vertices along the playable route. The far field only needs a horizon.
export function solarSea() {
  const g = new T.PlaneGeometry(2, 2, 288, 288).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const axis = (v: number) => v * 118 + Math.sign(v) * 416 * Math.max(0, (Math.abs(v) - 0.81) / 0.19) ** 3
    p.setXYZ(i, axis(x), 0, -8 + axis(z))
  }
  return new T.Mesh(g, lava)
}

// One ribbon batch per drive. Nine arcs wind around the lens. Three pairs
// of continuous strands carry shorter pulses out to the pressure patches.
export function ignition(scene: T.Scene, index: number) {
  const site = sites[index]
  const origin = new V(site.x, 23, site.z),
    dir = new V(),
    up = new V(),
    right = new V(),
    vertical = new V(0, 1, 0)
  const flare = glowSprite(0xffa52f, 11)
  const targets = [new V(), new V(), new V()],
    globe = new V()
  const vertices = [],
    indices = []
  const segments = 44
  for (let k = 0; k < 66; k++) {
    for (let i = 0; i <= segments; i++) {
      const n = vertices.length / 3
      for (const side of [-1, 1]) vertices.push(i / segments, side, k)
      if (i < segments) indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: {
      origin: { value: origin },
      right: { value: right },
      up: { value: up },
      target: { value: targets },
      globe: { value: globe },
      pressure: u.pressure,
      force: u.force,
      push: u.push,
      tides: u.tides,
      meteor: u.meteor,
      oceanProfile: u.oceanProfile,
      strain: u.strain,
      age: { value: 0 },
      time: u.time,
      charge: { value: 0 },
      power: { value: 1 },
    },
    vertexShader: `uniform vec3 origin,right,up,target[3],globe,pressure[4];
   uniform vec4 force,push,tides[6];
   uniform float age,time,charge,power,strain;
   varying vec4 trace;
   const float flight=${contactTime};
   ${gravityWindGLSL}
   vec3 path(float t,float k,int j,vec3 endPoint){
     float family=float(j)*2.0944;
     if(k<9.){
       float a=family+time*5.6+t*3.9;
       float r=1.09+.088*k+.31*charge;
       return origin+r*(right*cos(a)+up*sin(a))+cross(right,up)*(.5*sin(2.*a+family)+.12*(k-4.));
     }
     // Evaluate eddies at their emission time so the same curl travels
     // with the gust instead of rotating all the way up a rigid column.
     float emitted=age-flight*t;
     float arch=t*(1.-t);
     float a=family+2.7*t-3.4*emitted;
     float wind=k*2.4+3.8*t-6.3*emitted;
     float spread=mix(.35,1.,step(21.,k))*(.7+fract(k*.414)*.5);
     vec2 offset=vec2(cos(a),sin(a))*(1.03*(1.-t)+arch*16.);
     offset+=vec2(sin(wind),cos(wind))*(.21*(1.-t)+arch*9.)*spread;
     return mix(origin,endPoint,t)+right*offset.x+up*offset.y+vec3(0.,arch*(24.+6.*t),0.);
   }
   void main(){
     float k=position.z,x=position.x;
     int j=int(mod(k,3.));
     bool orbit=k<9.;
     bool cable=k<21.;
     bool haze=k>=15.&&k<21.;
     // Denser sampling by the lens. Travel and pulse phase both use the
     // resulting distance fraction, independent of the ribbon tessellation.
     float phase=mod(age/flight+1.47*fract(k*.618),1.47);
     float t=orbit?x:(cable?x*x:clamp(phase-(1.-x)*(.14+fract(k*.83)*.18),0.,1.));
     vec3 endPoint=globe+250.*target[j];
     if(!orbit&&t>.52){
       vec3 tilt,foam;
       float draw;
       vec3 surface=globe+oceanPoint(target[j],tilt,foam,draw);
       endPoint=mix(endPoint,surface,smoothstep(.52,1.,t));
     }
     vec3 p=path(t,k,j,endPoint);
     vec3 edge=cross(path(t+.002,k,j,endPoint)-p,cameraPosition-p);
     vec3 side=edge*inversesqrt(max(1.e-10,dot(edge,edge)));
     float width=.014+length(cameraPosition-p)*.003;
     float emitted=age-flight*t;
     float crest=exp(-230.*emitted*emitted);
     float tip=sqrt(max(0.,sin(x*3.14159)));
     float light=windPulse(emitted);
     float flux=cable?.19+.56*light:.82*tip*(.5+.5*light);
     flux*=smoothstep(.0,.017,t)*(1.-smoothstep(.986,1.,t));
     flux*=smoothstep(-.016,.014,emitted)*step(0.,age);
     if(orbit)flux=tip*charge*.81;
     float size=orbit?1.32:(haze?6.2:(cable?1.38:1.));
     if(!orbit)size*=.85+.29*(power-1.)+1.35*crest+.63*light;
     p+=side*position.y*width*size*(orbit||!cable?tip:1.);
     trace=vec4(position.y,flux*(haze?.24:1.),haze?1.:0.,orbit?charge:crest+light*.55);
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `varying vec4 trace;
   void main(){
     float feather=1.-smoothstep(.04,1.,abs(trace.x));
     vec3 ice=mix(vec3(.64,1.07,1.35),vec3(.14,.78,1.3),trace.z);
     vec3 radiance=ice+vec3(1.17,.64,.34)*trace.w;
     gl_FragColor=vec4(radiance,feather*trace.y);
   }`,
  })
  const flow = new T.Mesh(g, mat)
  flow.frustumCulled = false
  flow.renderOrder = 4
  const lens = new T.Mesh(
    new T.SphereGeometry(1.01, 42, 28),
    new T.ShaderMaterial({
      uniforms: { time: u.time, tex: u.tex, charge: mat.uniforms.charge },
      vertexShader: `varying vec3 v,eye;
   void main(){v=normal;eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v,eye;uniform float time,charge;uniform sampler2D tex;
   void main(){
     vec3 N=normalize(v);
     float pole=dot(N,normalize(vec3(.36,.68,-.69)));
     float cloud=texture2D(tex,N.xz*.034+N.y*.012+time*.0017).r;
     float bands=sin(pole*35.-time*4.+cloud*2.);
     float rim=pow(1.-max(0.,dot(N,normalize(eye))),2.);
     vec3 color=mix(vec3(.008,.14,.24),vec3(.14,.88,1.),.22+cloud*.46+bands*.09);
     color=mix(vec3(1.,.6,.14),color,charge);
     color+=vec3(.76,1.,1.)*(rim*1.4+pow(max(0.,bands),22.)*.33);
     gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(color,1.)));
   }`,
    }),
  )
  lens.position.copy(origin)
  scene.add(flow, flare, lens)
  // Give each source its own patch on the near hemisphere. Three gusts
  // fan out across that patch. All four can press into the surface at once.
  const [dx, dy] = [
    [-0.11, -0.22],
    [0.28, -0.084],
    [0.15, 0.24],
    [-0.29, 0.126],
  ][index]
  return (s: State, center: T.Vector3, eye: T.Vector3, deck: T.Group) => {
    origin.set(0, 23, 0).applyMatrix4(deck.matrixWorld)
    lens.position.copy(origin)
    const active = s.fields[index],
      age = s.ages[index]
    flare.position.copy(dir.subVectors(eye, origin).normalize()).multiplyScalar(1.1).add(origin)
    const charge = active ? 1 : s.ashore && s.site === index ? startingPower(s) : 0
    const power = driveGain(s)
    const flash = active ? Math.exp(-age * 3.8) * power : 0
    flare.material.color.setHex(charge > 0.4 ? 0x66edff : 0xffa52f)
    flare.material.opacity = active ? 0.26 + 0.72 * flash : 1 - 0.44 * charge
    flare.scale.setScalar(11 + 7 * flash)
    flow.visible = lens.visible = charge > 0
    const strength = active ? smooth(age, contactTime, contactTime + 0.22) : 0
    u.force.value.setComponent(index, strength)
    u.push.value.setComponent(index, Math.max(0, age - contactTime))
    globe.copy(center)
    if (!charge) return
    mat.uniforms.age.value = active ? age : -1
    mat.uniforms.charge.value = charge
    mat.uniforms.power.value = power
    // The winding arcs are the only visible strands until the last tap.
    g.setDrawRange(0, (active ? 66 : 9) * 6 * segments)
    dir.subVectors(center, origin).normalize()
    right.crossVectors(dir, vertical).normalize()
    up.crossVectors(right, dir)
    const x = dx + 0.025 * Math.cos(age * 0.78 + index * 3),
      y = dy + 0.023 * Math.sin(age * 0.67 + index * 2)
    const normal = u.pressure.value[index]
    normal
      .copy(dir)
      .multiplyScalar(-Math.sqrt(1 - x * x - y * y))
      .addScaledVector(right, x)
      .addScaledVector(up, y)
    targets.forEach((target, j) => {
      const a = age * 0.47 + j * 2.094
      target
        .copy(normal)
        .addScaledVector(right, 0.034 * Math.cos(a))
        .addScaledVector(up, 0.034 * Math.sin(a))
        .normalize()
    })
  }
}

// One draw for cinders from the lava, spray at the moving bow, and the
// occasional ember that lands in the cockpit and flashes into vapor.
export function createSparks(group: T.Group) {
  const count = 1580,
    geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const size = new T.BufferAttribute(new Float32Array(count), 1)
  geometry.setAttribute('position', position)
  geometry.setAttribute('diameter', size)
  const mat = new T.ShaderMaterial({
    uniforms: { pixels: { value: 600 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `attribute float diameter;uniform float pixels;varying float vapor;varying float slant;varying float slag;
   void main(){
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    if(diameter==0.)gl_Position=vec4(2.,2.,2.,1.);
    slant=sin(float(gl_VertexID)*41.1)*.47;
    vapor=step(diameter,0.);
    slag=smoothstep(.23,.47,diameter);
    gl_PointSize=clamp(abs(diameter)*pixels/max(.1,gl_Position.w),1.,122.);
   }`,
    fragmentShader: `varying float vapor;varying float slant;varying float slag;
   void main(){
    vec2 delta=gl_PointCoord-.5;
    float halo=max(0.,1.-length(delta)*2.);
    delta.x+=delta.y*slant;
    float hot=max(0.,1.-length(delta*vec2(6.7,2.45)));
    float k=mix(.19*halo+.88*hot,halo,vapor);
    k=mix(k,.35*halo+1.21*max(0.,1.-length(delta*vec2(3.7,2.5))),slag);
    vec3 ember=vec3(1.,.25+.75*k*k,.035+.58*pow(k,5.));
    ember=mix(ember,vec3(1.65,.44+.27*k,.045),slag);
    gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(mix(ember,vec3(.64,.93,1.),vapor),mix(1.4,.115,vapor)*k*k)));
   }`,
  })
  const points = new T.Points(geometry, mat)
  points.frustumCulled = false
  group.add(points)
  const seeds = Array.from({ length: 580 }, () => [Math.random(), Math.random(), Math.random()])
  const v = new V(),
    launchPoint = new V(),
    previous = new V(),
    attitude = new T.Quaternion(),
    lastPose = new T.Quaternion()
  // Launch positions and velocities are stored in the world. A hard turn
  // can throw slag across the old line of travel without towing it sideways.
  const spray = Array.from({ length: 195 }, () => ({
    from: new V(),
    velocity: new V(),
    born: -10,
    life: 0,
    width: 0,
  }))
  let last = -1,
    then = -1
  return (t: number, hull: T.Group, pixels: number, sizzle: () => void, active: boolean) => {
    mat.uniforms.pixels.value = pixels
    const speed = Math.min(1, Math.abs(u.thrust.value)),
      burst = Math.max(u.splash.value, u.contactPose.value.z)
    const { x: clock, y: rough, w: boost } = u.sea.value
    const dt = t - then
    const fresh =
      !active || then < 0 || dt < 0 || dt > 0.35 || previous.distanceTo(hull.position) > 2 + 60 * dt
    if (fresh) {
      if (t < then || !active) last = -1
      previous.copy(hull.position)
      lastPose.copy(hull.quaternion)
      for (const p of spray) p.born = -10
    }
    const density = active ? tuning.embers : 0
    const base = density ? 13 + Math.round(372 * density) : 0
    const total = base + (density ? Math.round(195 * density) : 0)
    const cycle = Math.floor(t / 5),
      age = t % 5
    const side = cycle % 2 ? -1 : 1
    const hitX = side * 0.48,
      hitZ = -2.13 + 0.15 * Math.sin(cycle * 7)
    const sl = u.slosh.value,
      xa = (hitX * 1.5707963) / 1.195,
      za = (hitZ * 1.5707963) / 2.805
    const level =
      0.59 -
      u.coolantRun.value.z +
      sl.x * Math.sin(xa) +
      sl.y * Math.sin(za) +
      sl.z * Math.sin(3 * xa) +
      sl.w * Math.sin(3 * za)
    u.spark.value.set(hitX, hitZ, total && age >= 1 ? age - 1 : 2)
    if (total && age >= 1 && age < 1.32 && last !== cycle) {
      sizzle()
      last = cycle
    }
    const demand = Math.max(speed, burst)
    for (let i = 0; i < total; i++) {
      const [a, b, c] = seeds[i < base ? i : 385 + i - base]
      let width = 0
      if (i < 13) {
        if (i === 0 && age < 1) {
          v.set(
            side * (2.46 - 1.98 * age),
            0.17 + (level - 0.17) * age + 7.9 * age * (1 - age),
            hitZ - 1.5 + 1.5 * age,
          )
          width = 0.11
        } else if (age >= 1 && age < 1.85) {
          const f = age - 1
          v.set(hitX + (a - 0.5) * f * 0.63, level + f * (0.6 + b), hitZ + (c - 0.5) * f * 0.61)
          width = -0.43 * Math.sin(f * 3.68)
        } else v.set(0, 0, 0)
        v.applyQuaternion(hull.quaternion).add(hull.position)
      } else if (i >= base) {
        const particle = spray[i - base],
          period = 0.81 + 0.53 * c
        const elapsed = ((a + t / period) % 1) * period
        if (dt > 0 && elapsed <= dt && demand > 0 && i - base < 195 * density * demand && !fresh) {
          const fraction = 1 - elapsed / Math.max(dt, 0.001),
            sign = i % 2 ? 1 : -1
          launchPoint.lerpVectors(previous, hull.position, fraction)
          attitude.slerpQuaternions(lastPose, hull.quaternion, fraction)
          const dir = u.thrust.value < 0 ? -1 : 1
          particle.from
            .set(sign * (0.64 + 0.5 * c), 0.09, -dir * (2.12 + 0.86 * b))
            .applyQuaternion(attitude)
            .add(launchPoint)
          const vy = 2.05 + 2.28 * c + burst * 1.82 + boost * 0.94
          particle.velocity
            .set(sign * (1.24 + 1.83 * b + burst), vy, dir * (0.46 + c))
            .applyQuaternion(attitude)
          particle.velocity.x += ((hull.position.x - previous.x) * (0.48 + 0.31 * b)) / dt
          particle.velocity.z += ((hull.position.z - previous.z) * (0.48 + 0.31 * b)) / dt
          particle.born = t - elapsed
          particle.life = Math.min(0.98 * period, 0.204 * vy)
          particle.width = (0.097 + 0.185 * c + 0.071 * boost + 0.066 * burst) * Math.min(1, 0.39 + demand)
        }
        const q = t - particle.born
        if (q >= 0 && q < particle.life) {
          v.copy(particle.from).addScaledVector(particle.velocity, (1 - Math.exp(-0.74 * q)) / 0.74)
          v.y = particle.from.y + (particle.velocity.y - 4.905 * q) * q
          width = particle.width * Math.sin((Math.PI * q) / particle.life)
        } else v.set(0, 0, 0)
      } else {
        // Repeating patches fade before they wrap. Sample the wave where
        // each coal was born so the glow detaches from a retreating crest.
        const rate = 0.24 + 0.57 * c,
          f = (a + t * rate) % 1
        const x = 86 * (b + Math.round(hull.position.x / 86 - b)),
          z = 86 * (a + Math.round(hull.position.z / 86 - a))
        const range = Math.hypot(x - hull.position.x, z - hull.position.z),
          birth = clock - f / rate
        const height = (elevation(x, z, birth, rough) + bowlAt(x, z, rough, birth)) * tuning.waves
        const crest = smooth(height, 0.38, 2.5) * rough
        v.set(
          x + 0.68 * f,
          height + 0.12 + 4 * f * (1 - f) * (0.6 + 4.3 * c * c + 2.25 * crest),
          z - 0.26 * f,
        )
        width =
          (0.035 + a * 0.105) *
          Math.sin(f * Math.PI) *
          (1 + 2.9 * crest) *
          smooth(range, 3.4, 5.4) *
          (1 - smooth(range, 34, 42))
        if (sites.some((p) => (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < 42.25)) width = 0
      }
      position.setXYZ(i, v.x, v.y, v.z)
      size.setX(i, width)
    }
    previous.copy(hull.position)
    lastPose.copy(hull.quaternion)
    then = t
    // Seed each burst in a fixed patch of sea and sample the wave at the
    // launch instant. Debris follows a ballistic arc as the crest moves on.
    let used = total
    if (total && rough > 0.025 && tuning.waves > 0) {
      const x0 = Math.floor(hull.position.x / 7),
        z0 = Math.floor(hull.position.z / 7)
      for (let j = z0 - 8; j <= z0 + 8; j++)
        for (let i = x0 - 8; i <= x0 + 8; i++) {
          const id = (((i * 157 + j * 101) % 580) + 580) % 580
          const [a, b, c] = seeds[id]
          const x = (i + a) * 7,
            z = (j + c) * 7
          const range = Math.hypot(x - hull.position.x, z - hull.position.z)
          if (range < 7 || range > 56) continue
          const age = (clock + 3 * b) % 1.94
          const height = elevation(x, z, clock - age, rough)
          const strength = smooth(height, 0.42 + rough * 0.82, 0.87 + rough * 1.64) * rough * tuning.waves
          if (strength < 0.04) continue
          const visibility = smooth(range, 7, 12) * (1 - smooth(range, 43, 56))
          for (let k = 0; k < Math.ceil(12 * tuning.embers) && used < count; k++) {
            const [p, q, r] = seeds[(id + k * 37) % 580]
            const f = (age - 0.27 * p) / (1.08 + 0.51 * q)
            if (f < 0 || f >= 1) continue
            const y = height * tuning.waves + 4 * f * (1 - f) * (0.62 + strength * (1.8 + 2 * r))
            position.setXYZ(
              used,
              x + (q - 0.5) * (1.2 + 4 * f) - f * 2.1,
              y,
              z + (p - 0.5) * (1.6 + 3 * f) - f * 4.7,
            )
            size.setX(
              used++,
              (0.21 + 0.58 * p * p) * Math.sin(f * Math.PI) * visibility * Math.sqrt(strength),
            )
          }
        }
    }
    geometry.setDrawRange(0, used)
    position.needsUpdate = size.needsUpdate = true
  }
}
