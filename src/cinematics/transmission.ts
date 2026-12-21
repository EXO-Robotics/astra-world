import type { State } from '../core/state.ts'
import { anomalyPhase } from '../simulation/gravity-anomaly.ts'

// Silent suit text. These never replace a control prompt or captain line.
export function transmission(state: State) {
  const t = state.ending
  if (t !== null) {
    if (t > 0.5 && t < 5.4) return ['Array control', 'All fields locked. Nautilus is breaking free.']
    if (t > 13 && t < 17.4)
      return ['Atlantis  /  incoming', 'We’re clear of the black hole. Can you get out?']
    if (t > 18 && t < 22.4) return ['Pilot  /  reply', 'I have to hold the field. Keep going.']
    return
  }
  if (state.phase.kind === 'briefing') return
  if (state.strikeTime !== null && state.strikeTime < 4)
    return ['Trajectory warning', 'The same pull has diverted an asteroid.']
  const a = state.anomaly
  if (a.elapsed < 0.75 || a.elapsed > 5.15) return
  switch (anomalyPhase(a)) {
    case 'latent':
      return state.atSea > 0.5
        ? ['Distress call  /  Atlantis', 'Our orbit is failing. We’re evacuating the lower districts.']
        : undefined
    case 'detected':
      return ['Tidal scan  /  01', 'An unknown mass is pulling on Nautilus.']
    case 'distorting':
      return ['Tidal scan  /  02', 'Starlight is bending above Earth.']
    case 'critical':
      return ['Tidal scan  /  03', 'A black hole dragged Nautilus out of orbit.']
    case 'escape':
      return ['Tidal scan  /  04', 'Return to your skiff to hold the escape corridor open.']
  }
}
