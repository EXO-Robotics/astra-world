import * as T from 'three'
import { tideOffset } from '../rendering/uniforms.ts'
import { u, drop } from '../rendering/surfaces.ts'
import { glowSprite } from '../rendering/glow.ts'
import { contact, impactSites, landfall, strikeAxis } from '../simulation/meteor.ts'

const V = T.Vector3,
  ease = T.MathUtils.smoothstep
const pole = new V(...strikeAxis).normalize()
const path = new V(0.84, 0.55, 0.17).normalize()
const tear = new V(-0.22, -0.81, 0.54).normalize()

// Fit the incoming hyperbolic-looking arc in local coordinates. All
// points in the incandescent train sample the same path at earlier times.
function inbound(out: T.Vector3, hit: T.Vector3, seconds: number) {
  const bend = 39 * u.anomaly.value * seconds * seconds
  return out
    .copy(hit)
    .addScaledVector(path, 186 * seconds)
    .addScaledVector(u.tidalAxis.value, bend)
}
// Share the same trajectory with the optional tracking lens and the reel.
function fall(position: T.Vector3, center: T.Vector3, site: number, t: number) {
  const landing = impactSites[site]
  const progress = ease(t, 3.35, landfall)
  position.copy(center).addScaledVector(tear, 250 + tideOffset(tear))
  position.x += (landing.x - position.x) * progress
  position.z += (landing.z - position.z) * progress
  position.y *= 1 - Math.max(0, (t - 3.35) / (landfall - 3.35)) ** 2
  position.y = Math.max(0, position.y)
  return position
}

const aim = new V()
export function trackStrike(cam: T.PerspectiveCamera, center: T.Vector3, site: number, t: number) {
  // From the limb, pull back to reveal the secondary jet on the far side.
  // A cut at the pinch separates the scale of the globe from the skiff.
  if (t < 5.85) {
    const pull = ease(t, 2.1, 5.1)
    cam.position.copy(center).add(new V(100 - 336 * pull, -108 + 114 * pull, 434 + 144 * pull))
    aim.copy(center).addScaledVector(pole, (217 + Math.max(0, contact - t) * 114) * (1 - pull))
    cam.fov = 44 + 18 * pull
  } else {
    const p = impactSites[site]
    const lift = ease(t, 7.45, 11.7)
    cam.position.set(p.x + 91 - 53 * lift, 22 + 48 * lift, p.z + 68 + 15 * lift)
    fall(aim, center, site, t)
    aim.y += 6 + 10 * ease(t, 8, 9.2)
    cam.fov = 63 - 9 * lift
  }
  cam.lookAt(aim)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}

// A single bank of camera-facing puffs serves the incandescent train, cold
// spray, boiling wake and outward rolling steam. No per-frame particle meshes.
function ejecta(root: T.Group) {
  const count = 448
  const geometry = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry()
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.attributes.position)
  geometry.setAttribute('uv', plane.attributes.uv)
  const data = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
  const tint = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('parcel', data)
  geometry.setAttribute('tint', tint)
  const material = new T.ShaderMaterial({
    uniforms: { tex: u.tex },
    transparent: true,
    depthWrite: false,
    vertexShader: `
   attribute vec4 parcel,tint;
   varying vec4 color;
   varying vec2 coord;
   varying float phase;
   void main(){
     coord=uv-.5; color=tint;phase=float(gl_InstanceID);
     vec4 p=viewMatrix*vec4(parcel.xyz,1.);
     p.xy+=position.xy*parcel.w;
     gl_Position=projectionMatrix*p;
   }`,
    fragmentShader: `
   varying vec4 color;
   varying vec2 coord;
   varying float phase;
   uniform sampler2D tex;
   void main(){
     vec2 p=coord*.037+phase*.731;
     float curls=texture2D(tex,p).r*.34+texture2D(tex,p*2.6).r*.22;
     float r=length(coord);
     float opacity=(1.-smoothstep(.02,.5,r))*smoothstep(.0,.49,.39-r+curls);
     gl_FragColor=vec4(color.rgb*(.85+curls),color.a*opacity);
   }`,
  })
  const spray = new T.Mesh(geometry, material)
  spray.frustumCulled = false
  spray.renderOrder = 3
  root.add(spray)
  return (t: number, hit: T.Vector3, center: T.Vector3, site: number, fluid: boolean) => {
    const age = t - contact,
      heat = t - landfall,
      landing = impactSites[site]
    spray.visible = !(fluid && age >= 0 && age < 2.25)
    if (!spray.visible) return
    const p = new V()
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count,
        seed = i * 2.399963,
        random = (i * 0.41421356) % 1
      const width = Math.sin(seed * 27.9)
      if (age < 0) {
        const r = f * (8 + 16 * random)
        inbound(p, hit, -age + 1.67 * f)
        p.x += r * Math.cos(seed)
        p.y += r * Math.sin(seed)
        data.setXYZW(i, p.x, p.y, p.z, (1 - f) * 23 + random * 14)
        tint.setXYZW(i, 4.2, 1.38 - f, 0.12 + 0.41 * (1 - f), (1 - f) ** 2 * 0.58)
      } else if (age < 2.25) {
        // Filaments share an ejection angle but break up at different speeds.
        const strand = i % 19
        const a = strand * 2.4 + 0.073 * width
        const lag = Math.max(0, age - 0.29 * random)
        const speed = 0.44 + 0.56 * f + 0.14 * width
        const r = 22 + lag * (65 + 34 * Math.cos(strand * 14.2)) * speed
        const h = lag * ((140 + 66 * Math.sin(strand * 3.6)) * speed - 84 * lag)
        p.copy(hit).addScaledVector(pole, h)
        p.x += 0.44 * r * Math.cos(a) - 0.26 * r * Math.sin(a)
        p.y += 0.9 * r * Math.cos(a) + 0.13 * r * Math.sin(a)
        p.z += r * 0.95 * Math.sin(a)
        data.setXYZW(i, p.x, p.y, p.z, (1 + 5 * random) * (1.25 - 0.45 * f))
        tint.setXYZW(i, 0.58, 1.65, 2.44, 0.93 * (1 - ease(age, 0.66, 2.05)))
      } else if (heat < 0) {
        const lag = f * 1.18
        fall(p, center, site, t - lag)
        const r = (6 + 19 * ease(-heat, 0, 1.6) + 10 * lag) * (0.78 + random * 0.41)
        p.x += Math.cos(seed + lag) * r
        p.z += Math.sin(seed + lag) * r
        p.y += lag * 12
        data.setXYZW(i, p.x, p.y, p.z, 3 + lag * 13)
        tint.setXYZW(i, 0.72, 0.99, 1.26, (1 - f) * 0.28 * ease(t, 5.7, 8.4))
      } else {
        // Staggered vents tear gaps through the curtain. Let the lower
        // vapour clear first so the quench is visible under the cloud.
        const a = heat - 0.56 * f
        const jet = seed + 0.17 * width
        const updraft = 0.5 + 0.5 * Math.sin(7 * jet + 1.9 * Math.cos(3 * jet))
        const filament = i % 4 === 0
        const r = (6 + Math.max(0, a) * (12 + random * 8)) * (0.73 + 0.57 * updraft)
        const h = 2 + Math.max(0, a) * (8 + 13 * random + 22 * updraft + 5 * width - 2.7 * a)
        data.setXYZW(
          i,
          landing.x + Math.cos(jet) * r,
          h,
          landing.z + Math.sin(jet) * r,
          filament ? 1.4 + random * 2.8 : (3 + 8 * random + heat * 3.2) * (0.93 + 0.31 * width),
        )
        tint.setXYZW(
          i,
          0.93,
          0.52 + 0.35 * ease(h, 1, 29),
          0.27 + 0.87 * ease(h, 3, 28),
          (filament ? 0.89 : 0.34) * ease(a, 0, 0.18) * (1 - ease(a, 0.72, 2.75)),
        )
      }
    }
    data.needsUpdate = tint.needsUpdate = true
  }
}

export function meteorShower(scene: T.Group) {
  const root = new T.Group()
  const shape = new T.IcosahedronGeometry(11.5, 3)
  const points = shape.attributes.position
  for (let i = 0; i < points.count; i++) {
    const vertex = new V().fromBufferAttribute(points, i)
    vertex.multiplyScalar(
      1 + 0.11 * Math.sin(vertex.x) * Math.cos(vertex.z * 0.39) + 0.09 * Math.cos(vertex.y),
    )
    points.setXYZ(i, vertex.x, vertex.y * 0.81, vertex.z)
  }
  shape.computeVertexNormals()
  const body = new T.Mesh(
    shape,
    new T.MeshStandardMaterial({ color: 0x462722, emissive: 0x7e2406, flatShading: true }),
  )
  const flash = glowSprite(0xffaa51, 150)
  const uniforms = {
    ...u,
    birth: { value: 1 },
    seed: { value: 73 },
    breakup: { value: 0 },
    sourceNormal: { value: tear },
    anchor: { value: new V() },
    age: { value: 0 },
  }
  const mass = new T.Mesh(
    new T.SphereGeometry(1, 72, 48),
    new T.ShaderMaterial({ uniforms, ...drop, transparent: true, depthWrite: false }),
  )
  mass.renderOrder = 1
  mass.frustumCulled = false
  const spray = ejecta(root)
  root.add(body, flash, mass)
  scene.add(root)
  const hit = new V()
  return (center: T.Vector3, t: number, site: number, fluid = false) => {
    const landing = impactSites[site]
    u.meteor.value.set(landing.x, landing.z, t, t - landfall)
    root.visible = t >= 0 && t < landfall + 3.35
    if (!root.visible) return
    hit.copy(center).addScaledVector(pole, 250 + tideOffset(pole))
    body.visible = t < contact
    inbound(body.position, hit, Math.max(0, contact - t))
    body.rotation.set(t * 2.4, t * 1.4, t * 0.87)
    flash.visible = t < contact + 1
    flash.position.copy(body.position).addScaledVector(pole, 12)
    flash.scale.setScalar(116 + 320 * ease(t, contact - 0.08, contact + 0.08))
    flash.material.opacity = 1 - ease(t, contact + 0.11, contact + 0.86)
    mass.visible = t > 3.35 && t < landfall
    if (mass.visible) {
      fall(mass.position, center, site, t)
      const boil = ease(t, 6.9, landfall)
      const radius = 1 + 46 * ease(t, 3.35, 5.75) - 42 * boil
      mass.scale.setScalar(radius)
      uniforms.anchor.value
        .copy(center)
        .addScaledVector(tear, 250 + tideOffset(tear))
        .sub(mass.position)
        .divideScalar(radius)
      uniforms.birth.value = ease(t, 3.35, 3.84) * (1 - ease(t, 8.65, landfall))
      uniforms.age.value = (t - 3.35) / (landfall - 3.35)
      uniforms.breakup.value = boil
    }
    spray(t, hit, center, site, fluid)
  }
}
