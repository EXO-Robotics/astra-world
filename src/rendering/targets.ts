import type { WebGLRenderer, WebGLRenderTarget } from 'three'

// A resized target emits dispose. Unless we detach the old renderer while
// the context is lost, Three also tries to delete the former context's
// framebuffer, texture and depth buffer on that first resize after recovery.
// The JS descriptions survive disposal. Three allocates fresh GL storage
// on the next bind. Short-lived solvers unregister when switching quality.
export function releaseOnLoss(renderer: WebGLRenderer, ...targets: WebGLRenderTarget[]) {
  const canvas = renderer.domElement
  const release = () => {
    for (const target of targets) target.dispose()
  }
  canvas.addEventListener('webglcontextlost', release)
  return () => canvas.removeEventListener('webglcontextlost', release)
}
