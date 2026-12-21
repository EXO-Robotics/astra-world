import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/surfaces.ts'

const V = T.Vector3

// Centrelines in metres, from the skirt through the hooked tip. Some arms
// reach out of the reef towards the sun, others fold beneath the mantle.
const paths = [
  [
    [-7, -3, 0],
    [-15, -11, -4],
    [-25, -13, -5],
    [-31, -8, -3],
    [-36, 0, 1],
    [-43, 2, 4],
    [-46, -3, 5],
    [-43, -5, 4],
    [-41, -3, 4],
  ],
  [
    [-6, -4, -6],
    [-11, -16, -11],
    [-24, -23, -14],
    [-35, -25, -11],
    [-38, -31, -9],
    [-35, -35, -7],
    [-31, -33, -6],
    [-32, -31, -6],
  ],
  [
    [0, -4, -8],
    [1, -17, -15],
    [-7, -27, -19],
    [-18, -34, -17],
    [-19, -41, -12],
    [-15, -44, -8],
    [-12, -41, -9],
  ],
  [
    [6, -4, -5],
    [9, -15, -12],
    [21, -19, -16],
    [23, -29, -16],
    [29, -36, -14],
    [36, -35, -10],
    [38, -30, -7],
    [35, -29, -5],
  ],
  [
    [8, -3, 0],
    [16, -9, -1],
    [26, -11, 2],
    [34, -4, 4],
    [42, -3, 6],
    [45, -9, 11],
    [42, -14, 13],
    [38, -12, 14],
    [39, -10, 14],
  ],
  [
    [6, -4, 6],
    [13, -14, 10],
    [12, -23, 15],
    [18, -31, 18],
    [25, -32, 20],
    [28, -28, 17],
    [25, -26, 14],
    [24, -28, 13],
  ],
  [
    [1, -4, 8],
    [4, -14, 15],
    [1, -23, 21],
    [-1, -32, 24],
    [5, -38, 23],
    [12, -38, 21],
    [14, -33, 19],
    [11, -32, 18],
  ],
  [
    [-5, -4, 6],
    [-10, -14, 11],
    [-19, -16, 15],
    [-26, -13, 19],
    [-30, -16, 22],
    [-29, -22, 23],
    [-24, -23, 23],
    [-23, -19, 22],
    [-25, -18, 21],
  ],
]

export function giantOctopus() {
  const pieces: T.BufferGeometry[] = []
  function part(g: T.BufferGeometry, id: number) {
    const p = g.attributes.position
    g.setAttribute('part', new T.Float32BufferAttribute(new Float32Array(p.count).fill(id), 1))
    pieces.push(g)
  }
  // The mantle swells above the eyes and tapers into the head. Tilt its
  // upper half back so that the eyes stand clear of its silhouette.
  const mantle = new T.LatheGeometry(
    [
      [0, -10],
      [8, -9],
      [12.5, -6],
      [13, -3],
      [12, 1],
      [11, 6],
      [10.5, 9],
      [12, 12],
      [14, 16],
      [14.8, 21],
      [14.2, 25],
      [12.6, 29],
      [9.8, 32],
      [6, 34],
      [0, 35],
    ].map(([x, y]) => new T.Vector2(x, y)),
    32,
  )
  const p = mantle.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.93 * p.getZ(i) - 0.39 * Math.max(0, p.getY(i) - 4))
  mantle.computeVertexNormals()
  part(mantle, 0)
  for (const k of [-1, 1]) {
    part(new T.SphereGeometry(1, 16, 10).scale(5.45, 5.9, 5.4).translate(k * 8.5, 4, 5.1), 0)
    part(new T.SphereGeometry(1, 18, 10).scale(3.87, 3.58, 3.8).translate(k * 9.52, 4, 7.88), 1)
  }
  paths.forEach((path, i) => {
    const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new V(x, y, z)))
    const segments = 36,
      ring = 12
    const arm = new T.TubeGeometry(curve, segments, 1, ring)
    const pos = arm.attributes.position,
      uv = arm.attributes.uv
    const root = new V(),
      v = new V()
    for (let j = 0; j <= segments; j++) {
      const s = j / segments
      curve.getPointAt(s, root)
      const r = 0.16 + 4.72 * (1 - s) ** 1.29 + 0.79 * Math.exp(-135 * s * s)
      for (let k = 0; k <= ring; k++) {
        const n = j * (ring + 1) + k
        v.fromBufferAttribute(pos, n).sub(root).multiplyScalar(r).add(root)
        pos.setXYZ(n, v.x, v.y, v.z)
        // Wind paired rows of suckers around the underside, turning the
        // strip towards the light along the final curl.
        uv.setXY(n, s, k / ring + 0.24 * s + 0.07 * i)
      }
    }
    part(arm, 2 + i)
  })
  const skin = new T.ShaderMaterial({
    uniforms: { time: u.time, noiseMap: u.tex },
    vertexShader: `
    uniform float time;attribute float part;
    varying vec3 P,N,eye; varying vec2 skin;varying float kind;
    mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      kind=part;skin=uv;P=position;
      vec3 p=position,n=normal;
      if(part>1.5){
        float s=uv.x;
        float delay=time*1.43-s*4.5+part*2.38;
        float recoil=sin(time*1.02-s*2.7);
        // Wave down each arm. Apply the rotations to its normal as well,
        // keeping the attachment planted throughout mantle contraction.
        mat2 flex=turn(s*(.216*sin(delay)+.13*recoil));
        mat2 twist=turn(s*(.28*cos(delay*.81)+.14*sin(time*.53+part)));
        p.y+=4.; p.xy=flex*p.xy; p.yz=twist*p.yz; p.y-=4.;
        n.xy=flex*n.xy;n.yz=twist*n.yz;
      }else if(part<.5){
        float breath=sin(time*1.02)*smoothstep(9.,24.,p.y);
        p.xz*=1.+.073*breath;
        p.y-=1.25*breath;
      }
      vec4 wp=modelMatrix*vec4(p,1.);
      eye=cameraPosition-wp.xyz;N=mat3(modelMatrix)*n;
      gl_Position=projectionMatrix*viewMatrix*wp;
    }`,
    fragmentShader: `
    varying vec3 P,N,eye;varying vec2 skin;varying float kind;
    uniform float time;uniform sampler2D noiseMap;
    void main(){
      vec3 n=normalize(N),v=normalize(eye);
      float facing=abs(dot(n,v));
      float light=max(0.,dot(n,normalize(vec3(-.32,1.,.5))));
      vec2 q=(P.xy+P.z*vec2(.59,.19));
      float spot=texture2D(noiseMap,q*.0037).r;
      float mottling=texture2D(noiseMap,q*.00104).r*.78+spot*.22;
      float pulse=sin(.29*P.y-.21*P.x-time*.86);
      vec3 c=mix(vec3(.13,.008,.058),vec3(1.62,.21,.048),smoothstep(.21,.79,mottling+.12*pulse));
      c*=.52+light*.77+.13*facing;
      c+=vec3(1.36,.66,.21)*smoothstep(.78,.98,spot)*(.84+.32*pulse);
      c+=vec3(.24,.65,1.)*pow(1.-facing,3.)*.6;
      c+=vec3(1.,.36,.08)*pow(light,9.)*(.21+spot);
      if(kind>1.5){
        vec2 stripe=vec2(fract(skin.x*14.)-.5,abs(fract(skin.y)-.5)-.064);
        float disc=length(stripe*vec2(2.5,15.));
        c=mix(c,vec3(1.64,.76,.32),1.-smoothstep(.61,.92,disc));
        c*=.45+.55*smoothstep(.23,.5,disc);
      }else if(kind>.5){
        vec2 iris=vec2(abs(P.x)-9.9,P.y-4.);
        c=mix(vec3(2.7,1.16,.086),vec3(.04,.009,.021),smoothstep(2.3,3.4,length(iris)));
        c*=.008+.992*smoothstep(.87,1.02,length(iris*vec2(.36,.91)));
        c+=vec3(2.3,2.,1.74)*(1.-smoothstep(.35,.89,length(iris-vec2(.72,1.14))));
      }
      gl_FragColor=vec4(c,1.);
    }`,
  })
  const body = new T.Mesh(mergeGeometries(pieces), skin)
  body.name = 'Copper reef octopus'
  body.geometry.boundingSphere = new T.Sphere(new V(), 61)
  function swim(t: number) {
    const a = t * 0.184
    // Draw in water, then pulse upwards and drift back to the coral shelf.
    const jet = (0.5 + 0.5 * Math.cos(1.02 * t - 0.72)) ** 3
    body.position.set(-97 + 7 * Math.sin(a), 17 + 10 * Math.sin(a * 1.61) + 5 * jet, 154 + 3 * Math.cos(a))
    body.rotation.set(
      0.04 + 0.1 * Math.cos(1.02 * t),
      0.135 + 0.18 * Math.sin(a * 0.89),
      0.17 * Math.sin(a * 1.6) - 0.06 * jet,
      'YXZ',
    )
  }
  return { body, swim }
}
