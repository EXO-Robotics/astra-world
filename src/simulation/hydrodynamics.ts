// The helm owns position and heading. Resolve loads in the moving hull frame
// so guidance, sticks, keys and a sudden stop against a shoal all feel alike.
import { impactFront, landfall } from './meteor.ts'
import { elevation, smooth, impactHeight, type Entry } from './sea.ts'
import { bowlAt } from './solar.ts'
import { sites } from '../gameplay/route.ts'
import { seaLevel, tuning, type State } from '../core/simulation.ts'

const limit = (x: number, max: number) => Math.max(-max, Math.min(x, max))
export function spring() {
  return {
    value: 0,
    rate: 0,
    reset(value: number) {
      this.value = value
      this.rate = 0
    },
    // Damped restoring moment per unit inertia. Step at most 1/60 s.
    step(goal: number, omega: number, damping: number, dt: number) {
      this.rate += (omega ** 2 * (goal - this.value) - 2 * damping * omega * this.rate) * dt
      this.value += this.rate * dt
    },
  }
}

export function hullMotion() {
  const heel = spring(),
    pitch = spring()
  let x = 0,
    z = 0,
    heading = 0,
    time = 0,
    speed = 0,
    foot = false,
    ready = false
  let heaveRate = 0,
    bowDepth = 0,
    clear = false
  const motion = {
    y: 0,
    trim: 0,
    roll: 0,
    accel: 0,
    lateral: 0,
    turn: 0,
    lift: 0,
    slam: 0,
    reset(s: State, y = 0, trim = 0, roll = 0) {
      x = s.x
      z = s.z
      heading = s.yaw
      time = s.seaTime
      speed = s.speed
      foot = s.foot
      ready = true
      clear = false
      motion.trim = trim
      motion.roll = roll
      motion.y = y
      pitch.reset(trim)
      heel.reset(roll)
      heaveRate = bowDepth = motion.accel = motion.lateral = motion.turn = motion.lift = motion.slam = 0
    },
    advance(s: State, dt: number, entry?: Entry) {
      if (!ready || foot !== s.foot || s.seaTime < time || Math.hypot(s.x - x, s.z - z) > 2 + 60 * dt)
        motion.reset(s)
      if (dt <= 0) return
      const rough = seaLevel(s),
        travel = s.speed - speed,
        delta = s.yaw - heading
      const yaw = Math.atan2(Math.sin(delta), Math.cos(delta)),
        turn = limit(yaw / dt, 1.5)
      const accel = limit(travel / dt, 65)
      // Sample along the crossing, including intermediate crests when a slow
      // renderer covers several metres in one frame at full boost.
      const steps = Math.max(1, Math.ceil(dt * 60 - 1e-6)),
        h = dt / steps
      const response = 1 - Math.exp(-h * 11)
      for (let i = 1; i <= steps; i++) {
        const f = i / steps,
          v = speed + travel * f,
          t = time + (s.seaTime - time) * f
        const cx = x + (s.x - x) * f,
          cz = z + (s.z - z) * f
        const co = Math.cos(heading + yaw * f),
          si = Math.sin(heading + yaw * f)
        motion.accel += (accel - motion.accel) * response
        motion.turn += (turn - motion.turn) * response
        motion.lateral += (turn * v - motion.lateral) * response
        const plane = smooth(v, 1, 14),
          fast = smooth(v, 12, 28)
        motion.lift = 0.115 * plane + 0.048 * fast
        // The ends are narrower than the midsection. Paired probes pick up
        // diagonal impacts before a crest reaches the keel. Include the same
        // pressure rings and sheltered aprons as the rendered sea.
        function sample(right: number, ahead: number) {
          const px = cx + co * right + si * ahead,
            pz = cz + si * right - co * ahead
          let wave = elevation(px, pz, t, rough) + impactHeight(px, pz, entry, (1 - f) * dt)
          for (let j = 0; j < sites.length; j++) {
            const age = s.ages[j] - (1 - f) * dt
            if (age <= 0 || age >= 8) continue
            const d = Math.hypot(px - sites[j].x, pz - sites[j].z)
            const q = (d - 6 - age * 13) / (1.5 + 0.3 * age)
            wave += 1.36 * Math.exp(-q * q) * (1 - smooth(age, 3, 8)) * smooth(d, 7, 19)
          }
          if (s.meteor >= landfall && s.meteor < landfall + 6 + dt) {
            let gap = Infinity
            for (const site of sites) gap = Math.min(gap, Math.hypot(px - site.x, pz - site.z))
            wave += impactFront(px, pz, s.meteorSite, s.meteor - (1 - f) * dt, smooth(gap, 7, 19))
          }
          return tuning.waves * (wave + bowlAt(px, pz, rough, t))
        }
        const fl = sample(-0.63, 2.14),
          fr = sample(0.63, 2.14)
        const al = sample(-0.75, -2.06),
          ar = sample(0.75, -2.06)
        const left = sample(-1.11, 0),
          right = sample(1.11, 0)
        const bow = (fr + fl) / 2,
          stern = (ar + al) / 2
        const mean = 0.24 * sample(0, 0) + 0.16 * (left + right) + 0.22 * (bow + stern)
        const well = bowlAt(cx, cz, rough, t) * tuning.waves
        const surface = (height: number) => 1.54 * Math.tanh((height - well) * 0.58) + 0.81 * well
        const level = surface(mean)
        const across = 0.58 * (right - left) + 0.35 * (fr - fl + ar - al)
        const bank = 0.145 * Math.tanh(across * 1.61) - 0.092 * Math.tanh(motion.lateral / 13)
        heel.step(0.2 * Math.tanh(bank / 0.2), 6.8, 0.71, h)
        // Arm only once the forefoot clears the surface. A fast return
        // loads the bow, then the pulse dies away even if it stays buried.
        const depth = surface(bow) - motion.y - 2.14 * pitch.value
        motion.slam *= Math.exp(-h * 7.6)
        if (depth < -0.14) clear = true
        if (clear && depth >= 0) {
          motion.slam = Math.max(
            motion.slam,
            smooth((depth - bowDepth) / h, 1.1, 8) * smooth(Math.abs(v), 2, 12),
          )
          clear = false
        }
        bowDepth = depth
        const running = 0.043 * plane + 0.011 * fast + 0.044 * Math.tanh(motion.accel / 18)
        const trim = 0.119 * Math.tanh((bow - stern) * 0.9) + running + 0.036 * motion.slam
        pitch.step(0.175 * Math.tanh(trim / 0.175), 8.6, 0.73, h)
        // Hydrostatic restoring force only pushes up. Bridge short troughs
        // under gravity, then damp the return with the wetted hull.
        const immersion = level + motion.lift - motion.y
        const force = 55 * immersion - 10.8 * heaveRate + 5 * motion.slam
        heaveRate = limit(heaveRate + h * Math.max(-9.81, Math.min(27, force)), 5.4)
        motion.y += heaveRate * h
      }
      motion.trim = pitch.value
      motion.roll = heel.value
      x = s.x
      z = s.z
      heading = s.yaw
      time = s.seaTime
      speed = s.speed
    },
  }
  return motion
}
