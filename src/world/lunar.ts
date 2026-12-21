import * as T from 'three'
import { u } from '../rendering/surfaces.ts'

export const month = 36
const tau = 2 * Math.PI
export const earthCenter = new T.Vector3().setFromSphericalCoords(890, Math.PI * 0.5 - 0.345, Math.PI + 0.55)
// Give the orbital plane enough inclination to see both conjunctions.
const front = earthCenter.clone().normalize().negate()
const east = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), front).normalize()
const north = new T.Vector3().crossVectors(front, east)
const minor = north
  .clone()
  .multiplyScalar(0.39)
  .addScaledVector(front, Math.sqrt(1 - 0.39 ** 2))
const pole = new T.Vector3().crossVectors(east, minor).normalize()
export function orbit(moon: T.Object3D, t: number) {
  const angle = (t * tau) / month + Math.PI - 0.61
  moon.position
    .copy(earthCenter)
    .addScaledVector(east, 135 * Math.cos(angle))
    .addScaledVector(minor, 135 * Math.sin(angle))
  moon.up.copy(pole)
  moon.lookAt(earthCenter)
}

// Original schematic coastlines. Longitude and latitude are in degrees.
// This is a mask, sampled as linear data, with coastline detail in the shader.
function map(lunar: boolean) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = lunar ? '#999' : 'black'
  ctx.fillRect(0, 0, 1024, 512)
  if (lunar) {
    let state = 78
    const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
    // Basalt plains, sunken centres and thin broken ejecta rims.
    for (let i = 0; i < 490; i++) {
      const x = rand() * 1024,
        y = rand() * 512
      const r = i < 19 ? 26 + 36 * rand() : 2 + rand() ** 4 * 22
      const f = Math.min(2.8, 1 / Math.sin((y * Math.PI) / 512))
      for (const dx of [-1024, 0, 1024]) {
        if (x + dx + r * f < 0 || x + dx - r * f > 1024) continue
        ctx.save()
        ctx.translate(x + dx, y)
        ctx.scale(f, 1)
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
        if (i < 19) {
          g.addColorStop(0, '#242424aa')
          g.addColorStop(0.6, '#34343488')
        } else {
          g.addColorStop(0, '#5f5f5f99')
          g.addColorStop(0.61, '#272727b0')
          g.addColorStop(0.78, '#fbfbfbb0')
        }
        g.addColorStop(1, '#aaa0')
        ctx.fillStyle = g
        ctx.fillRect(-r, -r, r * 2, r * 2)
        ctx.restore()
      }
    }
  } else {
    ctx.setTransform(1024 / 360, 0, 0, -512 / 180, 512, 256)
    ctx.fillStyle = 'white'
    const shores = [
      [
        -169, 66, -156, 71, -129, 69, -120, 72, -109, 68, -95, 73, -84, 69, -94, 60, -79, 52, -77, 63, -62,
        58, -55, 48, -67, 46, -71, 41, -76, 38, -81, 25, -84, 30, -94, 29, -97, 21, -91, 18, -87, 21, -83, 11,
        -77, 8, -84, 9, -91, 15, -103, 20, -110, 27, -115, 33, -124, 41, -123, 48, -133, 55, -142, 60, -151,
        59, -164, 55, -158, 62,
      ],
      [
        -80, 8, -73, 12, -63, 10, -51, 4, -49, 0, -35, -6, -39, -17, -40, -22, -48, -25, -54, -34, -61, -39,
        -66, -49, -64, -55, -73, -52, -76, -39, -71, -30, -70, -18, -77, -12, -81, -4,
      ],
      [-73, 77, -59, 84, -20, 82, -17, 72, -42, 59, -54, 64, -55, 73],
      [
        -17, 15, -16, 29, -6, 36, 11, 37, 21, 32, 33, 31, 40, 14, 51, 11, 47, 5, 42, -2, 40, -14, 34, -24, 26,
        -34, 18, -35, 12, -19, 13, -9, 9, 1, 2, 5, -9, 5,
      ],
      [
        -9, 36, -9, 44, 0, 44, -4, 49, 8, 54, 20, 55, 30, 60, 23, 66, 13, 54, 5, 60, 21, 71, 39, 69, 43, 65,
        59, 70, 78, 73, 104, 78, 115, 71, 137, 72, 163, 69, 180, 68, 178, 62, 158, 60, 157, 51, 147, 60, 140,
        55, 132, 42, 121, 36, 122, 29, 111, 21, 107, 9, 102, 16, 104, 1, 98, 8, 92, 22, 85, 19, 78, 8, 72, 20,
        65, 25, 57, 26, 50, 30, 56, 22, 44, 12, 34, 30, 31, 37, 40, 41, 32, 42, 25, 40, 23, 36, 16, 44, 17,
        38, 8, 44, 5, 43, 1, 40,
      ],
      [112, -22, 116, -19, 130, -12, 139, -17, 144, -11, 154, -26, 151, -35, 143, -39, 132, -32, 115, -35],
      [47, -14, 51, -12, 47, -25, 43, -24],
      [-6, 58, 1, 51, -6, 50],
      [-9, 55, -7, 51, -11, 52],
      [130, 32, 146, 45, 141, 36],
      [97, 5, 113, -7, 102, -4],
      [111, 5, 120, 7, 117, -4, 110, -3],
      [134, -2, 152, -8, 140, -10],
      [166, -46, 178, -36, 174, -43],
      [-180, -72, -53, -66, 28, -72, 96, -66, 180, -71, 180, -90, -180, -90],
    ]
    for (const points of shores) {
      ctx.beginPath()
      for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
      ctx.closePath()
      ctx.fill()
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.wrapS = T.RepeatWrapping
  return tex
}

export function earthSystem(scene: T.Scene, sphere: T.SphereGeometry) {
  const sunlight = new T.Vector3(0.96, -0.33, -0.13).normalize()
  function body(lunar: boolean) {
    const material = new T.ShaderMaterial({
      uniforms: { chart: { value: map(lunar) }, tex: u.tex, sun: { value: sunlight }, time: u.time },
      defines: lunar ? { LUNAR: 1 } : {},
      vertexShader: `varying vec3 normalWorld,p,local;
       void main(){
         local=position;
         normalWorld=mat3(modelMatrix)*normal;
         vec4 w=modelMatrix*vec4(position,1.);
         p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
       }`,
      fragmentShader: `
       uniform sampler2D chart,tex;uniform vec3 sun;uniform float time;
       varying vec3 normalWorld,p,local;
       float noise2(vec2 v){return texture2D(tex,v/256.).r;}
       // Two bilinear slices in the shared noise atlas form a 3D lattice.
       // Sampling on the unit sphere keeps the cloud bands round at the poles.
       float n3(vec3 q){
         vec2 shift=vec2(27.,83.);
         vec2 p=q.xy+floor(q.z)*shift;
         return mix(noise2(p),noise2(p+shift),smoothstep(0.,1.,fract(q.z)));
       }
       float f(vec3 q){
         return .49*n3(q)+.27*n3(q.zxy*2.11)+.15*n3(q.yzx*4.27)+.09*n3(q*8.35);
       }
       void main(){
         vec3 N=normalize(normalWorld),eye=normalize(cameraPosition-p),q=normalize(local);
         float rim=1.-max(0.,dot(eye,N));
         vec3 a=q*8.7;
         float mass=f(a*1.45),detail=f(a*6.1);
         vec2 coord=vec2(.5+atan(q.x,q.z)/6.283185,.5+asin(clamp(q.y,-1.,1.))/3.141593);
         // Use local derivatives to prevent blurred seams at the dateline.
         vec2 dx=dFdx(coord),dy=dFdy(coord);
         dx.x-=round(dx.x);dy.x-=round(dy.x);
         coord+=vec2(mass-.5,detail-.5)*vec2(.021,.032);
         float mask=textureGrad(chart,coord,dx,dy).r;
         float mu=dot(sun,N),day=smoothstep(-.095,.15,mu);
         vec3 c;
         #ifdef LUNAR
           float rock=.091+.69*mask*mask+.22*mass+.17*detail;
           c=vec3(.89,.84,.77)*rock*(.044+day*(.14+.97*sqrt(max(0.,mu))));
           c+=vec3(.012,.023,.052)*(1.-day)*max(0.,q.z);
         #else
           float land=smoothstep(.24,.72,mask+.31*(detail-.5));
           float dry=f(a*.56)+.3*cos(14.*(abs(q.y)-.41));
           vec3 rock=mix(vec3(.029,.108,.055),vec3(.52,.34,.135),smoothstep(.52,.87,dry));
           vec3 water=mix(vec3(.004,.019,.107),vec3(.015,.21,.38),.57*mass+mask);
           float glint=pow(max(0.,dot(N,normalize(sun+eye))),71.);
           c=mix(water+glint*vec3(.47,.65,.82),rock*(.53+detail),land);
           vec3 wind=a*vec3(.88,1.78,.94)+vec3(.054*time,0.,.023*time);
           vec3 curl=vec3(f(wind*.48),mass,f(a.zyx*.47))-.5;
           float storm=f(wind+curl*3.2);
           float shadow=f(wind+curl*3.2+vec3(.21,-.06,.04));
           float ice=smoothstep(.88,.97,abs(q.y)+.12*(mass-.5));
           float cloud=max(ice,smoothstep(.506,.74,storm+.13*(detail-.5)));
           c*=1.-.33*smoothstep(.52,.71,shadow);
           c=mix(c,vec3(.91,.97,1.),cloud)*(.023+day*(.14+1.15*sqrt(max(0.,mu))));
           c+=vec3(.003,.019,.085)*day;
           c+=vec3(.96,.42,.11)*land*(1.-day)*smoothstep(.75,.88,n3(a*8.))*(1.-cloud)*.75;
           c+=vec3(.045,.32,.92)*pow(rim,2.)*(.18+1.23*day)+vec3(.22,.62,1.)*pow(rim,7.);
         #endif
         gl_FragColor=vec4(c,1.);
       }`,
    })
    const mesh = new T.Mesh(sphere, material)
    mesh.name = lunar ? 'Moon' : 'Earth'
    mesh.layers.enable(1)
    mesh.scale.setScalar(lunar ? 18 : 64)
    scene.add(mesh)
    return mesh
  }
  const earth = body(false),
    moon = body(true)
  earth.position.copy(earthCenter)
  earth.lookAt(0, 0, 76)
  earth.rotateZ(-0.37)
  const tilt = earth.quaternion.clone(),
    axis = new T.Vector3(0, 1, 0)
  return (t: number) => {
    earth.quaternion.copy(tilt)
    earth.rotateOnAxis(axis, -0.23 + 0.014 * t)
    orbit(moon, t)
  }
}
