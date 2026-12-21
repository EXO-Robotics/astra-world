import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true}})
try{
 const {descentRate,halfAcceleration,remainingVolume,plumePulse,phaseAtHeight,
        boilingLayer,liquidFraction,dragTime,beadRadius}=await server.ssrLoadModule('/boiling.ts')
 const {advectMist,shed}=await server.ssrLoadModule('/evaporation.ts')
 const {Vector3}=await import('three')
 const close=(actual,expected,tolerance=1e-8)=>assert(Math.abs(actual-expected)<tolerance,actual+' ≠ '+expected)
 for(const [top,period] of [[174,14],[150,16],[228,18],[174,20],[224,15],[198,17]]){
   const speed=descentRate(top,period),g=halfAcceleration(top,period)
   const cue=phaseAtHeight(37,top)
   const lag=y=>(phaseAtHeight(y,top)-cue)*period
   for(let y=4;y<boilingLayer;y+=.25){
     close(remainingVolume(lag(y),speed,g),liquidFraction(y,top)**3)
   }
   close(plumePulse(lag(boilingLayer),speed,g),0)
   close(plumePulse(lag(4)+2.4,speed,g),0)
   // Integrating an impulse through the two age bands must yield the
   // mean residence time regardless of descent speed or tick frequency.
   for(const fps of [15,60,120]){
     let total=0
     for(let frame=-fps;frame<6*fps;frame++){
       const pulse=plumePulse(frame/fps,speed,g)
       assert(pulse>=-1e-10&&pulse<=1.0000001)
       total+=pulse/fps
     }
     close(total,.56*1.25+.44*2.4,.0004)
   }
 }
 // Translation of a moving source must be inherited in every direction.
 const p=new Vector3(),v=new Vector3(),still=new Vector3(),local=new Vector3()
 const mock=(speed)=>({phase:()=>.7,falling:(t,out)=>out.copy(speed).multiplyScalar(t)})
 const flow=new Vector3(14,-24,-18)
 shed(mock(flow),0,1,17,.33,2,-.45,p.copy(flow),v)
 shed(mock(still),0,1,17,.33,2,-.45,new Vector3(),local)
 close(v.sub(local).distanceTo(flow),0)
 const drift=t=>{
   const q=new Vector3(0,30,0)
   advectMist(q,flow,t,28,.23)
   return q
 }
 assert(drift(.05).y<30&&drift(.7).y>30)
 close(drift(10).x,flow.x*.23)
 close(drift(10).z,flow.z*.23)
 close(drift(11).y-drift(10).y,28)
 assert(dragTime(.6,.2)<dragTime(.6,1.5))
 for(const lifetime of [.45,1.2,2]){
   for(let i=0;i<=100;i++)close(beadRadius(lifetime*i/100,lifetime)**2,1-i/100)
   assert.equal(beadRadius(lifetime+.01,lifetime),0)
 }
 console.log('Descent, plume volume history at three frame rates, inherited momentum, updraft and droplet evaporation passed.')
}finally{await server.close()}
