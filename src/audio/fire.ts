import { vents, jetAt } from '../gameplay/route.ts'
import { launch, ramp } from '../cinematics/launch.ts'
import { surge } from '../cinematics/tide.ts'

// Signed projection onto the pilot's right axis. The same vent retains
// its position as the boat and camera turn independently.
export type FireFrame = {
  intro: number
  atSea: number
  end: number
  rough: number
  x: number
  y: number
  z: number
  rightX: number
  rightZ: number
  speed: number
  kick: number
}
const unit = (n: number) => Math.min(1, Math.max(0, n))
export function fireAt(p: FireFrame) {
  const { x, y, z, intro, atSea, end, rough, rightX, rightZ } = p
  const hatch = ramp(intro, launch.unlock, launch.open)
  const near = 1 / (1 + 0.035 * Math.max(0, y - 2))
  const open = hatch * near * (1 - ramp(end, 21, 28))
  const spread = (a: number, b: number) => (0.93 * (a * rightX + b * rightZ)) / Math.max(4, Math.hypot(a, b))
  const thrust = unit(Math.abs(p.speed) / 22)
  let power = 0,
    warning = 0,
    weight = 0
  const t = atSea + intro - launch.end
  if (open && end < 0)
    for (let i = 0; i < vents.length; i++) {
      const dx = vents[i].x - x,
        dz = vents[i].z - z
      const d = Math.hypot(dx, dz, Math.max(0, y - 3))
      if (d > 42) continue
      const falloff = (1 - ramp(d, 18, 42)) / (1 + (d / 12) ** 2)
      // Listen near the roots of the jets as well as the crest that hits the hull.
      const jet = jetAt(i, t, rough)
      const pressure = falloff * (0.69 * jet.power + 0.31 * jetAt(i, t + 0.56, rough).power)
      const hiss = jet.warning ? falloff * 0.19 : 0
      weight += spread(dx, dz) * (pressure + hiss)
      power += pressure
      warning += hiss
    }
  const age = atSea % 53
  const arch = end >= 0 ? 0 : ramp(age, 1.7, 5.9) * (1 - ramp(age, 7.4, 13.8))
  const wall = end < 0 ? 0 : surge(end).flare
  const flare = 0.39 * arch + wall
  const hatchRush = ramp(intro, 19.1, 19.84) * (1 - ramp(intro, 19.88, 20.86))
  // Two moving curtains of flaming ejecta at takeoff and re-entry.
  const burst = (a: number) => ramp(intro, a, a + 0.17) * (1 - ramp(intro, a + 0.18, a + 1.02))
  const leap = burst(20.45),
    dive = burst(launch.dive)
  const wash = power + warning + 0.55 * hatchRush + 0.65 * leap + 0.89 * dive
  return {
    hearth: open * (0.62 + 0.23 * rough + 0.24 * thrust + 0.23 * flare),
    snap: open * (0.55 + 0.27 * rough + 0.3 * thrust + 0.74 * unit(wash) + 0.54 * unit(p.kick)),
    plume: open * unit(wash + 0.3 * p.kick),
    pan: (weight + 0.5 * leap - 0.69 * dive) / Math.max(0.16, wash),
    warning: open * warning,
    flare: hatch * flare,
    farPan: end < 0 ? spread(-39 - x, -155 - z) : -0.12,
  }
}

// Small chips split in families. Each makes a very short bright crack,
// followed by a quieter, lower popping tail. The buffer wraps seamlessly.
function coals(ctx: BaseAudioContext) {
  const hz = 16000,
    buffer = ctx.createBuffer(2, hz * 11.23, hz)
  let seed = 16139
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let ear = 0; ear < 2; ear++) {
    const channel = buffer.getChannelData(ear)
    for (let i = 0; i < 104; i++) {
      const start = rand() * channel.length,
        energy = 0.12 + 0.88 * rand() ** 3
      const n = 1 + Math.floor(5 * rand())
      for (let k = 0; k < n; k++) {
        let j = Math.floor(start + hz * 0.16 * rand() ** 2) % channel.length
        const life = 0.003 + 0.028 * rand() ** 2,
          rate = 330 + rand() ** 2 * 2800
        const amount = (energy * (0.35 + 0.65 * rand())) / (1 + 0.55 * k)
        let phase = 0
        for (let a = 0; a < hz * life * 4; a++) {
          const t = a / hz
          phase += (2 * Math.PI * rate * (0.54 + 0.55 * Math.exp((-2 * t) / life))) / hz
          const env = amount * Math.min(1, t * 2300) * Math.exp(-t / life)
          channel[j] += env * (0.33 * Math.sin(phase) + (rand() - 0.5) * 1.6)
          if (++j === channel.length) j = 0
        }
      }
    }
  }
  return buffer
}

// Three independently moving layers and a diffuse crackle. All sources
// are allocated just once. The game changes gains and bearings at runtime.
export function fireMix(
  ctx: BaseAudioContext,
  bus: AudioNode,
  air: AudioBuffer,
  glide: (param: AudioParam, value: number, seconds: number) => void,
) {
  const master = ctx.createGain()
  master.gain.value = 0.75
  master.connect(bus)
  function layer(buffer: AudioBuffer, offset: number, hz: number, q: number, period: number) {
    const noise = ctx.createBufferSource(),
      band = ctx.createBiquadFilter(),
      side = ctx.createStereoPanner()
    const level = ctx.createGain(),
      flicker = ctx.createGain()
    noise.buffer = buffer
    noise.loop = true
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = q
    level.gain.value = 0
    noise.connect(band).connect(flicker).connect(level).connect(side).connect(master)
    for (const [speed, depth] of [
      [period, 0.28],
      [period * 3.778, 0.17],
      [period * 11.43, 0.1],
    ]) {
      const pulse = ctx.createOscillator(),
        amount = ctx.createGain()
      pulse.frequency.value = speed
      amount.gain.value = depth
      pulse.connect(amount).connect(flicker.gain)
      pulse.start()
    }
    noise.start(0, offset)
    return (value: number, pan = 0, center = hz) => {
      glide(level.gain, value, 0.048)
      glide(band.frequency, center, 0.095)
      glide(side.pan, pan, 0.073)
    }
  }
  const cracks = layer(coals(ctx), 0, 1440, 0.42, 0.69)
  const licking = layer(air, 1.27, 235, 0.72, 0.94)
  const jet = layer(air, 4.69, 360, 0.84, 2.51)
  const spit = layer(air, 2.82, 1680, 0.92, 4.79)
  const roll = layer(air, 6.11, 102, 0.88, 0.55)
  return {
    trim(value: number) {
      glide(master.gain, unit(value), 0.04)
    },
    update(frame: FireFrame) {
      const f = fireAt(frame)
      cracks(0.58 * f.snap)
      licking(0.184 * f.hearth, 0, 190 + f.hearth * 117)
      jet(0.54 * f.plume, f.pan, 165 + f.plume * 300)
      spit(0.15 * f.warning + 0.072 * f.plume, f.pan, 1550 + 390 * f.plume)
      roll(0.93 * f.flare, f.farPan, 77 + f.flare * 88)
    },
  }
}
