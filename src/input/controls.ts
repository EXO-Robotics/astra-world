import { padTracker, getPads, neutral } from './controller.ts'
import * as T from 'three'
import {
  action,
  resetStarter,
  count,
  complete,
  finaleSeconds,
  atPort,
  summit,
  launching,
  type State,
} from '../core/simulation.ts'
import { type Session } from '../core/session.ts'
import { type Stage } from '../rendering/stage.ts'
import { type Mixer } from '../audio/mixer.ts'
import { el } from '../ui/dom.ts'

import type { setupSettings } from '../ui/settings.ts'

export function bindInput(
  state: State,
  session: Session,
  stage: Stage,
  audio: Mixer,
  settings: ReturnType<typeof setupSettings>,
) {
  const { keys, guide, panel } = session
  const { controls, stand, reel, world, cam, canvas } = stage
  const { holdControl, steadyControl } = settings
  const { audioFocus } = audio
  const skip = el('skip'),
    begin = el('begin')

  function beginBriefing() {
    if (!session.standby || !launching(state)) return
    session.standby = false
    if (audio.preferSound && !audio.on) el('audio').click()
    keys.clear()
    panel.hidden = true
    begin.blur()
  }
  begin.onclick = beginBriefing
  skip.onclick = () => {
    press('Space')
    skip.blur()
  }

  function interact(code: string) {
    const before = count(state),
      foot = state.foot,
      linked = state.tethered,
      taps = state.taps
    action(state, code)
    if (!launching(state) && session.standby) session.standby = false
    if (!launching(state)) audio.radio?.stop()
    if (foot !== state.foot) keys.clear()
    if (!linked && state.tethered) audio.sound?.cue('attach')
    if (code === 'KeyR' || code === 'KeyX' || (code === 'KeyG' && state.path.length) || foot !== state.foot)
      controls.recenter()
    if (state.taps > taps) audio.sound?.cue('ratchet')
    const after = count(state)
    if (before < after && code === 'KeyE') controls.impact(state)
    if (before !== after && code === 'KeyE') audio.sound?.chime(state.fields[state.site])
    if (!launching(state) && (code === 'KeyX' || (code === 'KeyF' && foot !== state.foot)))
      audio.sound?.cue('splash', 0, code === 'KeyX' ? 0.82 : 0.32)
  }
  let pointerX = 0,
    pointerY = 0,
    travel = 0
  const pick = new T.Raycaster()
  canvas.onpointerdown = (e) => {
    session.usingPad = null
    pointerX = e.clientX
    pointerY = e.clientY
    travel = 0
    canvas.setPointerCapture(e.pointerId)
    if (summit(state) && onStation(e) && e.button === 0) {
      keys.add('Lever')
      interact('KeyE')
    }
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => keys.delete('Lever')
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId) && !launching(state)) {
      const dx = e.clientX - pointerX,
        dy = e.clientY - pointerY
      travel += Math.hypot(dx, dy)
      if (travel > 3 && !keys.has('Lever')) controls.drag(dx, dy, state)
      pointerX = e.clientX
      pointerY = e.clientY
    }
  }

  function onStation(e: MouseEvent) {
    if (!summit(state) && !atPort(state)) return false
    pick.setFromCamera(
      new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
      cam,
    )
    return pick.intersectObject(summit(state) ? stand : reel).length > 0
  }
  canvas.onclick = (e) => {
    if (atPort(state) && travel <= 3 && e.detail === 1 && onStation(e)) interact('KeyE')
  }
  canvas.ondblclick = (e) => {
    if (!onStation(e)) controls.recenter(state)
  }
  const tracker = padTracker()
  const padButton = el('pad')
  let connected = false,
    stopDrive = false

  function showGuide(show: boolean) {
    keys.clear()
    if (show) {
      resetStarter(state)
      panel.hidden = true
      el('comfort')
        .querySelectorAll('span')
        .forEach((span, i) => {
          const key = session.usingPad ? (session.usingPad === 'ps' ? ['□', '△'] : ['X', 'Y'])[i] + '  ' : ''
          span.textContent = key + ['Hold to crank', 'Steady decks'][i]
        })
      if (!guide.open) guide.showModal()
    } else {
      guide.close()
      padButton.blur()
    }
    audioFocus()
  }
  padButton.onclick = () => showGuide(true)
  el('resume').onclick = () => showGuide(false)
  guide.oncancel = (e) => {
    e.preventDefault()
    showGuide(false)
  }
  const replay = el('replay')
  el('restart').onclick = () => press('KeyR')

  function press(code: string) {
    if (code === 'Enter' && session.standby) {
      beginBriefing()
      return
    }
    if (state.ending === finaleSeconds && (code === 'Enter' || code === 'Space')) code = 'KeyR'
    if (code === 'KeyR') {
      keys.clear()
      session.time = 0
      session.lastMirror = -1
      session.finished = false
      stage.resetContact()
      audio.radio?.stop()
      session.standby = session.bayDirty = true
      replay.hidden = true
      document.querySelector('main')!.hidden = false
    }
    if (state.ending >= 0 && code !== 'KeyR') return
    if (code === 'KeyH') document.querySelector('main')!.hidden = !document.querySelector('main')!.hidden
    if (code === 'KeyT') el('tools').click()
    if (code === 'KeyM') el('audio').click()
    if (code === 'KeyQ' && state.foot) controls.recenter()
    if (code === 'KeyL' && !state.foot && !launching(state)) controls.observe()
    if (code === 'KeyV' && !launching(state) && (!state.foot || summit(state) || controls.viewingFlow()))
      controls.changeView(state, world.position)
    interact(code)
  }
  window.onkeydown = (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.code === 'KeyP' && state.ending < 0) {
      showGuide(!guide.open)
      return
    }
    if (guide.open) return
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (e.code === 'Space') e.preventDefault()
    session.usingPad = null
    keys.add(e.code)
    press(e.code)
  }
  window.onkeyup = (e) => keys.delete(e.code)
  window.onblur = () => {
    resetStarter(state)
    keys.clear()
    session.pageFocused = false
    audioFocus()
    tracker.suspend()
    if (session.usingPad && state.ending < 0) showGuide(true)
  }
  window.onfocus = () => {
    session.pageFocused = true
    session.bayDirty = true
    audioFocus()
  }
  document.addEventListener('visibilitychange', audioFocus)

  function gamepad(dt: number) {
    if (!session.pageFocused || document.hidden) return neutral
    const pad = tracker.poll(getPads(), dt)
    if (connected !== pad.connected || pad.lost) {
      connected = pad.connected
      padButton.classList.toggle('connected', connected)
      el('padStatus').textContent = connected
        ? 'Controller connected · ' + (pad.layout === 'ps' ? 'PlayStation' : 'Standard layout')
        : 'Controller disconnected. Reconnect or resume using the keyboard.'
    }
    if (pad.lost && session.usingPad) {
      session.usingPad = null
      if (state.ending < 0) showGuide(true)
      return neutral
    }
    if (pad.active) session.usingPad = pad.layout
    const tap = pad.pressed
    if (guide.open) {
      if (tap(2)) holdControl.click()
      if (tap(3)) steadyControl.click()
      if (tap(9) || tap(1) || tap(0)) showGuide(false)
      return neutral
    }
    if (pad.reset || (state.ending === finaleSeconds && tap(0))) {
      keys.clear()
      press('KeyR')
      document.querySelector('main')!.hidden = false
      tracker.suspend()
      return neutral
    }
    if (state.ending >= 0) return neutral
    if (tap(9)) {
      showGuide(true)
      return neutral
    }
    if (tap(4)) press('KeyH')
    if (launching(state)) {
      if (tap(1)) press('Space')
      else if (tap(0)) {
        if (session.standby) beginBriefing()
        else press('Space')
      }
      return neutral
    }
    if (tap(0)) {
      const before = state.foot
      press(!state.foot && complete(state) ? 'Enter' : 'KeyF')
      if (before !== state.foot || state.ending >= 0) {
        keys.clear()
        stopDrive = true
        return neutral
      }
    }
    if (tap(2)) press(state.foot ? 'KeyE' : 'KeyL')
    if (tap(3)) press('KeyG')
    if (tap(5)) press('KeyV')
    if (tap(1)) {
      if (state.foot) press('KeyQ')
      else controls.recenter()
    }
    if (tap(11)) controls.recenter(state)
    const { lookX, lookY } = pad.input
    if (lookX || lookY) controls.drag(lookX * dt * 540, lookY * dt * 425, state)
    if (!pad.input.drive && !pad.input.steer) stopDrive = false
    return stopDrive ? { ...pad.input, drive: 0, steer: 0 } : pad.input
  }

  return {
    gamepad,
    interact,
    suspend: () => {
      if (connected) tracker.suspend()
    },
  }
}
export type Input = ReturnType<typeof bindInput>
