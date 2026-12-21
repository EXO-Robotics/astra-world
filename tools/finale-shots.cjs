// Both the screenshot driver and review sheet use elapsed time since boarding.
// The final cut to Atlantis pauses the physical clock in the middle.
const { rescueDelay, rescueStart } = require('../src/cinematics/rescue.ts')
module.exports = [
  ['release', 'Deflection', 5.5],
  ['eruption', 'Solar flare', 10],
  ['drain', 'The sea drains away', 12.75],
  ['swell', 'The front arrives', 15],
  ['climbWave', 'Up the face', 18],
  ['tidal', 'Tidal pull', 19.75],
  ['lip', 'Under the crest', 21.25],
  ['rescue', 'The pull', 23.75],
  ['drawOff', 'The crest breaks apart', 25.5],
  ['eclipse9', 'Infall', 28.5],
  ['plunge', 'Eclipse', 32],
  ['black', 'Fade', 35.5],
].map(([name, title, clock]) => ({ name, title, seconds: clock + (clock > rescueStart ? rescueDelay : 0) }))
