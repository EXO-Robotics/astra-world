import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Salvageable port light. Reuse its exact silhouette in the breaking wave.
// Four finishes packed into one geometry for the distant, fast moving prop.
export function signal() {
  const pieces: T.BufferGeometry[] = []
  const add = (shape: T.BufferGeometry, finish: number, y: number, x = 0, z = 0) => {
    const geo = (shape.index ? shape.toNonIndexed() : shape).translate(x, y, z)
    geo.setAttribute(
      'finish',
      new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(finish), 1),
    )
    pieces.push(geo)
  }
  const band = (r: number, h: number, finish: number, y: number, foot = r) =>
    add(new T.CylinderGeometry(r, foot, h, 22), finish, y)
  band(0.46, 0.4, 0, 0.05, 0.55)
  band(0.54, 0.08, 2, 0.16)
  band(0.53, 0.07, 3, 0.07)
  band(0.26, 0.36, 1, 0.38, 0.46)
  band(0.25, 0.09, 2, 0.56)
  band(0.144, 1.26, 0, 1.15, 0.23)
  for (let k = 0; k < 3; k++) band(0.22 - k * 0.01, 0.075, k === 1 ? 3 : 2, 0.76 + 0.125 * k)
  band(0.36, 0.21, 1, 1.74, 0.15)
  band(0.41, 0.086, 2, 1.87)
  band(0.29, 0.69, 3, 2.21)
  band(0.39, 0.097, 2, 2.56)
  band(0.09, 0.23, 1, 2.71, 0.43)
  band(0.081, 0.16, 2, 2.86)
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3
    add(new T.CylinderGeometry(0.025, 0.025, 0.68, 7), 2, 2.21, 0.314 * Math.sin(a), 0.314 * Math.cos(a))
  }
  for (const y of [2.04, 2.37]) band(0.313, 0.027, 0, y)
  return mergeGeometries(pieces)
}
export const signalLight = `
 attribute float finish;
 varying vec3 shine;
 vec3 paint(vec3 n){
   if(finish>2.5)return vec3(.046,3.04,4.9);
   vec3 base=finish>1.5?vec3(.88,.46,.104):finish>.5?vec3(.85,.84,.78):vec3(.032,.042,.062);
   vec3 fire=vec3(1.79,.54,.063)*max(0.,.4-n.y);
   vec3 sky=vec3(.16,.41,.63)*max(0.,.38+n.y);
   float sparkle=pow(max(0.,dot(n,normalize(vec3(-.43,.38,.63)))),16.);
   return base*(fire+sky)+vec3(.83,.69,.35)*sparkle;
 }
`
export const signalFragment = 'varying vec3 shine;void main(){gl_FragColor=vec4(shine,1.);}'
export function portSignal() {
  const lamp = new T.Mesh(
    signal(),
    new T.ShaderMaterial({
      vertexShader:
        signalLight +
        `
   void main(){
     shine=paint(mat3(modelMatrix)*normal);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader: signalFragment,
    }),
  )
  lamp.position.set(-3.18, 0.63, 6.06)
  return lamp
}
