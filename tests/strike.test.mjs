import { landing } from '../src/core/state.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleServer } from './modules.mjs'
import { start, step, action, count, stairs, heightAt, strokes } from '../src/core/simulation.ts'
import { pier, sites, shoals, vents, lengthTo } from '../src/gameplay/route.ts'
import { impactFront, impactSites, landfall, aftermath } from '../src/simulation/meteor.ts'
import { hullMotion } from '../src/simulation/hydrodynamics.ts'

test('Any third projector arms one strike, waits for the pilot, resets on restart', () => {
  for (let i = 0; i < 4; i++) {
    const state = Object.assign(start(), pier(i, 9.7), {
      site: i,
      phase: {
        ...landing(),
        tethered: true,
        walk: stairs.end,
        starter: { kind: 'ratcheting', taps: 0, pause: 0, held: 0 },
      },
    })
    state.fields[(i + 1) % 4] = state.fields[(i + 2) % 4] = true
    for (let k = 0; k < strokes; k++) action(state, 'operate')
    assert.equal(count(state), 3)
    assert.equal(state.meteor.kind, 'armed')
    assert.equal(state.strikeTime, null)
    for (let f = 0; f < 1200; f++) step(state, new Set(), 1 / 60)
    assert.equal(state.meteor.kind, 'armed')
    assert.equal(state.strikeTime, null)
    state.phase.walk = 0
    action(state, 'board')
    assert.equal(state.strikeTime, 0)
    assert.equal(state.meteorSite, i)
    const impact = impactSites[i]
    assert(shoals.every((p) => lengthTo(impact, p) > p.r + 4))
    assert(vents.every((p) => lengthTo(impact, p) > 6))
    assert(sites.every((p) => lengthTo(impact, p) > 23))
    for (let f = 0; f < 1200; f++) step(state, new Set(), 1 / 60)
    assert.equal(state.strikeTime, aftermath)
    state.fields[i] = false
    state.phase = {
      ...landing(),
      walk: stairs.end,
      starter: { kind: 'ratcheting', taps: 0, pause: 0, held: 0 },
    }
    for (let k = 0; k < strokes; k++) action(state, 'operate')
    assert.equal(state.strikeTime, aftermath)
    action(state, 'restart')
    assert.equal(state.meteor.kind, 'dormant')
    assert.equal(state.strikeTime, null)
  }
})

test('The crest reaches each skiff, lifts the hull and dissipates across frame rates', () => {
  for (let i = 0; i < 4; i++) {
    const dock = pier(i, 9.7)
    const arrival = landfall + (lengthTo(dock, impactSites[i]) - 6) / 23
    const wave = (t) => impactFront(dock.x, dock.z, i, t, 0)
    assert.equal(wave(landfall - 0.01), 0)
    assert(wave(arrival) > 1.8)
    assert(wave(arrival + 0.55) < -0.2)
    assert.equal(wave(landfall + 6), 0)
    const peaks = []
    for (const hz of [24, 60, 120]) {
      const state = Object.assign(start(), dock, { site: i, rough: 0.75 })
      const active = hullMotion(),
        baseline = hullMotion()
      let peak = 0
      for (let frame = 0; frame < hz * 5; frame++) {
        state.seaTime = frame / hz
        state.meteor = { kind: 'active', site: i, elapsed: 8 + state.seaTime }
        active.advance(state, 1 / hz)
        state.meteor = { kind: 'dormant' }
        baseline.advance(state, 1 / hz)
        peak = Math.max(peak, active.y - baseline.y)
      }
      peaks.push(peak)
    }
    assert(Math.min(...peaks) > 0.45, 'Lift at ' + i + ' = ' + peaks)
    assert(Math.max(...peaks) - Math.min(...peaks) < 0.09)
    console.log(
      'Station',
      i + 1,
      'peak lift (m)',
      peaks.map((p) => p.toFixed(3)),
    )
  }
})

test('Four distinct silhouette batches keep the spiral and gallery clear', async () => {
  const server = await createModuleServer()
  try {
    const { spireDetails } = await server.ssrLoadModule('/src/entities/spires.ts')
    const names = new Set()
    for (let i = 0; i < 4; i++) {
      const mesh = spireDetails(i)
      names.add(mesh.name)
      assert.equal(mesh.material.transparent, false)
      const g = mesh.geometry
      assert.equal(g.groups.length, 0)
      const p = g.attributes.position
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          y = p.getY(j),
          z = p.getZ(j)
        const r = Math.hypot(x, z)
        assert(Number.isFinite(r + y))
        if (r < stairs.min - 0.12 || r > stairs.max + 0.12) continue
        const angle = -Math.atan2(x, z)
        for (let turn = 0; turn <= 2; turn++) {
          const walk = (angle + turn * Math.PI * 2) / stairs.angle
          if (walk < 0 || walk > stairs.end) continue
          const clearance = y - heightAt(walk)
          assert(
            clearance < 0 || clearance > 1.92,
            mesh.name + ' obstructs ' + walk + ' at radius ' + r + ' height ' + clearance,
          )
        }
      }
      console.log(mesh.name, p.count / 3, 'triangles')
    }
    assert.equal(names.size, 4)
  } finally {
    await server.close()
  }
})
