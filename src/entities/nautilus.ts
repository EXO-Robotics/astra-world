import { portSignal } from './signal.ts'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { glowSprite } from '../world/weather.ts'
import { stairs, heightAt } from '../core/simulation.ts'
import { wear, V, gold, white, dark, bronze, light, blue, kit, cyl, box } from './model-kit.ts'

export function nautilus(corrosion = { value: 0 }) {
  const { put, ring, tube, build } = kit()
  put(cyl(5.8, 6.6, 1.8), dark)
  ring(5.88, 0.1, gold, 0.84)
  put(cyl(1.87, 2.68, 20), dark, 0, 10)
  // Each level has recessed amber glazing behind fluted bronze frames.
  for (let j = 0; j < 10; j++) {
    const y = 1.9 + j * 1.75,
      r = 2.68 - y * 0.04
    ring(r + 0.05, 0.089, bronze, y - 0.84)
    ring(r + 0.11, 0.026, gold, y - 0.78)
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14
      function panel(w: number, h: number, offset: number, m: T.Material, angle = a) {
        put(
          box(w, h, 0.056).rotateX(-0.04),
          m,
          (r + offset) * Math.sin(angle),
          y,
          (r + offset) * Math.cos(angle),
          angle,
        )
      }
      panel(r * 0.182, 1.48, 0.025, bronze)
      panel(r * 0.154, 1.3, 0.056, dark)
      if ((i + j) % 3 !== 0) panel(0.074, 1.12, 0.09, light)
      panel(0.035, 1.63, 0.125, gold, a + 0.103)
      for (const dy of [-0.45, 0.45])
        put(
          box(r * 0.18, 0.05, 0.065),
          bronze,
          (r + 0.118 - dy * 0.04) * Math.sin(a),
          y + dy,
          (r + 0.118 - dy * 0.04) * Math.cos(a),
          a,
        )
    }
  }
  put(cyl(1.78, 1.83, 20), light, 0, 11)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    put(box(0.16, 20, 0.2), dark, 1.87 * Math.sin(a), 11, 1.87 * Math.cos(a), a)
  }
  for (let i = 0; i < 14; i++) ring(1.94, 0.085, gold, 1 + i * 1.48)
  for (let j = 0; j < 6; j++) {
    const points = []
    for (let i = 0; i <= 40; i++) {
      const v = i / 40,
        a = (j * Math.PI) / 3 + v * 2.3,
        r = 2.23 + 0.44 * (1 - v)
      points.push(new V(Math.sin(a) * r, 1 + v * 18, Math.cos(a) * r))
    }
    tube(points, 0.34, white)
    tube(
      points.map((p) => new V(p.x * 1.12, p.y, p.z * 1.12)),
      0.043,
      bronze,
    )
    tube(
      points.map((p) => new V(p.x * 1.137, p.y, p.z * 1.137)),
      0.055,
      gold,
    )
  }
  // Wedge-shaped treads share exact radial boundaries with their neighbors.
  // The tower's bronze glazing and sculpted ribs stay inside the inner stringer.
  function arc(
    inner: number,
    outer: number,
    first: number,
    last: number,
    top: number,
    thick: number,
    m: T.Material,
  ) {
    const path = new T.Shape()
    const n = Math.max(1, Math.ceil((last - first) * 2))
    for (let k = 0; k <= 2 * n + 1; k++) {
      const radius = k <= n ? outer : inner
      const frac = (k <= n ? k : 2 * n + 1 - k) / n
      const a = -(first + (last - first) * frac) * stairs.angle
      if (!k) path.moveTo(radius * Math.sin(a), -radius * Math.cos(a))
      else path.lineTo(radius * Math.sin(a), -radius * Math.cos(a))
    }
    path.closePath()
    put(
      new T.ExtrudeGeometry(path, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2),
      m,
      0,
      top - thick,
    )
  }
  const enamel = new T.MeshStandardMaterial({
    color: 0xfff9ef,
    metalness: 0.16,
    roughness: 0.76,
    roughnessMap: wear,
    bumpMap: wear,
    bumpScale: 0.0028,
  })
  // Stable contact bands in staircase coordinates. The rise repeats every
  // sixth of a metre. Concentrate wear on the exposed front of each tread.
  enamel.onBeforeCompile = (shader) => {
    shader.uniforms.siteWear = corrosion
    shader.vertexShader =
      'varying vec3 tread;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntread=position;')
    shader.fragmentShader =
      'varying vec3 tread;uniform float siteWear;\n' +
      shader.fragmentShader
        .replace(
          '#include <opaque_fragment>',
          `
     float rad=length(tread.xz);
     if(rad>3.24 && rad<6.57 && tread.y<19.12){
       float d=fract(.5+.0001+6.*(tread.y-1.11));
       float groove=abs(d-.5);
       float az=atan(tread.x,tread.z)+.086*floor(6.*(tread.y-1.11)+.5);
       float occlusion=1.-.43*exp(-10.*abs(rad-3.49));
       occlusion*=1.-.35*exp(-70.*abs(atan(sin(az),cos(az))+.043));
       float lip=exp(-38.*abs(groove-.115))*smoothstep(3.55,3.64,rad);
       vec3 pale=outgoingLight*vec3(1.,.97,.94);
       float grain=texture2D(roughnessMap,vRoughnessMapUv).g;
       outgoingLight=occlusion*(pale*(1.05-.15*grain)+vec3(.33,.123,.026)*lip);
     }
     if(siteWear>.5){
       // Gravity streaks below wet brass, baked carbon on the vent side,
       // or failed enamel at the outer edge. Leave the walking line light.
       float x=atan(tread.x,tread.z)*rad;
       vec2 tile=vec2(x,tread.y+.31*rad);
       float scale=texture2D(roughnessMap,tile*vec2(.041,.009)).r;
       float fleck=texture2D(roughnessMap,tile*.373).r;
       float oxide=smoothstep(.085,.217,1.-scale*.71-fleck*.29);
       float shoulder=smoothstep(.6,1.42,abs(rad-4.9));
       float side=.55+.45*sin(2.*x+.81*tread.y);
       vec3 verdigris=vec3(.064,.55,.47);
       vec3 cinder=vec3(.14,.064,.045);
       vec3 rust=vec3(.55,.132,.042);
       vec3 color=siteWear<1.5?verdigris:siteWear<2.5?cinder:rust;
       float wear=clamp(.06+shoulder*(.13+.91*oxide+.26*side)+.17*oxide,.0,.96);
       outgoingLight*=mix(vec3(1.),color,wear);
     }
     #include <opaque_fragment>
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     // Coolant gathers in the walking lane, with dry outer shoulders.
     float lane=1.-smoothstep(.36,1.22,abs(length(tread.xz)-4.93));
     float wet=texture2D(roughnessMap,tread.xz*.18).g;
     roughnessFactor=mix(roughnessFactor,.12+.15*wet,lane*smoothstep(.24,.58,wet)*.79);
   `,
        )
  }
  const end = stairs.end + 6
  const deck = heightAt(stairs.steps)
  const arcStart = -end * stairs.angle
  arc(3.35, stairs.outer, -8, -0.5, heightAt(0), 0.32, enamel)
  const inner = [],
    rail = []
  for (let i = 0; i <= end; i++) {
    const a = -i * stairs.angle,
      y = heightAt(i),
      x = Math.sin(a),
      z = Math.cos(a)
    if (i <= stairs.steps) {
      arc(3.35, stairs.outer, i - 0.5, i + 0.5, y, 0.32, enamel)
      arc(3.44, 6.38, i - 0.496, i - 0.338, y + 0.006, 0.012, gold)
      arc(3.53, 6.31, i - 0.47, i - 0.405, y + 0.009, 0.012, light)
      arc(3.49, 6.34, i - 0.22, i - 0.19, y + 0.004, 0.008, bronze)
    } else if (i % 3 === 0) arc(3.36, 6.45, i - 0.51, i - 0.49, y + 0.003, 0.006, bronze)
    inner.push(new V(x * 3.34, y, z * 3.34))
    rail.push(new V(x * 6.49, y, z * 6.49))
    if (i % 3 === 0) {
      put(cyl(0.023, 0.031, 0.97), gold, x * 6.48, y + 0.435, z * 6.48)
      put(cyl(0.052, 0.073, 0.074), bronze, x * 6.48, y + 0.027, z * 6.48)
      put(cyl(0.049, 0.056, 0.028), gold, x * 6.48, y + 0.071, z * 6.48)
      for (const dy of [0.16, 0.76]) put(cyl(0.054, 0.054, 0.067), bronze, x * 6.48, y + dy, z * 6.48)
    }
  }
  function follow(list: T.Vector3[], lift: number, rad: number, m: T.Material) {
    tube(
      list.map((p) => new V(p.x, p.y + lift, p.z)),
      rad,
      m,
    )
  }
  // A flowing porcelain cheek with an inset brass handrail on the tower side.
  follow(inner, -0.1, 0.23, enamel)
  follow(inner, 0.13, 0.16, enamel)
  follow(inner, 0.23, 0.112, enamel)
  follow(inner, 0.34, 0.046, gold)
  follow(rail, 0.93, 0.054, gold)
  follow(rail, 0.51, 0.019, gold)
  follow(rail, 0.27, 0.018, gold)
  follow(rail, -0.213, 0.154, enamel)
  follow(rail, -0.34, 0.05, gold)
  // The full-width gallery starts beyond the top tread, with an open
  // stairwell below. Only the small central collar encircles the lens.
  put(cyl(2.83, 2.36, 0.68), enamel, 0, deck - 0.346)
  ring(2.78, 0.052, gold, deck - 0.06)
  ring(2.54, 0.042, light, deck - 0.37)
  arc(2.72, stairs.outer, stairs.steps + 0.5, end, deck, 0.32, enamel)
  for (const r of [3.57, 3.63, 6.26, 6.32])
    arc(r, r + 0.027, stairs.steps + 0.5, end, deck + 0.008, 0.012, gold)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    put(box(0.18, 1.44, 0.18), gold, 2.25 * Math.sin(a), 20, 2.25 * Math.cos(a), a)
  }
  for (const r of [2.5, 6.48])
    put(cyl(0.052, 0.071, 1.03), gold, r * Math.sin(arcStart), deck + 0.49, r * Math.cos(arcStart))
  for (const y of [0.49, 0.93]) {
    tube(
      [2.5, 4.5, 6.48].map((r) => new V(r * Math.sin(arcStart), deck + y, r * Math.cos(arcStart))),
      0.045,
      gold,
    )
  }
  put(cyl(2.6, 2.1, 0.52), gold, 0, 21)
  for (let i = 0; i < 3; i++) {
    put(
      new T.TorusGeometry(2.45 - i * 0.45, 0.14, 12, 72).rotateX(0.67 + i * 0.51).rotateY(0.48 + i * 0.5),
      gold,
      0,
      23,
    )
  }
  put(new T.SphereGeometry(1), light, 0, 23)
  ring(6.31, 0.045, gold, 0.15)
  ring(6.3, 0.055, dark, 0.78)
  // The exterior pump lives beside the embarkation lane.
  const dock = kit()
  dock.put(new RoundedBoxGeometry(2.1, 2.1, 0.8, 3, 0.14), white, 0, 1.58, 5.6)
  for (const [r, z, m] of [
    [0.91, 6, dark],
    [0.8, 6.1, gold],
    [0.62, 6.23, blue],
    [0.5, 6.28, dark],
    [0.31, 6.31, blue],
  ] as const)
    dock.put(cyl(r, r, 0.12).rotateX(Math.PI / 2), m, 0, 1.88, z)
  // Recessed coolant fitting, lock ring, studs and feed pipes.
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14
    dock.put(
      box(0.027, 0.09, 0.045).rotateZ(-a),
      i % 7 === 0 ? light : bronze,
      0.716 * Math.sin(a),
      1.88 + 0.716 * Math.cos(a),
      6.17,
    )
  }
  for (const sign of [-1, 1]) {
    for (const y of [1.05, 2.72]) {
      dock.put(
        new T.CylinderGeometry(0.082, 0.082, 0.075, 6).rotateX(Math.PI / 2),
        dark,
        sign * 0.99,
        y,
        6.02,
      )
      dock.put(box(0.09, 0.015, 0.01), gold, sign * 0.99, y, 6.06)
    }
    dock.tube(
      [
        new V(sign * 0.81, 1.62, 6),
        new V(sign * 1.28, 1.62, 6.1),
        new V(sign * 1.47, 1.06, 6),
        new V(sign * 1.5, 0.73, 5.5),
      ],
      0.082,
      bronze,
    )
  }
  dock.put(new T.TorusGeometry(0.38, 0.045, 12, 48), gold, 0, 1.88, 6.345)
  dock.put(new T.TorusGeometry(0.88, 0.028, 12, 48), bronze, 0, 1.88, 6.07)
  const pump = dock.build()
  pump.position.set(1.95, 0, -0.22)
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24
    put(box(0.7, 1.13, 0.24), i % 2 ? dark : bronze, 6.17 * Math.sin(a), 0.24, 6.17 * Math.cos(a), a)
    for (const y of [0.31, 0.54]) {
      put(new T.SphereGeometry(0.047, 6, 4), gold, 6.3 * Math.sin(a), y, 6.3 * Math.cos(a))
    }
    if (i % 2) put(box(0.34, 0.065, 0.29), light, 6.21 * Math.sin(a), 0.67, 6.21 * Math.cos(a), a)
  }
  put(cyl(0.09, 0.15, 1.8), dark, 3.18, 1.7, 6.06)
  put(cyl(0.22, 0.22, 0.59), light, 3.18, 2.76, 6.06)
  put(cyl(0.06, 0.36, 0.22), gold, 3.18, 3.15, 6.06)
  for (let i = 0; i < 5; i++) put(cyl(0.25, 0.25, 0.026), bronze, 3.18, 2.47 + i * 0.145, 6.06)
  const g = build()
  g.add(pump, portSignal())
  for (const m of g.children) {
    m.castShadow = true
    m.receiveShadow = true
  }
  for (const sign of [-1, 1]) {
    const halo = glowSprite(sign < 0 ? 0x28dbff : 0xffac47, 6)
    halo.position.set(sign * 3.18, 2.76, 6.22)
    g.add(halo)
    const bulb = new T.PointLight(sign < 0 ? 0x24dcff : 0xffa44f, 7, 5)
    bulb.position.copy(halo.position)
    g.add(bulb)
  }
  const lamp = new T.PointLight(0xff992d, 75, 14)
  lamp.position.y = 23
  g.add(lamp)
  return g
}
