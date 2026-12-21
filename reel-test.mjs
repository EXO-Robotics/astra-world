// Check the private edit against the game camera and actuators. A slow
// renderer may miss individual frames, but never an input edge or a cut.
import assert from 'node:assert/strict'
import * as T from 'three'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}})
try{
 globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){},fillText(){}})})}
 const {director,duration}=await server.ssrLoadModule('/reel.ts')
 const {start,action,count,docked,stairs}=await server.ssrLoadModule('/simulation.ts')
 const {voyage}=await server.ssrLoadModule('/voyage.ts')
 const {consoleSwitch}=await server.ssrLoadModule('/models.ts')
 const {sites}=await server.ssrLoadModule('/route.ts')
 const {passageGyre}=await server.ssrLoadModule('/solar.ts')
 const {captionAt}=await server.ssrLoadModule('/launch.ts')
 const {finaleClock}=await server.ssrLoadModule('/rescue.ts')
 const {surge}=await server.ssrLoadModule('/tide.ts')
 const {stand}=consoleSwitch()
 const world=new T.Mesh(),cam=new T.PerspectiveCamera(68,16/9,.055,1800)
 const scene=new T.Scene(),hull=new T.Group(),deck=new T.Group()
 const keys=new Set()
 const controls=voyage(scene,hull,cam,stand,world.position)
 const s=start(),events=[]
 const reel=director(s,controls,world,cam,keys,key=>{
   const prior=count(s)
   action(s,key)
   if(count(s)>prior){controls.impact(s);events.push(s.site)}
 })
 function framed(p){
   const q=p.clone().project(cam)
   return Math.max(Math.abs(q.x),Math.abs(q.y))<1&&Math.abs(q.z)<1
 }
 const origin=new T.Vector3(0,23,0)
 let reference
 for(const rate of [4,24,60]){
   events.length=0
   const track=[]
   for(let i=0;i<=duration*rate;i++){
     const t=i/rate,dt=1/rate
     const clock=reel.advance(t,dt)
     const site=sites[s.site]
     world.position.set(122,302,-245).lerp(origin,.062*Math.min(1,clock/65)-s.retreat*.79)
     deck.position.set(site.x,0,site.z)
     deck.updateMatrixWorld()
     controls.update(s,clock,dt,keys,deck)
     reel.pose(t)
     assert(cam.matrixWorld.elements.every(Number.isFinite))
     if(Number.isInteger(t))track.push([s.site,s.x,s.z,s.atSea,s.walk,s.speed,s.ending,s.heat,s.fields.join()])
     if(t<8)assert(framed(world.position),'suspended ocean out of shot')
     if(t===9)assert.match(captionAt(s.intro),/Whatever/)
     if(t===17.75)assert(Math.abs(s.intro-21.4)<.01)
     if(t===25)assert(s.boost&&s.speed>24)
     if(t===28)assert(framed(new T.Vector3(-1.9,0,15)),'quench out of shot')
     if(t===33)assert(docked(s))
     if(t===35)assert(s.foot&&s.tethered&&s.coolant>0)
     if(t===38)assert(s.walk>10&&s.walk<stairs.steps)
     if(t===44||t===61){
       assert(s.prime>.7&&s.tethered)
       assert(framed(stand.position.clone().add(deck.position).add(new T.Vector3(0,1.1,0))))
     }
     if(t>=48&&t<52)assert(framed(hull.position)&&framed(new T.Vector3(passageGyre.x,0,passageGyre.z)))
     if(t===54)assert(framed(new T.Vector3(24.4,0,-58.2)))
     if(t===58)assert(s.brace>.5&&s.foot)
     if(t===62)assert(count(s)===4&&s.foot)
     if(t===64)assert(s.ending===0&&!s.foot)
     if(t===72)assert(s.retreat===1&&finaleClock(s.ending)===6)
     if(t===80)assert(surge(finaleClock(s.ending)).wave>.9)
     if(t>=82)assert.equal(reel.title(t),'Nautilus')
   }
   assert.deepEqual(events,[0,3])
   if(reference)assert.deepEqual(track,reference)
   else reference=track
 }
 console.log('85-second edit passed at 4, 24 and 60 updates/s. Identical controls, crossings, field starts, finale and title on replay.')
}finally{await server.close()}
