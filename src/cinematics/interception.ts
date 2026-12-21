import * as T from 'three'
import { breachShark } from '../entities/breach.ts'
import { flightLead } from '../entities/flight-lead.ts'
import { boardingSled } from '../entities/models.ts'
import { launch, launchPose, ramp } from './launch.ts'
import { u } from '../rendering/surfaces.ts'
import { tuning } from '../core/config.ts'
import { hatchSwitch } from './hatch-switch.ts'
import { briefingMap } from './briefing-map.ts'

const { lerp } = T.MathUtils
const V = T.Vector3
const impact = new V(-1.95, 2.17, 73.52)
const port = -2.12
const edge = launchPose(launch.fall)
const exitRotation = new T.Euler(edge.pitch, 0, edge.roll, 'YXZ')
const exitPoint = new V(port, 0.44 + 1.1, -5.17).applyEuler(exitRotation).add(new V(0, edge.altitude, edge.z))
const chest = 1.1
// The breach is ballistic on either side of an extended instant of contact.
// The jaw frame is the moving attachment, independent of the camera.
export function crossing(t: number) {
  const dt = t - launch.bite
  const s = dt < 0 ? dt * (0.5 + 0.47 * ramp(-dt, 0, 0.82)) : dt * (0.52 + 0.48 * ramp(dt, 0.32, 1.11))
  const pitch = 0.34 - 0.77 * s - 0.19 * Math.tanh(4 * s)
  return { x: 2.2 - 5.46 * s, y: 3.34 + 2.59 * s - 4.43 * s * s, z: 75.93 - 1.51 * s, pitch }
}

// Hot fragments are advected in the direction of the fish, with a second
// heavier curtain when it dives. The same event drives a surface wake.
function curtains(group: T.Group) {
  const samples = new Float32Array(3 * 1280)
  for (let i = 0; i < samples.length; i++) samples[i] = ((i * 7337) % 104729) / 104729
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(samples, 3))
  const age = { value: 0 }
  const shower = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { age },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
     uniform float age;
     varying float heat;
     float rnd(float i){return fract(sin(i*293.14)*525.217);}
     void main(){
       float k=position.x, a=rnd(k)*6.283,b=rnd(k+.13),c=rnd(k+.45);
       float hit=step(.41,k);
       float t=age-mix(20.41,22.08,hit)-.38*c;
       vec3 p=mix(vec3(5.78,0.,74.57),vec3(-4.6,0.,72.12),hit);
       p.xz+=vec2(cos(a),sin(a))*(.55+c+max(t,0.)*(2.1+2.*b));
       p.x-=max(t,0.)*(1.4+2.*c);
       p.y=t*(5.1+b*6.7+hit*2.9-10.5*t);
       vec4 v=viewMatrix*vec4(p,1.);
       gl_Position=projectionMatrix*v;
       gl_PointSize=clamp((16.+27.*rnd(a))/max(1.,-v.z),1.,14.);
       heat=smoothstep(0.,.4,p.y)*smoothstep(1.,3.,-v.z)*(.32+.62*c);
     }`,
      fragmentShader: `
       varying float heat;
       void main(){
          vec2 q=gl_PointCoord-.5;
          float r=length(vec2(q.x*2.-q.y*.6,q.y));
          gl_FragColor=vec4(mix(vec3(6.,2.7,.45),vec3(2.,.19,.013),smoothstep(0.,.43,r)),
            heat*(1.-smoothstep(.05,.50,r)));
       }`,
    }),
  )
  shower.frustumCulled = false
  group.add(shower)
  return (t: number) => {
    age.value = t
    shower.visible = t > 20 && t < 23.9
    const landing = t >= 21.95
    const h = landing ? t - launch.dive : t - 20.44
    u.strike.value.set(
      landing ? -4.6 : 5.78,
      landing ? 72.12 : 74.57,
      h,
      ramp(h, -0.2, 0.07) * (1 - ramp(h, 0.28, 1.54)),
    )
  }
}
export function interception(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'Flight deck • launch only'
  scene.add(group)
  const lead = flightLead(),
    hunter = breachShark(),
    sled = boardingSled()
  const control = hatchSwitch(sled)
  const hero = lead.root,
    fish = hunter.root
  // The first contact is near the tip of the open jaws, then the suit
  // follows the bite point toward the hinge until occluded.
  hunter.bite.position.x = 3.46
  const shade = new T.Mesh(
    new T.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x030917,
      transparent: true,
      opacity: 0.63,
      depthWrite: false,
    }),
  )
  shade.scale.set(0.34, 1, 0.23)
  group.add(hero, fish, sled, shade)
  const spray = curtains(group),
    brief = briefingMap(group)
  const socket = new V(),
    pivot = new V(),
    desired = new V(),
    target = new V()
  const zero = crossing(launch.bite)
  const orient = (pitch: number) =>
    new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI + 0.052, pitch, 'YZX'))
  const rest = impact.clone().sub(hunter.bite.position.clone().applyQuaternion(orient(zero.pitch)))
  function update(t: number, cam: T.PerspectiveCamera, hull: T.Group) {
    group.visible = t < launch.end
    if (!group.visible) {
      u.strike.value.w = 0
      u.podWave.value.y = 0
      return
    }
    const p = launchPose(t)
    u.podWave.value.set(84.96 + (t - launch.wave) * 11.9, ramp(t, 19.55, 20.08) * (1 - ramp(t, 20.34, 20.82)))
    const pull = ramp(t, launch.fall, 21.46)
    sled.rotation.set(p.pitch, 0, p.roll, 'YXZ')
    sled.position
      .set(port - 0.63 * pull, 0.44, 12.6 * pull)
      .applyQuaternion(sled.quaternion)
      .add(hull.position)
    sled.visible = t < 21.5
    control.update(t)
    shade.visible = t < launch.fall
    hero.visible = t < launch.swallow
    fish.visible = t >= 20.24 && t < 23.26
    brief(t, hull.position)
    spray(t)
    if (fish.visible) {
      const path = crossing(t)
      fish.position.copy(rest).add(pivot.set(path.x - zero.x, path.y - zero.y, path.z - zero.z))
      fish.quaternion.copy(orient(path.pitch))
      hunter.pose(t, p.gape)
      socket.copy(hunter.bite.position).applyQuaternion(fish.quaternion).add(fish.position)
    }
    if (hero.visible) {
      // Step in from the port passage and turn toward the door control.
      // The deck tips underneath the boots before the acceleration sends
      // the captain skidding over the end. No camera-relative attachment.
      const yaw =
        Math.PI - (Math.PI - 0.73) * ramp(t, 0.46, 1.76) + 1.08 * p.turn + 0.85 * ramp(t, 19.04, 20.57)
      const lean = ramp(t, 20.4, launch.bite)
      hero.rotation.set(
        0.76 * lean - 0.61 * p.caught,
        yaw - 1.74 * p.air - 0.63 * p.caught,
        0.24 * lean - 0.96 * p.caught,
        'YXZ',
      )
      const slide = p.slide * p.slide * (2.15 - 1.15 * p.slide)
      const z = 0.014 - 1.724 * p.walk - 3.46 * slide
      if (t < launch.fall) {
        hero.quaternion.premultiply(sled.quaternion)
        hero.position.set(0, 0, z).applyQuaternion(sled.quaternion).add(sled.position)
        shade.position.set(0, 0.018, z).applyQuaternion(sled.quaternion).add(sled.position)
        shade.quaternion.copy(sled.quaternion)
      } else {
        // Start at the last tilted chest position; accelerate down into the
        // crossing jaw frame and move deeper as the lower jaw closes.
        const atEdge = ramp(launch.fall, 20.4, launch.bite)
        const rootAtEdge = new T.Quaternion().setFromEuler(
          new T.Euler(0.76 * atEdge, 2.66, 0.24 * atEdge, 'YXZ'),
        )
        const tilt = new T.Quaternion().setFromEuler(exitRotation)
        hero.quaternion.premultiply(tilt.clone().slerp(new T.Quaternion(), p.air))
        desired
          .set(0, chest, 0)
          .applyQuaternion(rootAtEdge)
          .add(pivot.set(0, -chest, 0))
          .applyQuaternion(tilt)
          .add(exitPoint)
        desired.lerp(impact, p.air)
        desired.y += 0.22 * p.air * (1 - p.air)
        desired.z -= 1.42 * p.air * (1 - p.air)
        if (t >= launch.bite) {
          desired.copy(socket).add(pivot.set(-1.4 * p.caught, 0, 0).applyQuaternion(fish.quaternion))
        }
        hero.position.copy(desired).sub(pivot.set(0, chest, 0).applyQuaternion(hero.quaternion))
      }
      if (t >= 17.89 && t < 19.53) hero.worldToLocal(control.contact.getWorldPosition(target))
      lead.pose(t, p, target)
    }
    const widen = ramp(t, 18.6, 20.48),
      lookBack = ramp(t, 22.17, 24)
    const cross = ramp(t, 21.35, 22.32)
    const pulse = (at: number, k: number) => (t < at ? 0 : Math.sin((t - at) * k) * Math.exp(-(t - at) * 5))
    const shake =
      tuning.motion *
      (0.012 * pulse(launch.unlock, 31) +
        0.039 * pulse(launch.wave, 29) +
        0.031 * pulse(21.49, 35) +
        0.018 * pulse(launch.dive, 25))
    // Lean over the port rail to keep the captain clear of the bow lamps.
    const lean = 0.64 * ramp(t, 20.22, 21.23) * (1 - ramp(t, 21.82, 22.89))
    const yaw =
      0.185 -
      0.095 * lean +
      0.381 * ramp(t, 0, 1.71) -
      0.27 * widen -
      0.125 * ramp(t, 20.57, 21.24) +
      0.43 * cross
    const pitch =
      -0.118 + 0.026 * ramp(t, 1, 4) - 0.057 * widen - 0.031 * ramp(t, 20.67, 21.41) - 0.097 * cross
    cam.position.x -= lean + 0.08 * (1 - widen)
    cam.position.y +=
      0.42 * lean +
      0.025 * Math.sin(t * 2.1) * (1 - widen) -
      0.105 * ramp(t, 21.35, 21.61) * (1 - ramp(t, 21.63, 22.41))
    cam.rotation.set(
      lerp(pitch + shake + p.pitch * 0.41 * tuning.motion, cam.rotation.x, lookBack),
      lerp(yaw + 0.004 * Math.sin(1.22 * t), cam.rotation.y, lookBack),
      lerp(-0.042 * cross + shake * 0.69 + p.roll * 0.59 * tuning.motion, cam.rotation.z, lookBack),
      'YXZ',
    )
  }
  return { update, hero, fish, sled, bite: hunter.bite, contact: control.contact, knuckle: lead.knuckle }
}
