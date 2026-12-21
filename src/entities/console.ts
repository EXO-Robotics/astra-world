import { instrument } from '../gameplay/commission.ts'
import type { Starter } from '../core/state.ts'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { stairs, heightAt, strokes } from '../core/simulation.ts'
import { metal, dark, bronze, light, blue, kit, cyl, box } from './model-kit.ts'

// A mechanical telegraph. Its engraved face and the HUD share the same E action.
export function consoleSwitch() {
  const { put, build } = kit()
  const midnight = metal(0x123548, 0.42)
  const pearl = new T.MeshStandardMaterial({ color: 0xfff6de, metalness: 0.16, roughness: 0.28 })
  const brass = new T.MeshStandardMaterial({ color: 0xffbd56, metalness: 0.78, roughness: 0.29 })
  const status = new T.MeshBasicMaterial({ color: 0xffbc4c })
  const disc = (r: number, h: number) => new T.CylinderGeometry(r, r, h, 48).rotateX(Math.PI / 2)
  const round = (x: number, y: number, z: number, r: number) => new RoundedBoxGeometry(x, y, z, 3, r)
  put(cyl(0.39, 0.48, 0.124), midnight, 0, 0.065)
  put(cyl(0.34, 0.398, 0.072), brass, 0, 0.156)
  put(cyl(0.15, 0.34, 0.62), pearl, 0, 0.5)
  put(cyl(0.31, 0.148, 0.18), brass, 0, 0.81)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    put(box(0.016, 0.61, 0.014).rotateX(-0.3), brass, 0.245 * Math.sin(a), 0.5, 0.245 * Math.cos(a), a)
  }
  put(round(1.35, 0.76, 0.44, 0.155), pearl, 0, 1.124)
  put(round(1.28, 0.69, 0.17, 0.083), brass, 0, 1.124, 0.168)
  put(round(1.23, 0.64, 0.14, 0.068), midnight, 0, 1.124, 0.193)
  for (const x of [-0.555, 0.555])
    for (const y of [0.875, 1.376]) {
      put(disc(0.022, 0.02), brass, x, y, 0.264)
      put(box(0.027, 0.005, 0.004).rotateZ(0.77), dark, x, y, 0.274)
    }
  const x = -0.286,
    y = 1.037
  put(disc(0.202, 0.023), bronze, x, 1.125, 0.266)
  put(disc(0.191, 0.023), dark, x, 1.125, 0.275)
  put(new T.TorusGeometry(0.205, 0.009, 8, 64), brass, x, 1.125, 0.28)
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.076
    put(
      box(i % 4 ? 0.005 : 0.009, i % 4 ? 0.02 : 0.04, 0.009).rotateZ(-a),
      i % 4 ? brass : light,
      x + 0.33 * Math.sin(a),
      y + 0.33 * Math.cos(a),
      0.285,
    )
  }
  put(new T.TorusGeometry(0.275, 0.023, 10, 40, 1.73).rotateZ(0.705), bronze, x, y, 0.29)
  for (const side of [-1, 1])
    put(disc(0.028, 0.02), side < 0 ? light : blue, x + side * 0.183, y + 0.205, 0.31)
  put(disc(0.112, 0.078), brass, x, y, 0.32)
  put(disc(0.092, 0.081), dark, x, y, 0.335)
  const arm = kit()
  arm.put(round(0.092, 0.4, 0.068, 0.02), brass, 0, 0.174)
  arm.put(round(0.048, 0.313, 0.018, 0.009), midnight, 0, 0.2, 0.034)
  arm.put(round(0.011, 0.21, 0.008, 0.003), status, 0, 0.208, 0.046)
  arm.put(disc(0.087, 0.08), brass)
  arm.put(disc(0.067, 0.04), bronze, 0, 0, 0.04)
  arm.put(disc(0.04, 0.03), status, 0, 0, 0.053)
  arm.put(new T.CylinderGeometry(0.064, 0.064, 0.255, 24).rotateZ(Math.PI / 2), dark, 0, 0.381, 0.006)
  for (let i = -5; i <= 5; i++)
    arm.put(cyl(0.065, 0.065, 0.009).rotateZ(Math.PI / 2), bronze, i * 0.021, 0.381, 0.006)
  for (const sign of [-1, 1]) {
    arm.put(cyl(0.072, 0.072, 0.034).rotateZ(Math.PI / 2), brass, sign * 0.13, 0.381, 0.006)
    arm.put(cyl(0.057, 0.057, 0.009).rotateZ(Math.PI / 2), status, sign * 0.151, 0.381, 0.006)
  }
  const lever = arm.build()
  lever.scale.setScalar(0.94)
  lever.position.set(x, y, 0.399)
  lever.rotation.z = 0.88
  const screen = document.createElement('canvas')
  screen.width = 768
  screen.height = 512
  const ctx = screen.getContext('2d')!
  const map = new T.CanvasTexture(screen)
  map.colorSpace = T.SRGBColorSpace
  const panel = new T.MeshBasicMaterial({ map })
  put(round(0.54, 0.393, 0.039, 0.019), brass, 0.218, 1.135, 0.274)
  put(new T.PlaneGeometry(0.51, 0.357), panel, 0.218, 1.135, 0.295)
  put(round(0.37, 0.019, 0.02, 0.008), status, 0.218, 0.901, 0.267)
  let state: boolean | undefined,
    lastKey = '',
    priorTaps = 0,
    strokeAge = 10
  function update(
    active: boolean,
    dt: number,
    key = 'E',
    prime = 0,
    taps = 0,
    assist = false,
    drive: Starter = { kind: 'idle' },
  ) {
    const meter = instrument(drive)
    // The console is a 768 px texture. Quantize its analog readout,
    // while the suit needle still follows the continuous sample.
    const readout =
      drive.kind === 'alignment'
        ? 'AZIMUTH  ' + Math.round(drive.error) + '°'
        : meter
          ? meter.label.toUpperCase() + '  ' + meter.value
          : ''
    const guide =
      drive.kind === 'alignment'
        ? assist
          ? 'AUTO ALIGN'
          : meter?.target
            ? 'RELEASE'
            : 'HOLD ±4°'
        : drive.kind === 'valve'
          ? meter?.target
            ? 'COOLING'
            : drive.pressure > 0.85
              ? 'VENTING'
              : assist
                ? 'HOLD'
                : 'PUMP 65–85%'
          : drive.kind === 'synchronizing'
            ? drive.automatic
              ? 'LINKING'
              : 'HOLD SYNC'
            : ''
    const stage =
      guide ||
      (active
        ? prime
          ? 'STOPPING'
          : 'HOLD OFF'
        : prime === 1
          ? (assist ? 'HOLD ' : 'TAP ') + taps + ' / ' + strokes
          : 'HOLD')
    // The handle kicks past each detent, then springs back. Use elapsed
    // time so a long render frame cannot destabilise the mechanism.
    if (meter) taps = Math.round(meter.level * strokes)
    const fired = state === false && active
    strokeAge = fired || taps > priorTaps ? 0 : strokeAge + dt
    priorTaps = taps
    const resistance = active ? -0.88 + prime * 1.26 : 0.88 - 0.41 * prime - (1.12 * taps) / strokes
    const strike = Math.exp(-strokeAge * 10) * Math.cos(23 * strokeAge)
    lever.rotation.z = T.MathUtils.damp(lever.rotation.z, resistance, 18, dt)
    lever.rotation.y = -strike * 0.22
    lever.position.z = 0.399 + 0.036 * strike
    lever.children.forEach((m) => (m.rotation.z = -(active ? 0.18 : 0.33) * strike))
    const drawKey = key + stage + readout + (drive.kind === 'valve' ? Math.round(20 * drive.temperature) : '')
    if (state === active && lastKey === drawKey) return
    state = active
    lastKey = drawKey
    const color = active || meter?.target ? '#83fff3' : '#ffcf77'
    status.color.set(color)
    ctx.fillStyle = '#041522'
    ctx.fillRect(0, 0, 768, 512)
    ctx.textAlign = 'center'
    ctx.fillStyle = color
    ctx.font = 'bold 44px sans-serif'
    ctx.fillText(readout || (active ? 'F I E L D   O N' : 'F I E L D   O F F'), 384, 85)
    ctx.strokeStyle = color
    ctx.lineWidth = 8
    if (key === 'E') ctx.strokeRect(278, 131, 212, 197)
    else {
      ctx.beginPath()
      ctx.arc(384, 229, 102, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (key === '□') {
      ctx.lineWidth = 15
      ctx.strokeRect(329, 174, 110, 110)
    } else {
      ctx.font = 'bold 160px sans-serif'
      ctx.fillText(key, 384, 285)
    }
    // Flank the button with the actual station instruments. Keep them
    // legible when the player hides the HUD or records the walkthrough.
    if (drive.kind === 'alignment') {
      for (const x of [144, 624]) {
        ctx.fillStyle = '#25475b'
        ctx.fillRect(x - 8, 128, 16, 200)
        ctx.fillStyle = '#118a93'
        ctx.fillRect(x - 48, 206, 96, 44)
        ctx.fillStyle = '#fff5d6'
        ctx.fillRect(x - 61, 220 - drive.error * 5.5, 122, 16)
      }
    } else if (drive.kind === 'valve') {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = (i + 0.5) / 10 <= drive.pressure ? '#68f5ff' : '#224554'
        ctx.fillRect(86, 298 - i * 19, 95, 13)
        ctx.fillStyle =
          (i + 0.5) / 10 <= drive.temperature
            ? drive.temperature >= 0.75
              ? '#ff7836'
              : '#ffce75'
            : '#452d29'
        ctx.fillRect(587, 298 - i * 19, 95, 13)
      }
      ctx.font = 'bold 31px sans-serif'
      ctx.fillStyle = '#d0f6ff'
      ctx.fillText('FLOW', 134, 353)
      ctx.fillText('HEAT', 634, 353)
    } else if (drive.kind === 'synchronizing') {
      for (let i = 0; i < 4; i++) {
        const x = [82, 166, 552, 636][i]
        ctx.fillStyle = '#204859'
        ctx.fillRect(x, 133, 50, 190)
        ctx.fillStyle = color
        ctx.fillRect(x - 6, 215 + Math.sin(drive.angles[i]) * 80, 62, 26)
      }
    } else
      for (let i = 0; i < strokes; i++) {
        const lit = active || i < taps
        ctx.fillStyle = lit ? '#87fffa' : '#274454'
        ctx.fillRect(i < 3 ? 119 : 578, 144 + 63 * (i % 3), 71, 41)
      }
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 78px sans-serif'
    ctx.fillText(stage, 384, 448)
    map.needsUpdate = true
  }
  const stand = build()
  stand.add(lever)
  const a = -stairs.end * stairs.angle
  stand.position.set(stairs.radius * Math.sin(a), heightAt(stairs.end), stairs.radius * Math.cos(a))
  stand.rotation.y = a + 1.34
  stand.translateZ(-1.56)
  return { stand, update, lever }
}
