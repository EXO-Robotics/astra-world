// Bound catch-up to the existing quarter-second frame cap. Intentional
// pauses discard debt so input sampled on return never advances a lost tab.
export const simulationStep = 1 / 60
export function clock() {
  let fraction = 0
  return {
    advance(seconds: number) {
      fraction += Math.min(0.25, Math.max(0, seconds)) * 60
      const steps = Math.floor(fraction + 1e-8)
      fraction -= steps
      return steps
    },
    clear() {
      fraction = 0
    },
  }
}

// Independent streams for procedural visuals. Three's UUID generation,
// browser startup and unrelated scene edits cannot consume these samples.
export function sequence(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
