import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stairs, heightAt, type State } from '../core/simulation.ts'
import { stationNames } from './deck-challenge.ts'
import { deckEvent } from '../simulation/buoyancy.ts'

const tau = 2 * Math.PI
const ivory = 0xfff5e3,
  gold = 0xe49c42,
  bronze = 0x99502d,
  iron = 0x323340
const amber = 0xffbf68,
  cyan = 0x41dcff
const radial = (r: number, a: number, y: number) => new T.Vector3(r * Math.sin(a), y, r * Math.cos(a))

// A shared model for the other islands. Keep the metalwork and the window
// lights in separate batches so there are no extra lights or shadow casters.
function makeProxy() {
  const far = new T.Group()
  const solid: T.BufferGeometry[] = [],
    lit: T.BufferGeometry[] = []
  function put(g: T.BufferGeometry, tint: number, x = 0, y = 0, z = 0, a = 0) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.rotateY(a).translate(x, y, z)
    const luminous = tint === amber || tint === cyan
    const color = new T.Color(tint).multiplyScalar(tint === amber ? 3.3 : tint === cyan ? 1.85 : 1)
    const rgb = new Float32Array(shape.attributes.position.count * 3)
    for (let n = 0; n < rgb.length; n += 3) color.toArray(rgb, n)
    shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
    ;(luminous ? lit : solid).push(shape)
  }
  const drum = (r: number, b: number, h: number, y: number, c: number, n = 32) =>
    put(new T.CylinderGeometry(r, b, h, n), c, 0, y)
  function tube(points: T.Vector3[], r: number, c: number, sides = 4) {
    put(new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length - 1, r, sides), c)
  }
  drum(6.31, 6.52, 1.8, 0, iron)
  drum(6.34, 6.34, 0.096, 0.793, gold)
  drum(6.4, 6.4, 0.085, 0.15, gold)
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * tau) / 24
    put(new T.PlaneGeometry(0.36, 0.086), amber, 6.36 * Math.sin(a), 0.65, 6.36 * Math.cos(a), a)
  }

  // Narrow illuminated slits follow the taper of the fluted bronze core.
  drum(1.96, 2.75, 20, 10, iron)
  for (let j = 0; j < 10; j++) {
    const y = 1.9 + j * 1.75,
      r = 2.68 - y * 0.04
    put(new T.CylinderGeometry(r + 0.17, r + 0.17, 0.17, 28, 1, true), bronze, 0, y - 0.81)
    for (let i = 0; i < 28; i++) {
      if ((i + j) % 3 === 0) continue
      const a = (tau * i) / 28
      put(
        new T.PlaneGeometry(0.087, 1.12).rotateX(-0.04),
        amber,
        (r + 0.114) * Math.sin(a),
        y,
        (r + 0.114) * Math.cos(a),
        a,
      )
    }
  }
  for (let j = 0; j < 6; j++) {
    const rib = Array.from({ length: 15 }, (_, i) =>
      radial(2.67 - (0.44 * i) / 14, (tau * j) / 6 + (2.3 * i) / 14, 1 + (18 * i) / 14),
    )
    tube(rib, 0.334, ivory, 6)
    tube(
      rib.map((p) => new T.Vector3(p.x * 1.137, p.y, p.z * 1.137)),
      0.066,
      gold,
      3,
    )
  }

  // Treads, gallery and stringers share the real winding, rise and landing.
  // At distance a single side strip replaces the mouldings under each lip.
  const end = stairs.end + 6,
    deck = heightAt(stairs.steps)
  const inner: T.Vector3[] = [],
    outer: T.Vector3[] = []
  for (let i = 0; i <= end; i++) {
    const a = -i * stairs.angle,
      y = heightAt(i)
    const inside = i > stairs.steps ? 2.72 : 3.35,
      mid = (inside + stairs.outer) / 2
    put(
      new T.BoxGeometry(stairs.outer - inside, 0.32, mid * stairs.angle + 0.056),
      ivory,
      mid * Math.sin(a),
      y - 0.16,
      mid * Math.cos(a),
      a,
    )
    if (i % 2 === 0 || i === end) {
      inner.push(radial(3.34, a, y + 0.066))
      outer.push(radial(6.49, a, y))
    }
    if (i % 3 === 0)
      put(
        new T.CylinderGeometry(0.037, 0.041, 0.95, 3, 1, true),
        gold,
        6.48 * Math.sin(a),
        y + 0.45,
        6.48 * Math.cos(a),
      )
  }
  tube(inner, 0.239, ivory)
  tube(
    outer.map((p) => new T.Vector3(p.x, p.y - 0.212, p.z)),
    0.166,
    ivory,
  )
  for (const h of [0.49, 0.93])
    tube(
      outer.map((p) => new T.Vector3(p.x, p.y + h, p.z)),
      h > 0.6 ? 0.061 : 0.032,
      gold,
      3,
    )
  drum(2.83, 2.36, 0.68, deck - 0.346, ivory)
  drum(2.82, 2.82, 0.11, deck - 0.07, gold)
  drum(2.6, 2.1, 0.52, 21, gold)
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    put(new T.BoxGeometry(0.18, 1.44, 0.18), gold, 2.25 * Math.sin(a), 20, 2.25 * Math.cos(a), a)
    put(
      new T.PlaneGeometry(0.24, 1.45),
      amber,
      2.01 * Math.sin(a + 0.26),
      20,
      2.01 * Math.cos(a + 0.26),
      a + 0.26,
    )
  }
  put(new T.BoxGeometry(2.1, 2.1, 0.8), ivory, 1.95, 1.58, 5.38)
  for (const [r, z, c] of [
    [0.91, 6.01, iron],
    [0.8, 6.11, gold],
    [0.62, 6.24, cyan],
    [0.5, 6.29, iron],
    [0.31, 6.34, cyan],
  ])
    put(new T.CircleGeometry(r, 20), c, 1.95, 1.88, z - 0.16)
  for (const sign of [-1, 1]) {
    put(new T.CylinderGeometry(0.09, 0.15, 1.8, 6), iron, sign * 3.18, 1.7, 6.06)
    put(new T.CylinderGeometry(0.22, 0.22, 0.59, 8), amber, sign * 3.18, 2.76, 6.06)
    put(new T.CylinderGeometry(0.06, 0.36, 0.22, 8), gold, sign * 3.18, 3.15, 6.06)
  }

  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.58 })
  const filament = new T.MeshBasicMaterial({ vertexColors: true })
  far.add(new T.Mesh(mergeGeometries(solid), metal), new T.Mesh(mergeGeometries(lit), filament))
  // The active lens is supplied by the beam system, even at distance.
  solid.length = lit.length = 0
  for (let i = 0; i < 3; i++)
    put(
      new T.TorusGeometry(2.45 - i * 0.45, 0.14, 5, 32).rotateX(0.67 + i * 0.51).rotateY(0.48 + i * 0.5),
      gold,
      0,
      23,
    )
  put(new T.SphereGeometry(1, 14, 9), amber, 0, 23)
  const idle = new T.Group()
  idle.name = 'Idle lens'
  idle.add(new T.Mesh(mergeGeometries(solid), metal), new T.Mesh(mergeGeometries(lit), filament))
  far.add(idle)
  return far
}

// Opposed enamel cartouches mounted between turns. The side view stays
// clear of duplicate numbers and sight lines down the stair. Keep faces
// curved against the ribs and within the inner cheek of the staircase.
function makeBadge() {
  const faces = []
  for (let i = 0; i < 4; i += 2) {
    const y = Math.min(14.6, 6.6 + (i * tau) / (4 * stairs.angle * 6))
    const r = 3.04 - 0.024 * (y - 6.6),
      span = 3.98 / r
    faces.push(
      new T.CylinderGeometry(r - 0.036, r + 0.036, 3, 24, 1, true, (-i * tau) / 4 - span / 2, span).translate(
        0,
        y,
        0,
      ),
    )
  }
  const plates = mergeGeometries(faces)
  const uv = plates.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.25 + 0.75 * uv.getY(i))
  return plates
}

// Enamel guides on the inside of every other stanchion. Orient +X in
// the ascending direction. One atlas, a single batch for the local deck.
function waylights() {
  const signs = []
  for (let i = 6; i < stairs.end; i += 6) {
    const a = -i * stairs.angle,
      r = 6.417
    const pitch = i >= stairs.steps ? 0 : Math.atan(1 / (6 * r * stairs.angle))
    const panel = new T.PlaneGeometry(0.79, 0.1975)
    const uv = panel.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setY(j, 0.25 * uv.getY(j))
    signs.push(
      panel
        .rotateZ(pitch)
        .rotateY(a + Math.PI)
        .translate(r * Math.sin(a), heightAt(i) + 0.721, r * Math.cos(a)),
    )
  }
  return mergeGeometries(signs)
}

let proxy: T.Group | undefined, plates: T.BufferGeometry | undefined, signs: T.BufferGeometry | undefined
export function projector(index: number) {
  const far = (proxy ??= makeProxy()).clone()
  const idle = far.getObjectByName('Idle lens')!
  const shell = far.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  shell.material = shell.material.clone()
  shell.material.color.setHex([0xffffff, 0x9de7dc, 0xd3a88a, 0xcb9576][index])
  const badge = new T.Group()
  const number = String(index + 1).padStart(2, '0')
  badge.name = 'Nautilus ' + number
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const face = new T.MeshBasicMaterial({ map, alphaTest: 0.45 })
  badge.add(new T.Mesh((plates ??= makeBadge()), face))
  const arrows = new T.MeshBasicMaterial({ map, alphaTest: 0.45 })
  const guides = new T.Mesh((signs ??= waylights()), arrows)
  guides.name = 'Rail guides'
  badge.add(guides)
  let previous: boolean | undefined
  function update(active: boolean, time: number, s?: State) {
    guides.visible = !!s && s.site === index && s.ashore
    if (s && guides.visible) {
      const { warning, impulse } = deckEvent(s, index)
      const pulse = warning ? 1.45 + 0.57 * Math.sin(s.atSea * 7.4) : 1.15 + impulse * 0.6
      const tint = warning || impulse > 0.1 ? 0xff792e : active ? 0x78faff : 0xffdf9b
      arrows.color.setHex(tint).multiplyScalar(pulse)
    }
    face.color.setScalar(active ? 1.55 + 0.1 * Math.sin(time * 2) : 1.25)
    if (previous === active) return
    previous = active
    idle.visible = !active
    ctx.clearRect(0, 0, 512, 512)
    const brass = ctx.createLinearGradient(0, 0, 92, 384)
    ;['#894418', '#fff6c0', '#bd6422', '#ffcf6c', '#6b3017'].forEach((c, i) => brass.addColorStop(i / 4, c))
    const enamel = ctx.createLinearGradient(0, 0, 0, 384)
    enamel.addColorStop(0, ['#26415e', '#065755', '#763a27', '#52365e'][index])
    enamel.addColorStop(0.52, '#061521')
    enamel.addColorStop(1, '#1c2d3f')
    const accent = active ? '#59ffff' : '#ffd58b'
    function panel(inset: number, fill: string | CanvasGradient) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.roundRect(inset, inset, 512 - inset * 2, 384 - inset * 2, 126 - inset)
      ctx.fill()
    }
    panel(1, '#3b1e15')
    panel(7, brass)
    panel(24, enamel)
    ctx.strokeStyle = accent
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = active ? '#8cffff' : '#fff0c4'
    ctx.textAlign = 'center'
    ctx.font = 'bold 256px sans-serif'
    ctx.fillText(number, 256, 250, 379)
    ctx.fillStyle = accent
    ctx.font = 'bold 43px sans-serif'
    const name = stationNames[index].toUpperCase()
    for (let i = 0; i < name.length; i++) ctx.fillText(name[i], 256 + (i - (name.length - 1) / 2) * 46, 322)
    for (const x of [108, 404]) {
      ctx.beginPath()
      ctx.moveTo(x, 296)
      ctx.lineTo(x + 8, 307)
      ctx.lineTo(x, 318)
      ctx.lineTo(x - 8, 307)
      ctx.closePath()
      if (active) ctx.fill()
      else ctx.stroke()
    }

    // Reverse the inlaid arrows once the field comes on. The lower strip
    // shares its atlas with the cartouche but pulses independently.
    ctx.beginPath()
    ctx.roundRect(18, 394, 476, 108, 54)
    ctx.fillStyle = '#162330'
    ctx.fill()
    ctx.lineWidth = 7
    ctx.strokeStyle = '#c2bcb8'
    ctx.stroke()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 21
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const dir = active ? -1 : 1
    for (const x of [210, 302]) {
      ctx.beginPath()
      ctx.moveTo(x - dir * 20, 420)
      ctx.lineTo(x + dir * 20, 448)
      ctx.lineTo(x - dir * 20, 476)
      ctx.stroke()
    }
    for (const x of [70, 442]) {
      ctx.beginPath()
      ctx.moveTo(x - 16, 448)
      ctx.lineTo(x + 16, 448)
      ctx.stroke()
    }
    map.needsUpdate = true
  }
  update(false, 0)
  return { far, badge, update }
}
