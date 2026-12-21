import { releaseOnLoss } from './targets.ts'
import * as T from 'three'
import { width, type Keel } from '../simulation/liquid.ts'
import { spectralCells, spectralStep, wakeDepth } from '../simulation/spectral-wake.ts'

// Four radix-4 stages per axis. The complex displacement H and vertical
// velocity V travel together in RG and BA through both transforms.
const n = 256
const vertexShader = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'
const pressure = `
 uniform sampler2D source;
 uniform vec4 pose;
 uniform vec3 load;
 uniform vec2 shift;
 uniform bool fresh;

 float cap(float x){return max(0.,1.-x*x);}
 void main(){
   ivec2 p=ivec2(gl_FragCoord.xy);
   ivec2 old=p+ivec2(shift);
   vec2 hv=vec2(0.);
   if(!fresh && all(greaterThanEqual(old,ivec2(0))) && all(lessThan(old,ivec2(256))))
     hv=texelFetch(source,old,0).ba;

   vec2 d=(vec2(p)-128.)*${width / n}-pose.xy;
   if(dot(d,d)<24.){
     float x=abs(dot(d,pose.zw));
     float z=dot(d,vec2(-pose.w,pose.z))*load.z;
     float fins=cap((x-1.42)/.76);
     // Integral of the two positive fin lobes relative to the trough.
     float profile=fins-(2.*.76/.98)*cap(x/.98);
     hv.y+=profile*(load.x*cap((z+1.83)/1.52)+load.y*cap((z-2.77)/1.24));
   }
   gl_FragColor=vec4(hv.x,0.,hv.y,0.);
 }`

// Stockham autosort. The output index selects the twiddle and the
// corresponding four input lanes in the previous permutation. Scaling
// by 1/sqrt(4) per stage normalizes the round trip and limits FP16 peaks.
const butterfly = `
 uniform sampler2D source;
 uniform int span;
 uniform float direction;
 uniform bool vertical;
 #ifdef DISPLAY
 uniform sampler2D contact;
 #endif
 vec4 rotatePair(vec4 q,vec2 w){
   return q*w.x+q.yxwz*vec4(-w.y,w.y,-w.y,w.y);
 }
 void main(){
   ivec2 p=ivec2(gl_FragCoord.xy);
   int i=vertical?p.y:p.x;
   int block=4*span;
   int start=(i/block)*span+i%span;
   ivec2 base=vertical?ivec2(p.x,start):ivec2(start,p.y);
   ivec2 lane=vertical?ivec2(0,64):ivec2(64,0);
   float angle=direction*6.28318530718*float(i%block)/float(block);
   vec2 w=vec2(cos(angle),sin(angle));
   vec4 a=texelFetch(source,base,0);
   vec4 b=texelFetch(source,base+lane,0);
   vec4 c=texelFetch(source,base+2*lane,0);
   vec4 d=texelFetch(source,base+3*lane,0);
   vec4 q=.5*(a+rotatePair(b+rotatePair(c+rotatePair(d,w),w),w));
   #ifdef DISPLAY
     // Fold the sponge and display encoding into the final inverse pass.
     // Keep the signed, unencoded state in BA for the next pressure step.
     vec2 edge=clamp(min(vec2(p),255.-vec2(p))*.035,0.,1.);
     vec2 hv=clamp(q.xz*edge.x*edge.y,vec2(-.68,-9.),vec2(.68,9.));
     float scar=texture2D(contact,vec2(p)/256.+${0.5 / spectralCells}).g;
     gl_FragColor=vec4((128.+180.*hv.x)/255.,max(scar,.078*abs(hv.y)),hv);
   #else
     gl_FragColor=q;
   #endif
 }`

const propagate = `
 uniform sampler2D source;
 uniform float dt;
 void main(){
   ivec2 p=ivec2(gl_FragCoord.xy);
   vec4 q=texelFetch(source,p,0);
   float k=length(min(vec2(p),256.-vec2(p)))*${(2 * Math.PI) / width};
   // tanh(10) already rounds to 1 in FP32. Larger inputs can overflow
   // exp-based implementations and contaminate the entire inverse FFT.
   float omega=sqrt(9.81*k*tanh(min(10.,k*${wakeDepth}.)));
   float s=sin(omega*dt);
   float c=cos(omega*dt);
   vec2 h=c*q.xy+(s/max(.0001,omega))*q.zw;
   vec2 v=c*q.zw-(omega*s)*q.xy;
   float damping=exp(-(.48+.065*k*k)*dt);
   gl_FragColor=k>0.?vec4(h,v)*damping:vec4(0.);
 }`

// Compact velocity impulses rendered as one instanced additive draw. No
// per-fragment loop over all the droplets in a coolant spill.
function splashes() {
  const kicks = new T.InstancedBufferAttribute(new Float32Array(256 * 4), 4).setUsage(T.DynamicDrawUsage)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setAttribute('kick', kicks)
  geometry.instanceCount = 0
  const origin = new T.Vector2()
  const material = new T.ShaderMaterial({
    vertexShader: `
      attribute vec4 kick;
      uniform vec2 origin;
      varying vec3 pulse;
      void main(){
        vec2 m=kick.xy-origin+position.xy*kick.w;
        gl_Position=vec4(m*${2 / width}+1./256.,0.,1.);
        pulse=vec3(position.xy,kick.z);
      }`,
    fragmentShader: `
      varying vec3 pulse;
      void main(){
        float q=dot(pulse.xy,pulse.xy);
        float w=max(0.,1.-q);
        gl_FragColor=vec4(0.,0.,pulse.z*w*w*(1.-4.*q),0.);
      }`,
    uniforms: { origin: { value: origin } },
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    depthTest: false,
    depthWrite: false,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  function impulse(x: number, z: number, strength: number, radius: number) {
    if (
      geometry.instanceCount >= kicks.count ||
      !Number.isFinite(x + z + strength + radius) ||
      !strength ||
      radius <= 0
    )
      return
    kicks.setXYZW(
      geometry.instanceCount++,
      x,
      z,
      T.MathUtils.clamp(strength, -12, 12),
      T.MathUtils.clamp(radius, (2.5 * width) / n, width / 4),
    )
  }
  return { mesh, origin, kicks, geometry, material, impulse }
}

export function gpuWake(renderer: T.WebGLRenderer, contact: T.DataTexture) {
  const target = () => new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType, depthBuffer: false })
  const state = target(),
    scratch = target()
  const gl = renderer.getContext()
  const prior = renderer.getRenderTarget()
  const face = renderer.getActiveCubeFace(),
    mip = renderer.getActiveMipmapLevel()
  let complete = true
  try {
    for (const rt of [state, scratch]) {
      renderer.setRenderTarget(rt)
      complete &&= gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    }
  } finally {
    renderer.setRenderTarget(prior, face, mip)
  }
  if (!complete) {
    state.dispose()
    scratch.dispose()
    return null
  }
  const uniforms = {
    source: { value: state.texture },
    contact: { value: contact },
    span: { value: 1 },
    direction: { value: -1 },
    vertical: { value: false },
    dt: { value: spectralStep },
    fresh: { value: true },
    shift: { value: new T.Vector2() },
    pose: { value: new T.Vector4() },
    load: { value: new T.Vector3() },
  }
  function material(fragmentShader: string, display = false) {
    return new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      defines: display ? { DISPLAY: 1 } : {},
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
    })
  }
  const force = material(pressure),
    fft = material(butterfly),
    phase = material(propagate),
    finish = material(butterfly, true)
  const triangle = new T.BufferGeometry()
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new T.Mesh(triangle, force),
    camera = new T.Camera()
  mesh.frustumCulled = false
  const drops = splashes()
  let current = state
  function pass(mat: T.ShaderMaterial) {
    uniforms.source.value = current.texture
    current = current === state ? scratch : state
    mesh.material = mat
    renderer.setRenderTarget(current)
    renderer.render(mesh, camera)
  }
  function transform(inverse: boolean) {
    uniforms.direction.value = inverse ? 1 : -1
    for (let axis = 0; axis < 2; axis++) {
      uniforms.vertical.value = axis === 1
      for (let span = 1; span < n; span *= 4) {
        uniforms.span.value = span
        pass(inverse && axis === 1 && span === n / 4 ? finish : fft)
      }
    }
  }

  let elapsed = 0,
    peak = 0,
    previous: Keel | undefined
  function reset() {
    previous = undefined
    uniforms.fresh.value = true
    drops.geometry.instanceCount = elapsed = peak = 0
    current = state
  }
  let warmed = false
  function restored() {
    warmed = false
    reset()
  }
  const forgetTargets = releaseOnLoss(renderer, state, scratch)
  renderer.domElement.addEventListener('webglcontextrestored', restored)
  function warm() {
    if (warmed) return
    const previous = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    try {
      renderer.setRenderTarget(scratch)
      for (const mat of [force, fft, phase, finish]) {
        mesh.material = mat
        renderer.compile(mesh, camera)
      }
      renderer.compile(drops.mesh, camera)
      warmed = true
    } finally {
      renderer.setRenderTarget(previous, face, mip)
    }
  }
  function advance(boat: Keel, dt: number, field: { x: number; z: number; active: boolean }, dirty: boolean) {
    dt = Math.min(dt, 0.25)
    if (previous && Math.hypot(boat.x - previous.x, boat.z - previous.z) > 2 + 60 * dt) reset()
    previous = boat
    if (!field.active && (!uniforms.fresh.value || dirty)) reset()
    if (!(dt > 0)) return
    peak = Math.max(peak, boat.slam)
    if (!field.active && !drops.geometry.instanceCount && Math.abs(boat.speed) <= 0.3 && peak <= 0.015) return
    elapsed += dt
    // The CPU discards out-of-window kicks on the first complete tick.
    if (!field.active && elapsed >= spectralStep) reset()
    if (!field.active || !dirty) return
    // At low display rates evolve all elapsed ticks with one exact modal
    // rotation. Combine the pressure into a single kick at the current pose.
    const h = Math.max(1, Math.floor(elapsed / spectralStep + 1e-8)) * spectralStep
    elapsed = Math.max(0, elapsed - h)
    const power = Math.min(Math.abs(boat.speed) / 14, 1.42)
    uniforms.dt.value = h
    uniforms.load.value.set(
      0.48 * h * (power * power * 29 + peak * 42),
      0.48 * h * power * 14,
      boat.speed < 0 ? -1 : 1,
    )
    uniforms.pose.value.set(boat.x - field.x, boat.z - field.z, Math.cos(boat.yaw), Math.sin(boat.yaw))
    uniforms.shift.value
      .set(field.x, field.z)
      .sub(drops.origin)
      .multiplyScalar(n / width)
      .round()
    drops.origin.set(field.x, field.z)
    peak = 0
    const prior = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel()
    const auto = renderer.autoClear
    try {
      renderer.autoClear = false
      pass(force)
      if (drops.geometry.instanceCount) {
        drops.kicks.needsUpdate = true
        renderer.render(drops.mesh, camera)
        drops.geometry.instanceCount = 0
      }
      transform(false)
      pass(phase)
      transform(true)
      uniforms.fresh.value = false
    } finally {
      renderer.setRenderTarget(prior, face, mip)
      renderer.autoClear = auto
    }
  }
  function dispose() {
    forgetTargets()
    renderer.domElement.removeEventListener('webglcontextrestored', restored)
    state.dispose()
    scratch.dispose()
    triangle.dispose()
    drops.geometry.dispose()
    for (const m of [force, fft, phase, finish, drops.material]) m.dispose()
  }
  return { texture: state.texture, advance, impulse: drops.impulse, reset, warm, dispose }
}
