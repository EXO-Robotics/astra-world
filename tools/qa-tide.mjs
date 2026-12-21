// Read vertex results directly. This works without renderable float textures
// and compares the shipping GLSL snippets with their simulation counterparts.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { bearing, volumeBias, tideAt, tideGLSL } from '../src/simulation/gravity-anomaly.ts'
import { breakerAt, impactFrontGLSL } from '../src/simulation/meteor.ts'

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ offline: true })
  const input = [],
    expected = []
  for (const amplitude of [0, 0.5, 2, 5, 10, 22]) {
    const correction = volumeBias(amplitude)
    for (let i = 0; i < 512; i++) {
      const y = i / 255.5 - 1,
        r = Math.sqrt(1 - y * y)
      const x = r * Math.cos(2.399963 * i),
        z = r * Math.sin(2.399963 * i)
      const age = i / 80,
        harbor = (i % 13) / 12
      const distance = 6 + age * 23 + 12 * Math.sin(0.47 * i)
      const dx = distance * Math.cos(i),
        dz = distance * Math.sin(i)
      input.push(x, y, z, amplitude, correction, dx, dz, age, harbor)
      expected.push(tideAt({ x, y, z }, amplitude, correction), breakerAt(dx, dz, age, harbor))
    }
  }
  const actual = await page.evaluate(
    ({ input, bearing, tideGLSL, impactFrontGLSL }) => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const program = gl.createProgram()
      function shader(type, code) {
        const s = gl.createShader(type)
        gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + code)
        gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
        gl.attachShader(program, s)
      }
      // Per-sample inputs replace uniform storage so every phase fits in one draw.
      shader(
        gl.VERTEX_SHADER,
        `
    layout(location=0) in vec3 direction;
    layout(location=1) in vec2 shape;
    layout(location=2) in vec4 impact;
    out vec2 heights;
    ${tideGLSL.replace('uniform vec2 tidalShape;', '#define tidalShape shape')}
    ${impactFrontGLSL.replace('uniform vec4 meteor;', '#define meteor vec4(0.,0.,0.,impact.z)')}
    void main(){
      heights=vec2(tidalHeight(dot(direction,tidalAxis)),strikeHeight(impact.xy,impact.w));
      gl_Position=vec4(0.,0.,0.,1.);
    }`,
      )
      shader(gl.FRAGMENT_SHADER, 'out vec4 c; void main(){ c=vec4(0.); }')
      gl.transformFeedbackVaryings(program, ['heights'], gl.INTERLEAVED_ATTRIBS)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      gl.uniform3f(gl.getUniformLocation(program, 'tidalAxis'), bearing.x, bearing.y, bearing.z)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(input), gl.STATIC_DRAW)
      for (const [index, size, offset] of [
        [0, 3, 0],
        [1, 2, 12],
        [2, 4, 20],
      ]) {
        gl.enableVertexAttribArray(index)
        gl.vertexAttribPointer(index, size, gl.FLOAT, false, 36, offset)
      }
      const count = input.length / 9
      const output = new Float32Array(count * 2)
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer)
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, output.byteLength, gl.STREAM_READ)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer)
      gl.enable(gl.RASTERIZER_DISCARD)
      gl.beginTransformFeedback(gl.POINTS)
      gl.drawArrays(gl.POINTS, 0, count)
      gl.endTransformFeedback()
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, output)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Feedback readback failed')
      return [...output]
    },
    { input, bearing, tideGLSL, impactFrontGLSL },
  )
  assert.equal(actual.length, expected.length)
  const maximum = [0, 0]
  for (let i = 0; i < expected.length; i++)
    maximum[i % 2] = Math.max(maximum[i % 2], Math.abs(expected[i] - actual[i]))
  console.log({ directions: expected.length / 2, tideMaxMeters: maximum[0], breakerMaxMeters: maximum[1] })
  assert(maximum.every((error) => error < 0.05))
} finally {
  await browser.close()
}
