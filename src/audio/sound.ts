import { rescueStart, rescueEnd } from '../cinematics/rescue.ts'
import { fireMix } from './fire.ts'
import { makeCues, type CueName } from './cues.ts'

const unit = (n: number) => Math.max(0, Math.min(1, n))
function ease(n: number) {
  const t = unit(n)
  return t * t * (3 - 2 * t)
}

// Short, rising resonances as pockets of gas break the surface. Much smaller,
// higher pockets make soft drops. Write across the seam so no tail gets cut.
function texture(ctx: BaseAudioContext, kind: 'air' | 'lava' | 'rain') {
  const rate = 16000,
    seconds = kind === 'air' ? 7.37 : kind === 'lava' ? 13.17 : 9.43
  const b = ctx.createBuffer(2, Math.round(rate * seconds), rate)
  let seed = b.length
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  if (kind === 'air') {
    for (let channel = 0; channel < 2; channel++) {
      const data = b.getChannelData(channel)
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0
        data[i] = seed / 2147483648
      }
    }
    return b
  }

  // Reuse a bank of different-size bubbles so enabling sound doesn't have
  // to synthesize every one of the hundreds of drops from scratch.
  const wet = kind === 'rain'
  const bank = Array.from({ length: 21 }, (_, n) => {
    const size = (n + random()) / 21,
      freq = wet ? 900 + size * 1750 : 145 + size * 390
    const wave = new Float32Array(Math.round(rate * (wet ? 0.026 : 0.15) * (1.25 - size * 0.7)))
    let phase = 0
    for (let i = 0; i < wave.length; i++) {
      const t = i / wave.length,
        tail = 1 - t
      phase += (2 * Math.PI * freq * (1 + 0.31 * t)) / rate
      wave[i] =
        t * tail * tail * tail * tail * tail * 14 * (Math.sin(phase) + (random() - 0.5) * (wet ? 1.6 : 0.49))
    }
    return wave
  })
  for (let channel = 0; channel < 2; channel++) {
    const data = b.getChannelData(channel)
    for (let n = 0; n < seconds * (wet ? 38 : 7); n++) {
      let k = Math.floor(random() * data.length)
      const wave = bank[Math.floor(random() * bank.length)],
        amp = 0.12 + 0.55 * random() ** 2
      for (let i = 0; i < wave.length; i++) {
        data[k++] += amp * wave[i]
        if (k === data.length) k = 0
      }
    }
  }
  return b
}

export function ambience(ctx: AudioContext | OfflineAudioContext = new AudioContext()) {
  function gain(level: number) {
    const n = ctx.createGain()
    n.gain.value = level
    return n
  }
  function filter(type: BiquadFilterType, hz: number, q = 0) {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = hz
    f.Q.value = q
    return f
  }
  function loop(buffer: AudioBuffer, offset = 0) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.start(0, offset)
    return source
  }
  function tone(hz: number, wave?: PeriodicWave) {
    const osc = ctx.createOscillator()
    if (wave) osc.setPeriodicWave(wave)
    osc.frequency.value = hz
    osc.start()
    return osc
  }
  function modulate(param: AudioParam, hz: number, depth: number) {
    tone(hz).connect(gain(depth)).connect(param)
  }
  // Set targets only when input actually changes. The audio clock keeps
  // slewing smoothly between simulation updates even at low frame rates.
  const targets = new WeakMap<AudioParam, number>()
  function glide(param: AudioParam, value: number, seconds: number) {
    if (targets.get(param) === value) return
    targets.set(param, value)
    param.setTargetAtTime(value, ctx.currentTime, seconds)
  }

  const bus = gain(1),
    space = gain(1),
    fade = gain(1),
    volume = gain(0.6),
    gate = gain(0)
  const safety = ctx.createDynamicsCompressor()
  safety.threshold.value = -6
  safety.knee.value = 5
  safety.ratio.value = 12
  safety.attack.value = 0.003
  safety.release.value = 0.17
  bus.connect(space)
  // Dark, asymmetric early reflections from the hull and nearby structures.
  const send = filter('lowpass', 1900)
  bus.connect(send)
  for (const [seconds, pan, level] of [
    [0.041, -0.72, 0.108],
    [0.067, 0.73, 0.083],
    [0.128, -0.18, 0.041],
  ]) {
    const delay = ctx.createDelay(0.15),
      side = ctx.createStereoPanner()
    delay.delayTime.value = seconds
    side.pan.value = pan
    send.connect(delay).connect(side).connect(gain(level)).connect(space)
  }
  space
    .connect(filter('highpass', 32))
    .connect(fade)
    .connect(safety)
    .connect(volume)
    .connect(gate)
    .connect(ctx.destination)

  // Independent sections of one stereo noise buffer. Filter centres and
  // levels drift at different rates so the sea never pulses in lockstep.
  const air = texture(ctx, 'air')
  const fire = fireMix(ctx, bus, air, glide)
  function bed(offset: number, hz: number, q: number, level: number, period: number, sweep: number) {
    const band = filter('bandpass', hz, q),
      breath = gain(1),
      levelNode = gain(level)
    loop(air, offset).connect(band).connect(breath).connect(levelNode).connect(bus)
    modulate(band.frequency, 1 / period, sweep)
    modulate(breath.gain, 1 / (period * 1.51), 0.27)
    return { band, level: levelNode.gain }
  }
  const sun = bed(0, 86, 0.91, 0.28, 11.3, 21)
  // Broad pressure noise and a strained harmonic. The second partial
  // carries the motion through smaller speakers with little sub-bass.
  const undertow = bed(1.68, 62, 1.8, 0, 5.1, 13)
  const body = bed(4.52, 129, 2.4, 0, 4.1, 19)
  const strain = tone(
    45,
    ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 0.74, 0.55, 0.28, 0.08])),
  )
  const tremor = gain(0),
    beat = gain(0.89)
  modulate(beat.gain, 4.7, 0.1)
  modulate(strain.frequency, 1.81, 1.8)
  strain.connect(beat).connect(tremor).connect(bus)
  const surf = bed(2.41, 337, 1.12, 0.079, 6.2, 87)
  const wind = bed(5.05, 785, 1.7, 0.022, 8.7, 186)
  const simmer = gain(0.049)
  loop(texture(ctx, 'lava')).connect(filter('lowpass', 950)).connect(simmer).connect(bus)

  // Rain has its own trim. Keep constant high-frequency energy very low,
  // even during a large impact. Individual droplets carry the detail.
  const rain = gain(0.12),
    cloud = gain(0.62)
  loop(texture(ctx, 'rain')).connect(gain(0.096)).connect(cloud)
  loop(air, 3.88)
    .connect(filter('bandpass', 1510, 0.86))
    .connect(gain(0.038))
    .connect(cloud)
  cloud.connect(filter('lowpass', 2720)).connect(rain).connect(bus)

  // Hull vibration, a slightly uneven propeller and a slower wake. Higher
  // partials let the throttle read on speakers that roll off below 120 Hz.
  const rotor = ctx.createPeriodicWave(
    new Float32Array(8),
    new Float32Array([0, 0.73, 0.85, 0.52, 0.21, 0.28, 0.09, 0.09]),
  )
  const motor = tone(48, rotor),
    throttle = gain(0),
    housing = filter('lowpass', 174)
  const blades = tone(7),
    flutter = gain(1)
  blades.connect(gain(0.13)).connect(flutter.gain)
  blades.connect(gain(0.44)).connect(motor.frequency)
  modulate(motor.frequency, 0.49, 0.73)
  modulate(motor.frequency, 0.18, 1.23)
  motor.connect(housing).connect(flutter).connect(throttle).connect(bus)
  const jet = bed(1.8, 1410, 0.72, 0, 2.9, 130)
  const wake = bed(1.15, 300, 0.93, 0, 3.4, 69)

  // The sea and engine recede under a slowly opening suspended chord.
  // Staggered entrances leave room for the beacon's last resonance.
  const glass = ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.29, 0.13, 0.05]))
  const voices = [110, 164.81, 220.41, 329.21, 493.88].map((hz, i) => {
    const voice = tone(hz, glass),
      swell = gain(1),
      pan = ctx.createStereoPanner(),
      out = gain(0)
    pan.pan.value = [0, 0.29, -0.34, -0.53, 0.51][i]
    modulate(voice.detune, 0.097 + i * 0.023, 4)
    modulate(swell.gain, 0.13 + i * 0.037, 0.23)
    voice.connect(swell).connect(pan).connect(out).connect(bus)
    return out.gain
  })

  // Receiver oscillators beat against the 110 Hz root of the city reply.
  const carrier = tone(110, glass),
    echo = tone(110.4, glass)
  const interference = gain(0)
  carrier.connect(interference)
  echo.connect(interference)
  interference.connect(bus)

  // Two heavy rotors slip against each other as the field locks. Higher
  // partials and the bearing noise keep the motor audible on laptop speakers.
  const winding = ctx.createPeriodicWave(
    new Float32Array(10),
    new Float32Array([0, 1, 0.65, 0.35, 0.086, 0.19, 0.13, 0.05, 0.03, 0.07]),
  )
  const whir = bed(3.06, 480, 1.9, 0, 3.6, 111)
  const rotors = [-1, 1].map((side) => {
    const coil = tone(40, winding),
      pan = ctx.createStereoPanner(),
      out = gain(0),
      chop = gain(1)
    const blades = tone(4)
    blades.connect(gain(0.24)).connect(chop.gain)
    pan.pan.value = 0.48 * side
    coil.connect(chop).connect(pan).connect(out).connect(bus)
    return { coil, out, blades, side }
  })
  let enabled = false,
    paused = false,
    lastSide = 1
  function open() {
    const audible = enabled && !paused
    if (audible && 'close' in ctx && ctx.state !== 'running' && ctx.state !== 'closed')
      void ctx.resume().catch(() => {
        /* The next user gesture can retry. */
      })
    glide(gate.gain, audible ? 1 : 0, audible ? 0.065 : 0.018)
  }
  const play = makeCues(ctx, bus)
  function cue(name: CueName, pan = 0, strength = 1) {
    if (enabled && !paused) play(name, pan, strength)
  }
  function update(
    speed: number,
    end: number,
    foot: boolean,
    storm: number,
    boost = 0,
    rough = 0,
    engine = 0,
    load = 0,
    elapsed = -1,
    anomaly = 0,
    lock = 0,
  ) {
    // The carrier settles into the response chord, then slips out
    // again as the pilot is left behind in the gravitational field.
    const beating = unit(anomaly) * (1 - lock * (1 - ease((end - 6) / 4)))
    glide(echo.frequency, 110 + beating * (1.5 + 2.1 * anomaly), 0.18)
    glide(
      interference.gain,
      (0.012 * anomaly + 0.014 * lock) * (1 - ease((end - 1) / 3)) +
        0.023 * ease((end - 9) / 6) * (1 - ease((end - 25) / 4)),
      0.19,
    )
    const drive = Math.tanh(Math.abs(speed) / 13)
    const breaker = ease((end - 9) / 11) * (1 - ease((end - 22) / 6))
    const weather = unit(storm + breaker),
      shadow = ease((end - 21) / 11)
    // Cut below the surface as the last drops boil off. Allow the returning
    // flare to break back through only as the view cuts to the hull.
    const submerged = ease((elapsed - rescueStart + 0.25) / 0.82) * (1 - ease((elapsed - rescueEnd) / 0.68))
    const world = (1 - 0.88 * shadow) * (1 - 0.86 * submerged)
    glide(sun.level, (0.28 + 0.084 * weather + 0.18 * breaker) * world, 0.69)
    glide(
      surf.level,
      (0.079 + 0.053 * weather + 0.047 * rough + 0.11 * breaker) * (foot ? 0.82 : 1) * world,
      0.46,
    )
    glide(wind.level, (0.022 + 0.038 * weather + 0.01 * drive) * world, 0.37)
    glide(simmer.gain, (foot ? 0.027 : 0.049) * world, 0.45)
    glide(cloud.gain, (0.62 + 0.38 * weather) * world * (1 - ease((end - 1) / 2)), 0.48)

    const flare = ease((end - 6.4) / 2.4) * (1 - ease((end - 10) / 4))
    const undertowHit = ease((end - 9.1) / 4.5) * (1 - ease((end - 14.2) / 1.7))
    const collapse = ease((end - 19) / 3.2) * (1 - ease((end - 25) / 6))
    const thrust = unit(
      load +
        0.23 * storm +
        0.23 * engine +
        0.7 * flare +
        0.65 * undertowHit +
        0.34 * breaker +
        0.84 * collapse,
    )
    glide(undertow.level, 0.12 * weather + 0.67 * thrust, 0.15)
    glide(body.level, 0.24 * thrust, 0.095)
    glide(strain.frequency, 52 + 14 * thrust - 21 * collapse - 11 * undertowHit, 0.29)
    glide(tremor.gain, 0.052 * thrust * thrust, 0.103)
    const rpm = unit(engine)
    for (const r of rotors) {
      glide(r.coil.frequency, 29 + rpm * 36 + r.side * (0.39 + 0.73 * rpm) * (1 - lock), 0.27)
      glide(r.blades.frequency, 3 + rpm * 21 + r.side * (1 - lock) * 0.68, 0.18)
      glide(r.out.gain, world * rpm * 0.165, 0.16)
    }
    glide(whir.band.frequency, 226 + rpm * 750, 0.23)
    glide(whir.level, world * rpm * 0.105, 0.12)
    const aboard = foot ? 0 : 1 - ease(end / 4)
    glide(jet.level, aboard * boost * 0.062, 0.08)
    glide(motor.frequency, 48 + drive * (speed < 0 ? 33 : 46) + boost * 24, 0.11)
    glide(blades.frequency, 6.4 + drive * 8, 0.13)
    glide(housing.frequency, 168 + drive * 417, 0.13)
    glide(throttle.gain, aboard * (0.025 + 0.083 * drive), 0.17)
    glide(wake.band.frequency, 235 + drive * 540, 0.24)
    glide(wake.level, aboard * drive * 0.084, 0.43)
    voices.forEach((level, i) => glide(level, ease((end - i * 2.25) / 6) * (0.047 - 0.007 * i), 0.35))
    glide(fade.gain, 1 - ease((end - 27) / 4.5), 0.097)
  }
  update(0, -1, false, 0)
  return {
    ctx,
    output: gate,
    radio: space,
    fire: fire.update,
    briefing(t: number) {
      glide(bus.gain, 0.42 + 0.58 * ease((t - 22.1) / 1.9), 0.084)
    },
    set(on: boolean) {
      enabled = on
      open()
    },
    pause(value: boolean) {
      paused = value
      open()
    },
    levels(master: number, drops: number, flames = 0.75) {
      fire.trim(flames)
      glide(volume.gain, unit(master), 0.036)
      glide(rain.gain, unit(drops), 0.064)
    },
    update,
    cue,
    sizzle() {
      lastSide *= -1
      cue('sizzle', 0.37 * lastSide)
    },
    chime(active: boolean) {
      cue(active ? 'engage' : 'release')
    },
  }
}
