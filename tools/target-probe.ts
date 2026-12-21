// Verify the opaque copy *inside* a draw and sample it with a second
// transparent pass. WebGL forbids copyTexSubImage2D from an MSAA FBO.
import * as T from 'three'
import { sceneTarget } from '../src/rendering/scene-target.ts'
import { tuning } from '../src/core/config.ts'
import { u } from '../src/rendering/uniforms.ts'

export function testTarget() {
  const renderer = new T.WebGLRenderer()
  const gl = renderer.getContext() as WebGL2RenderingContext
  const target = sceneTarget(renderer)
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  cam.position.z = 2
  const scene = new T.Scene()
  const quad = new T.PlaneGeometry(2, 2)
  scene.add(new T.Mesh(quad, new T.MeshBasicMaterial({ color: 0xff0000 })))
  const copy = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { source: u.background },
      vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'uniform sampler2D source;varying vec2 v;void main(){gl_FragColor=vec4(0.,texture2D(source,v).r,0.,1.);}',
    }),
  )
  copy.onBeforeRender = target.capture
  copy.visible = target.hdr
  scene.add(copy)
  const samples = []
  for (const [size, aa] of [
    [64, 0],
    [64, 1],
    [72, 1],
    [72, 0],
    [64, 1],
  ]) {
    tuning.msaa = aa
    target.begin(size, size)
    renderer.setRenderTarget(target.source)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    const pixel = target.hdr ? new Uint16Array(4) : new Uint8Array(4)
    renderer.readRenderTargetPixels(target.source, 18, 18, 1, 1, pixel)
    samples.push({
      size,
      r: pixel[0],
      g: pixel[1],
      a: pixel[3],
      samples: target.source.samples,
      pass: target.hdr ? pixel[1] === 15360 && pixel[0] === 0 : pixel[0] === 255,
      error: gl.getError(),
    })
  }
  renderer.dispose()
  return { hdr: target.hdr, samples }
}
