import { captionAt, ramp } from '../cinematics/launch.ts'
import { rescueStart, rescueEnd } from '../cinematics/rescue.ts'
import { suit } from './suit.ts'
import { labels } from '../input/controller.ts'
import { sites } from '../gameplay/route.ts'
import * as T from 'three'
import {
  count,
  destination,
  complete,
  finaleSeconds,
  getRemainingSafeTime,
  atPort,
  docked,
  distance,
  stairs,
  summit,
  launching,
  type State,
} from '../core/simulation.ts'
import { type Session } from '../core/session.ts'
import { type Stage } from '../rendering/stage.ts'
import { type Mixer } from '../audio/mixer.ts'
import { el, text } from './dom.ts'
import { messages } from './prompts.ts'

export function createHud(state: State, session: Session, stage: Stage, audio: Mixer) {
  const { controls, cam, network, hull } = stage
  const { panel } = session
  const begin = el('begin'),
    captions = el('transmission'),
    replay = el('replay')
  const screen = document.querySelector('main')!
  const instruments = suit()
  const marker = el('marker'),
    boatHint = el('hint').innerHTML
  const number = (index: number) => String(index + 1).padStart(2, '0')
  const pip = sites.map((_, i) => {
    const node = document.createElement('span')
    node.textContent = number(i)
    el('progress').append(node)
    return node
  })
  const bearing = new T.Vector3()
  let lastHint = '',
    lastPrompt = ''
  return function hud() {
    const { standby, usingPad } = session
    const { preferSound } = audio
    const heat = Math.floor(state.heat),
      intro = launching(state),
      top = summit(state)
    const seconds = getRemainingSafeTime(state),
      target = destination(state),
      active = state.fields[state.site],
      all = complete(state)
    const critical = state.foot && seconds <= state.walk / stairs.rate + 4
    screen.classList.toggle('cinema', state.ending >= 0)
    screen.classList.toggle('briefing', intro)
    screen.classList.toggle('standby', intro && standby)
    text('skipLabel', standby ? 'Skip to helm' : 'Skip')
    el('launchUI').hidden = !intro
    if (intro) {
      begin.hidden = !standby
      el('launchLine').hidden = !standby
      const control = usingPad ? labels[usingPad].F : 'Enter'
      text('startKey', control)
      text('skipKey', usingPad ? labels[usingPad].Q : 'Space')
      const line = captionAt(state.intro)
      captions.hidden = !line || standby
      text('line', line)
      text('playText', preferSound ? 'Play briefing with sound' : 'Play briefing muted')
    }
    const signal = el('rescue')
    signal.hidden = screen.hidden || state.ending < rescueStart + 0.75 || state.ending > rescueEnd + 0.35
    if (!signal.hidden)
      signal.style.opacity = String(
        ramp(state.ending, rescueStart + 0.75, rescueStart + 1.65) *
          (1 - ramp(state.ending, rescueEnd - 0.36, rescueEnd + 0.35)),
      )
    if (state.ending >= 0) {
      panel.hidden = true
      if (state.ending === finaleSeconds && replay.hidden) {
        replay.hidden = false
        el('restart').focus({ preventScroll: true })
      }
      return
    }
    el('progress').hidden = intro
    el('progress').setAttribute('aria-label', count(state) + ' of 4 projectors active')
    pip.forEach((node, i) => {
      node.classList.toggle('lit', state.fields[i])
      node.classList.toggle('selected', i === (state.foot ? state.site : target))
    })
    text('heat', heat + '%')
    el('bar').style.width = heat + '%'
    el('bar').style.background = critical ? '#ff7746' : '#71f8ff'
    text(
      'heatMode',
      state.foot
        ? state.tethered
          ? state.coolant < 1
            ? 'Filling'
            : 'Cable linked'
          : atPort(state)
            ? 'Port cooling'
            : 'Unlinked'
        : 'Water cooling',
    )
    const sway = network[state.site].deck.rotation
    instruments(state, (Math.hypot(sway.x, sway.z) * 180) / Math.PI)
    const bearingArrow = el('stairBearing')
    bearingArrow.hidden = !state.foot || atPort(state) || top
    if (!bearingArrow.hidden) {
      const back = active || !state.tethered
      const delta = state.footYaw + state.walk * stairs.angle - (back ? -1.57 : 1.57)
      el('courseArrow').style.transform = 'rotate(' + delta + 'rad)'
      text('courseTarget', back ? 'Boat' : 'Lever')
    }
    const timer = el('timer')
    timer.hidden = !state.foot || state.tethered || atPort(state)
    timer.classList.toggle('danger', critical)
    if (state.foot)
      text('timer', Number.isFinite(seconds) ? 'Overheat in ' + Math.ceil(seconds) + ' s' : 'Heat disabled')
    text('mode', state.foot ? 'Elevation' : intro ? 'Carrier' : 'Motorboat')
    text('unit', state.foot || intro ? 'm' : 'm/s')
    text(
      'speed',
      (state.foot
        ? cam.position.y - 1.59
        : intro
          ? Math.max(0, hull.position.y)
          : Math.abs(state.speed)
      ).toFixed(1),
    )
    const nitrous = el('nitrous')
    nitrous.hidden = state.foot || intro
    if (!nitrous.hidden) {
      const percent = Math.round(state.nos * 100)
      text('boostKey', usingPad ? 'L3' : 'Shift')
      text('boostLabel', state.boostLock ? 'Release' : state.boost ? 'Boost' : 'NOS')
      text('boostPct', percent + '%')
      el('boostBar').style.width = percent + '%'
      nitrous.classList.toggle('firing', state.boost)
      nitrous.classList.toggle('locked', state.boostLock)
    }

    const { phase, prompt, hint, warning, survey, watching } = messages(state, controls, boatHint, usingPad)
    el('phase').classList.toggle('warn', warning)
    text('phase', phase)
    if (lastPrompt !== prompt) {
      el('prompt').innerHTML = prompt
      lastPrompt = prompt
    }
    if (lastHint !== hint) {
      el('hint').innerHTML = hint
      lastHint = hint
    }
    marker.hidden =
      !!survey || watching || intro || state.foot || all || (docked(state) && !active && !state.path.length)
    if (!marker.hidden) {
      const { x, z } = sites[target]
      const p = bearing.set(x, 1.88, z + 6.46).applyMatrix4(cam.matrixWorldInverse)
      const behind = p.z >= 0,
        side = p.x >= 0 ? 1 : -1
      p.applyMatrix4(cam.projectionMatrix)
      const edge = behind || Math.abs(p.x) > 0.86
      const left = edge ? 50 + 43 * side : 50 + 50 * p.x
      marker.style.left = left + '%'
      marker.style.top = (edge ? 48 : T.MathUtils.clamp(51 - 50 * p.y, 22, 68)) + '%'
      marker.classList.toggle('flip', left > 68 || (target === 0 && left > 34))
      text(
        'range',
        (edge && side < 0 ? '←  ' : '') +
          number(target) +
          ' · ' +
          Math.round(distance(state, target)) +
          ' m' +
          (edge && side > 0 ? '  →' : ''),
      )
    }
  }
}
