import type { WebGLRenderer } from 'three'

// Opt-in whole-frame measurement. Keep only a few outstanding WebGL queries,
// never wait for the GPU, and discard samples invalidated by clock changes.
export function frameMeter(renderer: WebGLRenderer, button: HTMLElement, readout: HTMLElement, hdr: boolean) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const pending: WebGLQuery[] = []
  const gpu: number[] = [],
    cpu: number[] = [],
    frames: number[] = [],
    draws: number[] = []
  let ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
  let start = 0,
    last = 0,
    active = false,
    query: WebGLQuery | null = null,
    drain = 0
  const median = (xs: number[]) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  function percentile(values: number[], p: number) {
    if (!values.length) return '—'
    const sorted = values.slice().sort((a, b) => a - b)
    return sorted[Math.ceil(p * sorted.length) - 1].toFixed(1) + ' ms'
  }
  const format = (xs: number[]) => (xs.length ? median(xs).toFixed(1) + ' ms' : 'unavailable')
  const path = hdr ? 'HDR' : '8-bit · no refraction'
  function clear() {
    for (const q of pending) gl.deleteQuery(q)
    pending.length = 0
  }
  function stop() {
    clear()
    renderer.info.autoReset = true
    active = false
    button.textContent = 'Measure 60 frames'
  }
  function reset() {
    if (active) stop()
    readout.textContent = path + ' · ' + gl.drawingBufferWidth + ' × ' + gl.drawingBufferHeight
  }
  button.onclick = () => {
    button.blur()
    if (active) {
      reset()
      return
    }
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    renderer.info.autoReset = false
    last = drain = 0
    cpu.length = frames.length = draws.length = gpu.length = 0
    active = true
    button.textContent = 'Cancel measurement'
  }
  function begin() {
    if (!active) return
    if (ext && gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      clear()
      gpu.length = 0
    }
    while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = pending.shift()!
      gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(q)
    }
    if (cpu.length === 60) {
      if (pending.length && ++drain < 20) return
      stop()
      readout.textContent =
        path +
        ' · ' +
        gl.drawingBufferWidth +
        ' × ' +
        gl.drawingBufferHeight +
        ' · medians · frame ' +
        format(frames) +
        ' · CPU ' +
        format(cpu) +
        ' · GPU ' +
        format(gpu) +
        ' (' +
        gpu.length +
        ') · ' +
        median(draws) +
        ' draws · P95 frame ' +
        percentile(frames, 0.95) +
        ' · P99 ' +
        percentile(frames, 0.99) +
        ' · P95 GPU ' +
        percentile(gpu, 0.95)
      return
    }
    renderer.info.reset()
    if (ext && pending.length < 5) {
      query = gl.createQuery()
      if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    }
    start = performance.now()
    if (last) frames.push(start - last)
    last = start
  }
  function end() {
    if (!active || cpu.length >= 60) return
    cpu.push(performance.now() - start)
    draws.push(renderer.info.render.calls)
    if (query && ext) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(query)
      query = null
    }
    if (cpu.length % 5 === 1) readout.textContent = path + ' · ' + cpu.length + ' / 60'
  }
  reset()
  return { begin, end, reset, active: () => active }
}
