import { atPort, complete, docked, launching, summit, type State } from '../core/simulation.ts'
import type { Motion } from '../core/commands.ts'
import type { Session } from '../core/session.ts'
import { el, text } from '../ui/dom.ts'

export function stickAxes(x: number, y: number) {
  const length = Math.hypot(x, y)
  if (length <= 0.12) return { drive: 0, steer: 0 }
  const scale = Math.min(1, (length - 0.12) / 0.78) / length
  return { drive: -y * scale, steer: Math.abs(x) < 0.14 * Math.abs(y) ? 0 : x * scale }
}

// The primary button stays under the right thumb as the voyage changes.
const commands = {
  Guide: 'KeyG',
  Cancel: 'KeyG',
  Land: 'KeyF',
  Revisit: 'KeyF',
  Board: 'KeyF',
  Attach: 'KeyE',
  Use: 'KeyE',
  Turn: 'KeyQ',
  View: 'KeyV',
  Helm: 'KeyV',
  Lever: 'KeyV',
  Stairs: 'KeyV',
  Finish: 'Enter',
  Boost: 'ShiftLeft',
  Survey: 'KeyL',
}
type Button = keyof typeof commands
type Buttons = [Button, Button?, Button?]
export function touchActions(s: State, flow: boolean, survey = false): Buttons {
  if (s.ashore) {
    if (summit(s)) return ['Use', 'Turn', flow ? 'Lever' : 'View']
    if (atPort(s)) return s.tethered ? ['Board', 'Turn'] : ['Attach', 'Board']
    return flow ? ['Stairs', 'Turn'] : ['Turn']
  }
  if (complete(s)) return ['Finish']
  if (survey) return ['Survey', 'Boost', 'Helm']
  const view = flow ? 'Helm' : 'View'
  if (s.path.length) return ['Cancel', 'Boost', view]
  if (docked(s)) return s.fields[s.site] ? ['Guide', 'Revisit', view] : ['Land', 'Boost', view]
  return ['Guide', 'Boost', view]
}

export function touchControls(
  session: Session,
  canvas: HTMLCanvasElement,
  action: (code: string) => void,
  locked: () => boolean,
) {
  const root = el('touchPad'),
    stick = el('stick'),
    thumb = el('thumb')
  const buttons = [el('primary'), el('secondary'), el('view')]
  const held = new Map<HTMLElement, { id: number; button: Button }>()
  let axes = stickAxes(0, 0)
  let pointer: number | undefined
  let centerX = 0,
    centerY = 0,
    radius = 1

  function releaseStick() {
    pointer = undefined
    axes = stickAxes(0, 0)
    thumb.style.transform = ''
    stick.hidden = true
  }
  function clear() {
    releaseStick()
    for (const b of held.keys()) b.classList.remove('held')
    held.clear()
  }
  function mode(active: boolean) {
    if (!active) clear()
    session.touch = active
    document.documentElement.classList.toggle('touch', active)
    if (active) session.usingPad = null
    session.bayDirty = true
  }
  mode(
    matchMedia('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches),
  )
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && !session.touch) mode(true)
      if (e.pointerType === 'mouse' && session.touch && e.target === canvas) mode(false)
      if (
        session.touch &&
        (el('tools').contains(e.target as Node) || el('fullscreen').contains(e.target as Node))
      )
        clear()
    },
    true,
  )
  window.addEventListener('resize', clear)
  window.addEventListener('pagehide', clear)
  document.addEventListener('visibilitychange', clear)
  root.oncontextmenu = (e) => e.preventDefault()
  function move(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    const x = (e.clientX - centerX) / radius,
      y = (e.clientY - centerY) / radius
    axes = stickAxes(x, y)
    if (axes.drive || axes.steer) session.droveByTouch = true
    const offset = radius / Math.max(1, Math.hypot(x, y))
    thumb.style.transform = 'translate(' + x * offset + 'px,' + y * offset + 'px)'
  }
  // Choose a role on contact. Crossing the midpoint never changes a finger's role.
  function stickSide(e: MouseEvent) {
    return session.touch && e.clientX < innerWidth / 2
  }
  function startStick(e: PointerEvent) {
    if (e.pointerType !== 'touch' || !stickSide(e) || locked() || e.button !== 0) return false
    e.preventDefault()
    if (pointer !== undefined) return true
    canvas.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    centerX = e.clientX
    centerY = e.clientY
    stick.style.left = centerX + 'px'
    stick.style.top = centerY + 'px'
    root.hidden = stick.hidden = false
    radius = Math.max(1, stick.offsetWidth * 0.34)
    return true
  }
  function endStick(e: PointerEvent) {
    if (pointer === e.pointerId) releaseStick()
  }
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', endStick)
  canvas.addEventListener('pointercancel', endStick)
  canvas.addEventListener('lostpointercapture', endStick)
  for (const b of buttons) {
    b.onpointerdown = (e) => {
      if (held.has(b) || locked() || e.button !== 0) return
      e.preventDefault()
      const button = b.dataset.action as Button
      b.setPointerCapture(e.pointerId)
      held.set(b, { id: e.pointerId, button })
      b.classList.add('held')
      action(commands[button])
    }
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        (e) => {
          if (held.get(b)?.id !== e.pointerId) return
          held.delete(b)
          b.classList.remove('held')
        }
    b.onclick = (e) => {
      if (e.detail === 0 && !locked()) action(commands[b.dataset.action as Button])
    }
  }
  function motion(): Motion | undefined {
    if (!session.touch || locked() || (pointer === undefined && !held.size)) return
    const input: Motion = { ...axes, followStairs: pointer !== undefined }
    for (const { button } of held.values()) {
      if (button === 'Boost') input.boost = true
      if (button === 'Use') input.operate = true
    }
    return input
  }
  return { motion, mode, clear, startStick, stickSide }
}

export function touchHud(s: State, flow: boolean, survey: boolean, locked: boolean) {
  const root = el('touchPad')
  const hide = locked || launching(s) || s.inFinale
  if (root.hidden !== hide) root.hidden = hide
  if (hide) return
  const actions = touchActions(s, flow, survey)
  for (const [i, id] of ['primary', 'secondary', 'view'].entries()) {
    const b = el(id),
      name = actions[i]
    const hidden = !name || (id === 'view' && name === 'View' && !s.trackingStrike)
    if (b.hidden !== hidden) b.hidden = hidden
    if (name && b.dataset.action !== name) {
      b.dataset.action = name
      text(id, name)
    }
  }
}
