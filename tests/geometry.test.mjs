import * as T from 'three'
import assert from 'node:assert/strict'
import { createModuleServer } from './modules.mjs'
const server = await createModuleServer()
try {
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  }
  const { orbit, earthCenter, month } = await server.ssrLoadModule('/src/world/lunar.ts')
  const moon = new T.Object3D(),
    first = new T.Vector3()
  let behind = false,
    transit = false
  const observer = earthCenter.clone().multiplyScalar(0.49)
  const aim = earthCenter.clone().normalize()
  for (let i = 0; i <= 360; i++) {
    orbit(moon, (month * i) / 360)
    const delta = earthCenter.clone().sub(moon.position)
    assert(Math.abs(delta.length() - 135) < 1e-6)
    assert(moon.getWorldDirection(new T.Vector3()).dot(delta.normalize()) > 0.99999)
    if (!i) first.copy(moon.position)
    const sight = moon.position.clone().sub(observer)
    const angle = aim.angleTo(sight)
    const radius = Math.asin(18 / sight.length())
    const earthRadius = Math.asin(64 / observer.distanceTo(earthCenter))
    if (sight.length() > observer.distanceTo(earthCenter) && angle + radius < earthRadius) behind = true
    if (sight.length() < observer.distanceTo(earthCenter) && angle < radius + earthRadius) transit = true
  }
  assert(first.distanceTo(moon.position) < 1e-6 && behind && transit)
  console.log('One complete tidally locked lunar orbit with occultation and transit passed.')
  const { nautilus } = await server.ssrLoadModule('/src/entities/models.ts')
  const { coupling } = await server.ssrLoadModule('/src/gameplay/coolant.ts')
  const { stairs, heightAt } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { start, action, step, tuning } = await server.ssrLoadModule('/src/core/simulation.ts')
  const { floatDeck, deckPose } = await server.ssrLoadModule('/src/simulation/buoyancy.ts')
  const {
    lavaLife,
    patrol: crossing,
    period,
    takeoff,
    flight,
  } = await server.ssrLoadModule('/src/world/lava-life.ts')
  const pilot = start(),
    rig = new T.Group(),
    sun = new T.Scene()
  action(pilot, 'skip')
  const predators = lavaLife(sun)
  const school = sun.children.filter((o) => o.name.startsWith('Cinder shark'))
  assert.equal(school.length, 3)
  const helm = new T.PerspectiveCamera(68, 1.6, 0.055, 1800)
  helm.position.set(0, 2.04, pilot.z + 0.66)
  helm.rotation.x = -0.028
  helm.updateMatrixWorld()
  let exits = 0,
    entries = 0,
    peak = 0,
    min = 100,
    profiles = 0
  for (let i = 0; i < 2 * period * 60; i++) {
    step(pilot, new Set(), 1 / 60)
    predators(pilot, 1 / 60, 720, (_, impact) => (impact ? entries++ : exits++))
    for (const fish of school) assert(fish.position.toArray().every(Number.isFinite))
    const p = school[0].position
    const dz = p.z - pilot.z
    if (Math.abs(p.x) < 1.5 && Math.abs(dz) < 3.1) {
      min = Math.min(min, p.y)
      peak = Math.max(peak, p.y)
      if (Math.abs(p.x) < 0.07) {
        // Include the animated arch and tail sweep from lava-life's vertex
        // shader. The fin and both ends should lie inside the helm view.
        const fish = school[0],
          v = new T.Vector3(),
          attr = fish.geometry.attributes.position
        fish.updateMatrixWorld()
        const screen = new T.Box3()
        for (let n = 0; n < attr.count; n++) {
          v.fromBufferAttribute(attr, n)
          const leap = fish.material.uniforms.leap.value,
            clock = pilot.atSea
          v.z += Math.max(0, 0.3 - v.x) ** 2 * (0.159 - 0.07 * leap) * Math.sin(v.x * 7.8 + clock * 5.3)
          v.y += 0.056 * Math.sin(clock * 3.4) * Math.abs(v.z) - leap * 0.62 * (v.x - 0.065) ** 2
          v.applyMatrix4(fish.matrixWorld).project(helm)
          screen.expandByPoint(v)
        }
        assert(
          screen.max.x < 1 && screen.min.x > -1 && screen.max.y < 1 && screen.min.y > -1,
          'shark clipped at apex ' + JSON.stringify(screen),
        )
        assert(screen.max.x - screen.min.x > 1)
        profiles++
      }
    }
  }
  assert.equal(exits, 2)
  assert.equal(entries, 2)
  assert(profiles >= 2)
  assert(peak > 3 && min > 2.85)
  const bow = crossing(takeoff + flight / 2, 0)
  assert(Math.abs(bow.x) < 1e-5 && bow.z < 0 && bow.z > -3)
  console.log(
    'Three lava sharks, two breach cycles and skiff clearance passed. Minimum center height above bow',
    min.toFixed(2),
  )
  pilot.z = 10
  action(pilot, 'board')
  action(pilot, 'operate')
  for (let i = 0; i < 45; i++) step(pilot, new Set(), 1 / 60)
  assert(pilot.tethered && pilot.coolant > 0.4 && pilot.coolant < 0.5 && pilot.heat === 0)
  pilot.phase.walk = stairs.end
  for (let i = 0; i < 80; i++) step(pilot, new Set(['operate']), 1 / 60)
  assert.equal(pilot.coolant, 1)
  const idle = deckPose(pilot, 0)
  for (let i = 0; i < 6; i++) action(pilot, 'operate')
  let tilt = 0
  for (let i = 0; i < 300; i++) {
    step(pilot, new Set(), 1 / 60)
    floatDeck(rig, pilot, 0)
    assert(summitCheck(pilot) && pilot.tethered && pilot.fields[0])
    tilt = Math.max(tilt, Math.hypot(rig.rotation.z - idle.roll, rig.rotation.x - idle.pitch))
    const eye = new T.Vector3(3, 19.11, 4)
    assert(
      eye
        .clone()
        .applyMatrix4(rig.matrixWorld)
        .applyMatrix4(rig.matrixWorld.clone().invert())
        .distanceTo(eye) < 1e-8,
    )
  }
  function summitCheck(s) {
    return s.walk === stairs.end
  }
  assert(tilt > 0.02 && tilt < 0.16)
  tuning.motion = 0
  const still = deckPose(pilot, 0)
  assert(!still.roll && !still.pitch && !still.y)
  tuning.motion = 1
  console.log('Coolant pressure, buoyant deck, recoil, zero motion setting and planted feet passed.')
  const tower = nautilus()
  const socket = coupling()
  tower.add(socket.mount)
  tower.updateMatrixWorld()
  const meshes = []
  tower.traverse((m) => {
    if (m.isMesh && m.name !== 'Live supply hose') meshes.push(m)
  })
  const ray = new T.Raycaster()
  let tests = 0
  for (let i = 0; i <= stairs.end; i++) {
    const a = -i * stairs.angle
    for (const r of [stairs.min, 4.32, stairs.radius, 5.57, stairs.max]) {
      const from = new T.Vector3(r * Math.sin(a), heightAt(i) + 0.05, r * Math.cos(a))
      ray.set(from, new T.Vector3(0, -1, 0))
      ray.far = 0.06
      assert(ray.intersectObjects(meshes).length > 0, 'missing floor ' + i + ' ' + r)
      ray.set(from, new T.Vector3(0, 1, 0))
      ray.far = 2.12
      const head = ray.intersectObjects(meshes)
      assert(
        head.length === 0,
        'clearance ' + i + ' ' + r + ' ' + head[0]?.distance + ' ' + head[0]?.object.parent.name,
      )
      tests++
    }
  }
  console.log(tests + ' tread and gallery samples check out for footing and headroom')
  const { weather } = await server.ssrLoadModule('/src/world/weather.ts')
  const vapor = new T.Group(),
    update = weather(vapor)
  const drops = vapor.children.filter((x) => x.material.uniforms?.birth)
  const spray = vapor.children.find((x) => x.isInstancedMesh)
  const eye = new T.Vector3(0, 2, 76)
  assert.equal(drops.length, 6)
  const old = new Map(),
    ended = new Set()
  let shedding = false
  for (let frame = 0; frame < 270; frame++) {
    update(frame / 10, eye, 720, 0)
    for (const m of drops) {
      const last = old.get(m)
      if (last && m.material.uniforms.birth.value > 0) {
        assert(m.position.y < last.y, 'rising liquid')
        assert(m.scale.x <= last.r, 'growing liquid')
      }
      if (!m.visible && last) ended.add(m)
      if (m.visible) old.set(m, { y: m.position.y, r: m.scale.x })
      else old.delete(m)
    }
    if (spray.count > 0) shedding = true
  }
  assert.equal(ended.size, 6)
  assert(shedding)
  const mist = vapor.children.find((x) => x.isPoints)
  const streams = vapor.children.find((x) => x.isLineSegments)
  const movingWorld = new T.Vector3(131, 327, -269)
  const sample = () => {
    const widths = []
    for (const m of drops) {
      if (m.visible) {
        const anchor = m.material.uniforms.anchor.value.clone().multiply(m.scale).add(m.position)
        assert(Math.abs(anchor.distanceTo(movingWorld) - 250) < 1e-6, 'detached source')
      }
      widths.push(m.scale.x)
    }
    return [widths, spray.count, streams.material.opacity, mist.material.uniforms.density.value]
  }
  update(7.25, eye, 720, 0, false, movingWorld)
  const baseline = sample()
  update(7.25, eye, 720, 0.13, false, movingWorld)
  assert.deepEqual(sample(), baseline, 'premature deflection')
  // Locate the large drop at 150 feet using bisection over its first descent.
  let early = 2,
    late = 13
  for (let j = 0; j < 24; j++) {
    const t = (early + late) * 0.5
    update(t, eye, 720, 0)
    if (drops[0].position.y > 45.72) early = t
    else late = t
  }
  assert(Math.abs(drops[0].scale.x * 2 - 90) < 0.001, 'nominal span at boiling layer')
  // The underside foams at the width calibration point, then the core
  // sheds mass. One sound event per source per fall, independent of FPS.
  const heat = drops[0].material.uniforms.breakup.value
  assert(heat > 0.3 && heat < 0.52, 'cold or fully vaporized at 150 ft')
  const { conversion, liquidFraction } = await server.ssrLoadModule('/src/simulation/boiling.ts')
  assert.equal(conversion(100, 172, 14), 0)
  assert(conversion(37, 172, 14) > 0.65)
  assert.equal(liquidFraction(4, 172), 0)
  const collar = vapor.getObjectByName('Evaporating water')
  const trails = vapor.getObjectByName('Steam trails')
  const { sourcePoint, flow, nextPoint } = trails.geometry.attributes
  function samples(time) {
    update(time, eye, 720, 0)
    const n = trails.geometry.instanceCount
    assert(n > 0 && n <= flow.count)
    const points = []
    for (let v = 0; v < n; v++) {
      const p = new T.Vector3().fromBufferAttribute(sourcePoint, v)
      const next = new T.Vector3().fromBufferAttribute(nextPoint, v)
      assert(Number.isFinite(p.length() + next.length()))
      assert(flow.getZ(v) > 0 && flow.getX(v) > 0 && flow.getY(v) >= 0)
      assert(p.distanceTo(next) < 62, 'wake discontinuity')
      points.push({ p, seconds: flow.getY(v), emitter: flow.getW(v) })
    }
    return points
  }
  const earlyVapor = samples(9.25)
  const firstDrop = drops[0]
  assert(firstDrop.visible && firstDrop.material.uniforms.breakup.value < 0.1)
  const origins = earlyVapor.filter((s) => s.emitter < 6 && s.seconds === 0)
  assert.equal(origins.length, 6)
  for (const { p } of origins) {
    const distance = p.distanceTo(firstDrop.position) / firstDrop.scale.x
    assert(distance > 0.58 && distance < 1.44, 'steam disconnected from the drop')
  }
  assert(
    earlyVapor.some((s) => s.emitter >= 52 && s.seconds === 0),
    'no satellite wakes',
  )
  assert(earlyVapor.some((s) => s.emitter < 6 && s.p.y > firstDrop.position.y + 18))
  const lateVapor = samples(14.6).filter((s) => s.emitter < 6)
  assert(
    !firstDrop.visible && lateVapor.length > 5 && lateVapor.every((s) => s.seconds > 0.7),
    'lost wake or ghost emitter',
  )
  assert.deepEqual(samples(9.25), earlyVapor, 'rendering depends on previous frame cadence')
  tuning.steam = 0
  update(9.25, eye, 720, 0)
  assert(!trails.visible && !collar.visible)
  tuning.steam = 1
  console.log(
    'Attached wakes before the boil, satellite trails, post-boil lift, replay and steam toggle passed.',
  )
  const bursts = new Map()
  let high = 0,
    evaporating = false
  for (let n = 0; n < 28 * 8; n++) {
    const t = n / 8
    const pulse = update(t, eye, 720, 0, false, undefined, (x, z, energy) => {
      assert(t > 0, 'no impact while rewinding')
      const id = x + ' ' + z
      assert(energy > 0 && energy <= 1)
      assert(t - (bursts.get(id) ?? -100) > 13.7, 'duplicate boil cue')
      bursts.set(id, t)
    })
    assert(pulse >= 0 && pulse <= 1)
    high = Math.max(high, pulse)
    if (collar.visible) {
      for (const field of Object.values(collar.geometry.attributes))
        assert(field.array.subarray(0, 3 * collar.geometry.drawRange.count).every(Number.isFinite))
      if (drops[0].visible && drops[0].material.uniforms.breakup.value > 0.44) evaporating = true
    }
  }
  assert(evaporating && high > 0.45 && bursts.size === 6)
  update(27, eye, 720, 1)
  assert(!collar.visible && !trails.visible && trails.geometry.instanceCount === 0)
  assert.equal(update(28, eye, 720, 1), 0)
  console.log('Transfer, visible boiling collar, six synchronized sound sources and retreat silence passed.')
  assert(drops.every((m) => !m.visible) && spray.count === 0 && !streams.visible && !mist.visible)
  console.log(
    'Six drops track the moving ocean, descend and boil away. The largest spans 90 m at 150 ft. Deflection stops the storm.',
  )
  // Project the shark routes through the actual starting camera throughout
  // an entire patrol. This checks scale and heading as well as object count.
  const { marineLife, oceanFrame } = await server.ssrLoadModule('/src/entities/ocean-life.ts')
  const { barrierReefs } = await server.ssrLoadModule('/src/world/reefs.ts')
  const frame = oceanFrame()
  const swim = marineLife(frame)
  const patrol = frame.children.filter((m) => m.name.startsWith('Reef shark'))
  const rays = frame.children.filter((m) => m.name.startsWith('Manta'))
  assert.equal(patrol.length, 3)
  assert.equal(rays.length, 4)
  assert.equal(frame.getObjectByName('Reef fish').count, 240)
  const reef = barrierReefs()
  const camera = new T.PerspectiveCamera(68, 1100 / 675, 0.055, 1800)
  camera.position.set(0, 2.04, 76.66)
  camera.rotation.x = -0.028
  camera.updateMatrixWorld()
  const point = new T.Vector3()
  function checkBounds(mesh) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).multiply(mesh.scale).applyQuaternion(mesh.quaternion).add(mesh.position)
      assert(point.length() < 235, mesh.name + ' outside safe water depth ' + point.length())
    }
  }
  checkBounds(reef)
  let minimum = Infinity
  for (let j = 0; j <= 180; j++) {
    const t = j * 0.5
    swim(t)
    frame.position.set(122, 302, -245).lerp(new T.Vector3(0, 23, 0), 0.062 * Math.min(1, t / 65))
    frame.updateMatrixWorld()
    for (const animal of [...patrol, ...rays]) checkBounds(animal)
    let largest = 0
    for (const fish of patrol) {
      const project = (x) => new T.Vector3(x, 0, 0).applyMatrix4(fish.matrixWorld).project(camera)
      const head = project(0.46),
        tail = project(-0.5)
      if ([head, tail].every((p) => Math.abs(p.x) < 0.98 && p.y < 0.97 && p.y > 0)) {
        largest = Math.max(largest, Math.abs(head.x - tail.x) * 550)
      }
    }
    minimum = Math.min(minimum, largest)
  }
  console.log(
    'Smallest projected span of the clearest shark during the patrol',
    Math.round(minimum),
    'px at 1100 x 675',
  )
  assert(minimum > 85)
} finally {
  await server.close()
}
