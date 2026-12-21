import { restorePreferences, savePreferences } from './preferences.ts'
import { tuning } from '../core/config.ts'
import { type Session } from '../core/session.ts'
import { type Stage } from '../rendering/stage.ts'
import { type Mixer } from '../audio/mixer.ts'
import { el } from './dom.ts'

export function setupSettings(session: Session, stage: Stage, audio: Mixer) {
  const { panel } = session
  const { resize, meter } = stage
  const { mix } = audio
  el('tools').onclick = () => {
    panel.hidden = !panel.hidden
    el('tools').blur()
  }
  const defaults = { ...tuning }
  const interactive = import.meta.env.MODE !== 'walkthrough'
  if (interactive) {
    restorePreferences(tuning)
    if (tuning.resolution !== defaults.resolution) resize()
  } else {
    // The recording edition is isolated from saved player preferences.
    // Let the operator opt in before recording without adding a HUD.
    const fluids = document.createElement('button')
    fluids.id = 'filmFluids'
    fluids.disabled = !stage.hdr
    fluids.title = 'Request denser spray and wake for playback and local recording on supported hardware'
    function label() {
      fluids.setAttribute('aria-pressed', String(!!tuning.gpu))
      fluids.textContent = 'GPU fluids · ' + (!stage.hdr ? 'Unavailable' : tuning.gpu ? 'On' : 'Off')
    }
    fluids.onclick = () => {
      tuning.gpu = tuning.gpu ? 0 : 1
      stage.warmFluids()
      label()
    }
    label()
    el('launchUI').append(fluids)
  }
  function remember(reset = false) {
    if (interactive) savePreferences(tuning, reset)
  }
  const holdControl = el('hold') as HTMLInputElement,
    steadyControl = el('steady') as HTMLInputElement
  holdControl.onchange = () => {
    tuning.hold = Number(holdControl.checked)
    remember()
  }
  steadyControl.onchange = () => {
    tuning.motion = steadyControl.checked ? 0 : 1
    remember()
    sliders()
  }

  let refreshSamples = () => {}
  window.addEventListener('resize', () => refreshSamples())
  function sliders() {
    mix()
    steadyControl.checked = tuning.motion === 0
    holdControl.checked = !!tuning.hold
    el('sliders').replaceChildren()
    function add(k: keyof typeof tuning, name: string, min: number, max: number, inc: number) {
      const label = document.createElement('label')
      const input = document.createElement('input'),
        value = document.createElement('output')
      Object.assign(input, { type: 'range', min, max, step: inc, value: tuning[k] })
      function showValue() {
        if (k === 'msaa') {
          const aa = stage.samples(stage.canvas.width, stage.canvas.height)
          return tuning.msaa ? (aa ? aa + '×' : 'N/A') : 'Off'
        }
        if ((k === 'liquid' || k === 'gpu') && !stage.hdr) return 'N/A'
        if (k === 'adaptive' || k === 'liquid' || k === 'gpu' || k === 'dispersion')
          return tuning[k] ? 'On' : 'Off'
        return k === 'preview' && input.value === '-1' ? 'Auto' : input.value
      }
      value.textContent = showValue()
      if (k === 'msaa')
        refreshSamples = () => {
          value.textContent = showValue()
        }
      if ((k === 'liquid' || k === 'gpu') && !stage.hdr) input.disabled = true
      input.onchange = () => remember()
      input.oninput = () => {
        session.bayDirty = true
        tuning[k] = Number(input.value)
        if (k === 'liquid' || k === 'gpu' || k === 'dispersion') stage.warmFluids()
        value.textContent = showValue()
        if (k === 'motion') steadyControl.checked = tuning.motion === 0
        if (k === 'resolution') {
          resize()
          refreshSamples()
        }
        if (k === 'rain' || k === 'volume' || k === 'fire' || k === 'width') mix()
        meter.reset()
      }
      label.append(name, input, value)
      el('sliders').append(label)
    }
    add('heat', 'Foot heat %/s', 0, 12, 0.1)
    add('cooling', 'Cooling %/s', 5, 60, 1)
    add('speed', 'Speed m/s', 3, 16, 1)
    add('drop', 'Drop span m', 20, 110, 5)
    add('steam', 'Steam', 0, 2, 0.1)
    add('glow', 'Lava glow', 0.2, 2, 0.1)
    add('reflections', 'Reflections', 0, 1, 0.01)
    add('adaptive', 'Auto scale', 0, 1, 1)
    add('resolution', 'Resolution', 0.45, 1, 0.05)
    add('msaa', 'Scene MSAA', 0, 1, 1)
    add('gpu', 'GPU fluids', 0, 1, 1)
    add('liquid', 'Liquid spray', 0, 1, 1)
    add('dispersion', 'Spectral wake', 0, 1, 1)
    add('waves', 'Lava swell', 0, 1.5, 0.1)
    add('embers', 'Embers', 0, 1, 0.1)
    add('exposure', 'Exposure', 0.6, 1.6, 0.02)
    add('bloom', 'Bloom', 0, 0.45, 0.01)
    add('bounce', 'Lava bounce', 0, 2, 0.1)
    add('refraction', 'Refraction', 0, 1, 0.05)
    add('volume', 'Volume %', 0, 100, 1)
    add('rain', 'Rain %', 0, 100, 1)
    add('evaporation', 'Boil intensity', 0.25, 2, 0.05)
    add('boostFactor', 'NOS multiplier', 1.25, 2.5, 0.25)
    add('preview', 'Sea preview', -1, 4, 1)
    add('motion', 'Deck motion', 0, 1.25, 0.05)
    add('current', 'Whirlpool pull', 0, 1, 0.05)
    add('fire', 'Fire %', 0, 100, 1)
    add('width', 'Briefing width %', 0, 100, 1)
    add('spill', 'Coolant splash', 0, 1.5, 0.1)
  }
  sliders()

  function preset(id: string, options: Partial<typeof tuning>) {
    el(id).onclick = () => {
      Object.assign(tuning, options)
      remember(id === 'defaults')
      resize()
      stage.warmFluids()
      sliders()
      meter.reset()
      el(id).blur()
    }
  }
  preset('defaults', defaults)
  preset('eco', {
    adaptive: 0,
    msaa: 0,
    gpu: 0,
    liquid: 0,
    dispersion: 0,
    resolution: 0.55,
    reflections: 0,
    refraction: 0,
    bloom: 0,
  })
  preset('balanced', {
    adaptive: 1,
    msaa: 0,
    gpu: 0,
    liquid: 0,
    dispersion: 1,
    resolution: 0.75,
    reflections: 0.5,
    refraction: 0.65,
    bloom: 0.14,
  })
  preset('detail', {
    adaptive: 0,
    msaa: 1,
    gpu: 1,
    liquid: 1,
    dispersion: 1,
    resolution: 1,
    reflections: defaults.reflections,
    refraction: 1,
    bloom: defaults.bloom,
  })
  return { holdControl, steadyControl }
}
