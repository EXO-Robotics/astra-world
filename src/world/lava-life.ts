import { bowlAt, currentAt, nearestGyre } from '../simulation/solar.ts'
import * as T from 'three'
import { sharkGeometry } from '../entities/ocean-life.ts'
import { sites, shoals } from '../gameplay/route.ts'
import { elevation, smooth } from '../simulation/sea.ts'
import { tuning, seaLevel, launching, type State } from '../core/simulation.ts'
import { u } from '../rendering/surfaces.ts'

// The committed stroke includes the submerged run-up and recovery. The
// moving waterline determines when the animal actually leaves the lava.
export const period = 15,
  flight = 2.2,
  takeoff = 1.7
const gravity = 9.81,
  speedX = 6.5,
  rise = 3.14,
  bow = -2.98
const angle = 0.71,
  span = (speedX * flight) / 2
const phaseAt = (t: number) => (((t - takeoff) % period) + period) % period
export function patrol(t: number) {
  const phase = phaseAt(t)
  if (phase < flight) {
    const dt = phase - flight / 2
    return {
      x: dt * speedX,
      z: bow,
      lift: rise - 0.5 * gravity * dt * dt,
      pitch: Math.atan2(-gravity * dt, speedX),
      air: true,
    }
  }
  const a = angle + ((phase - flight) / (period - flight)) * (Math.PI * 2 - angle * 2)
  const x = 12 * Math.sin(a),
    z = -10.5 * Math.cos(a)
  const side = phase < (period + flight) * 0.5 ? 1 : -1
  const dt = Math.min(phase - flight, period - phase),
    blend = 1 - smooth(dt, 0, 1.55)
  // Match the launch speed and pitch on both sides. Turn underwater
  // before resurfacing instead of flattening out at the instant of entry.
  const end = flight / 2,
    drop = 0.5 * gravity * end * end - rise
  const lift = -(drop + gravity * end * dt) * (1 - smooth(dt, 0, 1.08))
  return {
    x: x + blend * (side * (span + speedX * dt) - x),
    z: z + blend * (bow - z),
    lift,
    pitch: -side * Math.atan2(gravity * end, speedX) * blend,
    air: false,
  }
}

function surface(x: number, z: number, level: number, clock: number) {
  return tuning.waves * (elevation(x, z, clock, level) + bowlAt(x, z, level, clock))
}

function clearanceAt(x: number, z: number) {
  let gap = Infinity
  for (const site of sites) gap = Math.min(gap, Math.hypot(x - site.x, z - site.z) - 9.8)
  for (const rock of shoals) gap = Math.min(gap, Math.hypot(x - rock.x, z - rock.z) - rock.r - 1.6)
  return gap
}

function spawn(s: State, i: number) {
  const start = patrol(0)
  const x = s.x + [start.x, 4, -7.5][i],
    z = s.z + [start.z, -8.4, -13.3][i]
  const vx = [0, -6, 7][i],
    vz = [0, -2, -3][i]
  return {
    x,
    z,
    vx,
    vz,
    heading: i ? Math.atan2(vz, vx) : -1.9,
    bank: 0,
    trapped: 0,
    turn: 0,
    beat: i * 5.13,
    effort: 1,
    heave: surface(x, z, seaLevel(s), s.seaTime),
    vy: 0,
    pitch: 0,
    depth: 0,
    base: 0,
    clear: true,
    contacts: 0,
    gap: 0,
    targetX: s.x,
    targetZ: s.z,
    next: [0.9, 1.7, 2.6][i],
  }
}
type Swimmer = ReturnType<typeof spawn>

// Swimmers sight the skiff at different intervals. Between sightings
// they follow their own course, even if the skiff spins or accelerates.
function swim(p: Swimmer, i: number, s: State, t: number, dt: number) {
  if (t >= p.next) {
    p.targetX = s.x
    p.targetZ = s.z
    p.next = t + 1.1 + i * 0.43 + 0.42 * Math.sin(0.8 * t + i)
  }
  const level = seaLevel(s),
    clock = s.seaTime - (s.atSea - t) * (1 + 0.64 * level)
  const flow = currentAt(p.x, p.z, level, tuning.current, clock)
  const strength = Math.hypot(flow.x, flow.z)
  const pull = smooth(strength, 1, 7)
  const gyre = nearestGyre(p.x, p.z)
  let dx = 0,
    dz = 0,
    flying = false,
    escape = 0
  if (i === 0) {
    const before = patrol(t - dt),
      a = patrol(t)
    flying = a.air
    dx = a.x - before.x
    dz = a.z - before.z
    // Swim back onto the route after being swept away. Carry the
    // displacement into the jump, with no steering or drag in the air.
    const x = p.targetX + before.x - p.x,
      z = p.targetZ + before.z - p.z
    const gain = Math.min(1.8, 14 / Math.max(0.1, Math.hypot(x, z))) * smooth(period - phaseAt(t), 0, 0.65)
    const response = 1 - Math.exp(-dt * 6)
    p.vx += (gain * x - p.vx) * response
    p.vz += (gain * z - p.vz) * response
    if (!a.air && phaseAt(t) > period - 1.15) {
      p.contacts = 0
      p.base = level * 1.5
    }
    if (a.air) p.vx = p.vz = 0
    if (a.air && !before.air) {
      // Stay submerged if a pier or rock obstructs the crossing.
      p.clear = true
      for (let j = 0; j <= 8; j++) if (clearanceAt(p.x + (span * j) / 4, p.z) < 2) p.clear = false
    }
    // Release the blocked patrol at depth, before the recovery stroke.
    if (!a.air && phaseAt(t) > flight + 0.28) p.clear = true
  } else {
    // Counter-rotating patrols. Steer along the tangent when close and
    // cut across open water to catch up after the skiff pulls away.
    const x = p.targetX - p.x,
      z = p.targetZ - p.z,
      d = Math.max(0.01, Math.hypot(x, z))
    const radius = i === 1 ? 10 + 2.8 * Math.sin(t * 0.8) : 16 + 4 * Math.cos(t * 0.49)
    const inward = Math.atan((d - radius) * 0.36)
    const angle = Math.atan2(z, x) + (i === 1 ? 1 : -1) * (Math.PI / 2 - inward)
    const speed = 6.7 + 1.6 * Math.sin(t * 1.22 + i) + 10 * smooth(d - radius, 4, 28)
    // Break out radially after a few turns, then resume the patrol.
    p.trapped = Math.max(0, p.trapped + dt * (flow.inside ? 1 : -4))
    escape = smooth(p.trapped, 2.7 + i, 3.5 + i)
    const outward = Math.atan2(p.z - gyre.z, p.x - gyre.x)
    const response = 1 - Math.exp(-dt * (i === 1 ? 3.4 : 2.3))
    p.vx += (T.MathUtils.lerp(speed * Math.cos(angle), 16 * Math.cos(outward), escape) - p.vx) * response
    p.vz += (T.MathUtils.lerp(speed * Math.sin(angle), 16 * Math.sin(outward), escape) - p.vz) * response
  }
  // A strong vortex sweeps the animal broadside. Bank with the spiral.
  const drag = flying ? 0 : smooth(strength, 1, 2)
  const caught = pull * (1 - smooth(Math.sin(t * 1.3 + i), 0.4, 0.95)) * (1 - escape)
  dx += dt * ((1 - 0.7 * caught) * p.vx + drag * flow.x)
  dz += dt * ((1 - 0.7 * caught) * p.vz + drag * flow.z)
  p.x += dx
  p.z += dz
  // Limit how quickly the head can turn when the current reverses
  // the direction of travel. The displaced wake turns with the body.
  const delta = Math.atan2(dz, dx) - p.heading
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
  const yaw = T.MathUtils.clamp(turn, -5 * dt, 5 * dt)
  p.heading += yaw
  const response = 1 - Math.exp(-dt * 5)
  p.turn += (yaw / dt - p.turn) * response
  const bank = flying ? 0 : gyre.spin * pull
  p.bank += (bank - p.bank) * response

  // The stroke follows speed relative to the fluid. A drifting shark can
  // cover ground without beating faster. Momentum carries the tail in air.
  const effort = Math.hypot(dx / dt - drag * flow.x, dz / dt - drag * flow.z)
  p.effort += (T.MathUtils.clamp(effort / 7, 0.35, 1.8) - p.effort) * response
  p.beat += dt * (1.25 + 4.1 * p.effort) * (flying ? 0.5 : 1)
  const forward = Math.cos(p.heading),
    side = Math.sin(p.heading)
  const arm = i === 2 ? 1.85 : 1.25
  const ahead = surface(p.x + arm * forward, p.z + arm * side, level, clock)
  const behind = surface(p.x - arm * forward, p.z - arm * side, level, clock)
  const slope = Math.atan2(ahead - behind, 2 * arm)
  // Damped heave filters short ripples. The snout leads into a dive
  // when the animal is on course to pass under an obstacle or the hull.
  const x = p.x + (dx / dt) * 0.24,
    z = p.z + (dz / dt) * 0.24
  const gap = Math.min(clearanceAt(x, z), clearanceAt(p.x, p.z))
  const hull = Math.min(Math.hypot(x - s.x, z - s.z), Math.hypot(p.x - s.x, p.z - s.z))
  const dive = 1 - smooth(gap, 0, 4) * smooth(hull, 3.5, 7)
  const down = dive - p.depth
  p.depth += down * response
  const sea = surface(p.x, p.z, level, clock)
  const target = 0.5 * sea + 0.25 * (ahead + behind)
  p.vy += T.MathUtils.clamp(100 * (target - p.heave) - 17 * p.vy, -gravity, 25) * dt
  p.heave += p.vy * dt
  p.pitch += (0.65 * slope - 0.8 * down - p.pitch) * response
}
export function lavaLife(scene: T.Scene) {
  const geo = sharkGeometry()
  const sharks = [4.65, 5.15, 7.4].map((size, i) => {
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { noiseMap: u.tex, stroke: { value: new T.Vector3() }, leap: { value: 0 } },
      vertexShader: `uniform vec3 stroke;
      uniform float leap;
      varying vec3 P,N,V;
      // Travel down the spine in arc length. Rotate the fins and normals
      // with each cross section so the caudal fin keeps its shape in a turn.
      vec3 spineAxis(float x){
        float tail=clamp((.23-x)*1.53,0.,1.);
        float beat=sin(stroke.x+x*7.8)*tail*tail*stroke.y;
        float yaw=beat+stroke.z*(x-.15);
        float pitch=-leap*1.24*(x-.065);
        return vec3(cos(yaw)*cos(pitch),sin(pitch),sin(yaw)*cos(pitch));
      }
      void main(){
        P=position;
        float dx=(P.x-.065)*.25;
        vec3 spine=vec3(.065,0.,0.);
        for(int k=0;k<4;k++)spine+=dx*spineAxis(.065+(float(k)+.5)*dx);
        vec3 along=spineAxis(P.x);
        vec3 side=normalize(cross(along,vec3(0.,1.,0.)));
        mat3 frame=mat3(along,cross(side,along),side);
        vec3 v=spine+frame*vec3(0.,P.y,P.z);
        vec4 w=modelMatrix*vec4(v,1.);
        N=normalize(mat3(modelMatrix)*frame*normal);
        V=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
      fragmentShader: `uniform sampler2D noiseMap;
      varying vec3 P,N,V;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 view=normalize(V);
        vec2 uv=vec2(P.x+.34*P.y,P.y+.49*abs(P.z));
        float rough=texture2D(noiseMap,uv*1.26).r;
        vec2 tile=uv*vec2(27.,43.);
        tile.x+=.5*mod(floor(tile.y),2.);
        vec2 cell=fract(tile)-.5;
        float border=length(cell*vec2(.84,1.))+.035*(rough-.5);
        float plates=1.-smoothstep(.36,.51,border);
        vec3 nn=normalize(n+vec3(cell.x,cell.y,0.)*.26*plates);
        float fres=pow(1.-abs(dot(view,nn)),2.);
        float lower=clamp(.225-.86*nn.y,0.,1.);
        vec3 stone=mix(vec3(.008,.009,.018),vec3(.061,.074,.099),plates*rough);
        vec3 c=stone*(.6+1.4*max(nn.y,0.))+.34*fres*vec3(.55,.7,1.);
        c+=vec3(.32,.061,.009)*lower*(.24+plates*.83);
        c+=vec3(.96,.79,.54)*pow(max(0.,dot(reflect(-view,nn),normalize(vec3(-.7,.72,-.23)))),27.)*.72;
        float magma=pow(max(0.,1.-abs(border-.46)*16.),3.)*smoothstep(.49,.96,rough)*.68;
        float gills=0.;
        for(int k=0;k<5;k++){
          float slit=P.x-.175-.018*float(k)+3.7*P.y*P.y+P.y*.22;
          gills+=exp(-slit*slit*37000.)*(1.-smoothstep(.027,.061,abs(P.y-.009)));
        }
        float mouth=abs(P.y+.037-.038*smoothstep(.32,.442,P.x));
        float lip=(1.-smoothstep(.003,.01,mouth))*smoothstep(.273,.335,P.x);
        float eye=length((P.xy-vec2(.337,.021))*vec2(.91,1.));
        c*=1.-.91*max(lip,1.-smoothstep(.014,.021,eye));
        float iris=(1.-smoothstep(.008,.012,eye))*smoothstep(.002,.005,eye);
        float fire=magma+gills*2.1+iris*3.8+.28*lip+.67*fres*smoothstep(.091,.18,P.y);
        c+=vec3(2.6,.36,.008)*fire+vec3(1.1,.59,.028)*fire*fire;
        gl_FragColor=vec4(c,1.);
      }`,
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.name = 'Cinder shark ' + (i + 1)
    mesh.scale.setScalar(size)
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
  // Each hot drop starts at the actual crossing, retaining a fraction of
  // the swimmer's velocity. Delayed jets break up the initial crown. Keep
  // the particle buffer static and integrate gravity and drag in the shader.
  const burst = new T.BufferGeometry()
  const seeds = new T.BufferAttribute(new Float32Array(180 * 3), 3)
  for (let j = 0; j < seeds.count; j++) seeds.setXYZ(j, j * 2.39996, (j * 0.217) % 1, (j * 0.1363) % 1)
  burst.setAttribute('position', seeds)
  const spray = {
    size: { value: 0 },
    age: { value: 0 },
    entry: { value: 0 },
    origin: { value: new T.Vector3() },
    velocity: { value: new T.Vector3() },
    gravity: { value: gravity },
  }
  const flare = new T.Points(
    burst,
    new T.ShaderMaterial({
      uniforms: spray,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float size,age,entry,gravity;
   uniform vec3 origin,velocity;
   varying float heat;
   void main(){
     float a=position.x,b=position.y,c=position.z;
     float delay=.19*c*c;
     float t=max(0.,age-delay);
     vec2 dir=vec2(cos(a),sin(a));
     float spread=(1.25+3.6*b)*(.78+.38*entry);
     vec2 entrained=velocity.xz*(.22+.46*c-.27*entry);
     float up=velocity.y*(.38+.59*c+.23*entry);
     float drag=.28+.74*b;
     float travel=(1.-exp(-drag*t))/drag;
     vec3 p=origin;
     p.xz+=dir*(.23+.38*b)+entrained*delay+(dir*spread+entrained)*travel;
     p.y+=up*travel+gravity*(travel-t)/drag;
     vec4 v=viewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*v;
     gl_PointSize=clamp(size*(.044+.126*b)/max(.1,-v.z),1.,43.);
     heat=smoothstep(0.,.055,t)*(1.-smoothstep(.52,1.65,t))
       *smoothstep(-.45,.11,p.y-origin.y)*smoothstep(.3,1.4,-v.z);
   }`,
      fragmentShader: `varying float heat;
   void main(){
     float f=max(0.,1.-length((gl_PointCoord-.5)*vec2(2.,2.)));
     gl_FragColor=vec4(3.,.28+f*.65,.018,heat*f*f);
   }`,
    }),
  )
  flare.frustumCulled = false
  scene.add(flare)
  const impact = u.sharkImpact.value
  let previous = -1,
    contactTime = -Infinity
  let swimmers: Swimmer[] = []
  return (s: State, dt: number, pixels: number, splash: (pan: number, impact: boolean) => void) => {
    const t = s.atSea,
      level = seaLevel(s)
    const awake = !launching(s) && s.ending < 0
    if (t < previous || !awake) {
      previous = -1
      contactTime = -Infinity
      swimmers = []
    }
    if (awake && !swimmers.length) swimmers = sharks.map((_, i) => spawn(s, i))
    const a = patrol(t)
    const since = previous < 0 ? Math.max(0, t - dt) : previous
    const steps = Math.ceil((t - since) * 60 - 1e-8)
    const phase = phaseAt(t)
    const recovery = Math.max(0, Math.min(phase - flight, period - phase))
    const committed = 1 - smooth(recovery, 0, 1.08)
    sharks.forEach((fish, i) => {
      const wake = u.predators.value[i]
      fish.visible = awake
      wake.z = 0
      if (!awake) return
      const p = swimmers[i]
      for (let n = 1; n <= steps; n++) swim(p, i, s, since + ((t - since) * n) / steps, (t - since) / steps)
      const { x, z, heading } = p
      const arc = i === 0 && p.clear ? Math.max(0, a.lift / rise) : 0
      const stroke = i === 0 ? committed : 0
      const sea = surface(x, z, level, s.seaTime)
      const depth = i === 0 ? 0.24 : i === 1 ? 0.13 + 0.26 * Math.sin(t * 1.6) : 0.35 + 0.4 * Math.sin(2 * t)
      const submerged = p.heave - depth - 6 * p.depth
      const y = p.clear ? T.MathUtils.lerp(submerged, p.base, stroke) + (i === 0 ? a.lift : 0) : sea - 6
      const bank = 0.15 * Math.sin(2.7 * t + i) - 0.34 * arc - 0.82 * p.bank - 0.12 * p.turn
      const pitch = T.MathUtils.lerp(p.pitch + 0.045 * Math.sin(t * 3.3 + i), a.pitch, stroke)
      fish.rotation.set(bank, -heading, pitch, 'YZX')
      fish.material.uniforms.leap.value = arc
      fish.material.uniforms.stroke.value.set(
        p.beat,
        (0.5 + 0.25 * p.effort) * (1 - 0.68 * arc),
        T.MathUtils.clamp(p.turn * 0.57, -1.25, 1.25),
      )
      fish.visible = clearanceAt(x, z) > 0 && p.clear
      // A partially submerged flank displaces more fluid than an exposed
      // fin. Separate the travelling wake from the expanding pressure front.
      const gap = y - sea
      const wetted = (1 - smooth(gap, 0.12, 1.15)) * smooth(gap, -1.8, -0.3)
      wake.set(x, z, fish.visible ? wetted * (0.4 + 0.6 * p.effort + Math.abs(p.bank)) : 0, heading)
      if (i === 0 && previous >= 0 && t > previous && fish.visible) {
        const entry = p.contacts === 1
        const crosses = entry ? p.gap > 0 && gap <= 0 : p.gap < 0 && gap >= 0
        if (crosses && a.air && p.contacts < 2) {
          const f = p.gap / (p.gap - gap)
          const elapsed = t - previous
          const v = spray.velocity.value
          v.set(x, y, z).sub(fish.position).divideScalar(elapsed)
          const point = spray.origin.value.copy(fish.position).addScaledVector(v, elapsed * f)
          contactTime = previous + elapsed * f
          const flow = currentAt(point.x, point.z, level, tuning.current, s.seaTime)
          v.x += 0.5 * flow.x
          v.z += 0.5 * flow.z
          v.y = T.MathUtils.clamp(Math.abs(gap - p.gap) / elapsed, 4, 10)
          spray.entry.value = Number(entry)
          impact.set(point.x, point.z, 0, (entry ? 0.49 : 0.28) * (v.y / 10) ** 2)
          p.contacts++
          const side = (point.x - s.x) * Math.cos(s.yaw) + (point.z - s.z) * Math.sin(s.yaw)
          if (Math.hypot(point.x - s.x, point.z - s.z) < 38)
            splash(T.MathUtils.clamp(side / 9, -0.9, 0.9), entry)
        }
      }
      p.gap = gap
      fish.position.set(x, y, z)
    })
    previous = awake ? t : -1
    const age = t - contactTime
    if (age < 2) impact.z = age
    else impact.set(0, 0, 0, 0)
    flare.visible = awake && age < 1.85
    if (flare.visible) {
      spray.size.value = pixels
      spray.age.value = age
    }
  }
}
