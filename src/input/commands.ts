import type { Action, Control } from '../core/commands.ts'
const actions: Readonly<Record<string, Action | undefined>> = {
  Space: 'skip',
  KeyW: 'skip',
  KeyS: 'skip',
  KeyA: 'skip',
  KeyD: 'skip',
  KeyR: 'restart',
  KeyX: 'overboard',
  KeyG: 'guide',
  KeyQ: 'turnAround',
  KeyF: 'board',
  Enter: 'finish',
  KeyE: 'operate',
}
const controls: Readonly<Record<string, Control | undefined>> = {
  KeyW: 'forward',
  KeyS: 'reverse',
  KeyA: 'left',
  KeyD: 'right',
  KeyE: 'operate',
  Lever: 'operate',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  ArrowLeft: 'lookLeft',
  ArrowRight: 'lookRight',
  ArrowUp: 'lookUp',
  ArrowDown: 'lookDown',
}
export const actionFor = (code: string) => actions[code]
// Several controls may be bound to one action. Releasing one must not
// cancel the held state of another, e.g. E and the pointer on the lever.
export function bindings(held: Set<Control>) {
  const down = new Set<string>()
  function set(code: string, pressed: boolean) {
    const control = controls[code]
    if (!control) return
    if (pressed) {
      down.add(code)
      held.add(control)
    } else {
      down.delete(code)
      for (const other of down) if (controls[other] === control) return
      held.delete(control)
    }
  }
  return {
    set,
    has: (code: string) => down.has(code),
    clear: () => {
      down.clear()
      held.clear()
    },
  }
}
