import type { BriefingEvent } from '../cinematics/launch.ts'
// Browser codes and controller button indices stay in input/.
export type Action =
  'restart' | 'skip' | 'guide' | 'board' | 'operate' | 'turnAround' | 'overboard' | 'finish' | 'cancelStarter'
export type Control =
  | 'forward'
  | 'reverse'
  | 'left'
  | 'right'
  | 'lookLeft'
  | 'lookRight'
  | 'lookUp'
  | 'lookDown'
  | 'boost'
  | 'operate'
export type Motion = {
  drive: number
  steer: number
  boost?: boolean
  operate?: boolean
  followStairs?: boolean
}
export type Command =
  Action | { kind: 'tick'; held: ReadonlySet<Control>; dt: number; motion?: Motion; watchingField?: boolean }
export type VoyageEvent =
  | BriefingEvent
  | 'restarted'
  | 'launched'
  | 'guideStarted'
  | 'landed'
  | 'respawned'
  | 'boarded'
  | 'attached'
  | 'turned'
  | 'ratchet'
  | 'fieldOn'
  | 'fieldOff'
  | 'overheat'
  | 'lava'
  | 'meteorArmed'
  | 'meteorStarted'
  | 'meteorContact'
  | 'convergence'
  | 'landfall'
  | 'finaleStarted'
  | 'answer'
  | 'flare'
  | 'wave'
  | 'finished'
  | 'splash'
  | 'jolt'
  | 'footstep'
