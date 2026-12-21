import assert from 'node:assert/strict'
import test from 'node:test'
import { tuning } from '../src/core/config.ts'
import { restorePreferences, savePreferences } from '../src/ui/preferences.ts'

test('Quality, comfort and sound survive a reload without carrying debug overrides', () => {
  let record = null
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => record,
        setItem: (_, s) => {
          record = s
        },
        removeItem: () => {
          record = null
        },
      },
    })
    savePreferences({ ...tuning, volume: 22, hold: 1, resolution: 0.55, heat: 0, preview: 4 })
    const fresh = { ...tuning }
    restorePreferences(fresh)
    assert.deepEqual(fresh, { ...tuning, volume: 22, hold: 1, resolution: 0.55 })
    savePreferences(fresh, true)
    assert.equal(record, null)
    for (record of ['broken', 'null', '{"heat":0,"resolution":100,"hold":0.25,"volume":"88"}']) {
      restorePreferences(fresh)
      assert.deepEqual(fresh, { ...tuning, volume: 22, hold: 1, resolution: 0.55 })
    }
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw Error('storage denied')
      },
    })
    restorePreferences(fresh)
    savePreferences(fresh)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  }
})
