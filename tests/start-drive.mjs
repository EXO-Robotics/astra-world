import assert from 'node:assert/strict'
import { step, transition } from '../src/core/simulation.ts'

// Exercise the same input edges as a pilot. Stop on the firing tick so
// tests of roughness and recoil still sample the instant of engagement.
export function startDrive(s, events = [], hz = 60, assist = false) {
  const held = new Set(['operate']),
    up = new Set()
  const tick = (pressed) => step(s, pressed ? held : up, 1 / hz, undefined, events)
  const press = () => transition(s, 'operate', events)
  for (let i = 0; i < 8 * hz && !s.fields[s.site]; i++) {
    const d = s.starter
    if (assist) {
      tick(true)
      continue
    }
    switch (d.kind) {
      case 'idle':
      case 'priming':
      case 'synchronizing':
        tick(true)
        break
      case 'ratcheting':
        if (i % Math.round(hz * 0.18) === 0) press()
        if (!s.fields[s.site]) tick(false)
        break
      case 'alignment':
        tick(Math.abs(d.error) > 2)
        break
      case 'valve':
        if (d.pressure < 0.65 && i % Math.round(hz * 0.2) === 0) press()
        tick(false)
        break
      case 'latched':
        tick(false)
        break
    }
  }
  assert(s.fields[s.site], 'commissioning failed at ' + s.site)
}
