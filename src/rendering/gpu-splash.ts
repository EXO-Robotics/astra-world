import { releaseOnLoss } from './targets.ts'
import * as T from 'three'
import { contact, strikeAxis } from '../simulation/meteor.ts'

const width = 512,
  rows = 64,
  hz = 30,
  breakup = 12,
  duration = 2.5

// Each texel is a parcel in a moving annular sheet. Columns wrap around
// the strike axis. Inner and outer edges are free, with no ghost neighbors.
// This material stencil follows the sheet until it tears. The compact
// kernel excludes neighbors that have already separated in 3D.
const common = `
 uniform sampler2D nowMap,oldMap;
 const ivec2 grid=ivec2(${width},${rows});
 const float dt=1./${hz}.;
 const float invH2=1./(.84*.84);
 ivec2 adjacent(ivec2 i, int x,int y){
   return ivec2((i.x+x+grid.x)%grid.x,i.y+y);
 }
 vec3 predict(vec3 p,vec3 prev){
   return p+.996*(p-prev)-185.*dt*dt*normalize(p);
 }
`

// One Jacobi iteration per fixed step. Poly6 density includes the parcel
// itself. Divide by the sum of squared constraint gradients, including its
// own gradient, then limit tensile attraction so the rim can break apart.
const pressure =
  common +
  `
 layout(location=0) out vec4 proposal;
 vec3 prediction(ivec2 i){
   return predict(texelFetch(nowMap,i,0).xyz,texelFetch(oldMap,i,0).xyz);
 }
 void main(){
   ivec2 i=ivec2(gl_FragCoord.xy);
   vec3 p=prediction(i),self=vec3(0.);
   float rho=1.,norm=0.;
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
     ivec2 j=adjacent(i,x,y);
     if((x==0&&y==0)||j.y<0||j.y>=grid.y)continue;
     vec3 d=p-prediction(j);
     float q=max(0.,1.-dot(d,d)*invH2);
     vec3 g=-6.*invH2*q*q*d;
     rho+=q*q*q;
     self+=g;
     norm+=dot(g,g);
   }
   float lambda=clamp((3.05-rho)/(norm+dot(self,self)+10.),-.012,.002);
   proposal=vec4(p,lambda);
 }
`

const motion =
  common +
  `
 uniform sampler2D constraints;
 uniform int tick,flight;
 layout(location=0) out vec4 current;
 layout(location=1) out vec4 previous;
 const vec3 pole=normalize(vec3(${strikeAxis.join(',')}));
 vec3 parcelJitter(ivec2 i){
   vec3 p=fract(vec3(i.xyx)*vec3(.1031,.103,.0973));
   p+=dot(p,p.yxz+33.33);
   return fract((p.xxy+p.yxx)*p.zyx);
 }
 float radius(vec3 p,float age,float seed){
   float height=length(p)-250.;
   float span=length(p-250.*pole);
   if(span>min(270.,55.+265.*age))return 0.;
   return (.61+.38*seed)*(1.-(.19+.31*seed)*smoothstep(.36,1.45,age))
       *smoothstep(0.,2.,height)*(1.-smoothstep(2.18,2.5,age));
 }
 void eject(ivec2 i,vec3 noise){
   vec2 uv=(vec2(i)+.5+.45*(noise.xy-.5))/vec2(grid);
   float a=6.2831853*uv.x,s=uv.y;
   vec3 east=normalize(vec3(-pole.y,pole.x,0.)),north=cross(pole,east);
   vec3 radial=cos(a)*east+sin(a)*north;
   float r=mix(24.,45.,s);
   vec3 p=radial*r+pole*(sqrt(62500.-r*r)+.3+.1*noise.z);
   // A nonuniform impact impulse makes thicker lobes and fine ligaments.
   // Skew momentum downrange to match the oblique incoming trajectory.
   // Adjacent parcels share angular momentum. Shear across the width
   // folds the rim into curved fingers instead of straight radial spokes.
   float bend=a+.19*s*s+.048*sin(5.*a+7.*s);
   float rim=sin(7.*bend+.7*cos(3.*a));
   float jet=28.*rim+16.*cos(13.*bend+4.*s)+9.*sin(29.*bend-3.*s);
   float up=42.+(117.+jet)*(1.-s)+12.*sin(4.*a+10.*s)+10.*noise.y;
   float outwards=39.+24.*s+12.*sin(9.*bend)+7.*cos(17.*bend)+7.*noise.x;
   float swirl=12.*sin(5.*a-8.*s)+6.*cos(12.*bend)+9.*(noise.z-.5);
   vec3 velocity=pole*up+radial*outwards+cross(pole,radial)*swirl-16.*east;
   current=vec4(p,radius(p,0.,noise.z));
   previous=vec4(p-velocity*dt,0.);
 }
 vec3 projectSheet(ivec2 i,vec3 p){
   vec4 a=texelFetch(constraints,i,0);
   vec3 correction=vec3(0.);
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
     ivec2 j=adjacent(i,x,y);
     if((x==0&&y==0)||j.y<0||j.y>=grid.y)continue;
     vec4 b=texelFetch(constraints,j,0);
     vec3 d=a.xyz-b.xyz;
     float q=max(0.,1.-dot(d,d)*invH2);
     correction-=(a.w+b.w)*6.*invH2*q*q*d;
     // XSPH velocity smoothing, expressed as a displacement per step.
     vec3 delta=p-texelFetch(nowMap,j,0).xyz;
     correction+=.025*q*q*q*(delta-d);
   }
   return a.xyz+correction;
 }
 void main(){
   ivec2 i=ivec2(gl_FragCoord.xy);
   vec3 noise=parcelJitter(i);
   if(tick==0){
     eject(i,noise);
     return;
   }
   vec3 p=texelFetch(nowMap,i,0).xyz,prev=texelFetch(oldMap,i,0).xyz;
   if(flight==0){
     prev=p;
     p=projectSheet(i,p);
   }else{
     // No neighbor interactions after breakup. A seek can integrate all
     // remaining Verlet steps locally in a single draw.
     for(int k=0;k<flight;k++){
       vec3 next=length(p)>250.?predict(p,prev):p;
       prev=p;
       p=next;
     }
   }
   float age=float(tick)*dt;
   current=vec4(p,radius(p,age,noise.z));
   previous=vec4(prev,radius(prev,age-dt,noise.z));
 }
`

// World axes, relative to the globe centre. Interpolate XYZR between the
// two textures in the impostor vertex shader. Zero radius means inactive.
export interface GpuSplashFrame {
  position: T.Texture
  previous: T.Texture
  mix: number
  count: number
  width: number
}

export function createGpuSplash(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float')) return
  const target = (count: number) =>
    new T.WebGLRenderTarget(width, rows, {
      count,
      depthBuffer: false,
      type: T.FloatType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    })
  let state = target(2),
    next = target(2)
  const scratch = target(1)

  function passes(draw: () => void) {
    const saved = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel(),
      auto = renderer.autoClear
    try {
      renderer.autoClear = false
      draw()
    } finally {
      renderer.setRenderTarget(saved, face, level)
      renderer.autoClear = auto
    }
  }
  function release() {
    state.dispose()
    next.dispose()
    scratch.dispose()
  }
  // Probe both RGBA32F attachments before the caller disables CPU spray.
  let supported = true
  passes(() => {
    for (const t of [state, next, scratch]) {
      renderer.setRenderTarget(t)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        supported = false
        break
      }
    }
  })
  if (!supported) {
    release()
    return
  }
  const camera = new T.Camera()
  const nowMap = { value: state.texture },
    oldMap = { value: state.textures[1] },
    tick = { value: -1 },
    flight = { value: 0 }
  function shader(name: string, fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    return new T.ShaderMaterial({
      name,
      fragmentShader,
      uniforms,
      glslVersion: T.GLSL3,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
    })
  }
  const constraint = shader('Impact pressure', pressure, { nowMap, oldMap }),
    integrate = shader('Impact integration', motion, {
      nowMap,
      oldMap,
      tick,
      flight,
      constraints: { value: scratch.texture },
    })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), integrate)
  quad.frustumCulled = false
  const frame: GpuSplashFrame = {
    position: state.texture,
    previous: state.textures[1],
    mix: 0,
    width,
    count: width * rows,
  }

  function draw(material: T.ShaderMaterial, to: T.WebGLRenderTarget) {
    renderer.setRenderTarget(to)
    quad.material = material
    renderer.render(quad, camera)
  }
  let solved = -1
  function advance(to: number) {
    tick.value = to
    flight.value = to > breakup ? to - solved : 0
    nowMap.value = state.texture
    oldMap.value = state.textures[1]
    if (to > 0 && to <= breakup) draw(constraint, scratch)
    draw(integrate, next)
    const swap = state
    state = next
    next = swap
    solved = to
  }

  function update(clock: number) {
    const age = clock - contact
    if (!(age >= 0 && age < duration)) return
    const t = age * hz,
      goal = Math.min(duration * hz, Math.floor(t + 1e-7) + 1)
    if (goal !== solved)
      passes(() => {
        if (solved < 0 || goal < solved) advance(0)
        while (solved < goal && solved < breakup) advance(solved + 1)
        if (solved < goal) advance(goal)
      })
    frame.position = state.texture
    frame.previous = state.textures[1]
    frame.mix = Math.max(0, t - goal + 1)
    return frame
  }
  function warmup() {
    if (solved < 0) update(contact)
  }
  const invalidate = () => {
    solved = -1
  }
  const forgetTargets = releaseOnLoss(renderer, state, next, scratch)
  renderer.domElement.addEventListener('webglcontextrestored', invalidate)
  function dispose() {
    forgetTargets()
    renderer.domElement.removeEventListener('webglcontextrestored', invalidate)
    release()
    quad.geometry.dispose()
    constraint.dispose()
    integrate.dispose()
  }
  return { update, warmup, dispose }
}
