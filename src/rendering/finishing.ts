import { sink, lensTime } from '../cinematics/tide.ts'
import { eclipseGLSL } from '../cinematics/eclipse.ts'
import * as T from 'three'
import { u } from './surfaces.ts'
import { tuning } from '../core/config.ts'

// Offscreen color stays linear through blending, reflections, and bloom.
// Test the actual framebuffer instead of assuming every WebGL2 device can
// render into a half-float texture. No multisampling on the copy source.
function supportsHDR(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
    return false
  const test = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })
  renderer.setRenderTarget(test)
  const supported = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  renderer.setRenderTarget(null)
  test.dispose()
  return supported
}

export function finishing(renderer: T.WebGLRenderer) {
  const hdr = supportsHDR(renderer)
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const target = (depthBuffer = false) =>
    new T.WebGLRenderTarget(1, 1, { type, depthBuffer, colorSpace: T.LinearSRGBColorSpace })
  const source = target(true),
    a = target(),
    b = target()
  const screen = new T.BufferGeometry()
  screen.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const ortho = new T.OrthographicCamera()
  const texel = new T.Vector2()
  const uniforms = {
    sinkUV: { value: new T.Vector2() },
    ending: { value: -1 },
    frame: { value: source.texture },
    glare: { value: a.texture },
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
        `varying vec2 st; uniform sampler2D frame,image,glare; uniform vec2 texel,axis;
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
  const shading = `
   vec3 display(vec3 c){
     // Fixed exposure, a mild toe and a continuous shoulder per channel.
     c=max(vec3(0.),c*exposure);
     c*=.91+.09*smoothstep(vec3(.002),vec3(.09),c);
     vec3 over=max(c-.49,vec3(0.));
     return min(c,vec3(.49))+.51*over/(over+.51);
   }
   void main(){
     vec3 c=texture2D(frame,st).rgb;
     // Limit stair-stepping without blurring subtle roughness variation.
     vec3 x=texture2D(frame,st+vec2(texel.x,0.)).rgb+texture2D(frame,st-vec2(texel.x,0.)).rgb;
     vec3 y=texture2D(frame,st+vec2(0.,texel.y)).rgb+texture2D(frame,st-vec2(0.,texel.y)).rgb;
     vec3 avg=.25*(x+y);
     float edge=smoothstep(.08,.72,length(c-avg));
     c=mix(c,avg,.22*edge);
     if(strength>0.)c+=texture2D(glare,st).rgb*strength;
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
  let backdrop: T.FramebufferTexture | undefined
  function resize() {
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    if (w === source.width && h === source.height) return
    source.setSize(w, h)
    for (const t of [a, b]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    texel.set(1 / w, 1 / h)
    backdrop?.dispose()
    backdrop = new T.FramebufferTexture(w, h)
    backdrop.type = type
    backdrop.minFilter = backdrop.magFilter = T.LinearFilter
    u.background.value = backdrop
    u.texel.value.copy(texel)
  }
  let captured = false
  // Called by the first visible refractor after all opaque draws. The snapshot
  // is never sampled while attached. No recursive transparent refraction.
  function capture() {
    if (captured || !backdrop || renderer.getRenderTarget() !== source) return
    captured = true
    if (tuning.refraction > 0 && hdr) {
      renderer.copyFramebufferToTexture(backdrop)
      u.refractAmount.value = tuning.refraction
    }
  }
  function pass(material: T.ShaderMaterial, out: T.WebGLRenderTarget | null) {
    triangle.material = material
    renderer.setRenderTarget(out)
    renderer.render(triangle, ortho)
  }
  function render(scene: T.Scene, camera: T.Camera, ending: number) {
    resize()
    captured = false
    u.refractAmount.value = 0
    renderer.setRenderTarget(source)
    renderer.render(scene, camera)
    u.refractAmount.value = 0
    uniforms.strength.value = tuning.bloom
    uniforms.exposure.value = tuning.exposure
    if (tuning.bloom > 0) {
      pass(extract, a)
      uniforms.axis.value.set(1.6 / a.width, 0)
      uniforms.image.value = a.texture
      pass(blur, b)
      uniforms.axis.value.set(0, 1.6 / b.height)
      uniforms.image.value = b.texture
      pass(blur, a)
    }
    const center = sink(ending)
    uniforms.sinkUV.value.set(center.x, center.y)
    uniforms.ending.value = lensTime(ending)
    pass(uniforms.ending.value > 1.5 ? finale : resolve, null)
  }
  // Material variants depend on the destination colour space. Compile
  // against the same linear target that receives the exterior pass.
  function prepare(subject: T.Object3D, camera: T.Camera, scene: T.Scene) {
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(source)
    try {
      return renderer.compileAsync(subject, camera, scene)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  return { hdr, capture, render, prepare }
}
