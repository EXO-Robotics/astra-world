// Optional automatic scaling below the selected ceiling. Frame intervals
// cover CPU and GPU stalls even on browsers without timer queries. Never
// feed a renderer decision back into the simulation or the recorded edit.
export function budget() {
  let level = 0,
    bad = 0,
    good = 0
  const reset = () => {
    bad = good = 0
  }
  return {
    get scale() {
      return [1, 1, 0.86, 0.72, 0.6][level]
    },
    get mirrorHz() {
      return level === 0 ? 24 : level === 1 ? 15 : 10
    },
    get level() {
      return level
    },
    update(dt: number, enabled: boolean) {
      if (!enabled) {
        const changed = level !== 0
        reset()
        level = 0
        return changed
      }
      if (dt <= 0 || dt > 0.25) return false
      // Decay evidence instead of resetting on a window boundary.
      // Isolated stalls cannot lower detail or starve a later recovery.
      bad = Math.min(2.5, Math.max(0, bad + dt * (dt > 1 / 28 ? 1 : -2)))
      good = Math.min(9, Math.max(0, good + dt * (dt < 1 / 53 ? 1 : -5)))
      const lower = bad >= 2.5 && level < 4
      const higher = good >= 9 && level > 0
      if (lower || higher) {
        level += lower ? 1 : -1
        reset()
        return true
      }
      return false
    },
  }
}
