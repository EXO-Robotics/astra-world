import { sequence } from '../core/timing.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/surfaces.ts'

const V = T.Vector3
// Multi-scale oxidation and abrasion. Pack pigment and roughness in
// separate channels so scratches also break up specular highlights.
const size = 512
const sample = sequence(85492)
const grain = new Uint8Array(size * size * 4)
const pits = new Uint8Array(size * size * 4)
for (let i = 0; i < size * size; i++) {
  const x = i % size,
    y = Math.floor(i / size)
  const cloud = Math.sin(x * 0.071 + Math.sin(y * 0.14) * 2) + Math.cos(y * 0.032 + Math.sin(x * 0.11))
  const scratch = (y % 37 === 0 && Math.sin(0.057 * x + y) > 0) || sample() < 0.018
  const stain = Math.max(0, cloud - 0.7) * 0.32 + sample() * 0.16
  const v = scratch ? 90 : 250 - stain * 190
  grain.set([v, v * 0.986, v * 0.94, 255], i * 4)
  pits.set([v, Math.min(255, 86 + stain * 222 + (scratch ? 80 : 0)), 0, 255], i * 4)
}
function texture(data: Uint8Array) {
  const t = new T.DataTexture(data, size, size)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(3, 1)
  t.generateMipmaps = true
  t.minFilter = T.LinearMipMapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
const pigment = texture(grain),
  wear = texture(pits)
pigment.colorSpace = T.SRGBColorSpace
wear.colorSpace = T.NoColorSpace
const metal = (color: number, metalness = 0.77, roughness = 0.78) =>
  new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    map: pigment,
    roughnessMap: wear,
    bumpMap: wear,
    bumpScale: 0.018,
  })
const gold = metal(0xffb94e, 0.86, 0.55),
  white = metal(0xfff3e1, 0.21, 0.89),
  dark = metal(0x353948, 0.53, 0.99),
  bronze = metal(0xb06331, 0.78, 0.77)
const filament = (color: number, intensity: number) => {
  const m = new T.MeshBasicMaterial({ color })
  m.color.multiplyScalar(intensity)
  return m
}
// Analytic strip lights and cavity shading in the moving carrier's own
// coordinates. No shadow cube per lamp. Wear modulates the specular lobe.
function bayFinish(color: number, metalness: number, roughness: number) {
  const m = metal(color, metalness, roughness)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hatch = u.hatch
    shader.uniforms.bounce = u.bounce
    shader.vertexShader =
      'varying vec3 bayPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bayPos=position;')
    shader.fragmentShader =
      'varying vec3 bayPos;uniform float hatch,bounce;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     vec3 P=vec3(abs(bayPos.x),bayPos.y,bayPos.z);
     vec3 N=inverseTransformDirection(normal,viewMatrix);
     vec3 eye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
     N.x*=sign(bayPos.x);eye.x*=sign(bayPos.x);
     float az=abs(mod(P.z+8.14,2.69)-.135);
     float ribs=1.-.59*exp(-abs(az-.14)*8.);
     float vent=exp(-abs(P.x-4.1)*1.4-abs(P.y+.29)*1.8);
     float deck=1.-smoothstep(-.34,-.28,P.y);
     float seam=abs(fract(P.z)-.5);
     float ao=ribs*(1.-.69*vent)*(1.-.55*deck*smoothstep(.36,.5,seam));
     vec3 chassis=mix(diffuseColor.rgb,vec3(.24,.27,.31),.22);
     vec3 emission=vec3(0.);
     for(int k=0;k<3;k++){
       vec3 source=k==0?vec3(4.28,2.68,P.z):k==1?vec3(3.42,.88,P.z):vec3(1.88,5.71,P.z);
       vec3 tint=k==1?vec3(2.5,.59,.106):vec3(.18,.88,1.55);
       vec3 L=source-P;
       float dist=dot(L,L);
       L=normalize(L);
       float spec=pow(max(0.,dot(N,normalize(L+eye))),mix(98.,12.,roughnessFactor));
       emission+=tint*(chassis*(.08+.74*max(0.,dot(N,L)))+spec*.68)/(.56+dist);
     }
     float gateway=length(vec2(P.x,(P.y-2.38)*1.136));
     float ring=exp(-3.7*abs(gateway-3.93)-abs(P.z+7.7));
     vec3 spill=vec3(1.,.22,.033)*bounce*hatch*exp(-.21*(P.z+8.))*(.27+max(0.,-N.z));
     outgoingLight=ao*(outgoingLight*.39+emission+chassis*spill+vec3(.02,.43,.74)*ring);
     #include <opaque_fragment>
   `,
      )
  }
  return m
}
const light = filament(0xffbf68, 3.3),
  blue = filament(0x41dcff, 1.85)
// Bake static parts into a single draw per finish.
function kit() {
  const parts = new Map<T.Material, T.BufferGeometry[]>()
  function put(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, angle = 0) {
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m)!.push((g.index ? g.toNonIndexed() : g).rotateY(angle).translate(x, y, z))
  }
  function ring(r: number, t: number, m: T.Material, y: number) {
    put(new T.TorusGeometry(r, t, 7, 64).rotateX(Math.PI / 2), m, 0, y)
  }
  function tube(points: T.Vector3[], radius: number, m: T.Material) {
    put(new T.TubeGeometry(new T.CatmullRomCurve3(points), Math.ceil(points.length * 1.55), radius, 8), m)
  }
  function build() {
    const group = new T.Group()
    parts.forEach((gs, m) => group.add(new T.Mesh(mergeGeometries(gs), m)))
    return group
  }
  return { put, ring, tube, build }
}
const cyl = (r: number, b: number, h: number) => new T.CylinderGeometry(r, b, h, r < 0.25 ? 12 : 48)
const box = (x: number, y: number, z: number) => new T.BoxGeometry(x, y, z)

export { wear, V, metal, gold, white, dark, bronze, filament, light, blue, bayFinish, kit, cyl, box }
