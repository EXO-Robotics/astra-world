import * as T from 'three'
import { shoals } from '../gameplay/route.ts'
import { fountains } from './fountains.ts'
import { u } from '../rendering/surfaces.ts'
import type { State } from '../core/simulation.ts'

// One batch of irregular, leaning basalt columns. Their bases share the
// collision footprint. Chips and bevels break the silhouette in grazing light.
export function passage(scene: T.Scene, world = new T.Vector3(122, 302, -245)) {
  const flare = { value: 0 }
  const stone: number[] = []
  const triangle = (a: number[], b: number[], c: number[]) => stone.push(...a, ...b, ...c)
  let seed = 271
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (const site of shoals) {
    const lean = rand() * 6.28
    for (let j = 0; j < 33; j++) {
      const angle = j * 2.4,
        dist = 0.84 * Math.sqrt(j / 33)
      const x = site.x + site.r * dist * Math.sin(angle),
        z = site.z + site.r * dist * Math.cos(angle)
      const h = site.h * (1 - dist) * (0.58 + 0.59 * rand()),
        r = site.r * (0.16 + 0.21 * rand() - 0.07 * dist)
      const offset = rand(),
        slope = rand() - 0.5
      const corners = Array.from({ length: 6 }, (_, k) => {
        const a = angle + (k * Math.PI) / 3 + 0.21 * rand()
        const d = r * (0.81 + rand() * 0.27)
        return [d * Math.sin(a), d * Math.cos(a)]
      })
      let last: number[][] = []
      for (const [y, s] of [
        [-3, 1.28],
        [h * 0.36, 1.03],
        [h * 0.94, 0.9],
        [h, 0.7],
      ]) {
        const ring = corners.map(([dx, dz]) => [
          x + dx * s + 0.22 * y * Math.sin(lean + offset),
          y + (y > 0 ? slope * dx + 0.12 * dz : 0),
          z + dz * s + 0.22 * y * Math.cos(lean + offset),
        ])
        if (last.length)
          for (let k = 0; k < 6; k++) {
            const n = (k + 1) % 6
            triangle(last[k], last[n], ring[k])
            triangle(ring[k], last[n], ring[n])
          }
        last = ring
      }
      for (let k = 1; k < 5; k++) triangle(last[0], last[k], last[k + 1])
    }
  }
  const rocks = new T.BufferGeometry()
  rocks.setAttribute('position', new T.Float32BufferAttribute(stone, 3))
  rocks.computeVertexNormals()
  const bank = new T.Mesh(
    rocks,
    new T.ShaderMaterial({
      uniforms: { tex: u.tex, time: u.time, glow: u.glow, flare },
      vertexShader: `varying vec3 p,n;
   void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform sampler2D tex;uniform float time,glow,flare;varying vec3 p,n;
   float noise(vec2 v){return texture2D(tex,v/256.).r;}
   void main(){
     vec2 uv=vec2(dot(p.xz,vec2(.86,.7)),p.y+.17*p.x-.28*p.z);
     float grain=noise(uv*32.);
     float crust=.52*noise(uv*2.4)+.26*noise(uv*6.)+.22*grain;
     float field=noise(p.xz*.91+uv*.53+.25*crust);
     float crack=exp(-abs(field-.48)*65.)*smoothstep(.26,.59,crust);
     float heat=exp(-max(0.,p.y)*.55);
     float edge=pow(1.-clamp(dot(normalize(cameraPosition-p),n),0.,1.),3.);
     float cold=pow(max(0.,dot(n,normalize(vec3(.32,.84,-.46)))),2.);
     vec3 color=(.45+crust)*mix(vec3(.009,.006,.013),vec3(.086,.112,.152),cold+.23*edge);
     float seams=crack*(.13+heat+.22*sin(uv.x+time*.8)*sin(uv.x+time*.8));
     color+=glow*vec3(1.5,.21,.025)*(.27*heat*(.1+1.5*crust)+seams+pow(heat,6.)*grain);
     float facing=max(0.,dot(n,normalize(vec3(-.42,.61,-.86))));
     color+=glow*flare*vec3(.58,.116,.023)*facing*(.34+crust+.31*edge);
     // Lose detail with distance. Copper scattering at the waterline
     // gives way to cooler ash at the tips, preserving the near silhouette.
     float ash=smoothstep(18.,126.,distance(cameraPosition,p));
     vec3 haze=mix(vec3(.19,.045,.026),vec3(.061,.052,.086),smoothstep(.1,7.,p.y));
     color=mix(color,haze,.66*ash);
     gl_FragColor=vec4(color,1.);
   }`,
    }),
  )
  bank.name = 'Basalt shoals'
  scene.add(bank)
  const update = fountains(scene, world)
  return (s: State) => {
    flare.value = update(s)
  }
}
