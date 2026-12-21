// Test the animation on top of player movement, separately from live WebGL.
import * as T from 'three'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}})
try{
 globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){},fillText(){}})})}
 const {start,stairs,action,tuning}=await server.ssrLoadModule('/simulation.ts')
 const {voyage}=await server.ssrLoadModule('/voyage.ts')
 const {tidalSky}=await server.ssrLoadModule('/tidal-sky.ts')
 const {earthCenter,orbit}=await server.ssrLoadModule('/lunar.ts')
 const camera=new T.PerspectiveCamera(68,1.6,.055,1800)
 const scene=new T.Scene(),deck=new T.Group(),hull=new T.Group()
 const controls=voyage(scene,hull,camera,new T.Group())
 const state=start()
 action(state,'Space')
 Object.assign(state,{foot:true,walk:stairs.end,footYaw:1.405,footPitch:-.16})
 state.fields[0]=true
 function view(t,keys=[],steer=0,drive=0){
   state.ages[0]=t
   controls.update(state,t,1/60,new Set(keys),deck,steer,drive)
   return camera.position.clone()
 }
 const atRest=view(0),aim=camera.quaternion.clone()
 let initial
 for(let i=0;i<4;i++){
   state.fields[i]=true
   controls.impact(state)
   const setback=atRest.distanceTo(view(.18))
   if(!i)initial=setback
   assert(Math.abs(setback/initial-(1+.25*i))<1e-6)
   view(.86)
   assert(camera.rotation.x>.6)
   assert.equal(state.footYaw,1.405)
   assert.equal(state.footPitch,-.16)
   assert.equal(state.walk,stairs.end)
   assert.equal(view(3.2).distanceTo(atRest),0)
   assert(camera.quaternion.angleTo(aim)<1e-6)
 }
 for(const args of [[['KeyS']],[['ArrowRight']],[[],.3],[[],0,.7]]){
   controls.impact(state)
   assert(view(.13).distanceTo(atRest)>.1)
   assert.equal(view(.16,...args).distanceTo(atRest),0)
   assert(camera.quaternion.angleTo(aim)<1e-6)
 }
 controls.impact(state)
 view(.18)
 controls.drag(23,22,state)
 assert.equal(view(.35).distanceTo(atRest),0)
 assert(camera.quaternion.angleTo(aim)>.08)
 tuning.motion=0
 controls.impact(state)
 assert.equal(view(.2).distanceTo(atRest),0)
 assert.equal(camera.fov,68)
 console.log('All four recoil levels, untouched stair heading, keyboard, stick and drag interruption, and zero-motion mode passed.')
 const planets=['Earth','Moon','Mercury','Venus','Mars','Saturn','Uranus','Neptune','Jupiter'].map((name,i)=>{
   const planet=new T.Group()
   planet.name=name
   planet.position.set(i,200,-180)
   if(name==='Earth')planet.position.copy(earthCenter)
   planet.scale.setScalar(19+i)
   scene.add(planet)
   return planet
 })
 const pull=tidalSky(scene)
 const position=(p)=>new T.Vector3().setFromMatrixPosition(p.matrix)
 state.foot=false
 const track=t=>{
   state.ending=t
   view(t)
   orbit(planets[1],t)
   pull(t,camera)
   scene.updateMatrixWorld()
   for(const p of planets)assert(p.matrix.elements.every(Number.isFinite))
 }
 for(let pass=0;pass<2;pass++){
   track(10)
   const first=planets.map(position)
   track(19)
   for(const [i,p] of planets.entries()){
     assert(first[i].distanceTo(position(p))>1)
     assert(p.visible)
     assert(p.matrix.determinant()>0)
   }
   track(22)
   assert(!planets[1].visible&&planets[0].visible)
   track(29)
   assert(planets.every(p=>!p.visible))
   track(-1)
   for(const p of planets){
     assert(p.visible&&p.matrixAutoUpdate)
     assert.equal(position(p).distanceTo(p.position),0)
   }
 }
 console.log('Planet and Moon movement, staggered infall, reset and replay passed.')
}finally{await server.close()}
