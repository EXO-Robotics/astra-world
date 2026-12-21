export const rescueMessage = 'You saved Nautilus from a solar disaster.'

// Elapsed finale time keeps running through the cut to Atlantis. Only
// the incoming flare and its aftermath wait for the signal from the city.
export const rescueStart = 6
export const rescueDelay = 6
export const rescueEnd = rescueStart + rescueDelay
export const finaleClock = (t: number) =>
  t <= rescueStart ? t : t <= rescueEnd ? rescueStart : t - rescueDelay

// The beacon on the palace sends a radial pulse through successive rings
// of buildings. This is a Euclidean wave in ocean-local metres. Share its
// velocity and focus between the stonework and the lanterns it releases.
export const palaceX = 12 * Math.sin(0.17),
  palaceZ = 61 - 12 * Math.cos(0.17)
export const signalGLSL = `
 float arrival(vec3 p){
   vec3 d=p-vec3(${palaceX},23.,${palaceZ});
   d.y*=.42;
   return .24+length(d)*.045;
 }
`
