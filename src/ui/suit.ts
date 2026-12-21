import { instrument as commissioningMeter } from '../gameplay/commission.ts'
import { el, text } from './dom.ts'
import { type State, startingPower, summit, tuning, strokes } from '../core/simulation.ts'
// The brass instruments are built once. Only the two needles, flow arc and
// digital readouts change at runtime. Angles run clockwise from lower left.

function instrument(id: string, ink: string) {
  const point = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180
    return [80 + r * Math.sin(a), 80 - r * Math.cos(a)].map((x) => x.toFixed(2)).join(' ')
  }
  const arc = (r: number) => 'M' + point(-122, r) + ' A' + r + ' ' + r + ' 0 1 1 ' + point(122, r)
  const ticks = Array.from({ length: 41 }, (_, i) => {
    const a = -122 + i * 6.1
    return (
      '<path d="M' +
      point(a, 58) +
      ' L' +
      point(a, i % 5 ? 54 : 48) +
      '" stroke-width="' +
      (i % 5 ? 1.2 : 2.6) +
      '"/>'
    )
  }).join('')
  const bolts = [45, 135, 225, 315]
    .map(
      (a) =>
        '<g transform="translate(' +
        point(a, 71) +
        ') rotate(' +
        a +
        ')"><circle r="3.3" fill="#312a23"/><circle r="2.3" fill="#a89577"/><path d="M-2 0h4" stroke="#30281e" stroke-width="1.5"/></g>',
    )
    .join('')
  el(id).innerHTML = `<svg viewBox="0 0 160 160" aria-hidden="true">
 <defs>
 <linearGradient id="${id}metal" x2=".45" y2="1"><stop stop-color="#efd9a6"/><stop offset=".16" stop-color="#78604c"/><stop offset=".4" stop-color="#302a24"/><stop offset=".64" stop-color="#161a1d"/><stop offset=".89" stop-color="#aa8151"/><stop offset="1" stop-color="#383432"/></linearGradient>
 <radialGradient id="${id}face"><stop stop-color="#2d3435"/><stop offset=".65" stop-color="#121e22"/><stop offset="1" stop-color="#040809"/></radialGradient>
 </defs>
 <circle cx="80" cy="80" r="78" fill="#081015" stroke="#463b31" stroke-width="3"/>
 <circle cx="80" cy="80" r="75" fill="url(#${id}metal)" stroke="#947855"/>
 ${bolts}
 <circle cx="80" cy="80" r="66" fill="url(#${id}face)" stroke="#070b0e" stroke-width="3"/>
 <path d="${arc(62)}" fill="none" stroke="#5e6158" stroke-width="3"/>
 <path id="${id}Arc" d="${arc(62)}" pathLength="100" fill="none" stroke="${ink}" stroke-width="3.3"/>
 <g stroke="#f7d59b" opacity=".9">${ticks}</g>
 <g font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle" fill="#efdbb8">
 <text x="43" y="103">0</text><text x="80" y="46" id="${id}Half">50</text><text x="118" y="103" id="${id}Max">100</text>
 </g>
 <g id="${id}Needle"><path d="M79 23l-2 57 1 13h4l1-13-2-57Z" fill="${ink}" stroke="#051015" stroke-width=".7"/></g>
 <circle cx="80" cy="80" r="9" fill="url(#${id}metal)" stroke="#050a0e" stroke-width="2"/>
 <circle cx="80" cy="80" r="3" fill="#242729"/>
 <path d="M19 67Q31 21 80 15Q119 16 138 53Q83 35 19 67" fill="#cadfee" opacity=".06"/>
 </svg>`
  let previousValue = NaN,
    previousMax = NaN
  return (value: number, max: number) => {
    if (value === previousValue && max === previousMax) return
    previousValue = value
    previousMax = max
    const fraction = Math.min(1, Math.max(0, value / max))
    el(id + 'Arc').setAttribute('stroke-dasharray', 100 * fraction + ' 100')
    el(id + 'Needle').setAttribute('transform', 'rotate(' + (-122 + 244 * fraction) + ' 80 80)')
    text(id + 'Half', String(max / 2))
    text(id + 'Max', String(max))
  }
}

export function suit() {
  const left = instrument('coolDial', '#77f5ff'),
    right = instrument('helmDial', '#ffbb62')
  const progress = el('starter')
  const range = el('targetBand')
  const marker = el('targetNeedle')
  return (s: State, tilt: number) => {
    const charge = s.ashore ? s.coolant : 1
    left(charge * 100, 100)
    text('coolant', Math.floor(charge * 100) + '%')
    const top = summit(s)
    const load = s.fields[s.site] ? 1 : startingPower(s)
    const meter = commissioningMeter(s.starter)
    const power = top ? (meter?.level ?? load) : Math.abs(s.speed) / (tuning.speed * tuning.boostFactor)
    const degrees = s.ashore && !top
    right(degrees ? tilt : power * 100, degrees ? 6 : 100)
    text('dialTitle', top ? (meter?.label ?? 'Turbine') : degrees ? 'Tilt' : 'Thrust')
    text('dialRead', meter?.value ?? (degrees ? tilt.toFixed(1) + '°' : Math.round(power * 100) + '%'))
    el('deckStatus').hidden = !top
    text(
      'deckStatus',
      s.fields[s.site]
        ? 'Online'
        : meter
          ? meter.target
            ? 'Locking'
            : 'Adjust'
          : s.starter.kind === 'ratcheting'
            ? 'Cranking'
            : 'Standby',
    )
    progress.hidden = !top || (s.fields[s.site] && s.prime === 0)
    range.hidden = progress.hidden || !meter
    if (meter && !range.hidden) {
      range.dataset.mode = s.starter.kind
      range.classList.toggle('captured', meter.target)
      marker.style.left = Math.max(0, Math.min(100, meter.level * 100)) + '%'
    }
    if (!progress.hidden) {
      progress.classList.toggle('clicks', s.starter.kind === 'ratcheting')
      el('starterBar').style.width =
        (meter?.lock ?? (s.starter.kind === 'ratcheting' ? s.taps / strokes : s.prime)) * 100 + '%'
    }
  }
}
