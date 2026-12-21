import assert from 'node:assert/strict'
import * as T from 'three'
import {createServer} from 'vite'
import {hullMotion} from './hydrodynamics.ts'
import {start,step,action,tuning} from './simulation.ts'

// Isolate manoeuvring loads from sea slope. The pitch and heel must lag
// the inputs, including through the transition to reverse.
const s=start(),m=hullMotion()
action(s,'Space')
s.x=84
m.reset(s)
tuning.waves=0
function drive(frames,...keys){
 const down=new Set(keys)
 for(let i=0;i<frames;i++){
   step(s,down,1/60)
   const before={...s}
   m.advance(s,1/60)
   assert.deepEqual(s,before)
 }
}
drive(120,'KeyW')
const cruise=m.trim
assert(m.y>.1&&m.y<.13)
drive(1,'KeyW','KeyD')
assert(m.roll<0&&m.roll>-.001)
drive(59,'KeyW','KeyD')
assert(m.roll<-.06&&m.roll>-.08&&m.lateral>15)
console.log('Steady turn heel',T.MathUtils.radToDeg(m.roll).toFixed(2),'deg, rise',m.y.toFixed(3),'m')
drive(24,'KeyW','ShiftLeft')
assert(m.trim>cruise+.025&&m.roll<0)
drive(96,'KeyW','ShiftLeft')
assert(m.y>.15&&m.y<.18&&Math.abs(m.roll)<.001)
drive(39,'KeyS')
assert(m.trim<-.025&&m.accel<0)
console.log('Braking trim',T.MathUtils.radToDeg(m.trim).toFixed(2),'deg')
drive(150)
assert(Math.abs(m.trim)<.001&&Math.abs(m.y)<.001&&m.slam===0)

// Identical straight crossing from z=86 to z=-70, including a renderer
// stalled for a quarter second. Compare every one-second sample.
tuning.waves=1
function crossing(rough,hz){
 const s=start(),m=hullMotion(),samples=[]
 Object.assign(s,{x:95,z:86,speed:26,rough})
 m.reset(s)
 let max=0
 for(let frame=1;frame<=6*hz;frame++){
   s.z=86-26*frame/hz
   s.seaTime=frame*(1+rough*.64)/hz
   m.advance(s,1/hz)
   max=Math.max(max,m.slam)
   assert(Math.abs(m.trim)<.18&&Math.abs(m.roll)<.2&&Math.abs(m.y)<2.6)
   if(frame%hz===0)samples.push([m.y,m.trim,m.roll,m.slam])
 }
 return {max,samples:samples.flat()}
}
const calm=crossing(0,60),storm=crossing(1,60)
assert(storm.max>.8&&storm.max>calm.max)
for(const fps of [4,15,20,30]){
 const {samples}=crossing(1,fps)
 samples.forEach((value,i)=>assert(Math.abs(value-storm.samples[i])<1e-8))
}
console.log('Boosted reentry and 4, 15, 20, 30, 60 Hz straight crossing passed.')

// Exercise the real deck transform through Vite without a WebGL renderer.
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}})
try{
 const {start,tuning,stairs}=await server.ssrLoadModule('/simulation.ts')
 const {floatDeck}=await server.ssrLoadModule('/buoyancy.ts')
 const deck=new T.Group(),s=start()
 let first=0
 for(const rough of [0,.25,.5,.75,1]){
   s.rough=rough
   let sum=0
   for(let i=0;i<1200;i++){
     s.seaTime=i*(1+.64*rough)/60
     floatDeck(deck,s,0)
     const angle=Math.hypot(deck.rotation.x,deck.rotation.z)
     sum+=angle**2
     assert(stairs.outer*angle+Math.abs(deck.position.y)<=.86)
   }
   const rms=T.MathUtils.radToDeg(Math.sqrt(sum/1200))
   if(!rough)first=rms
   else assert(rms>first*1.3)
   console.log('Beacon 01 level',4*rough,'RMS tilt',rms.toFixed(2),'deg')
 }
 tuning.motion=1.25;tuning.waves=1.5
 s.foot=true;s.walk=stairs.end;s.fields.fill(true)
 for(let i=0;i<300;i++){
   s.ages[0]=i/60;s.seaTime+=1.64/60
   floatDeck(deck,s,0)
   assert(stairs.outer*Math.hypot(deck.rotation.x,deck.rotation.z)+Math.abs(deck.position.y)<=.86)
 }
 tuning.motion=0
 floatDeck(deck,s,0)
 assert(deck.rotation.x===0&&deck.rotation.z===0&&deck.position.y===0)
 console.log('Maximum swell, fourth ignition travel limit and zero deck motion passed.')
}finally{await server.close()}
