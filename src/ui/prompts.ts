import { landfall } from '../simulation/meteor.ts'
import { launch } from '../cinematics/launch.ts'
import { stationNames } from '../gameplay/deck-challenge.ts'
import { currentAt } from '../simulation/solar.ts'
import { deckEvent, contactTime } from '../simulation/buoyancy.ts'
import { padHint, type Layout } from '../input/controller.ts'
import { crossingCue } from '../gameplay/route.ts'
import {
  tuning,
  strokes,
  facingDown,
  count,
  destination,
  complete,
  atPort,
  docked,
  stairs,
  summit,
  launching,
  type State,
} from '../core/simulation.ts'
import type { Stage } from '../rendering/stage.ts'

const number = (index: number) => String(index + 1).padStart(2, '0')
export function messages(
  state: State,
  controls: Stage['controls'],
  boatHint: string,
  usingPad: Layout | null,
  roughness: number,
  touch = false,
  droveByTouch = false,
) {
  const target = destination(state),
    active = state.fields[state.site],
    all = complete(state)
  const top = summit(state),
    intro = launching(state)
  const id = number(state.site) + ' · ' + stationNames[state.site]
  let warning = false
  let sailing: 'routine' | 'hazard' | 'crossing' | undefined
  let phase = 'Projectors  ·  ' + count(state) + ' / 4',
    prompt: string,
    hint = boatHint
  const watching = !state.ashore && controls.viewingFlow(),
    survey = controls.survey()
  if (intro) {
    phase = 'Solar descent'
    prompt =
      state.intro < launch.unlock
        ? 'Mission briefing'
        : state.intro < launch.open
          ? 'Opening the launch bay'
          : 'Launching the skiff'
    hint = '<kbd>Space</kbd> Skip arrival'
  } else if (state.timer > 0) prompt = state.notice
  else if (state.ashore) {
    phase = id + (active ? '  /  Active' : '  /  Offline')
    const direction = facingDown(state) ? 'up' : 'down'
    const look = '<kbd>WASD</kbd> Move &nbsp; Drag to look'
    const turn = '<kbd>Q</kbd> Face ' + direction
    hint = look + ' &nbsp; ' + turn
    if (top) {
      prompt = active
        ? 'Hold <kbd>E</kbd> Shut down'
        : state.starter.kind === 'ratcheting'
          ? 'Tap <kbd>E</kbd> Start drive · ' + state.taps + ' / ' + strokes
          : 'Hold <kbd>E</kbd> Prime projector'
      if (state.starter.kind === 'ratcheting' && !state.taps)
        prompt = 'Release, then tap <kbd>E</kbd> × ' + strokes
      if (!active && state.starter.kind === 'ratcheting' && tuning.hold)
        prompt = 'Hold <kbd>E</kbd> to crank · ' + state.taps + ' / ' + strokes
      if (all) phase = '4 / 4 active · Return to the boat'
      hint =
        !active && state.starter.kind === 'ratcheting'
          ? tuning.hold
            ? 'Keep holding to spin up the turbine'
            : 'Keep tapping to spin up the turbine'
          : '<kbd>V</kbd> View ' +
            (controls.viewingFlow() ? 'lever' : 'flow') +
            ' &nbsp; ' +
            turn +
            ' &nbsp; Drag to look'
      const d = state.starter
      if (d.kind === 'alignment') {
        const inside = Math.abs(d.error) <= 4
        prompt = tuning.hold
          ? 'Hold <kbd>E</kbd> · Auto-align'
          : inside
            ? 'Release <kbd>E</kbd> · Lock bearing'
            : 'Hold <kbd>E</kbd> · Sweep through zero'
        hint = inside
          ? 'Servo settling · ' + Math.floor((d.stable / 0.6) * 100) + '%'
          : 'Release within ±4° · ' + d.error.toFixed(1) + '°'
      } else if (d.kind === 'valve') {
        const pressure = d.pressure * 100
        prompt =
          pressure > 85
            ? 'Stop pumping · Venting'
            : pressure >= 65
              ? 'Valve set · Stabilizing'
              : (tuning.hold ? 'Hold' : 'Tap') + ' <kbd>E</kbd> · Pump to 65–85%'
        hint =
          'Pressure ' +
          Math.floor(pressure) +
          '% · Heat ' +
          Math.round(100 * d.temperature) +
          '% · Stable ' +
          d.stable.toFixed(1) +
          ' / 1.5 s'
      } else if (d.kind === 'synchronizing') {
        prompt = d.automatic
          ? 'Synchronizing array'
          : 'Hold <kbd>E</kbd> · Match ' + (d.array ? 'four fields' : 'relay phases')
        hint = 'Coherence ' + Math.floor(d.coherence * 100) + '% · Maintain 97% for one second'
      }
      if (active && !state.prime) {
        prompt = facingDown(state) ? 'Walk down to the boat' : '<kbd>Q</kbd> Face down the stairs'
        hint =
          '<kbd>V</kbd> View ' +
          (controls.viewingFlow() ? 'lever' : 'flow') +
          ' &nbsp; Hold <kbd>E</kbd> Shut down'
      }
    } else if (atPort(state)) {
      phase = id + ' · Cooling port'
      prompt = !state.tethered
        ? '<kbd>E</kbd> Attach coolant cable'
        : active
          ? '<kbd>F</kbd> ' + (all ? 'Board to finish' : 'Board the boat')
          : state.coolant < 1
            ? 'Filling suit · ' + Math.floor(100 * state.coolant) + '%'
            : 'Coolant linked · Climb to the lever'
      hint = look + ' &nbsp; <kbd>F</kbd> Board'
    } else if (!state.tethered) prompt = 'No cable · Return to the coolant port'
    else if (active) prompt = 'Return to the boat'
    else if (state.walk >= stairs.steps) prompt = 'Follow the gallery to the lever'
    else prompt = 'Spiral staircase  ·  ' + Math.floor(state.walk) + ' / ' + stairs.steps
    if (state.tethered && !top && !atPort(state)) {
      const event = deckEvent(state)
      warning = event.warning || event.impulse > 0.2
      if (warning && state.site === 3)
        prompt = event.warning
          ? 'Stop moving to brace'
          : event.brace > 0.12
            ? 'Footing lost · Steady yourself'
            : 'Ballast shift · Hold still'
      if (warning && state.site === 2) phase = id + (event.warning ? ' · Eruption imminent' : ' · Surge')
    }
    if (controls.viewingFlow() && !top) hint = '<kbd>V</kbd> View stairs &nbsp; ' + hint
  } else if (survey) {
    phase = survey === 1 ? 'Solar survey  ·  01 / 02' : 'Lunar orbit  ·  02 / 02'
    prompt = survey === 1 ? 'Sunspots and whirlpools' : 'Earth and Moon'
    hint = '<kbd>L</kbd> ' + (survey === 1 ? 'Lunar orbit' : 'Return to helm') + ' &nbsp; Drag to look'
  } else if (watching) {
    phase = 'Water world'
    prompt = 'Reefs of Atlantis'
    hint = '<kbd>V</kbd> Return to helm &nbsp; Drag to look'
  } else if (all) {
    prompt = '<kbd>Enter</kbd> Watch the horizon'
    hint = 'All projectors active'
  } else if (docked(state) && !active && !state.path.length) {
    phase = id + ' · Cooling port'
    prompt = '<kbd>F</kbd> Step ashore'
    hint = 'Tap <kbd>E</kbd> ashore to attach the coolant cable'
  } else if (state.path.length) {
    sailing = state.alert ? 'hazard' : 'routine'
    phase = 'Guide · ' + number(target) + ' · ' + stationNames[target] + (state.alert ? ' · Jet ahead' : '')
    prompt = 'Hold <kbd>W</kbd> to reach the cooling port'
    hint = '<kbd>G</kbd> Cancel assist &nbsp; <kbd>A</kbd> <kbd>D</kbd> Steer manually'
  } else {
    prompt = '<kbd>G</kbd> Guide to ' + number(target) + ' · ' + stationNames[target]
    if (state.alert) {
      phase = 'Lava jet · Steer clear or wait'
      sailing = 'hazard'
    } else if (currentAt(state.x, state.z, roughness, tuning.current, state.seaTime).inside) {
      phase = 'Whirlpool · Throttle to exit'
      sailing = 'hazard'
    } else sailing = 'routine'
    if (Math.abs(state.speed) < 1) hint += ' &nbsp; <kbd>V</kbd> Ocean &nbsp; <kbd>L</kbd> Survey'
    else hint = '<kbd>A</kbd> <kbd>D</kbd> Steer &nbsp; Drag to look'
    if (active && docked(state))
      hint =
        '<kbd>A</kbd> <kbd>D</kbd> Turn &nbsp; <kbd>S</kbd> Reverse &nbsp; <kbd>F</kbd> Revisit ' +
        number(state.site)
  }
  if (!intro && !state.ashore && !state.timer && !all && !survey && !watching && !docked(state)) {
    const cue = crossingCue(state, roughness, tuning.current)
    if (cue) {
      sailing = 'crossing'
      phase = cue.phase
      warning = cue.warning
      prompt = cue.hint
      hint = state.path.length
        ? '<kbd>W</kbd> Throttle &nbsp; <kbd>G</kbd> Cancel assist'
        : '<kbd>W</kbd> Throttle &nbsp; <kbd>A</kbd> <kbd>D</kbd> Steer'
    }
  }
  if (touch && sailing === 'hazard') warning = true
  if (state.meteor.kind === 'armed' && state.ashore && !warning) {
    phase = 'Asteroid inbound · Return to skiff'
    if (atPort(state)) hint = '<kbd>F</kbd> Board &nbsp; Then <kbd>V</kbd> Track impact'
  }
  if (
    !state.ashore &&
    state.meteor.kind === 'active' &&
    state.trackingStrike &&
    !survey &&
    !warning &&
    !state.timer &&
    !all
  ) {
    phase = state.meteor.elapsed < landfall ? 'Asteroid strike' : 'Impact wave'
    if (watching) prompt = state.meteor.elapsed < landfall ? 'Ocean rupture' : 'Flash cooling'
    else hint = '<kbd>V</kbd> Track impact &nbsp; Drag to look'
  }
  if (controls.trackingField(state)) {
    const reached = state.ages[state.site] >= contactTime
    phase = id + '  /  Online'
    prompt = reached ? 'Gravity field engaged' : 'Projector firing'
    hint = reached ? count(state) + ' of 4 projectors online' : 'Strands rising toward Nautilus'
    warning = false
  }
  if (touch && !intro && !controls.trackingField(state)) {
    const names: Record<string, string> = {
      E: atPort(state) ? 'Attach' : 'Use',
      Q: 'Turn',
      G: 'Guide',
      F: state.ashore ? 'Board' : 'Land',
      V: 'View',
      L: 'Survey',
      Enter: 'Finish',
      W: 'Stick ↑',
    }
    if (!state.ashore) {
      // Keep the helm clear once the pilot knows how to move. A hazard
      // replaces the tutorial instead of competing with it.
      hint = ''
      if (sailing === 'hazard') {
        if (state.path.length) phase = 'Jet ahead · Steer clear'
        prompt = ''
      } else if (sailing !== 'crossing') {
        if (state.timer > 0 || survey || watching) phase = ''
        else if (state.trackingStrike) prompt = 'Tap View to track impact'
        else if (sailing === 'routine') {
          phase = ''
          prompt =
            state.path.length && Math.abs(state.speed) < 0.5
              ? 'Drag up on the left'
              : !droveByTouch && state.atSea < 6
                ? 'Left thumb drives · Right thumb looks'
                : ''
        } else if (!all) {
          phase = ''
          prompt = 'Tap Land to step ashore'
        }
      }
    } else if (!top) {
      if (atPort(state)) {
        if (!state.tethered) prompt = 'Tap Attach to link coolant'
        hint =
          state.meteor.kind === 'armed'
            ? 'Board, then tap View to track impact'
            : active
              ? 'Tap Board to return'
              : 'Drag up on the left to climb'
      } else hint = ''
    } else if (!state.prime) hint = active ? 'Hold Use to shut down' : ''
    prompt = prompt
      .replace('<kbd>G</kbd> Guide', 'Tap Guide')
      .replace('<kbd>F</kbd> Board', 'Tap Board')
      .replace('Hold <kbd>E</kbd> Prime projector', 'Hold Use to prime')
      .replace('<kbd>Q</kbd> Face down the stairs', 'Tap Turn to face the stairs')
      .replace(/<kbd>(\w+)<\/kbd>/g, (_, key) => names[key] ?? key)
    hint = hint.replace(/<kbd>(\w+)<\/kbd>/g, (_, key) => names[key] ?? key)
  } else if (usingPad) {
    prompt = padHint(prompt, usingPad)
    hint = padHint(hint, usingPad)
  }
  if (tuning.preview >= 0 && !intro) phase += ' · Test sea ' + tuning.preview + ' / 4'

  return { phase, prompt, hint, warning, survey, watching }
}
