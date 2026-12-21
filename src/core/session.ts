import type { Control } from './commands.ts'
import type { Layout } from '../input/controller.ts'

// Browser and presentation state. Simulation resets mutate the voyage in place.
export function createSession() {
  return {
    standby: true,
    pageFocused: true,
    usingPad: null as Layout | null,
    touch: false,
    droveByTouch: false,
    bayDirty: true,

    time: 0,
    lastMirror: -1,
    keys: new Set<Control>(),
    guide: document.getElementById('guide') as HTMLDialogElement,
    panel: document.querySelector('aside')!,
  }
}
export type Session = ReturnType<typeof createSession>
