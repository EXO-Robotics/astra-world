export const rescueMessage = 'You saved Nautilus from a solar disaster.'

// Elapsed finale time keeps running through the cut to Atlantis. Only
// the incoming flare and its aftermath wait for the signal from the city.
export const rescueStart = 6
export const rescueDelay = 6
export const rescueEnd = rescueStart + rescueDelay
export const finaleClock = (t: number) =>
  t <= rescueStart ? t : t <= rescueEnd ? rescueStart : t - rescueDelay

export const palaceX = 12 * Math.sin(0.17),
  palaceZ = 61 - 12 * Math.cos(0.17)
export { districtGLSL as signalGLSL } from '../simulation/districts.ts'
