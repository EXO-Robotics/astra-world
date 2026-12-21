// Fixed time step lets every Fourier mode reuse its exact gravity-wave
// propagator. The moving window, sources and absorbing edge live in liquid.ts.
export const spectralCells = 64
export const spectralStep = 1 / 30
export const wakeDepth = 6

// In-place radix-2 FFT on a square. Precompute both axes' bit permutations
// together, then run the same butterflies along rows and columns.
function squareFFT(n: number) {
  const reversed = new Uint16Array(n)
  const cosine = new Float32Array(n / 2)
  const sine = new Float32Array(n / 2)
  for (let i = 0; i < n; i++) reversed[i] = (reversed[i >> 1] >> 1) | ((i & 1) * (n >> 1))
  for (let i = 0; i < n / 2; i++) {
    cosine[i] = Math.cos((2 * Math.PI * i) / n)
    sine[i] = Math.sin((2 * Math.PI * i) / n)
  }
  const swaps = new Uint16Array(n * n)
  let count = 0
  for (let i = 0; i < n * n; i++) {
    const j = reversed[i % n] + n * reversed[Math.floor(i / n)]
    if (j > i) {
      swaps[count++] = i
      swaps[count++] = j
    }
  }

  return function transform(real: Float32Array, imag: Float32Array, sign: number) {
    for (let s = 0; s < count; s += 2) {
      const a = swaps[s],
        b = swaps[s + 1]
      const r = real[a],
        i = imag[a]
      real[a] = real[b]
      imag[a] = imag[b]
      real[b] = r
      imag[b] = i
    }
    for (let stride = 1; stride <= n; stride *= n) {
      for (let half = 1; half < n; half *= 2) {
        const step = n / (2 * half)
        for (let k = 0; k < half; k++) {
          const c = cosine[k * step],
            s = sine[k * step] * sign
          for (let block = k * stride; block < n * n; block += 2 * half * stride) {
            for (let a = block; a < block + stride; a++) {
              const b = a + half * stride
              const r = real[b] * c - imag[b] * s
              const i = real[b] * s + imag[b] * c
              real[b] = real[a] - r
              imag[b] = imag[a] - i
              real[a] += r
              imag[a] += i
            }
          }
        }
      }
    }
  }
}

export function spectralPropagator(width: number) {
  const n = spectralCells,
    size = n * n
  const transform = squareFFT(n)
  // One representative of each conjugate pair, including the four
  // self-conjugate bins. Fold inverse FFT normalization into the damping.
  const pairs = size / 2 + 2
  const positive = new Uint16Array(pairs),
    negative = new Uint16Array(pairs)
  const cosine = new Float32Array(pairs),
    drift = new Float32Array(pairs),
    restoring = new Float32Array(pairs)
  let count = 0
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const a = x + z * n,
        b = ((n - x) % n) + ((n - z) % n) * n
      if (a > b) continue
      positive[count] = a
      negative[count] = b
      const k = ((2 * Math.PI) / width) * Math.hypot(Math.min(x, n - x), Math.min(z, n - z))
      // Suppress the mean mode to prevent a net rise after shifting or
      // absorbing a partially visible wave. Viscosity damps short waves first.
      if (k > 0) {
        const w = Math.sqrt(9.81 * k * Math.tanh(k * wakeDepth))
        const fade = Math.exp(-(0.48 + 0.065 * k * k) * spectralStep) / size
        cosine[count] = fade * Math.cos(w * spectralStep)
        drift[count] = (fade * Math.sin(w * spectralStep)) / w
        restoring[count] = -w * w * drift[count]
      }
      count++
    }
  }

  return function propagate(height: Float32Array, rate: Float32Array) {
    // Pack h + i v into a single complex transform. Recover H and V from
    // F(k) and conj(F(-k)), evolve both, then repack for one inverse FFT.
    transform(height, rate, -1)
    for (let j = 0; j < count; j++) {
      const a = positive[j],
        b = negative[j]
      const hr = (height[a] + height[b]) * 0.5,
        hi = (rate[a] - rate[b]) * 0.5
      const vr = (rate[a] + rate[b]) * 0.5,
        vi = (height[b] - height[a]) * 0.5
      const c = cosine[j],
        d = drift[j],
        r = restoring[j]
      const newHr = c * hr + d * vr,
        newHi = c * hi + d * vi
      const newVr = c * vr + r * hr,
        newVi = c * vi + r * hi
      height[a] = newHr - newVi
      rate[a] = newVr + newHi
      height[b] = newHr + newVi
      rate[b] = newVr - newHi
    }
    transform(height, rate, 1)
  }
}
