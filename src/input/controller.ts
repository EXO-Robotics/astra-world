// Browser-standard Gamepad layout. Read snapshots on each frame. Some browsers
// update the same Gamepad instance in place, so latch button bits separately.
export type Layout = 'xbox' | 'ps'
export type Motion = { drive: number; steer: number; boost: boolean; operate?: boolean }
export type PadSource = Pick<Gamepad, 'id' | 'index' | 'mapping' | 'connected' | 'buttons' | 'axes'>
export const neutral = { drive: 0, steer: 0, operate: false, boost: false, lookX: 0, lookY: 0, buttons: 0 }
const clamp = (v: number) => Math.min(1, Math.max(-1, v))
function stick(v: number, dead = 0.18) {
  const t = (Math.abs(v) - dead) / (0.96 - dead)
  return t > 0 ? Math.sign(v) * Math.min(1, t) : 0
}
export function readPad(p: PadSource) {
  const axis = (i: number) => stick(p.axes[i] || 0)
  const button = (i: number) => Number(!!p.buttons[i]?.pressed)
  const trigger = (i: number) => stick(p.buttons[i]?.value || 0, 0.08)
  const triggers = trigger(7) - trigger(6)
  const drive = button(12) - button(13) || triggers || -axis(1)
  const steer = button(15) - button(14) || axis(0)
  const curve = (v: number) => v * (0.4 + 0.6 * Math.abs(v))
  let bits = 0
  for (let i = 0; i < 16; i++) bits |= button(i) << i
  return {
    drive: clamp(drive) || 0,
    steer,
    operate: !!button(2),
    boost: !!button(10),
    lookX: curve(axis(2)),
    lookY: curve(axis(3)),
    buttons: bits,
  }
}
export function padTracker() {
  let last = -1,
    bits = 0,
    lock = false,
    resetTime = 0
  function suspend() {
    lock = true
    resetTime = bits = 0
  }
  function poll(pads: readonly (PadSource | null)[], dt: number) {
    // Only a recognized standard layout can steer or operate a switch.
    const valid = pads.filter((p): p is PadSource => !!p && p.connected && p.mapping === 'standard')
    const p = valid.find((p) => p.index === last) ?? valid[0]
    const lost = last !== -1 && p?.index !== last
    if (lost) suspend()
    last = p?.index ?? -1
    const layout: Layout =
      p && /playstation|dualshock|dualsense|sony|054c|wireless controller.*ps[45]/i.test(p.id) ? 'ps' : 'xbox'
    const state = p ? readPad(p) : neutral
    const active = !!(state.buttons || state.drive || state.steer || state.lookX || state.lookY)
    const pressed = state.buttons & ~bits
    bits = state.buttons
    if (!active && p) lock = false
    const input = lock ? neutral : state
    const old = resetTime
    resetTime = input.buttons & (1 << 8) ? resetTime + dt : 0
    return {
      input,
      layout,
      lost,
      active: active && !lock,
      connected: !!p,
      pressed: (i: number) => !lock && !!(pressed & (1 << i)),
      reset: old < 1.5 && resetTime >= 1.5,
    }
  }
  return { poll, suspend }
}
export function getPads() {
  try {
    return navigator.getGamepads?.() ?? []
  } catch {
    return []
  }
}
export const labels = {
  xbox: { L: 'X', Space: 'A', Enter: 'A', F: 'A', E: 'X', G: 'Y', V: 'RB', Q: 'B', W: 'LS ↑', S: 'LS ↓' },
  ps: { L: '□', Space: '✕', Enter: '✕', F: '✕', E: '□', G: '△', V: 'R1', Q: '○', W: 'LS ↑', S: 'LS ↓' },
}
export function padHint(html: string, layout: Layout) {
  const map: Record<string, string> = labels[layout]
  return html
    .replaceAll('<kbd>A</kbd> <kbd>D</kbd>', '<kbd>LS ↔</kbd>')
    .replaceAll('<kbd>W</kbd> <kbd>S</kbd>', '<kbd>LS ↕</kbd>')
    .replaceAll('<kbd>WASD</kbd>', '<kbd>LS</kbd>')
    .replaceAll('Drag to look', '<kbd>RS</kbd> Look')
    .replace(/<kbd>(\w+)<\/kbd>/g, (_, key) => '<kbd>' + (map[key] ?? key) + '</kbd>')
}
