import { actionFor, bindings } from './commands.ts'
import { touchControls } from './touch.ts'
import type { Action, VoyageEvent } from '../core/commands.ts'
import { feedback } from '../core/feedback.ts'
import { padTracker, getPads, neutral } from './controller.ts'
import * as T from 'three'
import { action, complete, atPort, summit, launching, type State } from '../core/simulation.ts'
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
    audio.startSound()
    keyboard.clear()
    panel.hidden = true
    begin.blur()
  }
  begin.onclick = beginBriefing
  skip.onclick = () => {
    press('Space')
    skip.blur()
  }

  const keyboard = bindings(keys)
  const following = () => controls.trackingField(state)
  const touch =
    import.meta.env.MODE === 'walkthrough'
      ? undefined
      : touchControls(
          session,
          canvas,
          (code) => {
            if (code === 'KeyV' && controls.survey()) controls.recenter()
            else press(code)
          },
          () =>
            launching(state) ||
            state.inFinale ||
            guide.open ||
            !panel.hidden ||
            following() ||
            document.hidden ||
            !session.pageFocused,
        )
  function respond(events: VoyageEvent[]) {
    for (const event of events) {
      if (event === 'respawned' && connected) tracker.suspend()
      if (event === 'boarded' || event === 'landed' || event === 'respawned') {
        touch?.clear()
        keyboard.clear()
        stopDrive = true
      }
      if (event === 'launched') session.standby = false
      feedback(event, state, stage, audio)
      if (event === 'fieldOn' || event === 'finaleStarted') touch?.clear()
      if (event === 'fieldOn' && following()) keyboard.clear()
    }
    return events
  }
  function interact(command: Action) {
    return respond(action(state, command))
  }
  let lookPointer: number | undefined
  let pointerX = 0,
    pointerY = 0,
    travel = 0
  const pick = new T.Raycaster()
  canvas.onpointerdown = (e) => {
    if (touch?.startStick(e)) return
    if (following() || lookPointer !== undefined) return
    lookPointer = e.pointerId
    session.usingPad = null
    pointerX = e.clientX
    pointerY = e.clientY
    travel = 0
    canvas.setPointerCapture(e.pointerId)
    if (summit(state) && onStation(e) && e.button === 0) {
      keyboard.set('Lever', true)
      interact('operate')
    }
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (lookPointer !== e.pointerId) return
        lookPointer = undefined
        keyboard.set('Lever', false)
      }
  canvas.onpointermove = (e) => {
    if (lookPointer === e.pointerId && canvas.hasPointerCapture(e.pointerId) && !launching(state)) {
      const dx = e.clientX - pointerX,
        dy = e.clientY - pointerY
      travel += Math.hypot(dx, dy)
      if (!following() && travel > 3 && !keyboard.has('Lever')) controls.drag(dx, dy, state)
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
    if (touch?.stickSide(e)) return
    if (atPort(state) && travel <= 3 && e.detail === 1 && onStation(e)) interact('operate')
  }
  canvas.ondblclick = (e) => {
    if (touch?.stickSide(e)) return
    if (!onStation(e)) controls.recenter(state)
  }
  const tracker = padTracker()
  const padButton = el('pad')
  let connected = false,
    stopDrive = false,
    stopLook = false,
    stopOperate = false

  function showGuide(show: boolean) {
    touch?.clear()
    keyboard.clear()
    if (show) {
      interact('cancelStarter')
      panel.hidden = true
      const canLook = !launching(state) && !following()
      el('survey').hidden = !canLook || state.ashore || !!controls.survey()
      el('pauseView').hidden = !canLook || (state.ashore && !summit(state))
      el('pauseView').textContent =
        controls.survey() || controls.viewingFlow()
          ? state.ashore
            ? 'Lever'
            : 'Helm'
          : state.ashore
            ? 'View field'
            : state.trackingStrike
              ? 'View impact'
              : 'View ocean'
      el('guideTitle').textContent = session.touch ? 'Flight controls' : 'Controller & comfort'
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
  el('pauseView').onclick = () => {
    showGuide(false)
    if (controls.survey()) controls.recenter()
    else press('KeyV')
  }
  el('survey').onclick = () => {
    showGuide(false)
    press('KeyL')
  }
  el('pauseTune').onclick = () => {
    showGuide(false)
    press('KeyT')
  }
  el('closeTune').onclick = () => press('KeyT')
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
    if (state.phase.kind === 'finished' && (code === 'Enter' || code === 'Space')) code = 'KeyR'
    if (code === 'KeyR') {
      touch?.clear()
      keyboard.clear()
      session.time = 0
      session.droveByTouch = false
      session.lastMirror = -1

      stage.resetContact()
      audio.radio?.stop()
      session.standby = session.bayDirty = true
      replay.hidden = true
      document.querySelector('main')!.hidden = false
    }
    if (state.inFinale && code !== 'KeyR') return
    if (code === 'KeyH') document.querySelector('main')!.hidden = !document.querySelector('main')!.hidden
    if (code === 'KeyT') el('tools').click()
    if (code === 'KeyM') el('audio').click()

    if (code === 'KeyL' && !state.ashore && !launching(state)) controls.observe()
    if (code === 'KeyV' && !launching(state) && (!state.ashore || summit(state) || controls.viewingFlow()))
      controls.changeView(state, world.position)
    const command = actionFor(code)
    if (command === 'skip' && launching(state) && session.standby) audio.startSound()
    if (command) return interact(command)
  }
  window.onkeydown = (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
    if (e.code === 'KeyP' && !state.inFinale) {
      showGuide(!guide.open)
      return
    }
    if (guide.open) return
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return
    if (e.code === 'Space') e.preventDefault()
    session.usingPad = null
    if (session.touch && (actionFor(e.code) || e.code.startsWith('Arrow'))) touch?.mode(false)
    if (following() && !['KeyH', 'KeyM', 'KeyR', 'KeyT'].includes(e.code)) return
    keyboard.set(e.code, true)
    press(e.code)
  }
  window.onkeyup = (e) => keyboard.set(e.code, false)
  window.onblur = () => {
    lookPointer = undefined
    touch?.clear()
    interact('cancelStarter')
    keyboard.clear()
    session.pageFocused = false
    audioFocus()
    tracker.suspend()
    if (session.usingPad && !state.inFinale) showGuide(true)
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
      if (!state.inFinale) showGuide(true)
      return neutral
    }
    if (pad.active) {
      if (session.touch) touch?.mode(false)
      session.usingPad = pad.layout
    }
    const tap = pad.pressed
    if (guide.open) {
      if (tap(2)) holdControl.click()
      if (tap(3)) steadyControl.click()
      if (tap(9) || tap(1) || tap(0)) showGuide(false)
      return neutral
    }
    if (pad.reset || (state.phase.kind === 'finished' && tap(0))) {
      keyboard.clear()
      press('KeyR')
      document.querySelector('main')!.hidden = false
      tracker.suspend()
      return neutral
    }
    if (state.inFinale) return neutral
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
    // Poll throughout the shot for pause, disconnect and restart. Suppress
    // each held axis until it centres, so release never causes a stray step.
    function lockShot() {
      if (!following()) return false
      stopDrive = !!(pad.input.drive || pad.input.steer)
      stopLook = !!(pad.input.lookX || pad.input.lookY)
      stopOperate = pad.input.operate
      return true
    }
    if (lockShot()) return neutral
    if (tap(0)) {
      const result = interact(!state.ashore && complete(state) ? 'finish' : 'board')
      if (result.length) {
        keyboard.clear()
        stopDrive = true
        return neutral
      }
    }
    if (!pad.input.operate) stopOperate = false
    if (tap(2) && !stopOperate) {
      press(state.ashore ? 'KeyE' : 'KeyL')
      if (lockShot()) return neutral
    }
    if (tap(3)) press('KeyG')
    if (tap(5)) press('KeyV')
    if (tap(1)) {
      if (state.ashore) press('KeyQ')
      else controls.recenter()
    }
    if (tap(11)) controls.recenter(state)
    const { lookX, lookY } = pad.input
    if (!lookX && !lookY) stopLook = false
    if (!stopLook && (lookX || lookY)) controls.drag(lookX * dt * 540, lookY * dt * 425, state)
    if (!pad.input.drive && !pad.input.steer) stopDrive = false
    if (!stopDrive && !stopOperate) return pad.input
    return {
      ...pad.input,
      drive: stopDrive ? 0 : pad.input.drive,
      steer: stopDrive ? 0 : pad.input.steer,
      operate: !stopOperate && pad.input.operate,
    }
  }

  return {
    faceConsole() {
      touch?.clear()
      controls.recenter(state)
    },
    motion(dt: number) {
      const pad = gamepad(dt)
      return touch?.motion() ?? pad
    },
    interact,
    respond,
  }
}
export type Input = ReturnType<typeof bindInput>
