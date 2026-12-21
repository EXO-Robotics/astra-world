import assert from 'node:assert/strict'
import test from 'node:test'
import {
  start,
  transition,
  stairs,
  strokes,
  tuning,
  introDuration,
  finaleSeconds,
} from '../src/core/simulation.ts'
import { actionFor, bindings } from '../src/input/commands.ts'
import { pier } from '../src/gameplay/route.ts'

const tick = (dt, held = new Set()) => ({ kind: 'tick', held, dt })

function land() {
  const s = start()
  assert.deepEqual(transition(s, 'skip'), ['launched'])
  assert.deepEqual(transition(s, 'skip'), [])
  Object.assign(s, pier(0, 9.7))
  assert.deepEqual(transition(s, 'board'), ['landed'])
  assert.equal(s.phase.kind, 'ashore')
  return s
}

test('Input maps physical aliases once and releasing one leaves the others held', () => {
  const held = new Set()
  const keyboard = bindings(held)
  assert.equal(actionFor('KeyE'), 'operate')
  assert.equal(actionFor('KeyF'), 'board')
  assert.equal(actionFor('KeyG'), 'guide')
  for (const [left, right, control] of [
    ['KeyE', 'Lever', 'operate'],
    ['ShiftLeft', 'ShiftRight', 'boost'],
  ]) {
    keyboard.set(left, true)
    keyboard.set(right, true)
    keyboard.set(left, false)
    assert.deepEqual([...held], [control])
    keyboard.set(right, false)
    assert.equal(held.size, 0)
  }
})

test('Natural launch, suit loss and restart emit one edge each and drop private phase data', () => {
  const s = start()
  assert.deepEqual(transition(s, tick(introDuration)), [
    'captainStep',
    'captainStep',
    'radioCheck',
    ...Array(4).fill('captainStep'),
    'hatchOpen',
    'stumble',
    'touchdown',
    'launched',
  ])
  assert.equal(s.phase.kind, 'helm')
  assert.deepEqual(transition(s, 'overboard'), ['lava', 'respawned'])
  Object.assign(s, pier(0, 9.7))
  transition(s, 'board')
  s.phase.walk = 11
  s.heat = 99.999
  assert.deepEqual(transition(s, tick(0.1)), ['overheat', 'respawned'])
  assert.deepEqual(s.phase, { kind: 'helm', path: [] })
  assert.equal(s.heat, 0)
  assert.deepEqual(transition(s, 'restart'), ['restarted'])
  assert.deepEqual(s, start())
})

test('Manual and held cranking produce identical ordered edges through asteroid landfall', () => {
  const old = tuning.hold
  try {
    for (const assist of [0, 1]) {
      tuning.hold = assist
      const s = land()
      assert.deepEqual(transition(s, 'operate'), ['attached'])
      assert.deepEqual(transition(s, 'operate'), [])
      s.fields[1] = s.fields[2] = true
      s.phase.walk = stairs.end
      const out = []
      const held = tick(1 / 60, new Set(['operate']))
      transition(s, held, out)
      assert.equal(s.starter.kind, 'priming')
      for (let i = 0; i < 72; i++) transition(s, held, out)
      assert.equal(s.starter.kind, 'ratcheting')
      if (!assist) for (let i = 0; i < strokes; i++) transition(s, 'operate', out)
      for (let i = 0; i < 150; i++) transition(s, held, out)
      assert.deepEqual(out, [...Array(strokes - 1).fill('ratchet'), 'fieldOn', 'meteorArmed'])
      assert.equal(s.starter.kind, 'latched')
      assert.deepEqual(s.meteor, { kind: 'armed', site: 0 })
      s.phase.walk = 0
      assert.deepEqual(transition(s, 'board'), ['boarded', 'meteorStarted'])
      assert.deepEqual(s.meteor, { kind: 'active', site: 0, elapsed: 0 })
      const cues = []
      for (let i = 0; i < 1100; i++) transition(s, tick(1 / 60), cues)
      assert.deepEqual(
        cues.filter((c) => ['meteorContact', 'convergence', 'landfall'].includes(c)),
        ['meteorContact', 'convergence', 'landfall'],
      )
    }
  } finally {
    tuning.hold = old
  }
})

test('Finale cue order survives crossing the entire rescue hold and terminal frame', () => {
  const s = land()
  s.fields.fill(true)
  assert.deepEqual(transition(s, 'board'), ['boarded', 'finaleStarted'])
  assert.equal(s.phase.kind, 'finale')
  assert.deepEqual(transition(s, tick(12)), ['answer'])
  assert.deepEqual(transition(s, tick(finaleSeconds)), ['flare', 'wave', 'finished'])
  assert.deepEqual(s.phase, { kind: 'finished' })
  for (const command of ['finish', 'board', 'skip', tick(0.1)]) assert.deepEqual(transition(s, command), [])
  assert.deepEqual(transition(s, 'restart'), ['restarted'])
  assert.deepEqual(s, start())
})
