import * as T from 'three'
import { jetAt, jetGate, vents } from '../gameplay/route.ts'
import { elevation } from '../simulation/sea.ts'
import { bowlAt, currentAt } from '../simulation/solar.ts'
import { introDuration, seaLevel, tuning, type State } from '../core/simulation.ts'
import { u } from '../rendering/surfaces.ts'

// A strip is a trail of parcels whose age increases from one edge of the
// fountain to the other. The same fractional age feeds the material noise.
function strands(count: number, steps: number) {
  const vertices: number[] = [],
    indices: number[] = []
  for (let k = 0; k < count; k++)
    for (let j = 0; j <= steps; j++) {
      const i = vertices.length / 3
      vertices.push(j / steps, -1, k, j / steps, 1, k)
      if (j < steps) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  return g
}

const shared = `
 varying vec4 lane;
 varying vec2 heat;
 uniform float clock;
 float hash(float x){return fract(52.982*fract(x*.06711056));}
 void trail(vec3 p,vec3 tangent,float width,float power,float flow,float gas,float hot,float erosion){
   vec3 eye=cameraPosition-p;
   vec3 side=normalize(cross(eye,tangent)+vec3(.000001));
   float size=max(width,.00145*length(eye));
   p+=position.y*side*size;
   float nearFade=smoothstep(2.8,8.,length(eye));
   lane=vec4(position.y,flow,position.z,gas);
   heat=vec2(hot,erosion);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   light=nearFade*power*width/size;
 }
`
const filament = `
 varying vec4 lane;
 varying vec2 heat;
 varying float light;
 uniform float glow;
 uniform sampler2D tex;
 float grain(vec2 q){return texture2D(tex,q/256.).r;}
 void main(){
   vec2 q=vec2(lane.z*13.+lane.x*1.1,lane.y);
   float wave=grain(q);
   float fine=grain(q*vec2(4.7,3.2)+2.*wave);
   float fleck=.67*wave+.33*fine;
   float r=abs(lane.x);
   float edge=max(0.,1.-r);
   float core=smoothstep(.18,.86,fleck);
   float melt=smoothstep(heat.y-.16,heat.y+.15,fleck-.12*r);
   float strength=light*glow*edge*edge*(.24+1.53*core)*melt;
   vec3 fire=mix(vec3(1.68,.079,.008),vec3(4.7,1.71,.22),heat.x*(.28+.72*core));
   gl_FragColor=vec4(mix(fire,vec3(.88,.078,.011),lane.w),strength);
 }
`
function ribbons(
  scene: T.Scene,
  name: string,
  geometry: T.BufferGeometry,
  uniforms: Record<string, T.IUniform>,
  code: string,
) {
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, glow: u.glow, tex: u.tex },
    vertexShader: 'varying float light;\n' + shared + code,
    fragmentShader: filament,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}

const rows = 30,
  steps = 32
export function fountains(scene: T.Scene, world: T.Vector3) {
  const clock = { value: 0 },
    age = { value: 0 },
    tip = new T.Vector3()
  const roots = vents.map((v) => new T.Vector3(v.x, 0, v.z))
  const drift = vents.map(() => new T.Vector2())
  const thrust = new Float32Array(vents.length * (steps + 1))
  const jets = ribbons(
    scene,
    'Solar jets',
    strands(rows * vents.length, steps),
    { clock, roots: { value: roots }, drift: { value: drift }, thrust: { value: thrust } },
    `
   uniform vec3 roots[${vents.length}];
   uniform vec2 drift[${vents.length}];
   uniform float thrust[${thrust.length}];
   void main(){
     float id=position.z,k=mod(id,${rows}.);
     int i=int(id/${rows}.);
     vec3 root=roots[i];
     float t=position.x;
     float impulse=thrust[i*${steps + 1}+int(t*${steps}.+.5)];
     float a=hash(id*4.31+2.)*6.283;
     float s=hash(id*7.3+5.);
     float gas=step(23.5,k);
     float split=step(13.5,k)*(1.-gas);
     float launch=clock-1.55*t;
     float h=impulse*(.86-.33*s-.13*split);
     float lean=.23*sin(launch*4.+float(i));
     float twist=a+1.54*t+.28*sin(launch*5.+a);
     vec2 dir=vec2(cos(twist),sin(twist));
     float speed=1.6+4.4*s+1.75*split;
     vec2 spread=dir*speed+vec2(1.3+lean,0.)+drift[i];
     float radius=.19+.21*s;
     vec2 xz=root.xz+dir*radius+t*spread;
     float y=root.y-.34+78.*t*(h-t);
     vec3 velocity=vec3(spread.x,78.*(h-2.*t),spread.y);
     float fade=smoothstep(.0,.18,impulse)*(1.-smoothstep(h,h+.07,t));
     float width=mix(.073+.17*(1.-s),.95,gas)*(1.-.68*t);
     float erosion=.045+.48*t+.23*split-.17*gas;
     // Keep a sightline through the jet when the helm passes the vent.
     float clearance=smoothstep(2.,12.,distance(cameraPosition.xz,root.xz));
     float intensity=mix(.98,.57,gas)*fade*(.58+.42*impulse)*(.15+.85*clearance);
     trail(vec3(xz.x,y,xz.y),velocity,width,intensity,-9.*launch,gas,1.-t,erosion);
   }
 `,
  )

  // A magnetic arch beyond the playable sea. Staggered ejections leave the
  // first foot, fan out at the apex and drain back down the other leg.
  const eruption = ribbons(
    scene,
    'Eruptive prominence',
    strands(66, 84),
    { clock: age, tip: { value: tip } },
    `
   uniform vec3 tip;
   vec3 path(float t,float group,float seed,float angle){
     float a=t*3.141593;
     float lift=sin(a);
     float twist=angle+9.*t-clock*.81;
     float kink=sin(t*21.-clock*2.3+angle)+.31*sin(t*47.-clock*5.3);
     vec2 start=vec2(-39.,-155.);
     vec2 end=vec2(-165.,-191.);
     vec2 xz=mix(start,end,.5-.5*cos(a))+(tip.xz-.5*(start+end))*lift;
     // The field divides into broad ropes, with a finer twist inside each.
     float branch=group*1.79+4.3*t-.41*clock;
     float spread=(5.+17.*lift)*group*.2;
     xz+=spread*vec2(sin(branch),cos(branch));
     xz+=(2.8+4.*seed)*vec2(sin(twist)+.24*kink,cos(twist));
     xz.x+=12.*sin(2.*a)*lift;
     float y=lift*(tip.y+6.-group*6.8-10.*seed+4.*cos(twist)+2.*kink);
     return vec3(xz.x,y-6.,xz.y);
   }
   void main(){
     float k=position.z;
     float group=mod(k,6.);
     float seed=hash(k*5.27+4.);
     float angle=6.283*hash(k*7.19);
     float gas=step(53.5,k);
     float t=position.x;
     float flight=6.7+.69*seed+.37*group;
     float birth=clock-flight*t-1.69-.24*group-.48*seed;
     float wave=smoothstep(0.,.49,birth)*(1.-smoothstep(2.57,4.4,birth));
     float front=exp(-3.7*(birth-.79)*(birth-.79));
     float splinter=step(34.5,k)*(1.-gas);
     float hot=.48+.52*front;
     float erosion=.07+.19*t+.21*splinter+.22*smoothstep(2.,4.,birth)-.09*gas;
     float width=mix(.43+.84*seed,7.9+5.1*seed,gas)*(.82+.31*front);
     float power=wave*(.67+.83*front)*mix(.73,.51,gas)*(1.-.51*t);
     vec3 p=path(t,group,seed,angle);
     vec3 tangent=path(t+.001,group,seed,angle)-p;
     trail(p,tangent,width,power,-3.6*birth,gas,hot,erosion);
   }
 `,
  )
  const normal = new T.Vector3(-0.77, -0.6, 0.25).normalize()
  return (s: State) => {
    const rough = seaLevel(s)
    clock.value = s.atSea + s.intro - introDuration
    age.value = s.atSea % 53
    tip.copy(world).addScaledVector(normal, 270)
    eruption.visible = s.ending < 0 && age.value > 1.69 && age.value < 17
    jets.visible = s.ending < 0
    if (!jets.visible) return 0
    roots.forEach((p, i) => {
      const { x, z } = p
      p.y = tuning.waves * (elevation(x, z, s.seaTime, rough) + bowlAt(x, z, rough, s.seaTime))
      const lag = vents[i].lag
      // Opposing plumes meet high above the boat. Split the hot tips
      // over the route while keeping the two roots visible to the pilot.
      if (lag !== undefined) {
        // Cancel the shader's 1.3 m crosswind. Aim each plume at the
        // centre slightly after its apex, halfway through its flight.
        drift[i].set((jetGate.x - x) * 2 - 1.3, (jetGate.z - z) * 2)
      } else {
        const flow = currentAt(x, z, rough, tuning.current, s.seaTime)
        drift[i].set(flow.x, flow.z).clampLength(0, 4)
      }
      // The velocity is fixed at launch. Sample the shared pressure curve
      // ahead by half a flight so the tallest spray coincides with the kick.
      for (let j = 0; j <= steps; j++) {
        const t = clock.value - (1.55 * j) / steps
        const { power } = jetAt(i, t + 0.56, rough)
        const warning = jetAt(i, t, rough).warning
        const precursor =
          lag === undefined ? 0.195 + 0.055 * Math.sin(t * 13) : 0.33 + 0.09 * Math.sin((t - lag) * 12)
        const pulse = warning ? precursor : 0
        thrust[i * (steps + 1) + j] = Math.max(Math.sqrt(power), pulse)
      }
    })
    const { smoothstep } = T.MathUtils
    return smoothstep(age.value, 1.7, 5.9) * (1 - smoothstep(age.value, 7.4, 13.8))
  }
}
