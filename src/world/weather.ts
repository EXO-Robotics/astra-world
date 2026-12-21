import {
  breakup,
  phaseAtHeight,
  conversion,
  foamFront,
  descentRate,
  halfAcceleration,
  plumePulse,
  dragTime,
  beadRadius,
} from '../simulation/boiling.ts'
import { evaporation, entrain, coreVisibility, shed, advectMist } from '../simulation/evaporation.ts'
import { cyclone } from './cyclone.ts'
import { tideOffset } from '../rendering/uniforms.ts'
import * as T from 'three'
import { drop, u } from '../rendering/surfaces.ts'
import { tuning } from '../core/config.ts'
const V = T.Vector3
export { glowSprite } from '../rendering/glow.ts'
import { funnels, createFalls } from './falls.ts'
export function weather(scene: T.Group) {
  const { smoothstep: ease } = T.MathUtils
  const home = new V(122, 302, -245)
  const center = new V(),
    parcel = new V(),
    velocity = new V()
  let previousTime = Number.NEGATIVE_INFINITY
  let supply = 1
  const falls = createFalls(home, () => supply)
  const shape = new T.SphereGeometry(1, 80, 48)
  const drops = funnels.map((_, i) => {
    const material = new T.ShaderMaterial({
      uniforms: {
        ...u,
        birth: { value: 1 },
        seed: { value: i * 7.93 },
        breakup: { value: 0 },
        sourceNormal: { value: falls[i].normal.clone().normalize() },
        anchor: { value: new V() },
        age: { value: 0 },
      },
      ...drop,
      transparent: true,
      depthWrite: false,
    })
    const m = new T.Mesh(shape, material)
    m.renderOrder = 1
    m.frustumCulled = false
    scene.add(m)
    return m
  })
  const sprayCount = 384,
    satellites = 48
  const beadGeometry = new T.SphereGeometry(1, 16, 10)
  const beadData = new T.InstancedBufferAttribute(new Float32Array(sprayCount * 2), 2).setUsage(
    T.DynamicDrawUsage,
  )
  beadGeometry.setAttribute('droplet', beadData)
  const spray = new T.InstancedMesh(
    beadGeometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: u.time, clarity: { value: 1 } },
      vertexShader: `varying vec3 N;varying float boils,visibility;
       uniform float time;
       attribute vec2 droplet;
       void main(){
         visibility=droplet.y;
         mat3 axes=mat3(instanceMatrix);
         vec3 squared=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
         N=normalize(mat3(modelViewMatrix)*axes*(normal/max(squared,vec3(.000001))));
         vec3 q=position;
         float a=time*(2.55+.48*sin(droplet.x))+droplet.x;
         boils=1.-smoothstep(6.,58.,instanceMatrix[3].y);
         q*=1.+(.046+.09*boils)*sin(4.2*q.y+a)*cos(a*.6+3.*q.x);
         q.y*=1.-.3*boils;
         q.xz*=1.-.23*q.y+.09*sin(5.*q.y-a);
         q.x+=.23*q.y*q.y*sin(a);
         gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(q,1.);
       }`,
      fragmentShader: `varying vec3 N;varying float boils,visibility;uniform float clarity;
       void main(){
         vec3 n=normalize(N);
         float rim=pow(1.-abs(n.z),1.25);
         float spec=pow(max(0.,dot(n,normalize(vec3(-.5,.6,.72)))),16.);
         vec3 c=mix(vec3(.025,.26,.45),vec3(.09,.73,.92),.5+.5*n.y);
         c+=vec3(.86,.43,.12)*pow(max(0.,-n.y),2.);
         c+=boils*vec3(.38,.31,.27);
         gl_FragColor=vec4(c+vec3(.87,1.16,1.28)*(rim+1.6*spec),clarity*visibility*(.32+.61*rim+.13*boils));
       }`,
    }),
    sprayCount,
  )
  const bead = new T.Object3D(),
    last = new V(),
    down = new V(0, -1, 0)
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage)
  spray.renderOrder = 2
  spray.frustumCulled = false
  scene.add(spray)
  const strands = 5,
    segments = 30
  const lines = new T.BufferGeometry()
  const thread = new T.BufferAttribute(new Float32Array(falls.length * strands * segments * 6), 3)
  lines.setAttribute('position', thread)
  const lineMat = new T.LineBasicMaterial({
    color: 0xa2e8ff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  })
  const streams = new T.LineSegments(lines, lineMat)
  streams.frustumCulled = false
  scene.add(streams)
  // Steam vents belong to the sea. Leave open lanes through the center
  // and off the four docking piers instead of dragging a wall with the eye.
  const vents = [
    [-43, 36],
    [52, 35],
    [-92, -8],
    [97, -14],
    [-124, -78],
    [115, -80],
    [57, -116],
    [-34, -142],
  ]
  const count = 1848,
    xyz = new Float32Array(count * 3),
    params = new Float32Array(count * 3)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3))
  geo.setAttribute('params', new T.BufferAttribute(params, 3))
  geo.setAttribute(
    'swirlSeed',
    new T.BufferAttribute(
      Float32Array.from({ length: count }, (_, i) => i),
      1,
    ),
  )
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { bounce: u.bounce, tex: u.tex, pixels: { value: 720 }, density: { value: 1 } },
    vertexShader: `attribute vec3 params;attribute float swirlSeed;varying vec3 v; varying vec2 seed; varying float height; uniform float pixels;
 void main(){height=position.y;v=params;seed=vec2(swirlSeed*13.,params.z*6.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 gl_PointSize=v.y>0.?min(270.,params.x*pixels/max(.1,gl_Position.w)):1.;}`,
    fragmentShader: `varying vec3 v;varying vec2 seed; varying float height; uniform float density,bounce;
 uniform sampler2D tex;
 float noise(vec2 a){return texture2D(tex,a/256.).r;}
 void main(){
 vec2 q=gl_PointCoord-.5;
 float r=length(q)*2.;
 if(r>1.)discard;
 vec2 uv=q*9.+seed;
 float cloud=.5*noise(uv)+.28*noise(uv*2.2)+.15*noise(uv*5.)+.07*noise(uv*12.);
 float a=smoothstep(.18,.74,cloud+.35-r*.76);
 float heat=exp(-.042*max(0.,height))*bounce;
 float light=smoothstep(.17,.84,cloud-.45*q.y-.31*q.x);
 vec3 c=mix(vec3(.052,.082,.128),vec3(.75,.91,1.05),light*light);
 c*=.71+min(1.,v.z)*.65;
 if(v.z>1.){
   float rim=smoothstep(.4,.95,light+.22*cloud);
   c=mix(vec3(.16,.24,.34),vec3(1.18,1.38,1.5),.14+.86*rim);
   c+=vec3(.84,.72,.53)*max(0.,1.67-v.z)*cloud;
   heat*=.62;
 }
 c+=heat*vec3(2.6,.66,.09)*(.3+cloud*cloud+light*.6);
 // Integrate the optical thickness of each puff. The cold light
 // predominates at altitude, leaving the hot undersides distinct.
 float depth=a*v.y*density;
 c+=vec3(.026,.141,.235)*smoothstep(12.,126.,height)*(.39+light);
 gl_FragColor=vec4(c,1.-exp(-1.14*depth));}`,
  })
  const steam = new T.Points(geo, mat)
  steam.frustumCulled = false
  scene.add(steam)
  // Draw the water-facing condensate after the transparent liquid. The
  // older vapor stays behind the drop so it never conceals the whole body.
  steam.name = 'Wake and solar vents'
  const skinCount = 432,
    knots = 360,
    mistCapacity = skinCount + knots + sprayCount - satellites
  const skinGeo = new T.BufferGeometry()
  const skinPos = new T.BufferAttribute(new Float32Array(mistCapacity * 3), 3)
  const skinParams = new T.BufferAttribute(new Float32Array(mistCapacity * 3), 3)
  skinGeo.setAttribute('position', skinPos)
  skinGeo.setAttribute('params', skinParams)
  // Draw ranges compact as drops vanish. Keep texture coordinates attached
  // to each physical puff, independent of its changing slot in the buffer.
  const skinSeed = new T.BufferAttribute(new Float32Array(skinPos.count), 1)
  skinGeo.setAttribute('swirlSeed', skinSeed)
  for (const attr of [skinSeed, skinPos, skinParams]) attr.setUsage(T.DynamicDrawUsage)
  const boilingMist = new T.Points(skinGeo, mat)
  boilingMist.name = 'Evaporating water'
  boilingMist.renderOrder = 3
  boilingMist.frustumCulled = false
  scene.add(boilingMist)
  const vortex = cyclone(scene, funnels)
  let randomState = 42673
  const random = () => (randomState = (randomState * 48271) % 2147483647) / 2147483647
  const seeds = Array.from({ length: count }, () => [random(), random(), random()])
  // Use the very same trajectories for rendering water and emitting steam.
  function satellite(j: number, t: number, out: T.Vector3) {
    const { spine, root } = falls[j % 6]
    const [a, b, c] = seeds[j]
    const q = (((t / (6 + 5 * c) + a) % 1) + 1) % 1
    const h = 1 - q * (0.32 + 0.68 * q)
    spine(h, t, out, 0.48)
    const side = Math.sin(h * Math.PI) * (35 + b * 32) * (1 + 0.1 * Math.sin(10 * q + j))
    const angle = j * 2.4 + (j % 2 ? 1 : -1) * (0.26 * t + 0.34 * q + 0.96 * q * q)
    out.x += side * Math.sin(angle)
    out.z += side * Math.cos(angle)
    return ((1.1 + 9 * b * b) * supply * ease(q, 0, 0.19) * ease(h * root.y, 5, 41) * tuning.drop) / 90
  }
  const trails = evaporation(scene, falls, satellite, satellites)
  // A short-lived puff at each local rain impact.
  const rain = new Float32Array(650 * 6)
  const rg = new T.BufferGeometry()
  rg.setAttribute('position', new T.BufferAttribute(rain, 3))
  const shower = new T.LineSegments(
    rg,
    new T.LineBasicMaterial({ color: 0xa5eaff, transparent: true, opacity: 0.25, depthWrite: false }),
  )
  shower.frustumCulled = false
  scene.add(shower)
  function update(
    t: number,
    eye: T.Vector3,
    height: number,
    retreat: number,
    watching = false,
    worldCenter: T.Vector3 = home,
    onBoil?: (x: number, z: number, level: number) => void,
  ) {
    // A seek or a suspended tab must not replay a burst from an earlier cycle.
    const continuous = t > previousTime && t - previousTime <= 0.5
    previousTime = t
    mat.uniforms.pixels.value = height
    const clarity = watching ? 0.38 : 1
    mat.uniforms.density.value = tuning.steam * clarity
    spray.material.uniforms.clarity.value = clarity
    supply = 1 - ease(retreat, 0.14, 0.51)
    const steamSupply = 1 - ease(retreat, 0.2, 0.95)
    lineMat.opacity = 0.155 * supply * clarity
    let activity = 0
    drops.forEach((m, i) => {
      const { phase, root, normal, falling, spine } = falls[i]
      root.copy(normal).multiplyScalar(1 / 250)
      const offset = tideOffset(root)
      root.multiplyScalar(250 + offset).add(worldCenter)
      falls[i].setTide(u.tidalShape.value.x)
      const r = falling(t, m.position)
      const age = phase(t)
      const uniforms = m.material.uniforms
      uniforms.birth.value = ease(age, 0, 0.075) * clarity * ease(m.position.distanceTo(eye), r + 3, r + 25)
      uniforms.age.value = age
      uniforms.anchor.value.copy(root).sub(m.position).divideScalar(Math.max(0.1, r))
      uniforms.breakup.value = breakup(m.position.y, r)
      // Ocean deformation peaks as the stretched liquid thread snaps.
      const pull = ease(age, 0, 0.19) * (1 - ease(age, 0.47, 0.575))
      const wake = Math.max(0, age - 0.53)
      const rebound = Math.sin(wake * 52) * Math.exp(-wake * 11)
      u.tides.value[i].set(
        normal.x / 250,
        normal.y / 250,
        normal.z / 250,
        ((pull - 0.64 * rebound) * supply * tuning.drop) / 90,
      )
      const boil = phaseAtHeight(37, root.y)
      const since = age - boil
      const source = falls[i],
        delta = (since - Math.round(since)) * source.period
      const distance = Math.hypot(eye.x - source.foot.x, eye.z - source.foot.z)
      const energy = source.span * supply * Math.min(1, tuning.drop / 90) * Math.min(1, 160 / (distance + 20))
      activity += energy * Math.exp(-((delta / 1.72) ** 2))
      if (continuous && delta >= 0 && source.previous < 0 && source.previous > -0.7 && energy > 0.02)
        onBoil?.(source.foot.x, source.foot.z, energy)
      source.previous = delta
      source.delta = delta
      source.speed = descentRate(root.y, source.period)
      source.halfG = halfAcceleration(root.y, source.period)
      vortex(
        i,
        root,
        delta,
        m.position.y,
        r,
        steamSupply * tuning.steam * clarity,
        source.speed,
        source.halfG,
        tuning.drop / 90,
      )
      m.scale.setScalar(r)
      m.visible = r > 0.01
      for (let j = 0; j < strands; j++) {
        const a = j * 2.4 + 0.19 * t + i
        for (let l = 0; l <= segments; l++) {
          const h = l / segments
          spine(h, t, parcel, 0.38)
          const w = Math.sin(h * Math.PI) * (19 + 6 * j)
          parcel.x += w * Math.cos(a + 0.56 * h)
          parcel.z += w * Math.sin(a + 0.56 * h)
          const id = ((i * strands + j) * segments + l) * 2
          if (l > 0) thread.setXYZ(id - 1, parcel.x, parcel.y, parcel.z)
          if (l < segments) thread.setXYZ(id, parcel.x, parcel.y, parcel.z)
        }
      }
    })
    trails(t, supply, clarity, eye, drops)
    thread.needsUpdate = true
    streams.visible = supply > 0
    steam.visible = steamSupply * tuning.steam > 0
    // Hot steam is emitted on the lower face of the falling drop. Retain
    // the release position as the liquid contracts, then let buoyancy and
    // angular momentum carry each puff into the same rising vortex.
    let drawn = 0
    for (let n = 0; n < skinCount && supply > 0; n++) {
      const k = n % falls.length,
        { falling, phase, period, root } = falls[k]
      const [a, b, c] = seeds[n],
        life = 1.6 + 1.45 * b
      const age = (a + t / life) % 1,
        seconds = age * life,
        birth = t - seconds
      const r = falling(birth, parcel),
        alt = parcel.y
      if (r < 0.35 || phase(birth) < 0.21) continue
      const heat = breakup(alt, r)
      if (heat < 0.015) continue
      const boilingNow = conversion(alt, root.y, period)
      const sign = k % 2 ? 1 : -1
      const theta = c * Math.PI * 2
      // As the boil reaches the equator, jets feed a detached white collar.
      const band = Math.max(-0.94, Math.min(0.84, foamFront(heat) + 0.45 * (b - 0.5)))
      shed(falls[k], k, birth, r, heat, theta, band, parcel, velocity)
      advectMist(
        parcel,
        velocity,
        seconds,
        0.17 * root.y * (0.65 + 0.48 * b + 0.16 * boilingNow),
        0.29 - 0.14 * heat,
      )
      const level = parcel.y
      const h = level / root.y
      if (h > 0.96) continue
      const spread = seconds * (7 + 14 * boilingNow) * (0.5 + b)
      const angle = theta + sign * seconds * (0.56 + 1.05 * age)
      parcel.x += spread * Math.sin(angle)
      parcel.z += spread * Math.cos(angle)
      parcel.y = level
      entrain(falls[k], k, Math.floor(c * 3), t, h, parcel, center, ease(age, 0.12, 0.88))
      const { x: px, z: pz } = parcel
      const clear =
        ease(Math.hypot(eye.x - px, eye.z - pz), 14, 45) *
        coreVisibility(parcel, eye, drops[k].position, drops[k].scale.x)
      const hot = Math.min(1, heat * 1.33 + boilingNow * 0.88)
      const size = (5 + 8 * b + age * (14 + 11 * boilingNow)) * Math.min(1, r / 13 + 0.4)
      const alpha = hot * (0.21 + 0.21 * boilingNow) * ease(age, 0, 0.13) * (1 - ease(age, 0.43, 1))
      skinSeed.setX(drawn, n)
      skinPos.setXYZ(drawn, px, level, pz)
      skinParams.setXYZ(drawn++, size, alpha * clear * supply * tuning.evaporation, 1.2 + age)
    }
    // Birth is tied to the tearing rim, even in the interval before the
    // bulk of the water flashes. Separate knots peel out from the skin.
    for (let n = 0; n < knots && supply > 0; n++) {
      const k = n % falls.length,
        { falling, phase } = falls[k]
      const [a, b, c] = seeds[n + skinCount]
      const life = 0.66 + 0.31 * c,
        age = (a + t / life) % 1
      const birth = t - age * life
      const r = falling(birth, parcel),
        heat = breakup(parcel.y, r)
      if (r < 1 || phase(birth) < 0.21 || heat < 0.07) continue
      const front = Math.max(-0.96, Math.min(0.88, foamFront(heat) + (b - 0.5) * 0.38))
      const base = c * 6.283
      shed(falls[k], k, birth, r, heat, base, front, parcel, velocity)
      advectMist(parcel, velocity, age * life, 17 + 19 * b, 0.31 - 0.12 * heat)
      const angle = base + (k % 2 ? 1 : -1) * (0.57 * age + 1.27 * age * age)
      const radius = age * (7 + 10 * b)
      parcel.x += radius * Math.sin(angle)
      parcel.z += radius * Math.cos(angle)
      const alpha = ease(heat, 0.07, 0.42) * ease(age, 0, 0.14) * (1 - ease(age, 0.58, 1))
      const clear =
        ease(Math.hypot(parcel.x - eye.x, parcel.z - eye.z), 15, 40) *
        coreVisibility(parcel, eye, drops[k].position, drops[k].scale.x)
      skinSeed.setX(drawn, n + skinCount)
      skinPos.setXYZ(drawn, parcel.x, parcel.y, parcel.z)
      skinParams.setXYZ(
        drawn++,
        (0.5 + age) * (0.68 + 0.49 * b) * Math.min(22, 5 + 0.45 * r),
        0.41 * alpha * clear * supply * tuning.evaporation,
        1.2 + age * 0.8,
      )
    }
    // Satellites accelerate independently along the outer threads.
    let live = 0
    for (let j = 0; j < satellites && supply > 0; j++) {
      const r = satellite(j, t, bead.position)
      if (r < 0.01) continue
      // Align each satellite with its own trajectory. Equal-volume radial
      // compression prevents the oscillation from inflating the whole bead.
      satellite(j, t - 0.028, last)
      last.subVectors(bead.position, last).normalize().lerp(down, 0.27).normalize()
      bead.quaternion.setFromUnitVectors(down, last)
      const stretch = 1.19 + 0.29 * Math.sin(t * (2.5 + 0.67 * seeds[j][1]) + j)
      const width = r / Math.sqrt(stretch)
      bead.scale.set(width, r * stretch, width)
      const parent = drops[j % falls.length]
      beadData.setXY(live, j * 2.17, coreVisibility(bead.position, eye, parent.position, parent.scale.x))
      bead.updateMatrix()
      spray.setMatrixAt(live++, bead.matrix)
    }
    // Release smaller beads along the advancing foam line. Initial momentum
    // pulls them down, then the rising wind catches the lightest spray.
    for (let i = satellites; i < sprayCount && supply > 0; i++) {
      const k = i % falls.length,
        { falling, root, phase } = falls[k]
      const [a, b, c] = seeds[i]
      const life = 1.57 + 1.19 * b,
        age = (a + t / life) % 1
      const seconds = life * age,
        birth = t - seconds
      const r = falling(birth, parcel)
      if (r < 0.07 || phase(birth) < 0.23) continue
      const heat = breakup(parcel.y, r),
        sign = k % 2 ? 1 : -1
      const band = Math.min(0.84, Math.max(-0.81, foamFront(heat)) + 0.68 * b)
      const base = c * 6.283
      shed(falls[k], k, birth, r, heat, base, band, parcel, velocity)
      const x = Math.sin(base),
        z = Math.cos(base)
      const radius = r * (0.012 + 0.079 * b * b)
      // The jet inherits the skin velocity at separation. Small beads
      // couple to the updraft quickly. Large ones keep falling against it.
      const jet = 11 + 10 * c + 11 * heat
      velocity.x += jet * x + sign * 5 * z
      velocity.z += jet * z - sign * 5 * x
      const response = 0.15 + 1.55 * Math.min(1, radius / 4)
      const rise = root.y * 0.17 * (0.32 + 0.75 * heat)
      const terminal = rise - 9.81 * response
      const lifetime = life * (0.59 + 0.27 * b - 0.19 * heat)
      const liquidTime = Math.min(seconds, lifetime)
      const carry = dragTime(liquidTime, response)
      bead.position.copy(parcel).addScaledVector(velocity, carry)
      bead.position.y += terminal * (liquidTime - carry)
      velocity.multiplyScalar(1 - carry / response)
      velocity.y += (terminal * carry) / response
      const fraction = beadRadius(seconds, lifetime)
      const vapor = 1 - fraction ** 3
      // Keep the last parcel moving after the liquid disappears, handing
      // its terminal velocity to the lighter, buoyant condensate.
      if (seconds > liquidTime) advectMist(bead.position, velocity, seconds - liquidTime, 0.17 * root.y, 0.14)
      const h = bead.position.y / root.y
      if (h >= 1 || bead.position.y < 1) continue
      const join = ease(age, 0.16, 1) * (0.93 - 0.45 * b * fraction)
      entrain(falls[k], k, Math.floor(c * 3), t, h, bead.position, center, join)
      const clear = coreVisibility(bead.position, eye, drops[k].position, drops[k].scale.x)
      if (vapor > 0.05 && radius > 0.35 && tuning.steam > 0) {
        const cloud = (1.6 + radius * 2.4) * (1 + 1.28 * age)
        const visibility = ease(eye.distanceTo(bead.position), 8, 28) * (1 - ease(age, 0.67, 1))
        const alpha = (0.09 + 0.22 * heat) * vapor * visibility * clear * supply * tuning.evaporation
        skinSeed.setX(drawn, skinCount + knots + i)
        skinPos.setXYZ(drawn, bead.position.x, bead.position.y, bead.position.z)
        skinParams.setXYZ(drawn++, cloud, alpha, 1.2 + age * 0.8)
      }
      const scale = radius * fraction * ease(age, 0, 0.12) * ease(bead.position.y, 1, 18)
      if (scale < 0.01) continue
      // A slender ligament retracts into a bead at constant volume.
      const stretch = 1 + (1.95 + 0.4 * b) * Math.exp(-6 * age) + 0.16 * Math.sin(16 * age + i)
      const width = scale / Math.sqrt(stretch)
      last.copy(velocity).normalize()
      if (last.lengthSq() < 0.5) last.copy(down)
      bead.quaternion.setFromUnitVectors(down, last)
      bead.scale.set(width, scale * stretch, width)
      beadData.setXY(live, i * 2.17, clear * ease(age, 0, 0.1) * ease(fraction, 0, 0.32))
      bead.updateMatrix()
      spray.setMatrixAt(live++, bead.matrix)
    }
    skinSeed.needsUpdate = skinPos.needsUpdate = skinParams.needsUpdate = true
    boilingMist.geometry.setDrawRange(0, drawn)
    boilingMist.visible = drawn > 0 && tuning.steam > 0
    beadData.needsUpdate = true
    spray.count = live
    spray.instanceMatrix.needsUpdate = true
    seeds.forEach(([a, b, c], i) => {
      const near = i >= count - 192
      const h = (a + t * (near ? 0.16 : 0.17)) % 1
      const k = i % 6

      if (near) {
        const [vx, vz] = vents[i % vents.length]
        const px = vx + (b - 0.5) * 13 + Math.sin(h * 8 + vx) * 2 + h * 5
        const pz = vz + (c - 0.5) * 9 + h * 3
        const clear = ease(Math.hypot(eye.x - px, eye.z - pz), 12, 32)
        xyz.set([px, h * (5 + b * 11), pz], 3 * i)
        params.set([4 + 9 * h, 0.115 * clear * Math.sin(Math.PI * h) * steamSupply, h], 3 * i)
      } else {
        const { spine, root, period, delta, speed, halfG, span } = falls[k],
          top = root.y
        // Sample the same release history as the GPU vortex, delayed by
        // the time it takes the expanding cloud to reach this height.
        const since = delta - h / 0.17
        const lag = since - period * Math.round(since / period)
        const pulse = plumePulse(lag, speed, halfG) * Math.min(1, (1.35 * span * tuning.drop) / 90)
        const angle = (k % 2 ? 1 : -1) * (19 * h + 2.25 * t + 1.34 * Math.sin(9 * h - 1.47 * t)) + k
        const strand = angle + Math.floor(b * 3) * 2.094 + c * 0.95
        const curl = 0.76 + 0.32 * Math.sin(17 * h - 2.1 * t + k) + 0.15 * Math.sin(33 * h - 3.6 * t)
        // A narrow rope at the sea fans out into torn spiral bands.
        const apron = Math.exp(-h * 18)
        let radius = (3 + 41 * h ** 1.3 + 13 * pulse) * (1 + 0.52 * b) * curl + apron * (4 + 22 * pulse) * b
        spine(h, t, center)
        const drop = drops[k]
        const nearDrop = drop.visible
          ? Math.exp(-(((center.y - drop.position.y) / (drop.scale.x * 0.92 + 0.1)) ** 2))
          : 0
        radius = Math.max(radius, nearDrop * drop.scale.x * (1.03 + 0.19 * b))
        const px = center.x + radius * Math.sin(strand),
          pz = center.z + radius * Math.cos(strand)
        const py = h * top
        const vapor = (0.061 + 0.39 * pulse) * (1 - 0.78 * nearDrop)
        const size = (5 + 11 * h + 18 * pulse + apron * 8) * (0.62 + 0.59 * c)
        xyz.set([px, py, pz], 3 * i)
        const distance = T.MathUtils.smoothstep(Math.hypot(px - eye.x, pz - eye.z), 12, 37)
        params.set([size, vapor * (1 - ease(py / top, 0.58, 1)) * steamSupply * distance, py / top], 3 * i)
      }
      if (i < 650) {
        const y = (a * 14 + 14 - ((t * 10) % 14)) % 14
        const rx = eye.x + (b - 0.5) * 27,
          rz = eye.z + (c - 0.5) * 27
        if (y > 11 && i < 230 && Math.hypot(b - 0.5, c - 0.5) > 0.21) {
          const age = (14 - y) / 3
          xyz.set([rx + 0.24 * age * age, 0.17 + age * (0.52 + 0.38 * b), rz + 0.085 * age], 3 * i)
          params.set([0.24 + age * 0.98, 0.68 * (1 - age) * supply * tuning.evaporation, 0.45], 3 * i)
        }
        rain.set([rx, y, rz, rx + 0.012, y + 0.16, rz], 6 * i)
      }
    })
    shower.material.opacity = 0.22 * supply * (1 - u.bay.value)
    shower.visible = shower.material.opacity > 0.001
    rg.attributes.position.needsUpdate =
      geo.attributes.position.needsUpdate =
      geo.attributes.params.needsUpdate =
        true
    return Math.min(1, activity)
  }
  return Object.assign(update, { spray })
}
