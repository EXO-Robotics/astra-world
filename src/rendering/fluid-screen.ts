import { releaseOnLoss } from './targets.ts'
import * as T from 'three'
import { fluidTiles } from './fluid-tiles.ts'
import type { GpuSplashFrame } from './gpu-splash.ts'
import { u } from './uniforms.ts'

const vertexShader = `
 attribute vec4 bounds;
 varying vec2 st;
 #ifdef PARTICLE
 attribute vec4 sphere;
 varying vec4 ball;
 #endif
 void main(){
   st=mix(bounds.xy,bounds.zw,position.xy);
   gl_Position=vec4(st*2.-1.,0.,1.);
   #ifdef PARTICLE
   ball=sphere;
   #endif
 }`

type Cloud = { frame: GpuSplashFrame; center: T.Vector3; bounds: T.Sphere }

// Interpolate the solver's two position buffers on the GPU. Each quad
// follows one texel. Compute its conservative bounds in eye space, just as
// the CPU does for rain, including spheres that cross the clipping planes.
const gpuVertexShader = `
 uniform sampler2D droplets,prior;
 uniform int stride;
 uniform float phase;
 uniform vec3 origin;
 uniform vec2 clipRange;
 uniform mat4 lens;
 varying vec2 st;
 varying vec4 ball;
 void main(){
   ivec2 p=ivec2(gl_InstanceID%stride,gl_InstanceID/stride);
   vec4 q=mix(texelFetch(prior,p,0),texelFetch(droplets,p,0),phase);
   vec3 eye=(viewMatrix*vec4(origin+q.xyz,1.)).xyz;
   float r=q.w,z=-eye.z;
   ball=vec4(eye,r);
   if(r<=0.||z+r<=clipRange.x||z-r>=clipRange.y||dot(eye,eye)<=r*r){
     st=vec2(0.);
     gl_Position=vec4(2.,2.,2.,1.);
     return;
   }
   vec2 corner=position.xy*2.-1.;
   vec2 xy=eye.xy+r*corner;
   vec2 depth=max(vec2(clipRange.x),z-r*sign(corner*xy));
   vec2 ndc=xy*vec2(lens[0].x,lens[1].y)/depth-lens[2].xy;
   st=ndc*.5+.5;
   gl_Position=vec4(ndc,0.,1.);
 }`

// R and G store the whole and fractional parts of linear eye depth.
// A single half float loses the small gradients needed for distant normals.
const camera = `
 varying vec2 st;
 uniform mat4 lens;
 vec3 ray(vec2 uv){
   return vec3((uv*2.-1.+lens[2].xy)/vec2(lens[0].x,lens[1].y),-1.);
 }`
const impostor =
  camera +
  `
 varying vec4 ball;
 uniform vec2 clipRange;
 void main(){
   vec3 d=normalize(ray(st));
   float t=dot(ball.xyz,d);
   // Distance to the ray avoids subtracting two squared camera distances.
   vec3 delta=ball.xyz-d*t;
   float h2=ball.w*ball.w-dot(delta,delta);
   if(h2<=0.)discard;
   float h=sqrt(h2);
   float front=max(clipRange.x,(t-h)*-d.z);
   float back=min(clipRange.y,(t+h)*-d.z);
   if(back<=front)discard;
   #ifdef THICKNESS
     // Accumulate optical path in alpha without changing the nearest hit.
     gl_FragColor=vec4(0.,0.,0.,(back-front)/-d.z);
   #else
     gl_FragDepth=front/clipRange.y;
     gl_FragColor=vec4(floor(front),fract(front),ball.w,0.);
   #endif
 }`

// Separable narrow-range filter. A compact depth kernel excludes other
// layers, while the projected radius sets the screen-space support. Empty
// centers stay empty so the filter can't grow a halo over the silhouette.
const smooth =
  camera +
  `
 uniform sampler2D field;
 uniform vec2 pixel,axis;
 void main(){
   // Use the exact texel. A trace of another pixel's high word would
   // otherwise turn a cleared texel into a near-camera phantom.
   vec4 s=texelFetch(field,ivec2(gl_FragCoord.xy),0);
   if(s.b<=0.)discard;
   float z=s.r+s.g;
   float radiusPx=.5*lens[1].y*s.b/(pixel.y*z);
   float width=clamp(1.45*radiusPx,1.,14.);
   vec2 stepUV=axis*max(1.,width/6.);
   vec2 sum=vec2(0.,s.a);
   float weight=1.;
   for(int i=1;i<=6;i++){
     float x=float(i)*max(1./width,1./6.);
     if(x>1.)break;
     float spatial=exp(-2.2*x*x);
     for(int j=-1;j<=1;j+=2){
       vec4 q=textureLod(field,st+float(i*j)*stepUV,0.);
       float dz=(q.r+q.g)-z;
       float gap=dz/(1.85*s.b);
       float rangeWeight=max(0.,1.-gap*gap);
       float w=q.b>0.?spatial*rangeWeight*rangeWeight:0.;
       sum+=vec2(dz,q.a)*w;
       weight+=w;
     }
   }
   sum/=weight;
   z+=sum.x;
   vec2 depth=vec2(floor(z),fract(z));
   // In the last pass replace kernel radius with a coverage channel for
   // normalized bilinear upsampling at the edge of the liquid.
   gl_FragColor=axis.x>0.?vec4(depth,s.b,sum.y):vec4(depth,sum.y,1.);
 }`

const shade =
  camera +
  `
 uniform sampler2D field,background,tex;
 uniform vec2 pixel,texel;
 uniform float bounce,refractAmount,time;

 float depth(vec4 s){return (s.r+s.g)/max(s.a,.0001);}
 float slope(vec4 a,vec4 b,float z,float unit){
   // One-sided at silhouettes, weighted central differences elsewhere.
   vec2 dz=vec2(z-depth(a),depth(b)-z);
   vec2 rel=dz/unit;
   vec2 w=vec2(a.a,b.a)/(1.+rel*rel);
   return dot(dz,w)/max(.04,w.x+w.y);
 }
 void main(){
   vec4 s=texture2D(field,st);
   if(s.a<.04)discard;
   float z=depth(s);
   // Don't interpolate across a discontinuity between two liquid layers.
   // Keep subpixel coverage when interpolating against empty space.
   vec4 nearest=texelFetch(field,ivec2(st*vec2(textureSize(field,0))),0);
   if(nearest.a>.5 && abs(depth(nearest)-z)>8.*pixel.y*z/lens[1].y){
     s=nearest;
     z=depth(s);
   }
   vec2 dx=vec2(pixel.x,0.), dy=vec2(0.,pixel.y);
   vec4 l=texture2D(field,st-dx),r=texture2D(field,st+dx);
   vec4 b=texture2D(field,st-dy),t=texture2D(field,st+dy);
   vec2 size=2.*pixel*z/vec2(lens[0].x,lens[1].y);
   vec3 dir=ray(st);
   vec3 tx=vec3(size.x,0.,0.)+dir*slope(l,r,z,1.8*size.x);
   vec3 ty=vec3(0.,size.y,0.)+dir*slope(b,t,z,1.8*size.y);
   vec3 N=normalize(cross(tx,ty));
   // The main pass tests against the original scene's perspective depth.
   gl_FragDepth=.5*(1.-lens[2].z+lens[3].z/z);

   vec3 I=normalize(dir);
   vec3 world=cameraPosition+transpose(mat3(viewMatrix))*(dir*z);
   vec2 wave=world.xz*.39+world.y*vec2(.27,-.42);
   float k=texture2D(tex,(wave+time*.83)/256.).r;
   float h=texture2D(tex,(wave.yx*2.3-time*.71+k)/256.).r;
   N=normalize(N+vec3(k-.5,h-.5,0.)*.115);
   float cosine=clamp(dot(-I,N),0.,1.);
   float fresnel=.02+.98*pow(1.-cosine,5.);
   // A constant bright contour makes the atomized spray look like rings.
   // As a droplet shrinks, shade it as one glint with a sunward edge.
   float edge=1.-min(min(l.a,r.a),min(b.a,t.a));
   float key=clamp(.5+.36*(b.a-t.a)+.29*(r.a-l.a),0.,1.);
   float rim=max(pow(1.-cosine,2.),(.10+.54*key*key)*edge);
   vec3 R=transpose(mat3(viewMatrix))*reflect(I,N);
   float sky=smoothstep(-.1,.86,R.y);
   float fire=smoothstep(.18,.98,-R.y);
   float horizon=exp(-32.*abs(R.y+.05-.08*k));
   float sun=max(0.,dot(R,normalize(vec3(-.43,.69,.35))));

   // The splats overlap. The effective absorption coefficients include
   // that packing density. Red dies out first through a deep jet.
   float path=s.b/s.a;
   float fine=1.-smoothstep(1.3,5.,path/max(size.y,.001));
   vec3 transmission=exp(-vec3(.165,.054,.022)*path);
   vec3 through=vec3(.015,.32,.58);
   if(refractAmount>0.){
     vec3 exitPoint=dir*z+refract(I,N,.75)*min(path*.67,14.);
     vec2 uv=.5*(exitPoint.xy*vec2(lens[0].x,lens[1].y)/max(.01,-exitPoint.z)-lens[2].xy+1.);
     vec2 scan=mix(gl_FragCoord.xy*texel,uv,refractAmount);
     through=mix(through,texture2D(background,clamp(scan,.001,.999)).rgb,refractAmount);
   }
   vec3 deep=mix(vec3(.002,.052,.16),vec3(.003,.27,.53),sky);
   vec3 c=mix(deep,.78*through,transmission)*(1.-fresnel);
   c+=vec3(.006,.14,.27)*(.52+sky*h);
   c+=vec3(.12,.98,1.42)*(.75*rim+.31*horizon+.28*sky*k);
   c+=vec3(1.32,.4,.058)*fire*bounce*(.19+.73*h*h)*(1.-.74*rim);
   c+=vec3(.96,1.28,1.48)*(3.6*pow(sun,58.)+.42*pow(sun,9.)+1.26*fresnel+.55*rim*rim);
   vec3 glint=vec3(.43,.89,1.18)*(.58+.48*key+.67*sun);
   c=mix(c,glint,.54*fine);
   float alpha=.68+.21*(1.-transmission.g)+.25*rim-.16*edge*fine;
   gl_FragColor=vec4(c,min(.99,alpha)*smoothstep(.04,.96,s.a));
 }`

export function createFluidScreen(renderer: T.WebGLRenderer) {
  const { particles, gpuParticles, occupied, project } = fluidTiles()
  const target = (depthBuffer: boolean) =>
    new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer, samples: 0 })
  const front = target(true),
    scratch = target(false)
  const forgetTargets = releaseOnLoss(renderer, front, scratch)
  const lens = { value: new T.Matrix4() },
    clipRange = { value: new T.Vector2() },
    pixel = { value: new T.Vector2() },
    axis = { value: new T.Vector2() },
    field = { value: front.texture }
  const gpu = {
    lens,
    clipRange,
    droplets: { value: null as T.Texture | null },
    prior: { value: null as T.Texture | null },
    stride: { value: 0 },
    phase: { value: 0 },
    origin: { value: new T.Vector3() },
  }
  function particleMaterial(texture: boolean, additive: boolean) {
    return new T.ShaderMaterial({
      vertexShader: texture ? gpuVertexShader : vertexShader,
      fragmentShader: impostor,
      defines: additive ? { PARTICLE: 1, THICKNESS: 1 } : { PARTICLE: 1 },
      uniforms: texture ? gpu : { lens, clipRange },
      depthWrite: !additive,
      depthTest: !additive,
      transparent: additive,
      blending: additive ? T.CustomBlending : T.NoBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    })
  }
  const hit = particleMaterial(false, false),
    thickness = particleMaterial(false, true),
    gpuHit = particleMaterial(true, false),
    gpuThickness = particleMaterial(true, true)
  const filter = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: smooth,
    uniforms: { lens, pixel, axis, field },
    depthWrite: false,
    depthTest: false,
    blending: T.NoBlending,
  })
  const composite = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: shade,
    uniforms: {
      lens,
      pixel,
      field: { value: front.texture },
      tex: u.tex,
      time: u.time,
      bounce: u.bounce,
      background: u.background,
      texel: u.texel,
      refractAmount: u.refractAmount,
    },
    transparent: true,
    depthWrite: false,
  })
  const splats = new T.Mesh(particles, hit)
  const burst = new T.Mesh(gpuParticles, gpuHit)
  const blur = new T.Mesh(occupied, filter)
  const surface = new T.Mesh(occupied, composite)
  surface.name = 'Reconstructed liquid surface'
  splats.frustumCulled = burst.frustumCulled = blur.frustumCulled = surface.frustumCulled = false
  surface.renderOrder = 1
  surface.visible = false
  const color = new T.Color()

  function warm(cam: T.PerspectiveCamera, withGpu: boolean) {
    const stages = new T.Group()
    stages.add(new T.Mesh(particles, [hit, thickness]), new T.Mesh(occupied, [filter, composite]))
    if (withGpu) stages.add(new T.Mesh(gpuParticles, [gpuHit, gpuThickness]))
    const previous = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel()
    // Compile for the same linear destination as the actual passes. Restore
    // it synchronously so parallel linking can overlap the next scene draw.
    try {
      renderer.setRenderTarget(front)
      return renderer.compileAsync(stages, cam)
    } finally {
      renderer.setRenderTarget(previous, face, level)
    }
  }

  function prepare(
    cam: T.PerspectiveCamera,
    xyzr: Float32Array,
    count: number,
    w: number,
    h: number,
    cloud?: Cloud,
  ) {
    surface.visible = false
    if ((count <= 0 && !cloud) || w < 1 || h < 1) return
    cam.updateMatrixWorld()
    const scale = Math.min(1, Math.sqrt(400000 / (w * h)))
    const width = Math.max(1, Math.floor(w * scale)),
      height = Math.max(1, Math.floor(h * scale))
    if (!project(cam, xyzr, count, width, height, cloud?.bounds, cloud?.frame.count)) return
    if (cloud && gpuParticles.instanceCount) {
      gpu.droplets.value = cloud.frame.position
      gpu.prior.value = cloud.frame.previous
      gpu.stride.value = cloud.frame.width
      gpu.phase.value = cloud.frame.mix
      gpu.origin.value.copy(cloud.center)
    }

    front.setSize(width, height)
    scratch.setSize(width, height)
    lens.value.copy(cam.projectionMatrix)
    clipRange.value.set(cam.near, cam.far)
    pixel.value.set(1 / width, 1 / height)

    const previous = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel()
    const auto = renderer.autoClear,
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(color)
    try {
      renderer.autoClear = false
      renderer.setClearColor(0, 0)
      renderer.setRenderTarget(front)
      renderer.clear(true, true, false)
      // Finish every depth write before adding either thickness. CPU rain
      // and GPU splash share one attachment, one filter and one composite.
      if (particles.instanceCount) {
        splats.material = hit
        renderer.render(splats, cam)
      }
      if (gpuParticles.instanceCount) {
        burst.material = gpuHit
        renderer.render(burst, cam)
        burst.material = gpuThickness
        renderer.render(burst, cam)
      }
      if (particles.instanceCount) {
        splats.material = thickness
        renderer.render(splats, cam)
      }
      renderer.setRenderTarget(scratch)
      renderer.clear(true, false, false)
      field.value = front.texture
      axis.value.set(pixel.value.x, 0)
      renderer.render(blur, cam)
      renderer.setRenderTarget(front)
      renderer.clear(true, false, false)
      field.value = scratch.texture
      axis.value.set(0, pixel.value.y)
      renderer.render(blur, cam)
      surface.visible = true
    } finally {
      renderer.setRenderTarget(previous, face, level)
      renderer.setClearColor(color, alpha)
      renderer.autoClear = auto
    }
  }

  function dispose() {
    forgetTargets()
    surface.visible = false
    front.dispose()
    scratch.dispose()
    particles.dispose()
    occupied.dispose()
    gpuParticles.dispose()
    for (const material of [hit, thickness, gpuHit, gpuThickness, filter, composite]) material.dispose()
  }
  return { surface, prepare, warm, dispose }
}
