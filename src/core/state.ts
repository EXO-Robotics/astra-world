import type { Instrument } from '../gameplay/commission.ts'
import { anomaly } from '../simulation/gravity-anomaly.ts'
import { launch } from '../cinematics/launch.ts'
import { finaleSeconds } from '../cinematics/tide.ts'
import { sites, type course } from '../gameplay/route.ts'
import { stairs } from './config.ts'

export type Starter =
  | Instrument
  | { kind: 'idle' }
  | { kind: 'priming'; progress: number }
  | { kind: 'ratcheting'; taps: number; held: number; pause: number }
  | { kind: 'latched' }

export type Meteor =
  { kind: 'dormant' } | { kind: 'armed'; site: number } | { kind: 'active'; site: number; elapsed: number }

export function landing() {
  return {
    kind: 'ashore' as const,
    walk: 0,
    radius: stairs.radius,
    footYaw: 1.14,
    footPitch: -0.04,
    pace: 0,
    brace: 0,
    tethered: false,
    coolant: 0,
    starter: { kind: 'idle' } as Starter,
  }
}
export type Pilot = ReturnType<typeof landing>

export type Phase =
  | { kind: 'briefing'; elapsed: number }
  | { kind: 'helm'; path: ReturnType<typeof course> }
  | Pilot
  | { kind: 'finale'; elapsed: number; initialRetreat: number }
  | { kind: 'finished' }

const idle: Starter = { kind: 'idle' }
const noRoute: ReturnType<typeof course> = []
// The skiff remains in the sea when the pilot is ashore. Its position,
// propulsion and the world clocks persist through changes of viewpoint.
export class State {
  phase: Phase = { kind: 'briefing', elapsed: 0 }
  anomaly = anomaly()
  meteor: Meteor = { kind: 'dormant' }
  x = 0
  z = 76
  yaw = 0
  speed = 0
  heat = 0
  retreat = 0
  boilOffset = 0
  atSea = 0
  kick = 0
  impact = 0
  alert = false
  nos = 1
  boost = false
  boostLock = false
  refillDelay = 0
  rough = 0
  seaTime = 0
  notice = ''
  timer = 0
  site = 0
  fields = sites.map(() => false)
  ages = sites.map(() => 0)

  // Read-only projections for continuous camera, audio and shader inputs.
  // No clock or instrument value determines which phase is active.
  get ashore() {
    return this.phase.kind === 'ashore'
  }
  get inFinale() {
    return this.phase.kind === 'finale' || this.phase.kind === 'finished'
  }
  get path() {
    return this.phase.kind === 'helm' ? this.phase.path : noRoute
  }
  get intro() {
    return this.phase.kind === 'briefing' ? this.phase.elapsed : launch.end
  }
  get ending() {
    switch (this.phase.kind) {
      case 'briefing':
      case 'helm':
      case 'ashore':
        return null
      case 'finale':
        return this.phase.elapsed
      case 'finished':
        return finaleSeconds
    }
  }
  get strikeTime() {
    switch (this.meteor.kind) {
      case 'dormant':
      case 'armed':
        return null
      case 'active':
        return this.meteor.elapsed
    }
  }
  get meteorSite() {
    return this.meteor.kind === 'dormant' ? 0 : this.meteor.site
  }
  get trackingStrike() {
    return this.meteor.kind === 'active' && this.meteor.elapsed < 12
  }
  get walk() {
    return this.phase.kind === 'ashore' ? this.phase.walk : 0
  }
  get radius() {
    return this.phase.kind === 'ashore' ? this.phase.radius : stairs.radius
  }
  get brace() {
    return this.phase.kind === 'ashore' ? this.phase.brace : 0
  }
  get tethered() {
    return this.phase.kind === 'ashore' && this.phase.tethered
  }
  get coolant() {
    return this.phase.kind === 'ashore' ? this.phase.coolant : 0
  }
  get starter() {
    return this.phase.kind === 'ashore' ? this.phase.starter : idle
  }
  get prime() {
    const s = this.starter
    return s.kind === 'idle' || s.kind === 'latched' ? 0 : s.kind === 'priming' ? s.progress : 1
  }
  get taps() {
    const s = this.starter
    return s.kind === 'ratcheting' ? s.taps : 0
  }
}
