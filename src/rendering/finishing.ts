import { releaseOnLoss } from './targets.ts'
import { sceneTarget } from './scene-target.ts'
import { sink, lensTime } from '../cinematics/tide.ts'
import { eclipseGLSL } from '../cinematics/eclipse.ts'
import * as T from 'three'
import { u } from './surfaces.ts'
import { tuning } from '../core/config.ts'

export function finishing(renderer: T.WebGLRenderer) {
  const { hdr, type, source, capture, begin, samples } = sceneTarget(renderer)
  const target = () =>
    new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false, colorSpace: T.LinearSRGBColorSpace })
  const a = target(),
    b = target(),
    wide = target(),
    halo = target()
  const screen = new T.BufferGeometry()
  screen.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const ortho = new T.OrthographicCamera()
  const texel = new T.Vector2()
  const uniforms = {
    beamMap: u.beamMap,
    sinkUV: { value: new T.Vector2() },
    ending: { value: -1 },
    frame: { value: source.texture },
    glare: { value: a.texture },
    wide: { value: wide.texture },
    halo: { value: halo.texture },
    texel: { value: texel },
    image: { value: a.texture },
    axis: { value: new T.Vector2() },
    exposure: { value: 1 },
    strength: { value: 0 },
    threshold: { value: hdr ? 1.12 : 0.76 },
  }
  function program(code: string) {
    return new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      blending: T.NoBlending,
      vertexShader: `varying vec2 st; void main(){gl_Position=vec4(position,1.);st=position.xy*.5+.5;}`,
      fragmentShader:
        `varying vec2 st; uniform sampler2D frame,image,glare,wide,halo; uniform vec2 texel,axis;
        uniform float threshold,strength,exposure;` + code,
    })
  }
  const extract = program(`
   vec3 bright(vec2 d){
     vec3 c=min(texture2D(frame,st+texel*d).rgb,vec3(12.));
     float y=dot(c,vec3(.24,.66,.10));
     return c*smoothstep(threshold*.6,threshold*1.45,y);
   }
   void main(){
     gl_FragColor=vec4((bright(vec2(1.,1.))+bright(vec2(-1.,1.))+bright(vec2(1.,-1.))+bright(vec2(-1.,-1.)))*.25,1.);
   }`)
  // Separable Gaussian with bilinear pairs on the quarter-size image.
  const blur = program(`
   vec3 pair(float r){return texture2D(image,st+r*axis).rgb+texture2D(image,st-r*axis).rgb;}
   void main(){
     gl_FragColor=vec4(.227*texture2D(image,st).rgb+.3162*pair(1.385)+.0703*pair(3.231),1.);
   }`)
  // Bilinear tent footprint, two small scales beyond the tight halo.
  const reduce = program(`
   void main(){
     vec3 sum=texture2D(image,st).rgb*4.;
     sum+=texture2D(image,st+axis).rgb+texture2D(image,st-axis).rgb;
     sum+=texture2D(image,st+axis*vec2(1.,-1.)).rgb+texture2D(image,st-axis*vec2(1.,-1.)).rgb;
     gl_FragColor=vec4(sum*.125,1.);
   }`)
  releaseOnLoss(renderer, a, b, wide, halo)
  const shading = `
   vec3 display(vec3 c){
     // Mild toe. Compress the brightest channels together to preserve hue
     // in the cyan highlights and avoid pushing all embers toward yellow.
     c=max(vec3(0.),c*exposure);
     c*=.91+.09*smoothstep(vec3(.002),vec3(.09),c);
     vec3 over=max(c-.49,vec3(0.));
     vec3 shoulder=min(c,vec3(.49))+.51*over/(over+.51);
     float peak=max(c.r,max(c.g,c.b));
     float white=max(0.,peak-.49);
     vec3 chroma=c*((min(.49,peak)+.51*white/(white+.51))/max(.001,peak));
     return mix(shoulder,chroma,.18*smoothstep(.6,2.5,peak));
   }
   void main(){
     vec3 c=texture2D(frame,st).rgb;
     // Limit stair-stepping without blurring subtle roughness variation.
     vec3 x=texture2D(frame,st+vec2(texel.x,0.)).rgb+texture2D(frame,st-vec2(texel.x,0.)).rgb;
     vec3 y=texture2D(frame,st+vec2(0.,texel.y)).rgb+texture2D(frame,st-vec2(0.,texel.y)).rgb;
     vec3 avg=.25*(x+y);
     float edge=smoothstep(.08,.72,length(c-avg));
     c=mix(c,avg,.22*edge);
     if(strength>0.) c+=(.77*texture2D(glare,st).rgb+.20*texture2D(wide,st).rgb+
        .11*texture2D(halo,st).rgb)*strength;
     #ifdef ECLIPSE
       c=eclipse(c,st);
     #endif
     gl_FragColor=vec4(display(c),1.);
     #include <colorspace_fragment>
   }`
  const resolve = program(shading)
  const finale = program(eclipseGLSL + shading)
  finale.defines = { ECLIPSE: 1 }
  const triangle = new T.Mesh(screen, resolve)
  triangle.frustumCulled = false
  function resize() {
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    begin(w, h)
    if (texel.x === 1 / w && texel.y === 1 / h) return
    for (const t of [a, b]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    wide.setSize(Math.ceil(w / 8), Math.ceil(h / 8))
    halo.setSize(Math.ceil(w / 16), Math.ceil(h / 16))
    texel.set(1 / w, 1 / h)
    u.texel.value.copy(texel)
  }
  function pass(material: T.ShaderMaterial, out: T.WebGLRenderTarget | null) {
    triangle.material = material
    renderer.setRenderTarget(out)
    renderer.render(triangle, ortho)
  }
  function render(scene: T.Scene, camera: T.Camera, ending: number, ev = 0, fade = 1) {
    resize()
    renderer.setRenderTarget(source)
    renderer.render(scene, camera)
    u.refractAmount.value = 0
    uniforms.strength.value = tuning.bloom
    uniforms.exposure.value = tuning.exposure * 2 ** ev * fade
    if (tuning.bloom > 0) {
      pass(extract, a)
      uniforms.axis.value.set(1.6 / a.width, 0)
      uniforms.image.value = a.texture
      pass(blur, b)
      uniforms.axis.value.set(0, 1.6 / b.height)
      uniforms.image.value = b.texture
      pass(blur, a)
      uniforms.image.value = a.texture
      uniforms.axis.value.set(2 / a.width, 2 / a.height)
      pass(reduce, wide)
      uniforms.image.value = wide.texture
      uniforms.axis.value.set(2 / wide.width, 2 / wide.height)
      pass(reduce, halo)
    }
    const center = sink(ending)
    uniforms.sinkUV.value.set(center.x, center.y)
    uniforms.ending.value = lensTime(ending)
    pass(uniforms.ending.value > 1.5 ? finale : resolve, null)
  }
  return { hdr, capture, render, samples }
}
