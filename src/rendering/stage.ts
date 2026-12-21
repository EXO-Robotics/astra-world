import { dormant } from '../simulation/meteor.ts'
import { launch } from '../cinematics/launch.ts'
import { tidalSky } from '../cinematics/tidal-sky.ts'
import { passage } from '../world/passage.ts'
import { cataclysm } from '../cinematics/cataclysm.ts'
import { cut } from '../cinematics/tide.ts'
import { rescueStart } from '../cinematics/rescue.ts'
import { solarWeather } from '../world/plasma.ts'
import { currentAt } from '../simulation/solar.ts'
import { gyreDebris } from '../world/gyre-debris.ts'
import { driveGain, contactTime, floatDeck } from '../simulation/buoyancy.ts'
import { lavaLife } from '../world/lava-life.ts'
import { labels, neutral } from '../input/controller.ts'
import { sites } from '../gameplay/route.ts'
import { spireDetails } from '../entities/spires.ts'
import { projector } from '../gameplay/projector.ts'
import { frameMeter } from '../ui/meter.ts'
import { finishing } from './finishing.ts'
import { reflectionPass } from './reflections.ts'
import * as T from 'three'
import { start, action, tuning, startingPower, distance, launching, type State } from '../core/simulation.ts'
import { lavaLighting, pilot, finish, boat, nautilus, deckGlove, consoleSwitch } from '../entities/models.ts'
import { coupling } from '../gameplay/coolant.ts'
import { sky, ocean, water, u } from './surfaces.ts'
import { meteorShower, trackStrike } from '../world/meteor.ts'
import { weather, glowSprite } from '../world/weather.ts'
import { cosmos } from '../world/cosmos.ts'
import { voyage } from '../cinematics/voyage.ts'
import { liquidLayer } from './liquid-layer.ts'
import { localWake } from './wake.ts'
import { updateOceanModes } from './ocean.ts'
import { reservoir } from '../simulation/liquid.ts'
import { quenching } from './quench.ts'
import { createSparks, solarSea, ignition } from './effects.ts'
import { type Session } from '../core/session.ts'
import { type Mixer } from '../audio/mixer.ts'
import { type Motion } from '../input/controller.ts'
import { el } from '../ui/dom.ts'

export function createStage(run: State, session: Session, audio: Mixer) {
  const walkthrough = import.meta.env.MODE === 'walkthrough'
  const { keys } = session
  const renderer = new T.WebGLRenderer({ antialias: false })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.NoToneMapping
  const pipeline = finishing(renderer)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const canvas = renderer.domElement
  document.body.append(canvas)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(68, 1, 0.055, 1800)

  function resize() {
    session.bayDirty = true
    if (walkthrough) {
      cam.aspect = 16 / 9
      cam.updateProjectionMatrix()
      renderer.setSize(1280, 720, false)
      return
    }
    cam.aspect = innerWidth / innerHeight
    cam.updateProjectionMatrix()
    // Keep fill cost bounded on Retina screens, independent of CSS HUD scale.
    renderer.setPixelRatio(
      Math.min(1.5, devicePixelRatio, Math.sqrt(2250000 / (innerWidth * innerHeight))) * tuning.resolution,
    )
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  const meter = frameMeter(renderer, el('sample'), el('meter'), pipeline.hdr)
  window.onresize = () => {
    resize()
    meter.reset()
  }
  const trackSun = finish(scene, pipeline.hdr)
  const corrosion = { value: 0 }
  const hull = boat(),
    tower = nautilus(corrosion),
    sea = solarSea()
  const bounce = lavaLighting(scene, hull),
    sleeves = pilot()
  hull.add(sleeves)
  const world = new T.Mesh(new T.SphereGeometry(250, 144, 86), ocean)
  const { stand, lever, update: updateLever } = consoleSwitch()
  const glove = deckGlove()
  const { mount, reel, update: coolant } = coupling()
  const port = glowSprite(0x22ffff, 4)
  port.position.set(0, 1.88, 6.46)
  const vapor = new T.Group()
  vapor.add(glove.root)
  const closeup = new T.Group()
  closeup.add(tower, stand, port, mount)
  scene.add(sea, world, hull, closeup, vapor, new T.Mesh(new T.SphereGeometry(1150, 48, 36), sky))
  const skyMotion = cosmos(scene, world)
  const infall = tidalSky(scene)
  const sharks = lavaLife(scene)
  const plasma = solarWeather(scene)
  const approach = passage(scene, world.position)
  const debris = gyreDebris(scene)
  const finale = cataclysm(scene)
  const network = sites.map((_, i) => {
    const island = projector(i)
    const deck = new T.Group()
    deck.add(island.far, island.badge, spireDetails(i))
    scene.add(deck)
    return { ...island, deck, beam: ignition(scene, i) }
  })
  let focused = -1

  function projectors(state: State, time: number, dt: number) {
    const usingPad = session.usingPad
    // Allocate detailed stair, switch, lamps and cached shadow to the
    // nearest site. The other three keep their independent lenses and fields.
    const index = state.inFinale ? 0 : state.site
    const point = sites[index]
    const deck = network[index].deck
    trackSun(deck, focused !== index)
    if (focused !== index) {
      corrosion.value = index
      deck.add(closeup)
      closeup.updateMatrixWorld(true)
      renderer.shadowMap.needsUpdate = true
      focused = index
    }
    bounce(time, point.x, point.z, state.intro)
    network.forEach(({ far, badge, update, beam, deck }, i) => {
      badge.visible = i !== index || distance(state) > 7 || state.ashore
      far.visible = i !== index
      update(state.fields[i], time, state)
      beam(state, world.position, cam.position, deck)
    })
    updateLever(
      state.fields[index],
      dt,
      usingPad ? labels[usingPad].E : 'E',
      state.prime,
      state.taps,
      !!tuning.hold,
    )
    coolant(state, time, usingPad ? labels[usingPad].E : 'E', glove.pose(state, cam, dt, lever, reel))
    port.material.opacity = 0.72 + 0.28 * Math.sin(time * 4)
  }
  const controls = voyage(scene, hull, cam, stand, world.position)
  const coolantPool = reservoir(),
    wake = localWake(renderer, pipeline.hdr)
  const impeller = hull.getObjectByName('Coolant impeller')!
  const spill = quenching(vapor, wake.field)
  let pumpRate = 0
  function contact(state: State, dt: number) {
    const target = launching(state)
      ? u.splash.value * 4
      : 1.03 + Math.abs(u.thrust.value) * 5.3 + u.sea.value.w * 2.9
    pumpRate += (target - pumpRate) * (1 - Math.exp(-dt * 3.95))
    impeller.rotation.z = (impeller.rotation.z + pumpRate * dt) % (2 * Math.PI)
    const h = controls.hydro
    const roll = hull.rotation.z,
      pitch = hull.rotation.x
    const slam = Math.min(1, Math.max(h.slam, state.kick, state.impact, u.splash.value))
    const action = coolantPool.advance({ roll, pitch, accel: h.accel, lateral: h.lateral, slam }, dt)
    u.slosh.value.fromArray(coolantPool.field)
    u.contactPose.value.set(roll, pitch, slam, action)
    spill.useField(wake.drive(state, dt, slam))
    if (state.intro >= launch.touchdown && !state.inFinale && tuning.spill > 0) {
      const m = u.slosh.value
      spill.update(
        {
          x: hull.position.x,
          y: hull.position.y,
          z: hull.position.z,
          yaw: state.yaw,
          roll,
          pitch,
          speed: state.speed,
          accel: h.accel,
          lateral: h.lateral,
          slam,
          side: m.x - m.z,
          aft: m.y - m.w,
          motion: action,
          amount: state.ashore ? 0 : tuning.spill,
        },
        dt,
        canvas.height,
        tuning.steam,
        (pan) => {
          if (!state.ashore && audio.on) audio.sound?.cue('sizzle', pan, 0.45)
        },
      )
    } else if (u.chillFrame.value.w || u.coolantRun.value.z) spill.reset()
  }
  const meteor = meteorShower(vapor)
  const atmosphere = weather(vapor)
  const liquid = liquidLayer(renderer, vapor, atmosphere.spray, pipeline.hdr, pipeline.capture)
  const sparks = createSparks(vapor)
  const pool = hull.children.find((o) => o instanceof T.Mesh && o.material === water)!
  water.transparent = true
  pool.renderOrder = -1
  world.onBeforeRender = pool.onBeforeRender = pipeline.capture
  vapor.traverse((o) => {
    if (o instanceof T.Mesh && o.material.uniforms?.birth) o.onBeforeRender = pipeline.capture
  })
  sea.renderOrder = 2
  const stars = scene.children.find((o) => o instanceof T.Mesh && o.material === sky)!
  stars.renderOrder = 3
  stars.layers.enable(1)
  const simplified = world.children.filter((o) => o.userData.omitInMirror)
  const reflect = reflectionPass(
    renderer,
    scene,
    cam,
    [sea, pool, vapor, finale.group, ...simplified],
    pipeline.hdr,
  )
  const origin = new T.Vector3(0, 23, 0)
  const recoil = new T.Vector3()

  function resetContact() {
    wake.reset()
    coolantPool.reset()
    spill.reset()
    pumpRate = impeller.rotation.z = 0
  }
  const boil = (x: number, z: number, level: number) => {
    wake.boil(x, z, level)
    audio.boil(x, z, level, cam)
  }

  function update(
    time: number,
    dt: number,
    end: number,
    hit: number,
    pad: Motion,
    pose?: () => void,
    state = run,
  ) {
    const { sound, on } = audio
    u.time.value = time
    u.glow.value = tuning.glow
    u.currentStrength.value = tuning.current
    network.forEach(({ deck }, i) => floatDeck(deck, state, i))
    sharks(state, dt, canvas.height, (pan, impact) => sound?.cue(impact ? 'splash' : 'breach', pan, 0.85))
    const retreat = state.retreat
    const ending = state.ending ?? 0
    const strike = state.strikeTime ?? dormant
    u.strain.value = 5.3 * Math.sin(ending * 1.82) * Math.exp(-ending * 0.39)
    world.position.set(122, 302, -245).lerp(origin, 0.062 * Math.min(1, time / 65) - retreat * 0.79)
    // Residual motion is perpendicular to the ocean's outward drift.
    // The first impulse arrives with the beam, then damps under gravity.
    for (let i = 0; i < 4; i++)
      if (state.fields[i]) {
        const age = Math.max(0, state.ages[i] - contactTime)
        const a = Math.sin(age * 2.67) * Math.exp(-age * 0.69) * 9.1 * driveGain(state)
        world.position.addScaledVector(recoil.set(i % 2 ? -0.72 : 0.71, 0.65, -0.52), a)
      }
    meteor(world.position, strike, state.meteorSite, liquid.enabled())
    updateOceanModes(strike)
    controls.update(state, time, dt, keys, network[state.site].deck, pad.steer, pad.drive)
    if (!state.ashore && controls.viewingFlow() && state.trackingStrike)
      trackStrike(cam, world.position, state.meteorSite, strike)
    pose?.()
    contact(state, dt)
    debris(state)
    plasma(canvas.height, tuning.embers)
    approach(state)
    finale.update(end, cam, canvas.height)
    sleeves.visible = !state.ashore && !controls.survey()
    skyMotion(time, ending)
    infall(end, cam)
    projectors(state, time, dt)
    const open = state.intro >= launch.unlock
    sea.visible = world.visible = vapor.visible = open
    const storm = open
      ? atmosphere(
          time + state.boilOffset,
          cam.position,
          canvas.height,
          retreat,
          !state.ashore && controls.viewingFlow(),
          world.position,
          boil,
        )
      : 0
    const age = state.ages[state.site]
    const engine = state.fields[state.site]
      ? Math.max(0.07, (state.ashore ? 0.28 : 0.12) + 0.72 * Math.exp(-age * 0.51))
      : startingPower(state)
    if (on && sound) {
      const current = currentAt(state.x, state.z, u.sea.value.y, tuning.current, state.seaTime)
      const pressure = state.fields[state.site]
        ? driveGain(state) * (0.61 * Math.exp(-age * 3) + 0.49 * Math.exp(-Math.abs(age - contactTime) * 3))
        : 0
      const load = Math.max(
        pressure,
        hit * 0.78,
        state.brace,
        state.kick,
        state.impact * 0.7,
        Math.hypot(current.x, current.z) / 14,
      )
      const axis = cam.matrixWorld.elements
      const ear = controls.survey() || controls.viewingFlow() ? hull.position : cam.position
      sound.fire({
        intro: state.intro,
        atSea: state.atSea,
        end,
        rough: u.sea.value.y,
        x: ear.x,
        y: ear.y,
        z: ear.z,
        rightX: axis[0],
        rightZ: axis[2],
        speed: state.speed,
        kick: state.kick,
      })
      sound.update(
        state.speed,
        end,
        state.ashore,
        storm,
        u.sea.value.w,
        u.sea.value.y * tuning.waves,
        engine,
        load,
        ending,
      )
    }
    sparks(
      time,
      hull,
      canvas.height,
      () => {
        if (!state.ashore) sound?.sizzle()
      },
      state.intro >= launch.touchdown && !state.inFinale,
    )
  }

  function draw(time: number, end: number, state = run) {
    u.reflection.value = tuning.reflections
    if (controls.survey() === 2 || (end >= rescueStart && end < cut)) u.reflection.value = 0
    if (u.reflection.value > 0 && (launching(state) || time - session.lastMirror >= 1 / 24)) {
      reflect(state.ashore || (end >= 0 && end < cut) ? 0 : hull.position.y + 0.59)
      session.lastMirror = time
    }
    liquid.prepare(
      cam,
      world.position,
      state.strikeTime ?? dormant,
      !state.ashore && controls.viewingFlow() ? 0.38 : 1,
    )
    pipeline.render(scene, cam, end)
  }
  function warmFluids() {
    wake.warm()
    void liquid.warm(cam).catch(() => {
      /* Fall back to normal linking on first draw. */
    })
  }

  // Submit an actual exterior frame behind the title, even if the first
  // input skips the briefing. The miniature uses the same linear targets,
  // lights, shadow map and reflection path as the first player view.
  function warmHelm() {
    const size = renderer.getSize(new T.Vector2())
    const ratio = renderer.getPixelRatio()
    const preview = start()
    action(preview, 'skip')
    try {
      renderer.setDrawingBufferSize(128, Math.max(1, Math.round(128 / cam.aspect)), 1)
      warmFluids()
      update(0, 0, -1, 0, neutral, undefined, preview)
      draw(0, -1, preview)
    } finally {
      renderer.setDrawingBufferSize(size.x, size.y, ratio)
      session.lastMirror = -1
      resetContact()
      controls.recenter()
      update(0, 0, -1, 0, neutral)
      meter.reset()
    }
  }
  return {
    warmHelm,
    warmFluids,
    canvas,
    hdr: pipeline.hdr,
    samples: pipeline.samples,
    cam,
    world,
    controls,
    network,
    hull,
    stand,
    reel,
    meter,
    resize,
    resetContact,
    update,
    draw,
  }
}
export type Stage = ReturnType<typeof createStage>
