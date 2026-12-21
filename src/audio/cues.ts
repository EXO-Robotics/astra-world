// One-shot sounds. All event timing, including delayed contacts and tails,
// follows audio time, so a slow draw or a suspended context won't split a cue.
export type CueName =
  | 'ballast'
  | 'answer'
  | 'doors'
  | 'comms'
  | 'bite'
  | 'countdown'
  | 'ratchet'
  | 'breach'
  | 'boil'
  | 'splash'
  | 'sizzle'
  | 'attach'
  | 'step'
  | 'engage'
  | 'release'
  | 'overheat'
const spacing: Record<CueName, number> = {
  ballast: 1.5,
  answer: 4,
  doors: 1.1,
  comms: 0.17,
  bite: 0.48,
  countdown: 0.17,
  ratchet: 0.046,
  breach: 1,
  boil: 0.86,
  splash: 0.55,
  sizzle: 0.26,
  attach: 0.45,
  step: 0.17,
  engage: 0.52,
  release: 0.52,
  overheat: 1.2,
}
const between = (a: number, b: number) => a + Math.random() * (b - a)
const balance = (p: number) => Math.max(-1, Math.min(1, p))

export function makeCues(ctx: AudioContext | OfflineAudioContext, bus: AudioNode) {
  const ready: Partial<Record<CueName, number>> = {}
  const rate = ctx.sampleRate
  const air = ctx.createBuffer(1, 5 * rate, rate)
  const samples = air.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = between(-1, 1)
  let foot = 1
  return (name: CueName, pan = 0, strength = 1) => {
    const now = ctx.currentTime
    if (ctx.state === 'closed') return
    if (now < (ready[name] ?? 0) || !(strength > 0)) return
    ready[name] = now + spacing[name]
    const center = balance(pan)
    // Leave some headroom as the equal-power panner concentrates the cue
    // in one ear near the edge of the view.
    const volume = Math.min(1, strength) * between(0.92, 1) * (1 - 0.21 * Math.abs(center))
    const pitch = between(0.94, 1.06)
    const start = now + 0.008

    // A short linear attack and an exponential tail that actually reaches
    // silence before stop(). Each source owns its complete signal path.
    function voice(
      source: OscillatorNode | AudioBufferSourceNode,
      delay: number,
      length: number,
      attack: number,
      level: number,
      hold: number,
      side: number,
      filter?: BiquadFilterNode,
    ) {
      const t = start + delay,
        end = t + length
      const gain = ctx.createGain(),
        pos = ctx.createStereoPanner()
      const peak = volume * level
      gain.gain
        .setValueAtTime(0, t)
        .linearRampToValueAtTime(peak, t + attack)
        .setValueAtTime(peak, t + attack + hold)
        .exponentialRampToValueAtTime(peak * 0.012, end - length * 0.05)
        .linearRampToValueAtTime(0, end)
      pos.pan.value = balance(center + side * (1 - Math.abs(center)))
      const output = filter ? source.connect(filter) : source
      output.connect(gain).connect(pos).connect(bus)
      source.onended = () => {
        source.disconnect()
        filter?.disconnect()
        gain.disconnect()
        pos.disconnect()
      }
      if ('buffer' in source) source.start(t, between(0, air.duration - length - 0.02))
      else source.start(t)
      source.stop(end + 0.005)
    }

    function tone(
      delay: number,
      length: number,
      attack: number,
      level: number,
      from: number,
      to = from,
      glide = length,
      side = 0,
    ) {
      const osc = ctx.createOscillator(),
        t = start + delay
      osc.frequency.setValueAtTime(from, t).exponentialRampToValueAtTime(to, t + glide)
      voice(osc, delay, length, attack, level, 0, side)
    }

    // Specify approximate RMS at the crest. Compensate for the bandwidth
    // of each bandpass so the deep rush doesn't get lost under the hiss.
    function rush(
      delay: number,
      length: number,
      attack: number,
      rms: number,
      from: number,
      to: number,
      q: number,
      hold = 0,
      side = 0,
    ) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter()
      source.buffer = air
      filter.type = 'bandpass'
      filter.Q.value = q
      const t = start + delay
      filter.frequency.setValueAtTime(from * pitch, t).exponentialRampToValueAtTime(to * pitch, t + length)
      const hz = from * pitch * (to / from) ** (attack / length)
      const level = rms * Math.sqrt(3 * (1 + (q * rate) / (Math.PI * hz)))
      voice(source, delay, length, attack, level, hold, side, filter)
    }

    // An air pocket getting smaller as it breaks the surface.
    function bubble(delay: number, hz: number, level: number) {
      const f = hz * between(0.78, 1.22)
      tone(delay, between(0.04, 0.095), 0.003, level, f, f * 1.36, 0.036, between(-0.42, 0.42))
    }

    function latch(delay: number) {
      rush(delay, 0.046, 0.0015, 0.043, 1840, 570, 1.2)
      tone(delay, 0.097, 0.002, 0.054, 490 * pitch, 370 * pitch, 0.025)
      rush(delay + 0.034, 0.105, 0.004, 0.035, 310, 190, 0.87)
      tone(delay + 0.034, 0.19, 0.003, 0.023, 872 * pitch)
    }

    switch (name) {
      case 'ballast':
        // A chain taking up slack, then the deeper impact of the caisson.
        rush(0, 0.17, 0.003, 0.036, 770, 224, 2)
        tone(0.008, 0.47, 0.005, 0.061, 229, 167, 0.18)
        rush(0.058, 0.86, 0.009, 0.074, 132, 55, 1.32)
        tone(0.07, 0.84, 0.012, 0.101, 92, 41, 0.39)
        rush(0.15, 0.36, 0.019, 0.029, 421, 155, 0.87)
        break
      case 'answer':
        // An answering peal at the palace, spreading to the outer canals.
        // Resolve the fifth in the existing wind chord into A major.
        for (const [i, hz] of [220, 329.63, 440, 554.37, 659.26, 880].entries()) {
          const at = 0.19 + i * 0.39,
            side = 0.57 * Math.sin(i * 2.16)
          tone(at, 3.62, 0.11, 0.054 - i * 0.005, hz, hz, 1, side)
          tone(at + 0.015, 2.23, 0.059, 0.014, hz * 2.009, hz * 2, 1.1, -side)
        }
        break
      case 'comms':
        rush(0, 0.116, 0.004, 0.026, 1650, 2150, 1)
        tone(0.024, 0.051, 0.003, 0.036, 1380, 1120, 0.03)
        break
      case 'countdown':
        tone(0, 0.19, 0.004, 0.062, 831)
        tone(0.001, 0.136, 0.005, 0.027, 1662)
        break
      case 'doors':
        latch(0)
        latch(0.135)
        tone(0.04, 1.65, 0.07, 0.128, 118, 42, 1.18)
        rush(0.1, 1.82, 0.29, 0.072, 130, 314, 0.96, 0.29)
        rush(0.26, 1.62, 0.34, 0.025, 1250, 470, 1, 0.12, 0.67)
        rush(0.19, 1.53, 0.17, 0.029, 760, 330, 1, 0.1, -0.62)
        tone(1.79, 0.44, 0.008, 0.136, 104, 50, 0.19)
        latch(1.8)
        break
      case 'bite':
        rush(0, 0.38, 0.016, 0.095, 310, 96, 0.9)
        rush(0.061, 0.13, 0.004, 0.041, 2800, 860, 0.68)
        tone(0.05, 0.74, 0.011, 0.22, 125, 42, 0.31)
        rush(0.082, 1.23, 0.042, 0.056, 112, 57, 1.2, 0.06)
        for (let i = 0; i < 5; i++) rush(0.066 + i * 0.029, 0.08, 0.002, 0.029, 1880, 490, 0.8)
        break
      case 'boil':
        // A low pressure front, sheets of breaking water, then a much
        // slower, wider updraft. The two plumes crest at different times.
        tone(0, 1.25, 0.033, 0.112, 94 * pitch, 43 * pitch, 0.39)
        rush(0, 1.95, 0.042, 0.048, 155, 62, 0.76, 0.09)
        rush(0.025, 1.18, 0.069, 0.031, 480, 196, 0.66, 0.09, -0.22)
        rush(0.075, 1.49, 0.108, 0.023, 1190, 365, 0.82, 0.12, 0.35)
        rush(0.105, 3.34, 0.49, 0.031, 226, 772, 0.82, 0.19, -0.52)
        rush(0.22, 3.7, 0.72, 0.026, 320, 1120, 1.1, 0.28, 0.52)
        rush(0.35, 2.63, 0.38, 0.011, 1730, 650, 0.9, 0.09)
        break
      case 'splash':
        tone(0, 0.46, 0.012, 0.113, 132 * pitch, 63 * pitch, 0.16)
        rush(0, 0.73, 0.018, 0.046, 270, 95, 0.86, 0.03)
        rush(0.015, 0.55, 0.028, 0.035, 1190, 360, 0.85, 0.02, -0.48)
        rush(0.045, 0.83, 0.063, 0.031, 820, 180, 0.9, 0.02, 0.48)
        rush(0.17, 1.06, 0.13, 0.017, 1940, 640, 0.93)
        for (let i = 0; i < 8; i++)
          bubble(0.12 + i * 0.068 + between(0, 0.046), between(265, 930), 0.019 - i * 0.0016)
        break
      case 'sizzle':
        rush(0, 0.15, 0.004, 0.033, 2200, 1100, 1)
        rush(0.009, 0.48, 0.023, 0.017, 3400, 1340, 0.86)
        for (let i = 0; i < 3; i++)
          rush(between(0.05, 0.26), 0.04, 0.002, between(0.006, 0.016), 3100, 1900, 1)
        break
      case 'attach':
        latch(0)
        rush(0.035, 0.57, 0.03, 0.024, 350, 730, 1, 0.12)
        for (let i = 0; i < 6; i++) bubble(0.045 + 0.061 * i, 340 + i * 55, 0.018)
        tone(0.12, 0.25, 0.02, 0.037, 510, 680, 0.08)
        tone(0.24, 0.35, 0.02, 0.025, 850)
        break
      case 'step': {
        // Stagger heel and sole, with a faint bronze resonance underneath.
        foot = -foot
        const toe = between(0.036, 0.064),
          side = foot * 0.13
        rush(0, 0.155, 0.004, 0.026, 295, 120, 0.79, 0, side)
        tone(0, 0.135, 0.005, 0.037, 167 * pitch, 98 * pitch, 0.06, side)
        rush(toe, 0.116, 0.006, 0.016, 1020, 420, 0.77, 0, side)
        tone(toe, 0.235, 0.004, 0.009, between(516, 534))
        break
      }
      case 'ratchet':
        latch(0)
        tone(0.012, 0.25, 0.005, 0.072, 174, 74, 0.09)
        rush(0.026, 0.17, 0.005, 0.019, 980, 340, 1.1)
        break
      case 'breach':
        rush(0, 1.22, 0.031, 0.056, 320, 82, 0.81, 0.14)
        rush(0.03, 1.54, 0.075, 0.034, 1750, 406, 1.26, 0.12)
        tone(0.012, 0.66, 0.023, 0.083, 116, 41, 0.36)
        break
      case 'engage':
        tone(0.01, 2.48, 0.051, 0.145, 103, 42, 0.61)
        rush(0.03, 2.17, 0.1, 0.057, 260, 81, 1.24, 0.29)
        latch(0)
        rush(0.028, 1.45, 0.22, 0.027, 170, 810, 1.56, 0.037)
        // Pull the field into tune, leaving a slowly beating open fifth.
        tone(0.042, 1.96, 0.127, 0.087, 68, 110, 0.24)
        tone(0.066, 2.29, 0.19, 0.051, 138, 165, 0.25)
        tone(0.12, 2.56, 0.3, 0.033, 217, 220, 0.31, -0.33)
        tone(0.127, 2.74, 0.36, 0.026, 223, 220.65, 0.34, 0.33)
        tone(0.29, 2.17, 0.082, 0.018, 494)
        break
      case 'release':
        latch(0)
        rush(0.037, 0.93, 0.09, 0.026, 840, 126, 1.6)
        tone(0.038, 1.1, 0.016, 0.081, 110, 49, 0.64)
        tone(0.041, 0.84, 0.026, 0.045, 220, 98, 0.57)
        break
      case 'overheat':
        // Short, rough resonance collapsing under a pressure vent.
        rush(0, 0.55, 0.017, 0.047, 540, 146, 0.95, 0.045)
        tone(0.009, 1.04, 0.035, 0.093, 177, 67, 0.56)
        tone(0.011, 0.89, 0.031, 0.057, 188, 70, 0.48)
        rush(0.071, 1.35, 0.087, 0.029, 2190, 510, 0.81, 0.12)
        rush(0.19, 1.57, 0.13, 0.024, 240, 86, 0.96)
        break
    }
  }
}
