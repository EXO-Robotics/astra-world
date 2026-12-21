import { waveProfile } from '../rendering/ocean.ts'
import { tideOffset } from '../rendering/uniforms.ts'
import { sampleSurge, oceanDuration } from '../simulation/ocean-modes.ts'
import { contact, strikeAxis } from '../simulation/meteor.ts'
import { earthSystem } from './lunar.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/surfaces.ts'
import { convoy } from '../entities/convoy.ts'
import { submerged } from '../entities/submerged.ts'
import { barrierReefs } from './reefs.ts'
import { marineLife, oceanFrame } from '../entities/ocean-life.ts'
import { rescueStart, finaleClock, signalGLSL } from '../cinematics/rescue.ts'
import { cut, escapeCut } from '../cinematics/tide.ts'

const tau = Math.PI * 2
// Build a tapered body from sections along the spine. Whales beat their
// horizontal flukes vertically, sharks drive a vertical tail sideways.
function swimmer(whale: boolean, center: T.Vector3) {
  const shape = new T.LatheGeometry(
    (whale
      ? [
          [0.018, -0.44],
          [0.028, -0.35],
          [0.043, -0.24],
          [0.066, -0.1],
          [0.093, 0.06],
          [0.101, 0.18],
          [0.094, 0.31],
          [0.067, 0.41],
          [0.041, 0.47],
          [0, 0.51],
        ]
      : [
          [0.016, -0.42],
          [0.027, -0.31],
          [0.058, -0.1],
          [0.077, 0.1],
          [0.073, 0.24],
          [0.042, 0.37],
          [0, 0.47],
        ]
    ).map(([r, x]) => new T.Vector2(r, x)),
    20,
  ).rotateZ(-Math.PI / 2)
  const verts: number[] = []
  function fin(root: number[][]) {
    for (let i = 2; i < root.length; i++) verts.push(...root[0], ...root[i - 1], ...root[i])
  }
  for (const s of [-1, 1]) {
    fin([
      [0.21, -0.022, 0.05 * s],
      [0.1, -0.027, 0.07 * s],
      [-0.125, -0.135, 0.25 * s],
      [-0.065, -0.117, 0.245 * s],
      [0.17, -0.039, 0.103 * s],
    ])
    if (whale)
      fin([
        [-0.407, 0, 0],
        [-0.49, 0.005, 0.04 * s],
        [-0.505, 0.02, 0.118 * s],
        [-0.562, 0.046, 0.182 * s],
        [-0.479, 0.033, 0.154 * s],
        [-0.397, 0.007, 0.078 * s],
        [-0.37, 0, 0],
      ])
    else
      fin([
        [-0.405, 0, 0],
        [-0.52, s > 0 ? 0.186 : -0.12, 0],
        [-0.45, 0.105 * s, 0],
        [-0.375, 0, 0],
      ])
  }
  fin([
    [-0.061, 0.05, 0],
    [whale ? -0.097 : -0.062, whale ? 0.103 : 0.19, 0],
    [0.095, 0.062, 0],
  ])
  const fins = new T.BufferGeometry()
  fins.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  fins.computeVertexNormals()
  const body = shape.toNonIndexed()
  body.deleteAttribute('uv')
  const skin = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: u.time, whale: { value: +whale }, center: { value: center } },
    vertexShader: `uniform float time,whale;uniform vec3 center;varying vec3 v,N,D;varying float fog;
   void main(){
     v=position;
     N=normalize(mat3(modelMatrix)*normal);
     float bend=sin(time*mix(3.,1.55,whale)+v.x*6.)*pow(max(0.,.18-v.x),2.)*.235;
     vec3 p=v+vec3(0.,bend*whale,bend*(1.-whale));
     vec4 wp=modelMatrix*vec4(p,1.);
     D=cameraPosition-wp.xyz;
     fog=1.-smoothstep(-175.,100.,dot(wp.xyz-center,normalize(cameraPosition-center)));
     gl_Position=projectionMatrix*viewMatrix*wp;
   }`,
    fragmentShader: `varying vec3 v,N,D;varying float fog;uniform float whale;
   void main(){
     float belly=smoothstep(.022,.075,-v.y+.032*v.x);
     float rib=.82+.18*sin(v.z*207.+v.y*55.);
     vec3 col=mix(vec3(.008,.044,.11),vec3(.55,.79,.86)*mix(1.,rib,whale),belly);
     if(whale>.5){
       // A pale lower jaw with dark pleats and a swept smile, plus a catchlight.
       float jaw=v.y+.045-.052*smoothstep(.23,.51,v.x);
       col*=1.-.91*smoothstep(.17,.24,v.x)*(1.-smoothstep(.003,.008,abs(jaw)));
       float eye=length(v.xy-vec2(.246,-.008));
       col=mix(col,vec3(.87,.93,.9),1.-smoothstep(.008,.014,eye));
       col*=smoothstep(.004,.008,eye);
       col+=vec3(.39,.6,.68)*smoothstep(.13,.23,abs(v.z));
     }
     float rim=pow(max(0.,1.-abs(dot(normalize(N),normalize(D)))),3.);
     col+=vec3(.28,.74,.92)*rim*.63+vec3(.06,.22,.29)*max(0.,N.y);
     col=mix(col,vec3(.04,.56,.74),.54*fog);
     gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(col,1.)));
   }`,
  })
  return new T.Mesh(mergeGeometries([body, fins]), skin)
}

// Each lantern releases a handful of rising lights as its neighbourhood
// comes back online. The point origins come from the actual city mesh.
function lanterns(anchors: number[], signal: { value: number }) {
  const origins: number[] = []
  for (let i = 0; i < anchors.length; i += 3)
    for (let j = 0; j < 9; j++) origins.push(anchors[i], anchors[i + 1], anchors[i + 2])
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(origins, 3))
  geo.rotateY(-0.17).translate(0, -78, 61)
  const lamps = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { rescueAge: signal },
      vertexShader: `
     uniform float rescueAge;
     varying vec3 light;
     ${signalGLSL}
     void main(){
       float i=float(gl_VertexID);
       float k=mod(i,9.);
       float age=rescueAge-arrival(position);
       vec3 p=position;
       float size;
       if(k<.5){
         float flash=exp(-6.*age*age);
         light=vec3(1.,.55,.16)*smoothstep(-.15,.13,age)*(.79+1.7*flash);
         size=43.+32.*flash;
       }else{
         float f=fract(.618*i);
         float a=max(0.,age-.16*(k-1.));
         float turn=i*2.4+.68*a;
         p.xz+=(1.-exp(-a*1.25))*(2.+6.*f)*vec2(cos(turn),sin(turn));
         p.y+=a*(4.7+5.*fract(i*.291))+.9*a*a;
         light=mix(vec3(1.9,.89,.18),vec3(.27,1.3,1.6),step(.76,f));
         light*=smoothstep(0.,.26,a)*(1.-smoothstep(2.3,3.8,a));
         size=8.+7.*f;
       }
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
       gl_PointSize=clamp(size*112./max(1.,gl_Position.w),1.,84.);
     }`,
      fragmentShader: `
     varying vec3 light;
     void main(){
       vec2 p=2.*gl_PointCoord-1.;
       float r=dot(p,p);
       gl_FragColor=vec4(light*(2.1*exp(-62.*r)+.36*exp(-5.*r)),1.);
     }`,
    }),
  )
  lamps.name = 'Rising lanterns'
  lamps.frustumCulled = false
  lamps.visible = false
  return lamps
}

// A terraced citadel with open water under the viaducts. Model the entire
// skyline in the sea frame, so the bridges read in elevation from the skiff.
function city(signal: { value: number }) {
  const pieces: T.BufferGeometry[] = []
  const beacons: number[] = []
  const slate = 0x114156,
    deep = 0x08273c,
    pearl = 0x99dcca,
    gold = 0xffad3d,
    lit = 0xffdc88,
    glass = 0x00afbb
  const V = T.Vector3
  function place(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    const c = new T.Color(color)
    const p = g.attributes.position
    const data = new Float32Array(p.count * 3),
      props = new Float32Array(p.count * 3)
    const enamel = color === glass,
      metal = color === gold
    const rough = metal ? 0.32 : enamel ? 0.24 : color === pearl ? 0.47 : 0.71
    g.computeBoundingBox()
    const box = g.boundingBox!
    for (let i = 0; i < p.count; i++) {
      const ao =
        color === lit
          ? 1
          : T.MathUtils.lerp(
              0.53,
              1,
              T.MathUtils.smoothstep(p.getY(i) - box.min.y, 0, Math.min(6, box.max.y - box.min.y)),
            )
      data[i * 3] = ao * c.r
      data[i * 3 + 1] = ao * c.g
      data[i * 3 + 2] = ao * c.b
      props[i * 3] = rough
      props[i * 3 + 1] = metal ? 0.72 : 0.04
      props[i * 3 + 2] = color === lit ? 2.45 : enamel ? 0.09 : 0
    }
    g.setAttribute('albedo', new T.BufferAttribute(data, 3))
    g.setAttribute('finish', new T.BufferAttribute(props, 3))
    pieces.push(g.translate(x, y, z))
  }
  function drum(x: number, z: number, y: number, r: number, top: number, h: number, color: number, n = 16) {
    const drum = new T.CylinderGeometry(top, r, h, n)
    if (color === deep && h > 6) {
      const uv = drum.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, -2 - uv.getX(i) * Math.round(3.8 * r))
        uv.setY(i, uv.getY(i) * Math.ceil(h / 2.2))
      }
    }
    if (color === lit && top === r) {
      // Reserve U above 1 for lantern galleries. Two narrow arched windows
      // fit between consecutive columns, including across the wrap seam.
      const uv = drum.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, 2 + uv.getX(i) * (n === 28 ? 24 : 16))
    }
    place(drum, color, x, y + h * 0.5, z)
  }
  function palace(x: number, z: number, y: number, r: number, h: number, royal = false) {
    const n = royal ? 28 : 14
    const shaft = (bottom: number, top: number, base: number, len: number, tone: number) =>
      drum(x, z, y + base, r * bottom, r * top, len, tone, n)
    // A splayed buttress, dark recessed nave and a projecting lantern.
    shaft(1.34, 0.94, 0, h * 0.32, slate)
    shaft(1.02, 0.9, h * 0.25, h * 0.49, deep)
    shaft(1.13, 1, h * 0.26, h * 0.047, gold)
    shaft(0.86, 1.13, h * 0.68, h * 0.1, pearl)
    shaft(1.04, 1.04, h * 0.78, h * 0.16, lit)
    shaft(1.09, 1.19, h * 0.94, h * 0.06, slate)
    shaft(1.21, 1.12, h, r * 0.19, gold)
    const count = royal ? 12 : 8
    for (let j = 0; j < count; j++) {
      const a = (tau * j) / count,
        s = Math.sin(a),
        c = Math.cos(a)
      const pilaster = new T.BoxGeometry(r * 0.22, h * 0.93, r * 0.24)
      place(
        pilaster.rotateX(-0.08).rotateY(a),
        j % 2 === 0 ? pearl : slate,
        x + s * r * 1.02,
        y + h * 0.5,
        z + c * r * 1.02,
      )
      if (r > 5) {
        place(
          new T.BoxGeometry(r * 0.126, h * 0.22, 0.62).rotateY(a),
          lit,
          x + r * Math.sin(a + Math.PI / count) * 0.97,
          y + h * 0.51,
          z + r * Math.cos(a + Math.PI / count) * 0.97,
        )
      }
    }
    const cap = y + h + 0.17 * r
    place(
      new T.SphereGeometry(1, n, 9, 0, tau, 0, Math.PI / 2).scale(1.11 * r, 1.5 * r, 1.11 * r),
      royal ? gold : glass,
      x,
      cap,
      z,
    )
    if (royal || r > 6) {
      for (let j = 0; j < (royal ? 10 : 6); j++) {
        const rib = new T.TorusGeometry(1.12 * r, 0.047 * r, 4, 9, Math.PI * 0.5)
        place(rib.scale(1, 1.34, 1).rotateY((j * tau) / (royal ? 10 : 6)), royal ? pearl : gold, x, cap, z)
      }
    }
    shaft(0.28, 0.18, 1.55 * r + h, 0.38 * r, gold)
    shaft(0.15, 0.016, 1.9 * r + h, 1.04 * r, lit)
    beacons.push(x, y + h + 2.94 * r, z)
  }
  // Each arch has a deep soffit, a narrow gold moulding on the face and
  // continuous coping above. Leave genuine negative space under the span.
  function viaduct(x: number, z: number, y: number, w: number, rise: number) {
    const shape = new T.Shape()
    shape.moveTo(-w, 0)
    shape.bezierCurveTo(-w, rise * 1.32, w, rise * 1.32, w, 0)
    shape.lineTo(w, rise + 2)
    shape.lineTo(-w, rise + 2)
    shape.closePath()
    place(
      new T.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 12 }),
      pearl,
      x,
      y,
      z - 3,
    )
    const arc = new T.CubicBezierCurve3(
      new V(-w, 0, 0),
      new V(-w, rise * 1.32, 0),
      new V(w, rise * 1.32, 0),
      new V(w, 0, 0),
    )
    place(new T.TubeGeometry(arc, 18, 1.04, 6), gold, x, y, z + 3)
    place(new T.BoxGeometry(w * 2, 1.6, 7.5), gold, x, y + rise + 2.45, z)
  }
  // Buried foundations and the breakwater. Deliberately leave the front
  // of the basin low so that the central portico is visible through the gate.
  drum(0, 0, -12, 45, 67, 11, deep, 56)
  drum(0, 0, -3, 67, 66, 3, glass, 56)
  drum(0, -13, -2, 46, 42, 14, slate, 48)
  drum(0, -13, 10, 42, 43, 2, gold, 48)
  drum(0, -12, 11, 24, 19, 12, deep, 32)
  drum(0, -12, 22, 20, 21, 2, pearl, 32)
  for (let j = 0; j < 16; j++) {
    const a = (tau * j) / 16,
      x = 60 * Math.sin(a),
      z = 60 * Math.cos(a)
    const h = 4 + 8 * (1 - Math.cos(a))
    drum(x, z, -8, 8, 6, h + 8, slate, 10)
    drum(x, z, h - 1, 6.6, 7, 1.9, gold, 10)
    if (z < 11) palace(x, z, h, 4.4, 16 + 6 * Math.sin(a * 3))
    else {
      drum(x, z, h, 2.3, 1.6, 3, lit, 8)
      beacons.push(x, h + 3, z)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 42
    drum(x, 2, 0, 15, 11, 13, deep)
    drum(x, 2, 11, 11, 13, 3, pearl)
    palace(x, 2, 14, 8, side > 0 ? 35 : 41)
    palace(side * 23, -26, 12, 7, side > 0 ? 51 : 43)
    palace(side * 19, 2, 12, 4.8, 26)
    viaduct(side * 32, 26, 3, 14, 11)
    for (const r of [20, 47]) {
      drum(side * r, 26, -5, 6.9, 5.4, 23, slate)
      palace(side * r, 26, 17, r === 20 ? 4.1 : 5.1, r === 20 ? 12 : 18)
    }
  }
  viaduct(0, 26, 2, 19, 17)
  palace(0, -12, 24, 14, 45, true)
  for (let j = 0; j < 4; j++) {
    const a = (tau * j) / 4 + Math.PI * 0.25
    palace(17 * Math.sin(a), 17 * Math.cos(a) - 12, 23, 3.8, 34)
  }
  // Distant settlements share the existing static buffer and shadow bake.
  // Their tiers descend into the trench behind the palace.
  for (let i = 0; i < 43; i++) {
    const row = i % 2
    const x = (i - 21) * 5.9,
      z = -90 - row * 39 + 8 * Math.sin(1.9 * i)
    const r = 2.3 + 1.76 * (1 + Math.sin(i * 5.14))
    const h = 88 + 25 * Math.cos(i * 0.84) + 18 * row - 17 * Math.exp((-x * x) / 500)
    drum(x, z, -91, r * 1.35, r, h, deep, 9)
    drum(x, z, h - 91, r, r * 0.7, 3.8, slate, 9)
    drum(x, z, h - 87.2, r * 0.66, 0.27, 6 + 3 * Math.cos(i), glass, 8)
    if (i % 3 === 0) drum(x, z, h - 82, 0.42, 0.05, 6, lit, 6)
  }
  const cityGeo = mergeGeometries(pieces)
  cityGeo.rotateY(-0.17).translate(0, -78, 61)
  const skyline = submerged(cityGeo, 400, signal)
  skyline.rotation.copy(oceanFrame().rotation)
  skyline.name = 'Atlantis'
  const lights = lanterns(beacons, signal)
  skyline.add(lights, convoy(signal))
  return { skyline, lights }
}
function solarSystem(scene: T.Scene) {
  // Celestial backdrop, with deliberately exaggerated angular sizes.
  const planets = [
    [-0.192, 0.169, 20, 0xab9988], // Mercury
    [-0.85, 0.254, 52, 0xdaa879], // Saturn
    [-1.3, 0.21, 47, 0xd89546], // Venus
    [1.49, 0.29, 114, 0xd2a17c], // Jupiter
    [1.83, 0.45, 49, 0xca4925], // Mars
    [2.6, 0.27, 53, 0x66bec7], // Uranus
    [-2.34, 0.38, 54, 0x2351bf], // Neptune
  ]
  const sphere = new T.SphereGeometry(1, 56, 32)
  // Work in each planet's equatorial frame. The same light casts the
  // globe's shadow over the rings and the rings' shadow over the globe.
  const sunlight = `const vec3 sun=vec3(.65,-.57,.5);
   float ringDensity(float r,float width){
     float gap=smoothstep(0.,width+.018,abs(r-1.84)-.023);
     float ribbons=.08*cos(112.*r)*(1.-smoothstep(.012,.044,width));
     return gap*(.65+.19*sin(17.*r)+ribbons)*smoothstep(1.29,1.46,r)*(1.-smoothstep(2.04,2.14,r));
   }`
  const material = new T.ShaderMaterial({
    uniforms: { tex: u.tex, time: u.time, base: { value: new T.Color() }, kind: { value: 0 } },
    vertexShader: `varying vec3 N,V;
     void main(){
       N=normal;
       vec4 p=modelMatrix*vec4(position,1.);
       V=(cameraPosition-p.xyz)*mat3(modelMatrix);
       gl_Position=projectionMatrix*viewMatrix*p;
     }`,
    fragmentShader: `varying vec3 N,V;uniform sampler2D tex;uniform vec3 base;uniform float kind,time;
     ${sunlight}
     float n(vec2 uv){return texture2D(tex,uv/256.).r;}
     float f(vec2 a){return .53*n(a)+.27*n(2.1*a)+.13*n(4.33*a)+.07*n(9.4*a);}
     void main(){
       vec3 norm=normalize(N),eye=normalize(V),L=normalize(sun);
       vec2 uv=norm.xy*3.2+norm.z*vec2(.82,1.1);
       float g=f(uv);
       vec3 c=pow(base,vec3(.455))*(.69+g*.57);
       float mu=dot(norm,L);
       float day=smoothstep(-.12,.16,mu);
       float rim=1.-clamp(dot(norm,eye),0.,1.);
       float castShadow=0.;
       vec3 air=vec3(.86,.56,.34);
       if(kind==2.||kind==4.){
         float lat=norm.y+(g-.5)*.083;
         float belt=f(vec2(.45*uv.x,lat*16.));
         float bands=.5+.5*cos(lat*23.+belt*3.4);
         c*=.69+.23*bands+.25*belt;
         c=mix(c,vec3(1.,.89,.71),smoothstep(.4,.79,belt)*.64);
         if(kind==2.){
           float r=length(norm.xz-L.xz*(norm.y/L.y));
           castShadow=ringDensity(r,fwidth(r))*step(0.,norm.y);
         } else {
           float storm=length((norm.xy-vec2(.34,-.29))*vec2(4.9,10.))+.21*(g-.5);
           c=mix(c,vec3(.87,.35,.18),.82*(1.-smoothstep(.4,1.,storm)));
         }
       }else if(kind>=6.){
         c*=.87+.22*f(vec2(uv.x*.68,uv.y*4.));
         air=vec3(.31,.74,1.);
       }else c*=.68+.69*f(uv*5.);
       c*=.11+day*(.21+.75*sqrt(max(0.,mu)))*(1.-.74*castShadow);
       c+=air*rim*rim*(.075+.47*day)+vec3(.58,.79,1.)*pow(rim,6.)*(.1+.49*day);
       gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(c,1.)));
     }`,
  })
  planets.forEach(([yaw, pitch, radius, color], index) => {
    const i = index + 1
    const mat = material.clone()
    mat.uniforms.tex = u.tex
    mat.uniforms.time = u.time
    mat.uniforms.base.value.setHex(color)
    mat.uniforms.kind.value = i
    const orb = new T.Mesh(sphere, mat)
    orb.name = ['Mercury', 'Saturn', 'Venus', 'Jupiter', 'Mars', 'Uranus', 'Neptune'][index]
    orb.position.setFromSphericalCoords(890, Math.PI * 0.5 - pitch, Math.PI - yaw)
    orb.lookAt(0, 0, 0)
    orb.rotateZ(i === 2 ? 0.32 : i === 0 ? -0.34 : -0.09)
    orb.scale.setScalar(radius)
    scene.add(orb)
    if (i === 2) {
      orb.rotateX(-0.31)
      const rings = new T.RingGeometry(1.29, 2.14, 112).rotateX(Math.PI * 0.5)
      const band = new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexShader: `varying vec3 q;
         void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 q;
         ${sunlight}
         void main(){
           float r=length(q);
           float coverage=ringDensity(r,fwidth(r));
           if(coverage<.035)discard;
           vec3 L=normalize(sun);
           float shadow=length(q-L*min(0.,dot(q,L)));
           float light=.17+.83*smoothstep(.92,1.07,shadow);
           vec3 c=mix(vec3(.63,.41,.24),vec3(1.,.89,.71),coverage);
           gl_FragColor=sRGBTransferEOTF(vec4(c*light*(.36+.86*coverage),1.));
         }`,
      })
      orb.add(new T.Mesh(rings, band))
    }
  })
  return earthSystem(scene, sphere)
}

export function cosmos(scene: T.Scene, world: T.Mesh) {
  const shell = world.material as T.ShaderMaterial
  const signal = { value: -1 }
  const { skyline, lights } = city(signal)
  // A denser, scattering back wall behind the city, a clear rippled front shell.
  const deep = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: shell.vertexShader,
    uniforms: { ...u, rescueAge: signal },
    fragmentShader: `varying vec3 n;uniform sampler2D tex;uniform float time,rescueAge;
   float noise2(vec2 a){return texture2D(tex,a/256.).r;}
   float fbm(vec2 a){
     mat2 m=mat2(1.74,1.14,-1.14,1.74);
     return .51*noise2(a)+.26*noise2(m*a)+.15*noise2(m*m*a)+.08*noise2(m*m*m*a);
   }
   void main(){
     // Break the distant side into submerged shelves, lagoons and blue
     // channels. Low frequencies determine coastlines, finer ones the coral.
     vec3 q=normalize(n);
     vec2 uv=vec2(dot(q,vec3(.923,0.,.385)),dot(q,vec3(-.267,.725,.637)));
     // Stereographic coordinates keep coral channels from mirroring at the limb.
     float z=dot(q,vec3(-.265,-.689,.674));
     vec2 chart=uv/(1.-z*.67);
     vec2 b=chart*6.55+vec2(18.,7.);
     float warp=fbm(b*1.64);
     float grain=fbm(b*12.+warp*4.);
     // Keep high-contrast shelves at the rim. The cobalt trench behind
     // Atlantis separates the lit skyline and the shark patrol from the reef.
     float trench=1.-smoothstep(.26,.925,length(uv+vec2(0.,.17)));
     float depth=fbm(b+1.31*warp)+.09*grain-.19*trench;
     float shelf=smoothstep(.55,.63,depth);
     float ridge=smoothstep(.63,.65,depth);
     float sand=exp(-abs(depth-.64)*112.);
     float bay=smoothstep(.68,.74,depth);
     float shaft=fbm(vec2(chart.x*20./(1.34-chart.y*.25)+time*.051,chart.y*1.02+.16*warp));
     float sun=max(0.,.57+.39*uv.y-.21*uv.x);
     vec3 color=mix(vec3(.002,.06,.17),vec3(.025,.56,.7),.15+.64*sun+warp*.27);
     color=mix(color,vec3(.01,.73,.74),shelf*.86);
     color=mix(color,vec3(.02,.28,.27)*(.42+1.45*grain),ridge*.87);
     color+=vec3(.34,.45,.18)*sand*(.38+grain*.75);
     color=mix(color,vec3(.06,.72,.66),bay*.79);
     color=mix(color,vec3(.016,.165,.35),trench*(.34-.29*uv.y));
     color+=vec3(.29,.71,.88)*pow(shaft,4.)*(.56+sun);
     color+=vec3(.09,.38,.48)*pow(sun,4.);
     if(rescueAge>=0.){
       // Looking out through the far hemisphere from the lagoon. The
       // thin shafts change with the ripples, the sun stays upper left.
       float head=clamp(.52+.79*uv.y-.26*uv.x,0.,1.);
       float ray=fbm(vec2(37.*(uv.x+.31)/(1.63-uv.y)+.19*time,.055*time+.24*warp));
       vec3 light=vec3(.009,.31,.49)*head*head;
       vec3 water=vec3(.006,.066,.19)+light+vec3(.13,.48,.58)*head*pow(ray,2.);
       color=mix(water,color,.065);
     }
     gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(color,1.)));
   }`,
  })
  world.add(new T.Mesh(world.geometry, deep), skyline)
  shell.transparent = true
  shell.depthWrite = false
  world.renderOrder = -2
  const whale = swimmer(true, world.position),
    shark = swimmer(false, world.position)
  const sea = oceanFrame()
  // Below mirror resolution the fish and reef details alias. Preserve the
  // whole globe, city and coastline in the reflected image.
  sea.userData.omitInMirror = true
  world.add(sea)
  sea.add(barrierReefs())
  const swim = marineLife(sea)

  const routes = [
    { phase: -0.54, radius: 128, y: 105, size: 146 },
    { phase: -1.23, radius: 132, y: 84, size: 68 },
    { phase: 2.4, radius: 107, y: 139, size: 95 },
    { phase: 1.47, radius: 101, y: 98, size: 72 },
    ...Array.from({ length: 12 }, (_, i) => ({
      phase: 4.23 + i * 0.49,
      radius: 152 + 12 * Math.sin(i * 3),
      y: 53 + 27 * Math.cos(i * 3.8),
      size: 20 + 6 * (i % 3),
    })),
  ]
  const pod = routes.map((_, i) => (i < 4 ? whale : shark).clone())
  sea.add(...pod)
  const axis = new T.Vector3(...strikeAxis).normalize()
  const radial = new T.Vector3()
  const pressure = { height: 0, alarm: 0 }
  const orbit = solarSystem(scene)
  return (t: number, ending = -1) => {
    lights.visible = ending >= rescueStart && finaleClock(ending) < cut
    signal.value = ending >= rescueStart ? ending - rescueStart : -1
    orbit(t)
    if (finaleClock(ending) >= cut && finaleClock(ending) < escapeCut) return
    swim(t)
    pod.forEach((fish, i) => {
      const path = routes[i],
        phase = path.phase + t * (i < 2 ? 0.068 : i < 4 ? 0.046 : 0.114)
      fish.position.set(
        path.radius * Math.sin(phase),
        path.y + 6 * Math.sin(phase * 2),
        path.radius * Math.cos(phase),
      )
      fish.rotation.set(
        i < 4 ? 0.42 + 0.14 * Math.cos(phase * 2) : 0.13,
        phase,
        0.1 * Math.cos(phase * 2),
        'YXZ',
      )
      // Sample in the same world-aligned frame as the crater. Large
      // swimmers sound before contact. Smaller hunters bank more sharply.
      const clock = u.meteor.value.z
      if (clock > 0 && clock < contact + oceanDuration) {
        radial.copy(fish.position).normalize().applyQuaternion(sea.quaternion)
        const cosine = radial.dot(axis)
        sampleSurge(waveProfile, cosine, pressure)
        const warning =
          T.MathUtils.smoothstep(cosine, 0.2, 0.9) *
          T.MathUtils.smoothstep(clock, 0, contact) *
          (1 - T.MathUtils.smoothstep(clock, contact, contact + 1.35))
        const reaction = Math.max(warning, pressure.alarm)
        const radius = fish.position.length()
        const limit = 245 + tideOffset(radial) + Math.min(0, pressure.height) - path.size * 0.6
        fish.position.setLength(Math.min(limit, radius - (i < 4 ? 23 : 14) * reaction))
        fish.rotation.z -= (i < 4 ? 0.21 : 0.49) * reaction
        fish.rotation.y += (i % 2 ? -1 : 1) * reaction * (i < 4 ? 0.11 : 0.28)
      }
      fish.scale.setScalar(path.size)
    })
  }
}
