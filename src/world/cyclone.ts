import * as T from 'three'
import { u } from '../rendering/surfaces.ts'
import { plumeGLSL } from '../simulation/boiling.ts'

// Differentiate the same travelling bend as weather.spine. Near the
// slanted sources the rise can be mostly lateral in screen space.
const windPath = `
 uniform vec2 fallRate[6];
 ${plumeGLSL}
 void pathAt(float h,float index,vec2 foot,vec2 top,out vec2 axis,out vec2 slope){
   float a=8.*h-1.36*time+index*1.75;
   float b=2.4*a+1.37*time,c=2.6*a+.94*time;
   float wave=sin(h*3.141593);
   float bend=(17.+22.*h)*wave;
   float db=22.*wave+(17.+22.*h)*3.141593*cos(h*3.141593);
   vec2 offset=vec2(sin(a)+.32*sin(b),cos(a)+.28*cos(c));
   vec2 velocity=vec2(8.*cos(a)+6.144*cos(b),-8.*sin(a)-5.824*sin(c));
   axis=mix(foot,top,pow(h,1.57))+bend*offset;
   slope=1.57*pow(h,.57)*(top-foot)+db*offset+bend*velocity;
 }
`

// A low, expanding front and three arms of condensate share a single draw.
// The innermost parcels shade the space between the brighter rolling edges.
export function cyclone(group: T.Group, vents: number[][]) {
  const root = vents.map(() => new T.Vector3())
  const vent = vents.map(([x, z], i) => new T.Vector4(x, z, 0, i % 2 ? 1 : -1))
  const mass = vents.map((v) => new T.Vector4(0, 0, v[4], v[5]))
  const fallRate = vents.map(() => new T.Vector2())
  const uniforms = {
    fallRate: { value: fallRate },
    tex: u.tex,
    time: u.time,
    bounce: u.bounce,
    root: { value: root },
    vent: { value: vent },
    mass: { value: mass },
    density: { value: 1 },
  }
  const parcels: number[] = []
  vents.forEach((_, i) => {
    for (let arm = 0; arm < 5; arm++)
      for (let j = 0; j < 52; j++) {
        parcels.push(i, (j + 0.23 * arm) / 52, arm, (j * 0.618034 + arm * 0.415 + i * 0.28) % 1)
      }
  })
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('parcel', new T.InstancedBufferAttribute(new Float32Array(parcels), 4))
  const plume = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
   attribute vec4 parcel;
   uniform vec3 root[6];
   uniform vec4 vent[6],mass[6];
   uniform float time;
   varying vec4 shape,light;
   varying vec2 st;
   ${windPath}
   void main(){
     int i=int(parcel.x);
     vec4 source=vent[i],drop=mass[i];
     float seed=parcel.w;
     float span=.24+.76*drop.z;
     float h=fract(parcel.y+.17*time);
     float level=h*root[i].y;
     // Wrap the time *after* subtracting travel time. Otherwise the last
     // curl vanishes at the half-period when the source clock wraps.
     float lag=source.z-h/.17;
     lag-=drop.w*floor(.5+lag/drop.w);
     vec2 rate=fallRate[i];
     float pulse=plumePulse(lag,rate);
     float surge=remainingVolume(lag-.76,rate)-remainingVolume(lag,rate);
     float energy=span*pulse;
     vec2 axis,slope;
     pathAt(h,parcel.x,source.xy,root[i].xz,axis,slope);
     float curl=9.*h-1.47*time;
     float angle=source.w*(19.*h+2.25*time+1.34*sin(curl))+parcel.x;
     angle+=parcel.z*2.0944+.34*seed+.18*sin(31.*h-4.7*time+seed*4.);
     float apron=exp(-h*18.);
     float coil=.86+.22*sin(17.*h-2.1*time+parcel.x)+.14*sin(33.*h-3.6*time);
     float radius=(1.7+10.*h+energy*(11.+31.*pow(h,1.4)+19.*apron))*coil;
     float size=(2.1+6.*h+energy*(7.+12.*h+4.*apron))*(.82+.42*seed);
     float opacity=(.16+.42*pulse*min(1.,drop.z*1.35))*smoothstep(0.,.034,h)*(1.-smoothstep(.54,.96,h));
     float shade=.78+.39*seed;
     // A shaded core ties the arms together as the front swells.
     if(parcel.z<.5){
       radius*=.23;
       size*=1.31;
       shade=.49;
       opacity*=.83;
     }
     float lift=root[i].y;
     float spin=source.w*(19.+12.06*cos(curl))*radius;
     if(parcel.z>3.5){
       // The pressure front skims the sea and rises at the rim, losing
       // definition well before the main cloud leaves the boiling layer.
       float age=clamp((source.z+.44-.26*seed)/1.9,0.,1.);
       angle=parcel.y*6.28318+source.w*age*.82;
       radius=span*(8.+(49.+12.*seed)*age*(1.7-.7*age));
       size=span*(4.+age*(5.+8.*seed));
       axis=source.xy;
       slope=vec2(0.);
       level=1.+age*age*(7.+11.*seed);
       lift=1.;
       spin=5.;
       opacity=.66*smoothstep(0.,.17,age)*(1.-smoothstep(.35,1.,age));
       shade=1.15;
     }
     // Keep a window onto the liquid while its underside is evaporating.
     float gap=(level-drop.x)/(.86*drop.y+.1);
     opacity*=1.-.83*exp(-gap*gap)*smoothstep(0.,6.,drop.y);
     vec2 radial=vec2(sin(angle),cos(angle));
     vec2 xz=axis+radial*radius;
     vec4 eye=viewMatrix*vec4(xz.x,level,xz.y,1.);
     opacity*=smoothstep(4.,max(17.,size*2.),-eye.z);
     // Tilt the wisps along the projected helix without stretching them
     // into sheets when looking down the axis.
     vec2 flow=slope+vec2(radial.y,-radial.x)*spin;
     vec2 drift=(viewMatrix*vec4(flow.x,lift,flow.y,0.)).xy;
     vec2 tangent=drift/max(.001,length(drift));
     float stretch=1.+.69*min(1.,length(drift)/max(1.,lift));
     vec2 q=position.xy;
     vec2 shift=tangent*(q.y*stretch)+vec2(tangent.y,-tangent.x)*q.x;
     eye.xy+=shift*size;
     shape=vec4(q,shift);
     light=vec4(opacity,shade,level,surge);
     st=vec2(57.*seed,69.*parcel.y)+q*vec2(3.6,4.4)-time*vec2(.26,.55);
     gl_Position=opacity>.001?projectionMatrix*eye:vec4(2.,2.,2.,1.);
   }`,
      fragmentShader: `
   varying vec4 shape,light;
   varying vec2 st;
   uniform sampler2D tex;
   uniform float density,bounce;
   float noise(vec2 p){return texture2D(tex,p/256.).r;}
   void main(){
     float rr=dot(shape.xy,shape.xy);
     if(rr>1.)discard;
     float roll=noise(st);
     float billow=noise(st*2.37+roll);
     float lace=noise(st*5.4+billow);
     float cloud=.49*roll+.31*billow+.2*lace;
     float body=smoothstep(.05,.74,cloud+.29-.81*rr);
     float alpha=body*(1.-smoothstep(.64,1.,rr))*light.x*density;
     float sun=smoothstep(.23,.91,cloud+.28*shape.w-.17*shape.z);
     vec3 cool=mix(vec3(.053,.091,.158),vec3(.88,1.04,1.18),sun*sun);
     float hot=bounce*exp(-.046*light.z)*(.43+cloud+.34*light.w);
     vec3 steam=cool*light.y+vec3(1.55,.51,.13)*hot;
     gl_FragColor=vec4(steam,min(.85,alpha));
   }`,
    }),
  )
  plume.frustumCulled = false
  group.add(plume)
  // Fine streamlines carry momentum between the larger billows. They wind
  // around the same spine, then unravel, leaving thin threads behind.
  const path: number[] = [],
    triangles: number[] = []
  for (let i = 0; i < vents.length; i++)
    for (let j = 0; j < 6; j++) {
      for (let l = 0; l <= 96; l++) {
        const index = path.length / 3
        path.push(i + j * 0.1, l / 96, -1, i + j * 0.1, l / 96, 1)
        if (l) triangles.push(index - 2, index - 1, index, index, index - 1, index + 1)
      }
    }
  const lines = new T.BufferGeometry()
  lines.setAttribute('position', new T.Float32BufferAttribute(path, 3))
  lines.setIndex(triangles)
  const twist = new T.Mesh(
    lines,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
   uniform vec3 root[6];
   uniform vec4 vent[6],mass[6];uniform float time;
   varying vec4 v;varying vec2 cell;
   ${windPath}
   void main(){
     int i=int(position.x);
     vec4 source=vent[i],drop=mass[i];
     float j=fract(position.x)*10.;
     float h=position.y*.92;
     float lag=source.z-h/.17;
     lag-=drop.w*floor(.5+lag/drop.w);
     float lift=(.68*plumePulse(lag,fallRate[i])+.32*plumePulse(lag-1.55,fallRate[i]))*min(1.,1.35*drop.z);
     float heat=exp(-.045*h*root[i].y);
     vec2 axis,slope;
     pathAt(h,float(i),source.xy,root[i].xz,axis,slope);
     float angle=source.w*(19.*h+2.25*time+1.34*sin(9.*h-1.47*time))+float(i);
     angle+=2.0944*j+.14*sin(19.*h+1.36*time+j)+.16*j;
     float wide=(.78+.32*cos(j*1.76))*(2.3+22.*h*h+lift*(4.+16.*h)+heat*6.);
     float spread=(1.+lift*2.3)*(.64+h*1.34);
     vec2 radial=vec2(sin(angle),cos(angle));
     vec2 xz=axis+wide*radial;
     vec4 eye=viewMatrix*vec4(xz.x,h*root[i].y,xz.y,1.);
     float spin=source.w*wide*(19.+12.06*cos(9.*h-1.47*time));
     vec2 flow=slope+vec2(radial.y,-radial.x)*spin;
     vec2 tangent=(viewMatrix*vec4(flow.x,root[i].y,flow.y,0.)).xy;
     eye.xy+=normalize(vec2(tangent.y,-tangent.x)+vec2(.001))*position.z*spread;
     gl_Position=projectionMatrix*eye;
     float gap=(h*root[i].y-drop.x)/(.93*drop.y+.01);
     float visible=1.-.92*exp(-gap*gap)*smoothstep(0.,8.,drop.y);
     v=vec4(position.z,heat,(.115+.56*lift)*visible*smoothstep(0.,.06,h)*(1.-smoothstep(.54,.89,h))*smoothstep(10.,40.,-eye.z),h);
     cell=vec2(position.z*1.9+j*7.,(h-time*.17)*29.);
   }`,
      fragmentShader: `
   uniform sampler2D tex;uniform float density,bounce;
   varying vec4 v;varying vec2 cell;
   void main(){
     float roll=texture2D(tex,cell/256.).r;
     float fine=texture2D(tex,(cell*vec2(3.4,1.8)+roll*3.)/256.).r;
     float a=(1.-smoothstep(.08,1.,abs(v.x)))*smoothstep(.25,.78,roll*.58+fine*.42);
     vec3 c=mix(vec3(.54,.76,.91),vec3(1.59,1.68,1.75),fine)+bounce*vec3(1.8,.65,.15)*v.y;
     gl_FragColor=vec4(c,a*v.z*density);
   }`,
    }),
  )
  twist.frustumCulled = false
  twist.renderOrder = 0.5
  group.add(twist)
  // Hot fragments thrown out with the gust fall back into the sea.
  const jets = new T.BufferGeometry()
  const seeds = []
  for (let i = 0; i < vents.length; i++)
    for (let j = 0; j < 100; j++) seeds.push(i, (j + 0.5) / 100, (j * 0.618034) % 1)
  jets.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const sparks = new T.Points(
    jets,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms,
      vertexShader: `
   uniform vec4 vent[6],mass[6];uniform float density;
   varying float strength;
   void main(){
     int i=int(position.x);
     vec4 source=vent[i];
     float t=source.z+.42-position.z*.64;
     float age=clamp(t/(.86+.54*position.z),0.,1.);
     float a=position.y*6.28318+age*source.w*1.38;
     float r=(.24+.76*mass[i].z)*(8.+age*(19.+26.*fract(position.z*4.12)));
     vec2 xz=source.xy+r*vec2(sin(a),cos(a));
     float y=age*(1.-age)*(19.+64.*position.z);
     gl_Position=projectionMatrix*viewMatrix*vec4(xz.x,y,xz.y,1.);
     strength=density*smoothstep(0.,.09,age)*(1.-smoothstep(.51,1.,age));
     gl_PointSize=clamp(1100.*strength/max(1.,gl_Position.w),1.,24.);
   }`,
      fragmentShader: `varying float strength;uniform float bounce;
   void main(){
     float a=max(0.,1.-2.*length(gl_PointCoord-.5));
     gl_FragColor=vec4(vec3(5.,1.87,.39)*bounce,a*a*strength);
   }`,
    }),
  )
  sparks.frustumCulled = false
  group.add(sparks)
  return (
    index: number,
    anchor: T.Vector3,
    delta: number,
    y: number,
    r: number,
    density: number,
    speed: number,
    halfG: number,
    diameterScale: number,
  ) => {
    root[index].copy(anchor)
    vent[index].z = delta
    mass[index].x = y
    mass[index].y = r
    mass[index].z = vents[index][4] * diameterScale
    fallRate[index].set(speed, halfG)
    uniforms.density.value = density
    twist.visible = sparks.visible = plume.visible = density > 0.01
  }
}
