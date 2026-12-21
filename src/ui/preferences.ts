import type { tuning } from '../core/config.ts'

// Persist display, mix and accessibility choices only. An accidental heat,
// sea or speed experiment must never become the next player's default.
const limits = {
  resolution: [0.45, 1],
  adaptive: [0, 1],
  reflections: [0, 1],
  refraction: [0, 1],
  msaa: [0, 1],
  gpu: [0, 1],
  liquid: [0, 1],
  dispersion: [0, 1],
  bloom: [0, 0.45],
  exposure: [0.6, 1.6],
  volume: [0, 100],
  rain: [0, 100],
  fire: [0, 100],
  width: [0, 100],
  motion: [0, 1.25],
  hold: [0, 1],
} as const
const names = Object.keys(limits) as (keyof typeof limits)[]
const key = 'nautilus.preferences.v1'

export function restorePreferences(settings: typeof tuning) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (const name of names) {
      const value = saved?.[name]
      const [low, high] = limits[name]
      if (!Number.isFinite(value) || value < low || value > high) continue
      if (
        ['adaptive', 'hold', 'gpu', 'msaa', 'liquid', 'dispersion'].includes(name) &&
        !Number.isInteger(value)
      )
        continue
      settings[name] = value
    }
  } catch {
    // file: URLs, private tabs and storage policies may prohibit access.
  }
}

export function savePreferences(settings: typeof tuning, reset = false) {
  try {
    if (reset) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(Object.fromEntries(names.map((k) => [k, settings[k]]))))
  } catch {
    // All controls still work in memory if the browser denies a write.
  }
}
