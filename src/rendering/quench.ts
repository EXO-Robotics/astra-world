import * as T from 'three'
import { cols, rows, sideTex, span, overflow, type Pose, type Parcel } from '../simulation/spill.ts'
import { u } from './surfaces.ts'
import { breakerAt } from '../simulation/meteor.ts'
import { elevation, harborFactor, smooth, impactHeight } from '../simulation/sea.ts'
import { bowlAt } from '../simulation/solar.ts'
import type { wakeField } from '../simulation/liquid.ts'
import { sites } from '../gameplay/route.ts'

const V = T.Vector3
const wet = `
 vec3 eye=normalize(cameraPosition-world);
 vec3 R=reflect(-eye,N);
 float rim=pow(1.-abs(dot(N,eye)),3.);
 float sun=pow(max(0.,dot(R,normalize(vec3(-.4,.7,.46)))),36.);
 float waterLight=smoothstep(-.34,.78,R.y);
 vec3 reflection=mix(vec3(1.3,.46,.069),vec3(.11,.66,1.08),waterLight);
 vec3 c=mix(vec3(.002,.076,.134),reflection,.085+rim*.71);
 c+=vec3(.14,.42,.57)*pow(1.-abs(R.y),10.)+vec3(4.,3.9,3.2)*sun;
`

// One batch for short connected sheets, another for ballistic beads and
// a third for vapor. Nothing is parented to the hull after ejection.
export function quenching(group: T.Group, wake: ReturnType<typeof wakeField>) {
  const sim = overflow(),
    crust = sim.crust
  const map = new T.DataTexture(crust.pixels, sideTex, sideTex, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  u.chillMap.value = map
  const splash = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 world,axis;
   void main(){
     world=(instanceMatrix*vec4(position,1.)).xyz;
     // Inverse transpose of orthogonal scaled axes.
     mat3 m=mat3(instanceMatrix);
     axis=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
     gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
      fragmentShader: `varying vec3 world,axis;
   void main(){
     vec3 N=normalize(axis);
     ${wet}
     gl_FragColor=vec4(c+vec3(.42,.91,1.18)*rim,.62+.36*rim);
   }`,
    }),
    sim.drops.length,
  )
  splash.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const fabric = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(sim.drops.length * 3), 3)
  const age = new T.BufferAttribute(new Float32Array(sim.drops.length), 1)
  const triangle = new T.BufferAttribute(new Uint16Array(sim.drops.length * 6), 1)
  fabric.setAttribute('position', xyz)
  fabric.setAttribute('age', age)
  fabric.setIndex(triangle)
  const sheet = new T.Mesh(
    fabric,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: { tex: u.tex, time: u.time },
      vertexShader: `attribute float age; varying float life; varying vec3 world,filmAxis;
   varying float lip;
   void main(){
     world=position;life=age;filmAxis=normal;
     lip=abs(float(gl_VertexID % ${cols})/${cols - 1}.-.5)*2.;
     gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
   }`,
      fragmentShader: `varying float life,lip;varying vec3 world,filmAxis;uniform sampler2D tex;uniform float time;
   void main(){
     vec2 p=world.xz+world.y*vec2(.58,1.1);
     float grain=texture2D(tex,(p*14.+time*.92)/256.).r;
     float tear=texture2D(tex,(p*5.2+grain*.54)/256.).r;
     vec3 N=normalize(filmAxis+vec3(.00001));
     N=normalize(N+vec3(grain-.5,tear-.5,.0)*.24);
     float strength=(1.-smoothstep(.105,.404,life))*(1.-.86*smoothstep(.58,1.,lip));
     float film=smoothstep(.0,.16,strength+tear-.82);
     if(film<.01)discard;
     ${wet}
     c+=vec3(.24,.73,1.)*(.14+.82*(1.-film)+.68*smoothstep(.66,.98,grain));
     gl_FragColor=vec4(c,film*(.33+.34*rim));
   }`,
    }),
  )
  const count = 128,
    steam = new T.BufferGeometry()
  const cloud = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const times = new T.BufferAttribute(new Float32Array(count), 1)
  steam.setAttribute('position', cloud)
  steam.setAttribute('life', times)
  const mist = new T.Points(
    steam,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { tex: u.tex, pixels: { value: 500 }, density: { value: 1 } },
      vertexShader: `attribute float life; uniform float pixels; varying float stamp,phase;
   void main(){
     gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
     stamp=fract(float(gl_VertexID)*.61803);
     phase=life;
     gl_PointSize=clamp(pixels*(.48+life*(1.24+.58*stamp))/max(.1,gl_Position.w),1.,185.);
   }`,
      fragmentShader: `uniform sampler2D tex;uniform float density;varying float stamp,phase;
   void main(){
     vec2 p=gl_PointCoord-.5;
     vec2 uv=(p*5.+stamp*164.+vec2(0.,phase*2.))/256.;
     float cloud=texture2D(tex,uv).r*.68+.32*texture2D(tex,uv*3.28).r;
     float mist=1.-smoothstep(.02,.5,length(p)+(.5-cloud)*.27);
     vec3 smoke=mix(vec3(.58,.76,.94),vec3(1.6,.79,.26),smoothstep(.0,.52,p.y+.25-phase));
     float flash=exp(-phase*13.);
     float a=mist*mist*(.58+.7*cloud)*(1.-smoothstep(.08,1.,phase));
     gl_FragColor=vec4(smoke+vec3(.48,.92,1.31)*flash,a*(.4+.4*flash)*density);
   }`,
    }),
  )
  const puffs = Array.from({ length: count }, () => ({ t: 2, x: 0, z: 0, y: 0 }))
  const dot = new T.Object3D(),
    up = new V(0, 1, 0),
    v = new V()
  let cursor = 0,
    hits = 0,
    cool = 0,
    lastSide = 0
  for (const o of [splash, sheet, mist]) {
    o.frustumCulled = false
    o.visible = false
    group.add(o)
  }
  mist.renderOrder = 4
  sheet.renderOrder = 2
  splash.renderOrder = 3
  // Match the open sea, seven-point contact apron and actual wake. The
  // terminal wave takes over after the player boards for the last ride.
  function height(x: number, z: number) {
    const { x: t, y: rough, z: base, w: boost } = u.sea.value
    const b = u.boat.value,
      dx = x - b.x,
      dz = z - b.y
    const right = dx * b.z + dz * b.w,
      aft = dz * b.z - dx * b.w
    const edge = Math.hypot(right / 1.28, aft / 3)
    const pose = u.contactPose.value
    let h = elevation(x, z, t, rough) + bowlAt(x, z, rough, t) + impactHeight(x, z, u.sharkImpact.value)
    for (let i = 0; i < 4; i++) {
      const age = u.rings.value.getComponent(i)
      if (age <= 0 || age >= 8) continue
      const gap = Math.hypot(x - sites[i].x, z - sites[i].z)
      const q = (gap - 6 - age * 13) / (1.5 + 0.3 * age)
      h += 1.36 * Math.exp(-q * q) * (1 - smooth(age, 3, 8)) * smooth(gap, 7, 19)
    }
    const strike = u.meteor.value
    if (strike.w >= 0 && strike.w < 6)
      h += breakerAt(x - strike.x, z - strike.y, strike.w, harborFactor(x, z))
    const seat = base + T.MathUtils.clamp(right * pose.x - aft * pose.y, -0.28, 0.28)
    const top = seat + (h * u.waves.value - seat) * smooth(edge, 1.04, 2.8)
    h = T.MathUtils.lerp(
      T.MathUtils.clamp(top, base - 1.2, base + 1.02),
      top,
      smooth(Math.hypot(dx, dz), 3.8, 12),
    )
    const { cell, cells } = wake
    const i = Math.round((x - wake.x) / cell) + cells / 2,
      j = Math.round((z - wake.z) / cell) + cells / 2
    if (wake.active && i >= 0 && j >= 0 && i < cells && j < cells)
      h += wake.height[i + j * cells] * smooth(edge, 1.04, 1.64)
    return (
      h +
      (0.34 + 0.14 * boost + 0.15 * pose.z) *
        Math.abs(u.thrust.value) *
        Math.exp(-3.8 * Math.abs(edge - 1.29))
    )
  }
  function quench(d: Parcel) {
    if (++hits % 5 === 0) {
      wake.impulse(d.x, d.z, Math.min(0.19, d.size * Math.abs(d.vy) * 0.14), 1.6)
      const p = puffs[cursor++ % count]
      p.t = 0
      p.x = d.x
      p.y = d.y
      p.z = d.z
    }
    lastSide += d.bank
  }
  function reset() {
    sim.reset()
    cool = cursor = hits = 0
    puffs.forEach((q) => (q.t = 2))
    splash.visible = sheet.visible = mist.visible = false
    u.coolantRun.value.set(0, 0, 0, 0)
    u.chillFrame.value.w = 0
  }
  function update(p: Pose, dt: number, pixels: number, steamRate: number, hiss: (pan: number) => void) {
    const before = hits
    lastSide = 0
    sim.advance(p, dt, height, quench)
    cool -= dt
    if (hits > before && cool <= 0) {
      cool = 0.88
      hiss(Math.tanh(lastSide * 0.5) * 0.68)
    }
    u.chillFrame.value.set(crust.x, crust.z, 1 / span, crust.active ? 1 : 0)
    if (crust.changed() && crust.active) map.needsUpdate = true
    const [port, starboard] = sim.jets
    u.coolantRun.value.set(
      port.lift,
      starboard.lift,
      sim.loss,
      port.lift > starboard.lift ? port.angle : starboard.angle,
    )
    let n = 0,
      indices = 0
    if (sim.active)
      for (let i = 0; i < sim.drops.length; i++) {
        const d = sim.drops[i]
        if (d.age < 0) continue
        xyz.setXYZ(i, d.x, d.y, d.z)
        age.setX(i, d.age)
        if (d.age < 0.425 && i % cols < cols - 1) {
          const offset = i % (cols * rows) < cols ? cols * (rows - 1) : -cols
          const j = i + offset
          const back = sim.drops[j]
          if (
            back.id === d.id &&
            back.age > d.age &&
            back.age < d.age + 0.03 &&
            sim.drops[i + 1].age >= 0 &&
            sim.drops[j + 1].age >= 0
          ) {
            triangle.array[indices] = i
            triangle.array[indices + 1] = i + 1
            triangle.array[indices + 2] = j
            triangle.array[indices + 3] = j
            triangle.array[indices + 4] = i + 1
            triangle.array[indices + 5] = j + 1
            indices += 6
          }
        }
        const scale = d.size * (0.62 + 0.42 * smooth(d.age, 0.14, 0.55))
        dot.position.set(d.x, d.y, d.z)
        v.set(d.vx, d.vy, d.vz)
        dot.scale.set(scale, scale * (1.25 + 0.106 * Math.min(v.length(), 11)), scale)
        dot.quaternion.setFromUnitVectors(up, v.normalize())
        dot.updateMatrix()
        splash.setMatrixAt(n++, dot.matrix)
      }
    splash.count = n
    splash.visible = n > 0
    sheet.visible = indices > 0
    if (n) splash.instanceMatrix.needsUpdate = true
    if (indices) {
      // The tank sheds a curved film. Average its shared normals before
      // shading so neighboring facets catch one continuous reflection.
      // Three computes normals over the full backing index buffer.
      triangle.array.fill(0, indices)
      fabric.setDrawRange(0, indices)
      fabric.computeVertexNormals()
      triangle.needsUpdate = age.needsUpdate = xyz.needsUpdate = true
    }
    n = 0
    for (let i = 0; i < count; i++) {
      const q = puffs[i]
      if (q.t >= 1) continue
      const t = q.t,
        spin = i * 2.4 + t * 5
      const plane = t < 0.32 ? height(q.x, q.z) : q.y
      q.y += (plane - q.y) * Math.min(1, dt * 9)
      cloud.setXYZ(
        n,
        q.x + t * (0.5 + 0.58 * Math.sin(spin)),
        q.y + t * (2.74 + Math.sin(i)),
        q.z + t * 0.65 * Math.cos(spin),
      )
      times.setX(n++, t)
      q.t += dt / (0.86 + 0.18 * Math.sin(i))
    }
    mist.visible = !!n && steamRate > 0
    if (n) {
      mist.material.uniforms.pixels.value = pixels
      mist.material.uniforms.density.value = steamRate
      steam.setDrawRange(0, n)
      cloud.needsUpdate = times.needsUpdate = true
    }
  }
  return {
    update,
    reset,
    useField(field: typeof wake) {
      wake = field
    },
  }
}
