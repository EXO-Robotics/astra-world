import { releaseOnLoss } from './targets.ts'
import * as T from 'three'
import { tuning } from '../core/config.ts'
import { u } from './uniforms.ts'

// Four RGBA16F samples and four depth samples cost about 48 extra bytes
// per pixel. Budget the main scene only. Mirrors, particles and bloom stay
// single-sampled. Do not assume the same formats/sample counts on all GPUs.
export function chooseSamples(supported: readonly number[], pixels: number, enabled: boolean) {
  if (!enabled || pixels <= 0) return 0
  for (const n of [4, 2]) if (supported.includes(n) && pixels * n <= 6_000_000) return n
  return 0
}

function halfFloat(renderer: T.WebGLRenderer, gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
    return false
  const probe = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(probe)
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  renderer.setRenderTarget(previous)
  probe.dispose()
  return ok
}

export function sceneTarget(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const hdr = halfFloat(renderer, gl)
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const formats = (format: number): Int32Array =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)
  const counts = hdr
    ? Array.from(formats(gl.RGBA16F)).filter((n) => formats(gl.DEPTH_COMPONENT24).includes(n))
    : []
  const source = new T.WebGLRenderTarget(1, 1, {
    type,
    colorSpace: T.LinearSRGBColorSpace,
    resolveDepthBuffer: false,
  })
  const backdrop = new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    colorSpace: T.LinearSRGBColorSpace,
  })
  releaseOnLoss(renderer, source, backdrop)
  backdrop.texture.minFilter = backdrop.texture.magFilter = T.NearestFilter
  u.background.value = hdr ? backdrop.texture : null

  let write: WebGLFramebuffer | null = null,
    read: WebGLFramebuffer | null = null
  let rejected = false,
    captured = false
  const invalidate = () => {
    write = read = null
    rejected = false
  }
  renderer.domElement.addEventListener('webglcontextrestored', invalidate)

  function samples(w: number, h: number) {
    return chooseSamples(counts, w * h, !rejected && tuning.msaa > 0)
  }
  function begin(w: number, h: number) {
    captured = false
    u.refractAmount.value = 0
    const requested = samples(w, h)
    if (read && source.width === w && source.height === h && source.samples === requested) return
    const previous = renderer.getRenderTarget()
    // Obtain public GL handles only on allocation. Keep the renderer's
    // binding cache intact by restoring the draw framebuffer after the blit.
    if (hdr) {
      backdrop.setSize(w, h)
      renderer.setRenderTarget(backdrop)
      write = gl.getParameter(gl.FRAMEBUFFER_BINDING)
    }
    if (source.samples !== requested) {
      source.dispose()
      source.samples = requested
    }
    source.setSize(w, h)
    renderer.setRenderTarget(source)
    if (requested && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      rejected = true
      renderer.setRenderTarget(null)
      source.dispose()
      source.samples = 0
      renderer.setRenderTarget(source)
    }
    read = gl.getParameter(gl.FRAMEBUFFER_BINDING)
    renderer.setRenderTarget(previous)
  }

  // Copy the opaque scene exactly once, just before the first refractor.
  // WebGL2 forbids copyTexSubImage2D from MSAA framebuffers. A same-size
  // colour blit with NEAREST resolves into a non-multisampled texture.
  function capture() {
    if (captured || !read || !write || renderer.getRenderTarget() !== source || !tuning.refraction) return
    captured = true
    const { width: w, height: h } = source
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, write)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, read)
    u.refractAmount.value = tuning.refraction
  }
  return { hdr, type, source, capture, begin, samples }
}
