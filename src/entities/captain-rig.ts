import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Finish = [number, number, number, number?] // pigment, roughness, metalness, emission
const ivory: Finish = [0xfff7e4, 0.36, 0.16],
  cloth: Finish = [0xdddcd0, 0.79, 0.025],
  seam: Finish = [0x989d9c, 0.76, 0.08]
const rubber: Finish = [0x111821, 0.68, 0.06],
  rib: Finish = [0x303946, 0.44, 0.21],
  steel: Finish = [0x8998a4, 0.3, 0.72]
const brass: Finish = [0xffb049, 0.24, 0.77],
  yellow: Finish = [0xffa713, 0.32, 0.26],
  orange: Finish = [0xe54b0b, 0.48, 0.12]
const blue: Finish = [0x24609c, 0.38, 0.19],
  navy: Finish = [0x203753, 0.5, 0.25],
  cyan: Finish = [0x5bedff, 0.2, 0.15, 2.3]
const { sin, cos, PI } = Math,
  V = T.Vector3

// A spherical window cut with a rounded rectangular perimeter. Its nested
// gasket, retaining ring and glass all follow the helmet's curvature.
function windowCap(radius: number, width: number, height: number) {
  const pos: number[] = [],
    idx: number[] = []
  for (let j = 0; j <= 12; j++)
    for (let i = 0; i < 64; i++) {
      const a = (i * PI) / 32,
        curve = (v: number) => (Math.sign(v) * Math.pow(Math.abs(v), 0.53) * j) / 12
      const lon = width * curve(cos(a)),
        lat = height * curve(sin(a)) + 0.03
      pos.push(radius * 0.94 * sin(lon) * cos(lat), radius * sin(lat), radius * cos(lon) * cos(lat))
      const k = j * 64 + i,
        l = j * 64 + ((i + 1) % 64)
      if (j) idx.push(k - 64, k, l, k - 64, l, l - 64)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  // Smooth the polar seam at the optical centre.
  for (let i = 0; i < 64; i++) geo.attributes.normal.setXYZ(i, 0, 0.03, 1)
  return geo
}

function goldGlass() {
  const mat = new T.MeshStandardMaterial({ color: 0xf99a32, roughness: 0.105, metalness: 0.94 })
  // Real scene IBL plus the silhouettes of two banks of cabin lamps. The
  // latter also work on the low-end path without a floating-point PMREM.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
     vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
     float sky = smoothstep(-.055,.5,r.y);
     float rim = pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
     float horizon = exp(-abs(r.y-.05)*14.);
     vec3 tint = vec3(.033,.009,.006) + vec3(.67,.29,.04)*(sky*.55+horizon*.63+rim);
     tint += vec3(.21,.058,.003)*(1.-smoothstep(-.95,-.33,r.y));
     float lamp = smoothstep(.984,.999,dot(r,normalize(vec3(-.76,.4,.47))));
     float bar = 1.-smoothstep(.015,.05,abs(r.y-.52+.17*r.x));
     float bank = smoothstep(.08,.14,r.x)*(1.-smoothstep(.76,.78,r.x))*smoothstep(.08,.14,fract(7.*r.x));
     tint += vec3(3.5,2.5,.94)*lamp + vec3(1.15,2.14,2.4)*bar*bank*step(0.,r.z);
     tint += vec3(.1,.46,.65)*pow(max(0.,-r.x),13.)*smoothstep(-.7,.06,r.y);
     outgoingLight = outgoingLight*.69 + tint;
     #include <opaque_fragment>`,
    )
  }
  return mat
}

export function buildCaptainRig() {
  const root = new T.Group(),
    bones: T.Bone[] = [],
    parts: T.BufferGeometry[] = []
  function joint(name: string, parent: T.Bone | null, x: number, y: number, z: number) {
    const b = new T.Bone()
    b.name = name
    b.position.set(x, y, z)
    if (parent) parent.add(b)
    bones.push(b)
    return b
  }
  const pelvis = joint('Pelvis', null, 0, 0.95, 0),
    body = joint('Torso', pelvis, 0, 0.1, 0)
  const head = joint('Helmet', body, 0, 0.695, 0.024)

  // Rigid bone weights preserve hard panel edges. Bake the entire articulated
  // suit, including all the finger segments, into one indexed mesh.
  function add(b: T.Bone, g: T.BufferGeometry, f: Finish, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    b.updateWorldMatrix(true, false)
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z).applyMatrix4(b.matrixWorld)
    g.deleteAttribute('uv')
    const n = g.attributes.position.count,
      id = bones.indexOf(b),
      c = new T.Color(f[0])
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
    const color = new Float32Array(n * 3),
      material = new Float32Array(n * 3)
    const indices = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      c.toArray(color, i * 3)
      material[i * 3] = f[1]
      material[i * 3 + 1] = f[2]
      material[i * 3 + 2] = f[3] ?? 0
      indices[i * 4] = id
      weights[i * 4] = 1
    }
    g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.setAttribute('finish', new T.BufferAttribute(material, 3))
    g.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
    parts.push(g)
  }
  function panel(
    b: T.Bone,
    f: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.006,
    rz = 0,
    rx = 0,
    ry = 0,
  ) {
    add(b, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), f, x, y, z, rx, ry, rz)
  }
  function oval(
    b: T.Bone,
    f: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n = 16,
  ) {
    add(b, new T.SphereGeometry(1, n, Math.max(6, n / 2)).scale(w, h, d), f, x, y, z)
  }
  function drum(
    b: T.Bone,
    f: Finish,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    axis: 'x' | 'y' | 'z' = 'y',
    depth = 1,
    n = 20,
  ) {
    add(
      b,
      new T.CylinderGeometry(r, r, h, n).scale(1, 1, depth),
      f,
      x,
      y,
      z,
      axis === 'z' ? PI / 2 : 0,
      0,
      axis === 'x' ? PI / 2 : 0,
    )
  }
  function shell(b: T.Bone, f: Finish, profile: [number, number][], depth = 1, x = 0, z = 0) {
    const geo = new T.LatheGeometry(
      profile.map(([y, r]) => new T.Vector2(r, y)),
      24,
    )
    geo.scale(1, 1, depth)
    add(b, geo, f, x, 0, z)
  }
  function bellows(b: T.Bone, y: number, r: number, length: number, n: number, depth = 1) {
    const profile: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const h = length / n,
        k = y - length / 2 + i * h
      profile.push([k, r * 0.9], [k + h * 0.26, r], [k + h * 0.62, r], [k + h * 0.9, r * 0.9])
    }
    shell(b, rib, profile, depth)
    drum(b, rubber, 0, y, 0, r * 0.91, length + 0.008, 'y', depth)
  }
  function pipe(b: T.Bone, f: Finish, points: Point[], r: number, grooves = 0) {
    const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
    const tube = new T.TubeGeometry(path, grooves ? grooves * 4 : 24, r, 10, false)
    if (grooves) {
      const { position, normal } = tube.attributes
      for (let i = 0; i < position.count; i++) {
        const a = Math.floor(i / 11) % 4
        if (a !== 0) continue
        const v = new V()
          .fromBufferAttribute(position, i)
          .addScaledVector(new V().fromBufferAttribute(normal, i), -0.22 * r)
        position.setXYZ(i, v.x, v.y, v.z)
      }
      tube.computeVertexNormals()
    }
    add(b, tube, f)
  }

  // Helm, sunshade and pressure seals
  oval(head, ivory, 0, 0, -0.006, 0.181, 0.196, 0.186, 40)
  add(head, windowCap(0.203, 1.32, 0.762), rubber)
  add(head, windowCap(0.206, 1.26, 0.697), brass)
  add(head, windowCap(0.208, 1.22, 0.659), rib)
  head.add(new T.Mesh(windowCap(0.21, 1.185, 0.62), goldGlass()))
  panel(head, ivory, 0, -0.135, 0.124, 0.124, 0.035, 0.039, 0.012, 0, 0.61)
  panel(head, rubber, 0, -0.132, 0.145, 0.067, 0.011, 0.008, 0.003, 0, 0.61)
  panel(head, ivory, 0, 0.157, 0.098, 0.112, 0.044, 0.09, 0.016, 0, -0.47)
  panel(head, navy, 0, 0.165, 0.139, 0.075, 0.022, 0.014, 0.004, 0, -0.47)
  panel(head, cyan, 0, 0.167, 0.146, 0.048, 0.007, 0.006, 0.002, 0, -0.47)
  for (const s of [-1, 1]) {
    drum(head, rubber, s * 0.17, 0.002, -0.009, 0.085, 0.031, 'x')
    drum(head, steel, s * 0.186, 0.002, -0.009, 0.076, 0.016, 'x')
    drum(head, ivory, s * 0.198, 0.002, -0.009, 0.067, 0.018, 'x')
    drum(head, navy, s * 0.209, 0.002, -0.009, 0.046, 0.009, 'x')
    drum(head, brass, s * 0.215, 0.002, -0.009, 0.036, 0.006, 'x')
    drum(head, steel, s * 0.22, 0.002, -0.009, 0.024, 0.008, 'x')
    for (let i = 0; i < 6; i++)
      drum(
        head,
        rib,
        s * 0.209,
        0.002 + 0.055 * sin((i * PI) / 3),
        -0.009 + 0.055 * cos((i * PI) / 3),
        0.005,
        0.005,
        'x',
        1,
        8,
      )
    pipe(
      head,
      steel,
      [
        [s * 0.154, -0.063, 0.065],
        [s * 0.126, -0.118, 0.102],
        [s * 0.062, -0.137, 0.136],
      ],
      0.007,
    )
    panel(head, yellow, s * 0.104, 0.128, -0.093, 0.027, 0.118, 0.036, 0.008, -s * 0.32, -0.75)
  }
  // Pressurised waist, hard upper torso and neck bearing
  oval(pelvis, cloth, 0, 0.002, 0, 0.231, 0.142, 0.156)
  bellows(body, 0.066, 0.2, 0.143, 7, 0.77)
  drum(pelvis, navy, 0, 0.067, 0, 0.235, 0.074, 'y', 0.731)
  drum(pelvis, steel, 0, 0.096, 0, 0.236, 0.009, 'y', 0.735)
  panel(pelvis, steel, 0, 0.067, 0.166, 0.123, 0.066, 0.033, 0.011)
  panel(pelvis, rubber, 0, 0.067, 0.185, 0.087, 0.043, 0.011)
  panel(pelvis, yellow, 0, 0.067, 0.192, 0.042, 0.026, 0.006, 0.002)
  shell(
    body,
    ivory,
    [
      [0.116, 0.177],
      [0.12, 0.203],
      [0.144, 0.227],
      [0.29, 0.246],
      [0.363, 0.26],
      [0.421, 0.227],
      [0.453, 0.173],
      [0.457, 0.135],
    ],
    0.735,
  )
  drum(body, steel, 0, 0.458, 0, 0.19, 0.03, 'y', 0.93)
  drum(body, rubber, 0, 0.48, 0, 0.184, 0.024, 'y', 0.93)
  drum(body, ivory, 0, 0.497, 0, 0.196, 0.021, 'y', 0.93)
  drum(body, brass, 0, 0.514, 0, 0.18, 0.014, 'y', 0.95)
  // Life support unit, raised rails and redundant pressure bottles
  panel(body, navy, 0, 0.231, -0.201, 0.432, 0.568, 0.219, 0.054)
  panel(body, steel, 0, 0.239, -0.283, 0.409, 0.525, 0.103, 0.043)
  panel(body, ivory, 0, 0.298, -0.335, 0.307, 0.352, 0.055, 0.027)
  panel(body, navy, 0, 0.35, -0.362, 0.24, 0.166, 0.024, 0.011)
  for (let i = 0; i < 7; i++) panel(body, steel, 0, 0.292 + i * 0.019, -0.379, 0.207, 0.008, 0.012, 0)
  panel(body, yellow, 0, 0.206, -0.364, 0.239, 0.041, 0.021)
  for (const s of [-1, 1]) {
    panel(body, blue, s * 0.182, 0.242, -0.334, 0.053, 0.471, 0.037, 0.016)
    drum(body, blue, s * 0.227, 0.192, -0.219, 0.057, 0.327)
    for (const y of [0.035, 0.348]) {
      oval(body, steel, s * 0.227, y, -0.219, 0.057, 0.052, 0.057)
      drum(body, rib, s * 0.227, y, -0.219, 0.061, 0.036)
    }
    panel(body, navy, s * 0.159, 0.324, 0.132, 0.057, 0.241, 0.039, 0.012, -s * 0.19, 0, s * 0.46)
    panel(body, steel, s * 0.168, 0.354, 0.152, 0.069, 0.044, 0.031, 0.007, -s * 0.19, 0, s * 0.46)
    panel(body, yellow, s * 0.168, 0.354, 0.165, 0.043, 0.015, 0.019, 0.002, -s * 0.19, 0, s * 0.46)
    panel(pelvis, ivory, s * 0.157, 0.048, 0.125, 0.092, 0.103, 0.059, 0.015, 0, 0, s * 0.64)
    panel(pelvis, rib, s * 0.171, 0.052, 0.154, 0.05, 0.023, 0.009, 0.004, 0, 0, s * 0.64)
  }
  // Instrument bay with inset display, status lights and rotary oxygen valve
  panel(body, rubber, 0, 0.286, 0.181, 0.274, 0.187, 0.07, 0.025)
  panel(body, steel, 0, 0.286, 0.206, 0.266, 0.174, 0.041, 0.018)
  panel(body, ivory, 0, 0.286, 0.219, 0.249, 0.156, 0.029, 0.015)
  panel(body, navy, -0.028, 0.306, 0.237, 0.149, 0.082, 0.015)
  panel(body, rubber, -0.028, 0.306, 0.245, 0.13, 0.068, 0.004, 0)
  for (let i = 0; i < 9; i++)
    panel(body, i > 6 ? yellow : cyan, -0.079 + i * 0.012, 0.305, 0.248, 0.007, 0.039 - i * 0.002, 0.003, 0)
  drum(body, rib, 0.071, 0.306, 0.239, 0.035, 0.021, 'z')
  drum(body, orange, 0.071, 0.306, 0.252, 0.026, 0.018, 'z')
  panel(body, ivory, 0.071, 0.306, 0.262, 0.034, 0.008, 0.004, 0, -0.78)
  for (let i = 0; i < 5; i++)
    panel(body, [rib, blue, blue, rib, orange][i], -0.08 + i * 0.04, 0.236, 0.24, 0.029, 0.02, 0.015, 0.003)
  for (const s of [-1, 1])
    for (const h of [0.222, 0.349]) drum(body, rib, s * 0.11, h, 0.235, 0.005, 0.004, 'z', 1, 8)
  // Corrugated supply line hugs the left flank and returns to the pack
  pipe(
    body,
    blue,
    [
      [0.154, 0.175, 0.201],
      [0.182, 0.094, 0.216],
      [0.24, -0.008, 0.172],
      [0.281, -0.04, 0.024],
      [0.285, 0.002, -0.127],
      [0.245, 0.099, -0.208],
    ],
    0.03,
    41,
  )
  for (const s of [-1, 1]) {
    drum(body, navy, s * 0.154, 0.175, 0.132, 0.05, 0.076, 'z')
    drum(body, steel, s * 0.154, 0.175, 0.176, 0.045, 0.024, 'z')
    drum(body, s > 0 ? blue : brass, s * 0.154, 0.175, 0.195, 0.034, 0.021, 'z')
  }

  const limbs = [-1, 1].map((s) => {
    const side = s < 0 ? 'R' : 'L'
    const hip = joint(side + ' thigh', pelvis, 0.122 * s, 0, 0)
    const shin = joint(side + ' shin', hip, 0, -0.407, 0)
    const boot = joint(side + ' boot', shin, 0, -0.409, 0)
    // Rolled fabric under a utility pocket, articulated knee and shin armour
    shell(
      hip,
      cloth,
      [
        [-0.395, 0.081],
        [-0.366, 0.096],
        [-0.344, 0.101],
        [-0.338, 0.094],
        [-0.313, 0.105],
        [-0.304, 0.097],
        [-0.24, 0.112],
        [-0.157, 0.115],
        [-0.092, 0.114],
        [-0.074, 0.118],
        [-0.065, 0.107],
        [-0.05, 0.114],
        [0.018, 0.095],
      ],
      1.057,
    )
    drum(hip, rib, 0, -0.18, 0, 0.117, 0.043, 'y', 1.065)
    drum(hip, seam, 0, -0.28, 0, 0.109, 0.016, 'y', 1.065)
    panel(hip, seam, s * 0.076, -0.193, 0.081, 0.104, 0.158, 0.061, 0.016, 0, 0, s * 0.77)
    panel(hip, ivory, s * 0.084, -0.192, 0.087, 0.097, 0.148, 0.064, 0.017, 0, 0, s * 0.77)
    panel(hip, navy, s * 0.105, -0.164, 0.11, 0.088, 0.025, 0.009, 0.004, 0, 0, s * 0.77)
    panel(hip, brass, s * 0.11, -0.164, 0.115, 0.027, 0.017, 0.009, 0.001, 0, 0, s * 0.77)
    bellows(hip, -0.385, 0.099, 0.112, 6)
    oval(shin, rubber, 0, -0.003, 0, 0.094, 0.107, 0.098)
    panel(shin, steel, 0, -0.019, 0.074, 0.158, 0.166, 0.085, 0.034)
    panel(shin, ivory, 0, -0.017, 0.087, 0.15, 0.146, 0.083, 0.035)
    panel(shin, yellow, 0, 0.012, 0.125, 0.105, 0.019, 0.011, 0.003)
    drum(shin, steel, s * 0.092, 0, 0, 0.05, 0.017, 'x')
    drum(shin, rib, s * 0.104, 0, 0, 0.027, 0.011, 'x')
    shell(
      shin,
      cloth,
      [
        [-0.323, 0.079],
        [-0.302, 0.09],
        [-0.287, 0.085],
        [-0.252, 0.09],
        [-0.244, 0.085],
        [-0.185, 0.092],
        [-0.129, 0.097],
        [-0.084, 0.092],
        [-0.068, 0.098],
        [-0.044, 0.089],
        [0, 0.08],
      ],
      1.098,
    )
    panel(shin, ivory, 0, -0.176, 0.076, 0.113, 0.18, 0.054, 0.019, 0, 0.056)
    panel(shin, seam, 0, -0.176, 0.104, 0.011, 0.127, 0.003, 0, 0, 0.056)
    drum(shin, navy, 0, -0.273, 0, 0.094, 0.032, 'y', 1.06)
    drum(shin, orange, 0, -0.3, 0, 0.093, 0.022, 'y', 1.06)
    bellows(shin, -0.357, 0.093, 0.085, 5)
    oval(boot, rib, 0, 0, 0, 0.091, 0.089, 0.103)
    panel(boot, ivory, 0, -0.041, 0.024, 0.193, 0.132, 0.235, 0.044)
    panel(boot, ivory, 0, -0.066, 0.118, 0.197, 0.091, 0.206, 0.035)
    panel(boot, rubber, 0, -0.104, 0.059, 0.207, 0.053, 0.338, 0.018)
    panel(boot, steel, 0, -0.089, 0.182, 0.207, 0.052, 0.091, 0.016)
    for (let i = 0; i < 8; i++) panel(boot, rib, 0, -0.132, -0.081 + i * 0.04, 0.188, 0.016, 0.023, 0)
    for (let i = 0; i < 3; i++)
      panel(boot, navy, 0, -0.005 - i * 0.016, 0.123 + i * 0.02, 0.158, 0.018, 0.032, 0.005, 0, 0.51)

    const upper = joint(side + ' shoulder', body, 0.285 * s, 0.38, 0)
    const fore = joint(side + ' elbow', upper, 0, -0.318, 0)
    const hand = joint(side + ' wrist', fore, 0, -0.272, 0)
    oval(upper, rubber, 0, -0.006, 0, 0.118, 0.117, 0.126)
    shell(
      upper,
      cloth,
      [
        [-0.302, 0.074],
        [-0.278, 0.083],
        [-0.263, 0.077],
        [-0.241, 0.088],
        [-0.232, 0.08],
        [-0.192, 0.094],
        [-0.167, 0.089],
        [-0.148, 0.096],
        [-0.104, 0.103],
        [-0.047, 0.101],
        [0, 0.084],
      ],
      1.06,
    )
    // Two-piece ochre shoulder shell with a dark underside and rolled lip
    shell(
      upper,
      orange,
      [
        [-0.103, 0.108],
        [-0.097, 0.123],
        [-0.08, 0.128],
        [-0.066, 0.127],
      ],
      1,
      0.011 * s,
    )
    shell(
      upper,
      yellow,
      [
        [-0.078, 0.128],
        [-0.035, 0.131],
        [0.015, 0.128],
        [0.065, 0.11],
        [0.091, 0.084],
        [0.112, 0.048],
        [0.118, 0],
      ],
      1,
      0.011 * s,
    )
    drum(upper, rubber, 0, -0.115, 0, 0.112, 0.026)
    drum(upper, steel, 0, -0.133, 0, 0.108, 0.014)
    drum(upper, navy, 0, -0.17, 0, 0.099, 0.044)
    drum(upper, ivory, 0, -0.167, 0, 0.102, 0.011)
    drum(upper, rib, s * 0.134, -0.012, 0, 0.056, 0.018, 'x')
    drum(upper, steel, s * 0.145, -0.012, 0, 0.043, 0.009, 'x')
    drum(upper, blue, s * 0.152, -0.012, 0, 0.034, 0.009, 'x')
    panel(upper, ivory, s * 0.158, -0.012, 0, 0.006, 0.041, 0.012, 0, 0, -0.57)
    for (const a of [-1, 1]) drum(upper, rib, s * 0.052, -0.055, a * 0.123, 0.008, 0.008, 'z', 1, 8)
    bellows(upper, -0.284, 0.084, 0.108, 6)
    oval(fore, rubber, 0, -0.01, 0, 0.085, 0.087, 0.084)
    drum(fore, steel, s * 0.077, 0, 0, 0.041, 0.019, 'x')
    drum(fore, rib, s * 0.089, 0, 0, 0.026, 0.012, 'x')
    shell(fore, ivory, [
      [-0.218, 0.064],
      [-0.195, 0.079],
      [-0.082, 0.093],
      [-0.069, 0.095],
      [-0.05, 0.086],
      [-0.048, 0.073],
    ])
    panel(fore, s < 0 ? navy : steel, 0, -0.128, 0.08, 0.089, 0.116, 0.037, 0.014, 0, -0.1)
    panel(fore, s < 0 ? cyan : rib, 0, -0.116, 0.1, 0.058, 0.015, 0.003, 0, 0, -0.1)
    drum(fore, steel, 0, -0.208, 0, 0.08, 0.02)
    drum(fore, orange, 0, -0.226, 0, 0.077, 0.019)
    bellows(fore, -0.254, 0.069, 0.043, 3)

    // The palm faces local -Z, so a raised hand faces the observer.
    panel(hand, rubber, 0, -0.054, 0, 0.146, 0.117, 0.078, 0.025)
    panel(hand, ivory, 0, -0.053, 0.015, 0.147, 0.109, 0.066, 0.021)
    panel(hand, rib, 0, -0.05, -0.035, 0.117, 0.081, 0.022, 0.011)
    panel(hand, yellow, 0, -0.047, 0.048, 0.08, 0.022, 0.005, 0.002)
    const fingers = [0.108, 0.123, 0.112, 0.089, 0.09].map((len, i) => {
      const thumb = i === 4
      const base = joint(
        side + ' digit ' + i,
        hand,
        thumb ? -s * 0.058 : s * (i - 1.5) * 0.036,
        thumb ? -0.038 : -0.098,
        thumb ? -0.013 : 0,
      )
      const end = joint(side + ' tip ' + i, base, 0, -len * 0.53, 0)
      const r = thumb ? 0.02 : 0.016
      for (const [index, b] of [base, end].entries()) {
        const length = len * (index ? 0.47 : 0.53)
        oval(b, rubber, 0, 0, 0, r, r, r, 10)
        panel(b, ivory, 0, -length * 0.53, 0, r * 1.94, length - 0.004, r * 2, 0.011)
        if (index) oval(b, rib, 0, -length, 0, r * 0.94, r * 0.77, r * 0.94, 10)
      }
      return { base, end }
    })
    return { s, hip, shin, boot, upper, fore, hand, fingers }
  })

  const suit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  suit.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 finish; varying vec3 vFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish=finish;')
    shader.fragmentShader =
      'varying vec3 vFinish;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor*=vFinish.x;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor*=vFinish.y; totalEmissiveRadiance+=vFinish.z*diffuseColor.rgb;',
        )
  }
  const mesh = new T.SkinnedMesh(mergeGeometries(parts), suit)
  mesh.name = 'Flight lead'
  mesh.add(pelvis)
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled = false
  root.add(mesh)
  parts.length = 0
  return { root, limbs, pelvis, body, head }
}
