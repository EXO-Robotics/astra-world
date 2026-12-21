import { oceanSamples, oceanDuration } from '../simulation/ocean-modes.ts'
import { tideGLSL } from '../simulation/gravity-anomaly.ts'
import { contact, strikeAxis } from '../simulation/meteor.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/surfaces.ts'
import { giantOctopus } from './octopus.ts'
import { pelagic } from './pelagic.ts'

const tau = Math.PI * 2
const V = T.Vector3

// The sea has its own local vertical. +Z points towards the near hemisphere.
// These are paths inside the globe, independent of the player's view.
export const oceanOrientation = new T.Euler(0.76, -0.396, 0, 'YXZ')
export function oceanFrame() {
  const frame = new T.Group()
  frame.rotation.copy(oceanOrientation)
  return frame
}

export function sharkGeometry() {
  // Cross sections along the spine. Separate heights and widths keep
  // the head broad and the caudal peduncle narrow in profile.
  const body = new T.LatheGeometry(
    [
      [0, -0.429],
      [0.016, -0.41],
      [0.02, -0.36],
      [0.035, -0.27],
      [0.056, -0.16],
      [0.086, 0.01],
      [0.096, 0.115],
      [0.094, 0.19],
      [0.084, 0.254],
      [0.066, 0.326],
      [0.045, 0.386],
      [0.017, 0.451],
      [0, 0.466],
    ].map(([r, x]) => new T.Vector2(r, x)),
    24,
  ).rotateZ(-Math.PI / 2)
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    p.setY(
      i,
      p.getY(i) + 0.006 + 0.011 * Math.sin((x + 0.14) * 7) - 0.012 * T.MathUtils.smoothstep(x, 0.31, 0.46),
    )
    p.setZ(i, p.getZ(i) * 0.84)
  }
  body.computeVertexNormals()
  const fins: number[] = []
  // A raised spine on each fin catches the light as the shark banks.
  function fin(ridge: number[], outline: number[][]) {
    outline.forEach((a, j) => fins.push(...a, ...outline[(j + 1) % outline.length], ...ridge))
  }
  for (const side of [-1, 1]) {
    fin(
      [-0.029, 0.142, 0.011 * side],
      [
        [0.084, 0.082, 0],
        [0.04, 0.151, 0],
        [-0.035, 0.219, 0],
        [-0.082, 0.24, 0],
        [-0.066, 0.175, 0],
        [-0.068, 0.137, 0],
        [-0.103, 0.075, 0],
      ],
    )
    fin(
      [-0.44, 0.016, 0.012 * side],
      [
        [-0.365, 0.011, 0],
        [-0.427, 0.122, 0],
        [-0.508, 0.195, 0],
        [-0.548, 0.205, 0],
        [-0.497, 0.113, 0],
        [-0.478, 0.048, 0],
        [-0.478, -0.035, 0],
        [-0.539, -0.135, 0],
        [-0.497, -0.124, 0],
        [-0.374, -0.024, 0],
      ],
    )
    fin(
      [0.059, -0.071, 0.129 * side],
      [
        [0.175, -0.025, 0.042 * side],
        [0.126, -0.052, 0.128 * side],
        [-0.038, -0.143, 0.258 * side],
        [-0.09, -0.156, 0.254 * side],
        [0.002, -0.073, 0.135 * side],
        [0.029, -0.035, 0.043 * side],
      ],
    )
    fin(
      [-0.196, -0.044, 0.04 * side],
      [
        [-0.134, -0.028, 0],
        [-0.255, -0.07, 0.077 * side],
        [-0.211, -0.024, 0.018 * side],
      ],
    )
  }
  fin(
    [-0.29, 0.046, 0.005],
    [
      [-0.236, 0.03, 0],
      [-0.31, 0.079, 0],
      [-0.331, 0.013, 0],
    ],
  )
  const foil = new T.BufferGeometry()
  foil.setAttribute('position', new T.Float32BufferAttribute(fins, 3))
  foil.computeVertexNormals()
  body.deleteAttribute('uv')
  return mergeGeometries([body.toNonIndexed(), foil])
}
function shark(center: T.Vector3) {
  const skin = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: u.time, center: { value: center } },
    vertexShader: `uniform float time;uniform vec3 center;varying vec3 v,N,D;varying float fog;
   void main(){
     v=position;
     float phase=1.96*time+position.x*5.+modelMatrix[3].x*.015;
     float sway=pow(max(0.,.27-v.x),2.)*.16;
     vec3 p=v+vec3(.027*sway,sway*.045,sway*sin(phase));
     N=normalize(mat3(modelMatrix)*normal);
     vec4 wp=modelMatrix*vec4(p,1.);
     D=cameraPosition-wp.xyz;
     fog=1.-smoothstep(-48.,101.,dot(wp.xyz-center,normalize(cameraPosition-center)));
     gl_Position=projectionMatrix*viewMatrix*wp;
   }`,
    fragmentShader: `varying vec3 v,N,D;varying float fog;
   void main(){
     float flank=v.y+.014+.014*sin(v.x*10.);
     float white=1.-smoothstep(-.019,.005,flank);
     float fins=step(.081,abs(v.z))+step(v.x,-.413);
     vec3 c=mix(vec3(.012,.036,.079),vec3(.27,.54,.68),1.-smoothstep(.01,.128,flank));
     c=mix(c,vec3(.88,.97,1.),white*(1.-min(fins,1.)));
     c=mix(c,vec3(.015,.085,.14),min(1.,fins)*.86);
     float gills=0.;
     for(int i=0;i<5;i++){
       float x=v.x-.196-.016*float(i)+v.y*v.y*4.;
       gills+=exp(-x*x*43000.)*(1.-smoothstep(.018,.039,abs(v.y-.007)));
     }
     c*=1.-.86*min(1.,gills);
     float mouth=abs(v.y+.036-.034*smoothstep(.32,.432,v.x));
     c*=1.-.93*(1.-smoothstep(.001,.005,mouth))*smoothstep(.29,.31,v.x);
     float eye=length((v.xy-vec2(.337,.015))*vec2(.83,1.));
     c=mix(c,vec3(.98,.83,.44),1.-smoothstep(.01,.014,eye));
     c=mix(c,vec3(.001,.009,.024),1.-smoothstep(.006,.01,eye));
     float rim=pow(max(0.,1.-abs(dot(normalize(N),normalize(D)))),3.);
     c+=vec3(.27,.81,1.)*rim*.54;
     c+=vec3(.21,.49,.59)*smoothstep(.085,.113,v.y)*max(0.,N.y);
     c=mix(c,vec3(.025,.44,.67),.38*fog);
     gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(c,1.)));
   }`,
  })
  return new T.Mesh(sharkGeometry(), skin)
}

// A manta's leading edge is stiff near the head. The wing tips and
// trailing edge lag the beat, with a separate wave travelling down the tail.
function manta() {
  const disc = new T.PlaneGeometry(1, 1, 20, 32)
  const p = disc.attributes.position
  for (let i = 0; i < p.count; i++) {
    const s = p.getY(i) * 2,
      wing = Math.abs(s),
      along = p.getX(i) + 0.5
    const leading =
      0.29 - 0.19 * wing ** 1.6 - 0.13 * wing ** 7 + 0.035 * Math.exp(-((wing - 0.15) ** 2) * 200)
    const back = leading - 0.63 * (1 - wing) ** 1.38 - 0.027 * Math.sin(wing * Math.PI)
    const bulge = Math.cos(wing * Math.PI * 0.5) * Math.sin(along * Math.PI)
    p.setXYZ(i, T.MathUtils.lerp(back, leading, along), 0.09 * bulge ** 3 + 0.05 * wing ** 3, s * 0.5)
  }
  disc.computeVertexNormals()
  const tail = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new V(-0.22, 0, 0),
      new V(-0.4, 0, 0),
      new V(-0.6, 0.034, 0.01),
      new V(-0.89, 0.043, 0),
    ]),
    16,
    0.009,
    5,
  )
  const lobes = [1, -1].map(
    (side) =>
      new T.TubeGeometry(
        new T.CatmullRomCurve3([
          new V(0.216, 0.02, 0.083 * side),
          new V(0.345, 0.013, 0.077 * side),
          new V(0.398, -0.021, 0.045 * side),
        ]),
        8,
        0.022,
        6,
      ),
  )
  const skin = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { time: u.time },
    vertexShader: `uniform float time;varying vec3 v;
     void main(){
       v=position;
       float phase=time*1.68+.015*modelMatrix[3].x;
       vec3 p=v;
       p.y+=pow(abs(v.z)*2.,1.6)*.21*sin(phase+v.x*2.6-abs(v.z)*2.5);
       p.z+=max(0.,-v.x-.33)*.14*cos(phase+v.x*4.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `uniform float time;varying vec3 v;
     void main(){
       float wing=abs(v.z);
       float stripe=abs(v.x-.15+wing*.45);
       float dots=smoothstep(.76,.94,sin(v.x*130.+wing*88.)*cos(wing*91.));
       float shoulder=exp(-abs(stripe-.038)*47.)*smoothstep(.01,.18,wing);
       vec3 col=mix(vec3(.006,.012,.07),vec3(.078,.16,.38),wing*1.8);
       col+=vec3(.45,.91,1.)*(.9*dots+.68*shoulder+.7*smoothstep(.417,.5,wing));
       // Light races over the flexing back, leaving the nose,
       // cephalic fins and spotted leading edge legible through the ocean.
       float arc=v.x+.12*cos(7.*wing+time*.63);
       float bands=sin(48.*arc-time*1.9)+.57*cos(93.*wing+12.*v.x+time*1.3);
       float caustic=exp(-5.*abs(bands));
       float flank=exp(-27.*abs(wing-.085))*smoothstep(-.22,.16,v.x);
       col+=vec3(.16,.57,.69)*(.39*caustic+.57*flank);
       col+=vec3(.1,.28,.45)*smoothstep(.08,.27,v.x+wing*.21);
       if(v.x>.29)col=vec3(.62,.89,.94);
       gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(col,1.)));
     }`,
  })
  return new T.Mesh(mergeGeometries([disc, tail, ...lobes]), skin)
}

// A single draw for all five shoals. Each fish samples the same curving
// path at its own distance from the leader, keeping turns and tails distinct.
function shoals() {
  const shape = new T.LatheGeometry(
    [
      [0, -0.37],
      [0.05, -0.32],
      [0.138, -0.08],
      [0.148, 0.11],
      [0.087, 0.28],
      [0, 0.4],
    ].map(([r, x]) => new T.Vector2(r, x)),
    7,
  )
    .rotateZ(-Math.PI / 2)
    .scale(1, 1, 0.44)
    .toNonIndexed()
  shape.deleteAttribute('uv')
  shape.deleteAttribute('normal')
  const tail = new T.BufferGeometry().setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -0.28, 0, 0, -0.52, 0.18, 0, -0.45, 0, 0, -0.28, 0, 0, -0.45, 0, 0, -0.52, -0.18, 0, -0.19, 0.07, 0,
        -0.24, 0.215, 0, 0.15, 0.105, 0,
      ],
      3,
    ),
  )
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      time: u.time,
      profile: u.oceanProfile,
      meteor: u.meteor,
      tidalAxis: u.tidalAxis,
      tidalShape: u.tidalShape,
    },
    vertexShader: `uniform float time;varying vec3 v; varying float school,sheen;
     uniform highp sampler2D profile;
     uniform vec4 meteor;
     ${tideGLSL}
     void main(){
       vec3 seed=instanceMatrix[3].xyz;
       school=seed.x;
       float pace=time*(.113+.025*sin(school*3.));
       float a=pace+seed.y+school*1.94;
       // Shoals cross the reef on the far side of the canals, then
       // emerge into open water above and below the spires.
       float h=-108.+school*57.;
       vec3 center=vec3(145.*sin(a),h+19.*sin(a*3.+school)+seed.z,mix(-39.,47.,step(1.5,school))+56.*cos(a));
       vec3 dir=normalize(vec3(145.*cos(a),57.*cos(a*3.+school),-56.*sin(a)));
       vec3 side=normalize(cross(dir,vec3(0.,1.,0.)));
       vec3 up=cross(side,dir);
       float wing=sin(time*7.+seed.z);
       v=position;
       vec3 p=v;
       p.z+=wing*pow(max(0.,-v.x),2.)*.61;
       center+=side*seed.z*.52;
       // All five shoals sample the actual impact front in the ocean's
       // frame. Scatter and dive on the approaching face, then regroup.
       vec3 outward=normalize(mat3(modelMatrix)*center);
       float mu=dot(outward,normalize(vec3(${strikeAxis.join(',')})));
       float alarm=smoothstep(0.,${contact},meteor.z)*smoothstep(.4,.9,mu);
       vec4 wave=vec4(0.);
       if(meteor.z>${contact}&&meteor.z<${contact + oceanDuration}){
         float angle=acos(clamp(mu,-1.,1.));
         wave=texture2D(profile,vec2((angle*${(oceanSamples - 1) / Math.PI}+.5)/${oceanSamples}.,.5));
       }
       float flee=max(alarm*(1.-smoothstep(${contact},3.,meteor.z)),
           smoothstep(4.,85.,abs(wave.w)+2.*abs(wave.x)));
       center+=flee*(1.18*side*seed.z+up*sin(seed.y*81.)*12.-normalize(center)*16.);
       float safe=237.+tidalHeight(dot(outward,tidalAxis))+min(0.,wave.x);
       center*=min(1.,safe/max(.01,length(center)));
       p=center+mat3(dir,up,side)*p*instanceMatrix[0].x;
       sheen=.76+.24*cos(wing+time*1.7+seed.z);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
    fragmentShader: `varying vec3 v; varying float school,sheen;
     void main(){
       vec3 c=mix(vec3(1.,.68,.11),vec3(.54,1.,.99),mod(school,2.));
       c*=sheen+.39*smoothstep(.0,.11,v.y);
       if(v.x<-.27)c*=vec3(.99,.61,.25);
       if(abs(v.x+.1)<.035)c*=.45;
       gl_FragColor=sRGBTransferEOTF(max(vec4(0.),vec4(c,1.)));
     }`,
  })
  const fish = new T.InstancedMesh(mergeGeometries([shape, tail]), material, 5 * 48)
  const matrix = new T.Matrix4()
  for (let i = 0; i < fish.count; i++) {
    const s = i % 48
    const spread = s / 47 - 0.5
    const width = 12 * Math.sqrt(1 - 3.92 * spread ** 2)
    matrix.makeScale(8.7 + 2.5 * Math.cos(i * 3.7), 1, 1)
    matrix.setPosition(Math.floor(i / 48), spread * 0.84, width * Math.sin(i * 2.4))
    fish.setMatrixAt(i, matrix)
  }
  fish.name = 'Reef fish'
  fish.frustumCulled = false
  return fish
}

export function marineLife(frame: T.Group) {
  const lead = shark(frame.parent?.position ?? new V()),
    ray = manta()
  const patrol = Array.from({ length: 3 }, (_, i) => {
    const fish = lead.clone()
    fish.name = 'Reef shark ' + (i + 1)
    fish.scale.setScalar(119 - 5 * i)
    return fish
  })
  const squadron = Array.from({ length: 4 }, (_, i) => {
    const fish = ray.clone()
    fish.name = 'Manta ' + (i + 1)
    fish.scale.setScalar([126, 57, 67, 47][i])
    return fish
  })
  const epicenter = new V(...strikeAxis)
    .normalize()
    .multiplyScalar(250)
    .applyQuaternion(frame.quaternion.clone().invert())
  const octopus = giantOctopus(),
    tuna = pelagic(true),
    barracuda = pelagic(false)
  frame.add(...patrol, ...squadron, shoals(), octopus.body, tuna.group, barracuda.group)
  return (t: number) => {
    octopus.swim(t)
    const age = u.meteor.value.z - contact
    if (age > 0 && age < 6) {
      const p = octopus.body.position
      const elapsed = age - p.distanceTo(epicenter) / 205
      const escape =
        T.MathUtils.smoothstep(elapsed, 0, 0.45) * (1 - T.MathUtils.smoothstep(elapsed, 0.6, 3.7))
      p.lerp(epicenter, -0.058 * escape)
      p.multiplyScalar(1 - 0.095 * escape)
    }
    tuna.swim(t, age, epicenter)
    barracuda.swim(t, age, epicenter)
    patrol.forEach((fish, i) => {
      const a = (t - 5) * 0.071 + (tau * i) / 3
      fish.position.set(
        117 * Math.sin(a),
        -141 + 7 * Math.sin(a * 2) + 10 * Math.cos(a),
        42 + 71 * Math.cos(a),
      )
      fish.rotation.set(
        0.17 * Math.cos(a),
        Math.atan2(71 * Math.sin(a), 117 * Math.cos(a)),
        0.066 * Math.cos(2 * a),
        'YXZ',
      )
    })
    squadron.forEach((fish, i) => {
      if (!i) {
        // Bank above Atlantis, behind the octopus and the yellowfin. This
        // orbit is in the ocean's frame and never follows the player.
        const a = (t - 8) * 0.115
        fish.position.set(122 * Math.sin(a), 42 + 14 * Math.sin(2 * a), 54 + 54 * Math.cos(a))
        fish.rotation.set(
          -1.14 + 0.22 * Math.sin(2 * a),
          Math.atan2(54 * Math.sin(a), 122 * Math.cos(a)),
          0.18 * Math.cos(2 * a),
          'YXZ',
        )
        return
      }
      const a = t * 0.085 + i * Math.PI + (i >= 2 ? 0.84 : 0)
      const r = i >= 2 ? 121 : 147
      fish.position.set(r * Math.sin(a), 38 - 27 * (i % 2) + 8 * Math.sin(a * 2), 58 + 53 * Math.cos(a))
      fish.rotation.set(
        -1.04 + 0.15 * Math.sin(a * 2),
        Math.atan2(53 * Math.sin(a), r * Math.cos(a)),
        0.14 * Math.cos(2 * a),
        'YXZ',
      )
    })
  }
}
