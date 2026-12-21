import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/surfaces.ts'

// Both species swim along local +X. Station radii are fractions of body
// length. Keep the yellowfin deep through the shoulder and pinch in just
// before the sickle tail. The barracuda has a long, nearly level back.
function profile(tuna: boolean) {
  const sections = tuna
    ? [
        [0, -0.416],
        [0.017, -0.388],
        [0.029, -0.317],
        [0.052, -0.25],
        [0.099, -0.132],
        [0.127, -0.034],
        [0.141, 0.096],
        [0.131, 0.195],
        [0.099, 0.283],
        [0.064, 0.351],
        [0.024, 0.413],
        [0, 0.429],
      ]
    : [
        [0, -0.435],
        [0.017, -0.426],
        [0.022, -0.36],
        [0.044, -0.255],
        [0.058, -0.089],
        [0.063, 0.112],
        [0.061, 0.193],
        [0.052, 0.279],
        [0.034, 0.353],
        [0.019, 0.433],
        [0.012, 0.477],
        [0, 0.489],
      ]
  const body = new T.LatheGeometry(
    sections.map(([r, x]) => new T.Vector2(r, x)),
    16,
  ).rotateZ(-Math.PI / 2)
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      chin = T.MathUtils.smoothstep(x, 0.31, 0.46)
    p.setY(i, p.getY(i) + (tuna ? 0.006 * Math.cos(10 * x) : -0.018 * chin))
    p.setZ(i, p.getZ(i) * (tuna ? 0.76 : 0.68))
  }
  body.computeVertexNormals()
  body.deleteAttribute('uv')
  body.setAttribute('foil', new T.Float32BufferAttribute(new Float32Array(p.count), 1))
  const verts: number[] = [],
    tags: number[] = []
  function fin(tag: number, spine: number[], border: number[][]) {
    border.forEach((point, i) => {
      verts.push(...point, ...border[(i + 1) % border.length], ...spine)
      tags.push(tag, tag, tag)
    })
  }
  for (const s of [-1, 1]) {
    const xy = (x: number, y: number) => [x, s * y, 0]
    if (tuna) {
      fin(
        1,
        [-0.439, s * 0.042, 0.012],
        [
          xy(-0.35, 0.012),
          xy(-0.41, 0.068),
          xy(-0.526, 0.181),
          xy(-0.543, 0.18),
          xy(-0.478, 0.041),
          xy(-0.449, 0),
          xy(-0.38, 0),
        ],
      )
      fin(
        2,
        [-0.069, 0.005, 0.166 * s],
        [
          [0.179, -0.01, 0.068 * s],
          [0.017, -0.034, 0.16 * s],
          [-0.177, 0.03, 0.283 * s],
          [-0.087, 0.013, 0.176 * s],
          [0.096, -0.056, 0.066 * s],
        ],
      )
      // Opposed yellow scythes and the rows of small caudal finlets.
      fin(1, xy(-0.136, 0.128), [
        xy(-0.038, 0.107),
        xy(-0.128, 0.176),
        xy(-0.254, 0.227),
        xy(-0.156, 0.137),
        xy(-0.117, 0.091),
      ])
      for (let i = 0; i < 7; i++) {
        const x = -0.133 - 0.033 * i,
          y = 0.098 - 0.013 * i
        fin(1, xy(x, y + 0.007), [
          xy(x + 0.024, y - 0.004),
          xy(x - 0.024, y + 0.032),
          xy(x - 0.014, y - 0.017),
        ])
      }
    } else {
      fin(
        2,
        [-0.458, s * 0.024, 0.009],
        [
          xy(-0.382, 0.011),
          xy(-0.472, 0.09),
          xy(-0.545, 0.122),
          xy(-0.506, 0.049),
          xy(-0.464, 0),
          xy(-0.413, 0),
        ],
      )
      fin(
        2,
        [-0.292, s * 0.06, 0.009],
        [xy(-0.192, 0.036), xy(-0.297, 0.095), xy(-0.358, 0.091), xy(-0.312, 0.027)],
      )
      fin(
        2,
        [0.13, -0.044, 0.05 * s],
        [
          [0.244, -0.016, 0.026 * s],
          [0.083, -0.084, 0.1 * s],
          [0.12, -0.022, 0.037 * s],
        ],
      )
    }
  }
  if (tuna)
    fin(
      2,
      [0.104, 0.154, 0.012],
      [
        [0.176, 0.12, 0],
        [0.094, 0.214, 0],
        [0.008, 0.119, 0],
      ],
    )
  else {
    fin(
      2,
      [0.018, 0.08, 0.005],
      [
        [0.082, 0.057, 0],
        [0.016, 0.116, 0],
        [-0.064, 0.047, 0],
      ],
    )
    fin(
      3,
      [0.405, -0.028, 0],
      [
        [0.296, -0.037, 0],
        [0.481, -0.02, 0],
        [0.496, -0.005, 0],
        [0.493, -0.031, 0],
        [0.312, -0.046, 0],
      ],
    )
  }
  const fins = new T.BufferGeometry()
  fins.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  fins.setAttribute('foil', new T.Float32BufferAttribute(tags, 1))
  fins.computeVertexNormals()
  return mergeGeometries([body.toNonIndexed(), fins])
}

function skin(tuna: boolean) {
  return new T.ShaderMaterial({
    uniforms: { clock: u.time },
    defines: { YELLOWFIN: +tuna },
    side: T.DoubleSide,
    vertexShader: `
   uniform float clock; attribute float foil;
   varying vec3 v,N,eye;varying float tag,phase;
   void main(){
     v=position;tag=foil;
     float seed=float(gl_InstanceID)*2.37;
     #if YELLOWFIN
       phase=clock*(6.3+.44*cos(seed))+seed;
       float a=.82*pow(max(.0,.018-v.x),3.);
     #else
       // Short tail kicks over a long glide. The same burst clock
       // controls the speed along the track on the CPU.
       float surge=clock*.91+.7-seed*.16;
       float pulse=pow(.5+.5*cos(surge),4.);
       phase=clock*3.7+2.6*sin(surge)+seed;
       float a=(.1+.21*pulse)*pow(max(.0,.135-v.x),2.);
     #endif
     vec3 p=v;
     p.z+=a*sin(phase+v.x*7.);
     vec4 wp=modelMatrix*instanceMatrix*vec4(p,1.);
     N=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
     eye=cameraPosition-wp.xyz;
     gl_Position=projectionMatrix*viewMatrix*wp;
   }`,
    fragmentShader: `
   varying vec3 v,N,eye;varying float tag,phase;
   void main(){
     vec3 n=normalize(N),look=normalize(eye);
     float glint=pow(max(0.,dot(n,normalize(look+vec3(.18,.74,.32)))),15.);
     float edge=pow(max(0.,1.-abs(dot(look,n))),2.);
     float wave=.5+.5*sin(21.*v.x+7.*v.y+phase*.64);
     float cheek,iris,jaw;vec3 c;
     #if YELLOWFIN
       float back=smoothstep(-.024,.092,v.y);
       c=mix(vec3(.72,.91,.96),vec3(.002,.04,.154),back);
       c+=vec3(.06,.4,.78)*exp(-49.*abs(v.y-.068))*(.23+wave);
       c=mix(c,vec3(1.87,.87,.047),.92*exp(-62.*abs(v.y+.004)));
       cheek=v.x-.226+2.6*v.y*v.y;
       iris=length(v.xy-vec2(.308,.023))/.031;
       jaw=abs(v.y+.024-.16*(v.x-.326))+(1.-smoothstep(.287,.36,v.x))*.08;
       if(tag>.5)c=tag<1.5?vec3(2.55,1.12,.015):vec3(.012,.079,.17);
     #else
       float y=v.y+.016*smoothstep(.31,.46,v.x);
       float mask=1.-smoothstep(.237,.279,v.x);
       float slate=sin(v.x*87.+y*13.+.7*cos(v.x*31.));
       float bars=smoothstep(.03,.79,slate)*mask*smoothstep(-.018,.024,y);
       c=mix(vec3(.86,1.,.96),vec3(.016,.17,.18),smoothstep(-.029,.055,y));
       c*=1.-bars*.93;
       c+=vec3(.09,.31,.26)*exp(-160.*abs(y+.009));
       c*=1.-.9*mask*exp(-120.*abs(y+.023))*smoothstep(-.14,.61,sin(v.x*58.));
       cheek=v.x-.241+6.*y*y;
       iris=length(v.xy-vec2(.309,.015))/.022;
       jaw=abs(v.y+.027-.044*(v.x-.28))+(1.-smoothstep(.257,.308,v.x))*.03;
       if(tag>1.5)c=tag<2.5?vec3(.015,.107,.148):vec3(.8,.96,.89);
     #endif
     c*=.53+.38*wave+.18*max(0.,n.y);
     c+=vec3(.28,.86,1.24)*(glint+.34*edge);
     if(tag<.5){
       c*=1.-.85*exp(-106.*abs(cheek));
       c*=.04+.96*smoothstep(.003,.01,jaw);
       if(iris<1.)c=iris<.61?vec3(.003,.012,.022):vec3(2.33,1.09,.05);
     }
     gl_FragColor=vec4(c,1.);
   }`,
  })
}

// Lateral and vertical spacing vary across a staggered shoal. The near
// school circles the east reef. Barracuda use the channel under the city.
const school = [
  [0, 1, 0, 45],
  [-0.57, 16, 1, 36],
  [-0.63, -13, 5, 40],
  [-1.25, 26, -4, 33],
  [-1.31, 1, -8, 35],
  [-1.34, -21, 1, 32],
  [-2.03, 11, 0, 31],
  [-2.07, -9, -4, 33],
]
const hunters = [
  [0, 0, 0, 79],
  [-1.33, 11, -2, 62],
]

export function pelagic(tuna: boolean) {
  const paths = tuna ? school : hunters
  const group = new T.InstancedMesh(profile(tuna), skin(tuna), paths.length)
  group.name = tuna ? 'Yellowfin tuna' : 'Great barracuda'
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.boundingSphere = new T.Sphere(new T.Vector3(), 237)
  const pose = new T.Object3D(),
    ahead = new T.Vector3()
  function track(t: number, i: number, p: T.Vector3) {
    const [lag, y, z] = paths[i]
    if (tuna) {
      const a = 0.292 * (t - 3.3) + lag + 0.051 * Math.sin(1.25 * t + i)
      p.set(
        86 + 58 * Math.sin(a),
        37 + y + 7 * Math.sin(2 * a + 0.76) + 1.8 * Math.sin(t * 0.94 + i),
        147 + z + 27 * Math.cos(a) - 14 * Math.sin(a),
      )
    } else {
      const b = 0.91 * t + 0.7 - 0.16 * 2.37 * i
      const a = 0.178 * (t - 4.1) + lag + 0.157 * Math.sin(b) + 0.017 * Math.sin(2 * b)
      // Dive below the foundations on the return leg. The smaller
      // follower passes nearer the front to clear the sea stacks.
      const dive = 1 - Math.cos(a)
      p.set(
        -86 * Math.sin(a),
        -97 + y - (14 + 4 * i) * dive + 3 * Math.sin(2 * a + i),
        168 + z - (25 - 4 * i) * dive,
      )
    }
  }
  function swim(t: number, age = -1, epicenter?: T.Vector3) {
    function scatter(p: T.Vector3, i: number, offset: number) {
      if (!epicenter || age <= 0 || age >= 6) return
      const since = age + offset - p.distanceTo(epicenter) / 205 - 0.043 * i
      const escape = T.MathUtils.smoothstep(since, 0, 0.52) * (1 - T.MathUtils.smoothstep(since, 0.72, 3.2))
      p.lerp(epicenter, -0.052 * escape)
      p.multiplyScalar(1 - 0.088 * escape)
      p.y += Math.cos(2.4 * i) * 8 * escape
    }
    for (let i = 0; i < paths.length; i++) {
      track(t, i, pose.position)
      track(t + 0.02, i, ahead)
      scatter(pose.position, i, 0)
      scatter(ahead, i, 0.02)
      ahead.sub(pose.position).normalize()
      const yaw = Math.atan2(-ahead.z, ahead.x),
        pitch = Math.asin(ahead.y)
      const bank = tuna ? 0.18 + 0.32 * Math.sin(0.87 * t + i * 1.8) : 0.13 * Math.sin(t * 0.72 + i)
      pose.rotation.set(bank, yaw, pitch, 'YXZ')
      pose.scale.setScalar(paths[i][3])
      pose.updateMatrix()
      group.setMatrixAt(i, pose.matrix)
    }
    group.instanceMatrix.needsUpdate = true
  }
  return { group, swim }
}
