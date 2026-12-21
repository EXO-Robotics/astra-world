import { landing } from '../src/core/state.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  action,
  count,
  getHeatRate,
  getRemainingSafeTime,
  start,
  step,
  tuning,
  stairs,
} from '../src/core/simulation.ts'
import { el, text } from '../src/ui/dom.ts'

test('safe time distinguishes a full tank from active protection', () => {
  const state = start()
  state.heat = 36
  for (const foot of [false, true]) {
    for (const tethered of [false, true]) {
      for (const walk of [0, stairs.end]) {
        state.phase = foot ? { ...landing(), tethered, walk } : { kind: 'helm', path: [] }
        const exposed = foot && !tethered && walk > 4
        assert.equal(getHeatRate(state), exposed ? tuning.heat : 0)
        assert.equal(getRemainingSafeTime(state), exposed ? 64 / tuning.heat : Infinity)
      }
    }
  }
  state.phase = { ...landing(), walk: stairs.end }
  const heat = tuning.heat
  try {
    tuning.heat = 0
    assert.equal(getRemainingSafeTime(state), Infinity)
  } finally {
    tuning.heat = heat
  }
})

test('retreat follows the youngest live field across all sixteen switch combinations', () => {
  const dt = 1 / 60
  const keys = new Set()
  for (let mask = 0; mask < 16; mask++) {
    for (const age of [0, 0.55, 0.6, 1.5, 3]) {
      const state = start()
      action(state, 'skip')
      state.fields = state.fields.map((_, i) => Boolean(mask & (1 << i)))
      state.ages = state.fields.map((_, i) => age + i * 0.22)
      const ages = state.ages.map((value, i) => (state.fields[i] ? value + dt : 0))
      const live = ages.filter((_, i) => state.fields[i])
      const youngest = Math.min(...live)
      const rate = live.length === 4 ? 0.038 : 0.013
      const expected = live.length ? rate * Math.min(1, Math.max(0, youngest - 0.6) * 0.87) * dt : 0
      step(state, keys, dt)
      assert.equal(count(state), live.length)
      assert.deepEqual(state.ages, ages)
      assert.equal(state.retreat, expected)
    }
  }
})

test('unchanged readouts do not rewrite the text node', () => {
  let lookups = 0,
    writes = 0,
    value = ''
  const node = {
    get textContent() {
      return value
    },
    set textContent(next) {
      writes++
      value = next
    },
  }
  globalThis.document = {
    getElementById() {
      lookups++
      return node
    },
  }
  try {
    for (let frame = 0; frame < 60; frame++) text('test-dial', '100%')
    text('test-dial', '99%')
    assert.equal(el('test-dial').textContent, '99%')
    assert.equal(lookups, 1)
    assert.equal(writes, 2)
  } finally {
    delete globalThis.document
  }
})
