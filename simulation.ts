import {braceStep} from './deck-challenge.ts'
import {launch,ramp} from './launch.ts'
import {rescueStart} from './rescue.ts'
import {finaleSeconds} from './tide.ts'
export {finaleSeconds}
import {currentAt} from './solar.ts'
import type {Motion} from './controller.ts'
import {sites,pier,course,lengthTo,shoals,vents,jetAt} from './route.ts'
export const tuning = {
  heat: 1.6, cooling: 28, speed: 13, steam: 1, drop: 90, glow: 1,
  reflections: .66, resolution: 1, waves: 1, embers: 1, exposure: 1.06, bloom: .19, bounce: 1, refraction: 1,
  volume:60, rain:12, fire:75, width:100, evaporation:1, boostFactor:2, preview:-1, motion:1, current:1, spill:1, hold:0
}
export const nosDuration=3, nosRefill=6
export const introDuration = launch.end
export const stairs = { steps:108, end:137, angle:.086, radius:4.95, min:3.84, max:6.02, outer:6.55, rate:9.5 }
export function start(){
  return {x:0,z:76,yaw:0,speed:0,heat:0,brace:0,tethered:false,retreat:0,launchRetreat:0,boilOffset:0,
    coolant:0,prime:0,taps:0,ratchet:0,pauseTime:0,release:false,atSea:0,
    kick:0,impact:0,alert:false,nos:1,boost:false,boostLock:false,refillDelay:0,rough:0,seaTime:0,
    notice:'',timer:0,intro:0,foot:false,walk:0,site:0,
    footYaw:1.14,footPitch:-.04,radius:stairs.radius,pace:0,
    fields:sites.map(()=>false),ages:sites.map(()=>0),path:[] as ReturnType<typeof course>,
    ending:-1}
}
export type State = ReturnType<typeof start>
export const count=(s:State)=>s.fields.filter(Boolean).length
export const seaLevel=(s:State)=>tuning.preview<0?s.rough:tuning.preview/4
export const complete=(s:State)=>s.fields.every(Boolean)
export const distance = (s:State,i=s.site)=>lengthTo(s,pier(i))
export const docked = (s:State)=>distance(s)<6
export const destination=(s:State)=>{
  const i=s.fields.indexOf(false)
  return i===-1?s.site:i
}
export const atPort = (s:State)=>s.foot && s.walk<=4
export const summit = (s:State)=>s.foot && s.walk>=stairs.end-2
export const heightAt = (step:number)=>1.11+Math.min(step,stairs.steps)/6
export const launching = (s:State)=>s.intro<introDuration
export const heatRate = (s:State)=> s.foot&&!atPort(s)&&!s.tethered?tuning.heat:0
export const remaining = (s:State)=>heatRate(s)?(100-s.heat)/heatRate(s):Infinity

export function faceStairs(s:State,down:boolean){
  const landing=Math.min(1,Math.max(0,(s.walk-stairs.steps)/10))
  s.footYaw=-s.walk*stairs.angle+(down?-1:1)*1.37
  s.footPitch=down?-.74:-.04-landing*.25
}
export const facingDown=(s:State)=>Math.sin(s.footYaw+s.walk*stairs.angle)<0
// Polar coordinates keep the floor continuous across revolutions. Resolve
// actual view-space movement along and across the tread at every substep.
// A rail blocks only the component going through it. Never rotate the view.
function walk(s:State,keys:Set<string>,dt:number,pad?:Motion){
  const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
  s.footYaw+=axis('ArrowLeft','ArrowRight')*dt*1.55
  s.footPitch=Math.min(1.53,Math.max(-1.53,s.footPitch+axis('ArrowUp','ArrowDown')*dt*1.2))
  const f=axis('KeyW','KeyS')||pad?.drive||0
  const side=axis('KeyD','KeyA')||pad?.steer||0
  const d=s.footYaw+s.walk*stairs.angle
  const stride=Math.hypot(f,side)
  const {grip,slide}=braceStep(s,stride,dt,-s.walk*stairs.angle,stairs.steps,tuning.motion*tuning.waves)
  const distance=stairs.radius*stairs.angle*stairs.rate*dt/Math.max(1,stride)
  const tangent=(Math.sin(d)*f-Math.cos(d)*side)*distance*grip
  const radial=(-(Math.cos(d)*f+Math.sin(d)*side)*grip+slide)*distance
  const r=Math.min(stairs.max,Math.max(stairs.min,s.radius+radial))
  const a=Math.min(stairs.end,Math.max(0,s.walk+tangent/((s.radius+r)*.5*stairs.angle)))
  s.pace+=Math.hypot((a-s.walk)*stairs.angle*s.radius,r-s.radius)
  s.radius=r
  s.walk=a
}

export const strokes=6, holdSeconds=1.2
export const startingPower=(s:State)=>s.prime*.42+s.taps/strokes*.58
export function resetStarter(s:State){
  s.prime=s.taps=s.ratchet=s.pauseTime=0
  s.release=false
}
function starter(s:State,held:boolean,dt:number){
  if(!summit(s)){resetStarter(s);return}
  const active=s.fields[s.site]
  if(s.release){
    if(!held)s.release=false
    return
  }
  if(!active&&s.prime===1){
    // Optional sustained input runs the same pawl through all six teeth.
    // The final stroke latches until release, even if E stays held for minutes.
    if(tuning.hold&&held){
      s.ratchet+=dt
      if(s.ratchet>=.28){s.ratchet-=.28;action(s,'KeyE')}
      return
    }
    s.ratchet=0
    // In manual mode, only rising edges advance the ratchet.
    s.pauseTime+=dt
    if(s.pauseTime>3.5){
      s.pauseTime=2.62
      if(s.taps)s.taps--
      else resetStarter(s)
    }
    return
  }
  s.prime=held?Math.min(1,s.prime+dt/holdSeconds):0
  if(active&&s.prime===1){
    s.fields[s.site]=false
    s.ages[s.site]=0
    resetStarter(s)
    s.release=true
  }
}

function beginEnding(s:State){
  s.speed=0
  s.boost=false
  s.launchRetreat=s.retreat
  s.ending=0
}
function board(s:State,reason=''){
  resetStarter(s)
  Object.assign(s,{speed:0,boost:false,brace:0,coolant:0,tethered:false,foot:false,walk:0,path:[],
    notice:reason?reason+' · Respawned aboard':'',timer:reason?2:0})
  if(reason)s.heat=0
  // A respawn preserves the four switches. Only a deliberate return
  // commits the final shot. A respawned pilot can confirm it from the helm.
  if(!reason&&complete(s))beginEnding(s)
}
function helm(s:State,keys:Set<string>,dt:number,pad?:Motion){
  const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
  const turnInput=axis('KeyD','KeyA')||pad?.steer||0
  const drive=axis('KeyW','KeyS')||pad?.drive||0
  const held=!!(keys.has('ShiftLeft')||keys.has('ShiftRight')||pad?.boost)
  if(!held)s.boostLock=false
  let target=drive*(drive<0?Math.min(8,tuning.speed):tuning.speed)
  let limit=Infinity
  if(Math.abs(turnInput)>.26||target<0)s.path.length=0
  if(s.path.length){
    const point=s.path[0],gap=lengthTo(s,point)
    const turn=Math.atan2(point.x-s.x,s.z-point.z)-s.yaw
    const error=Math.atan2(Math.sin(turn),Math.cos(turn))
    s.yaw+=Math.max(-1.48*dt,Math.min(1.48*dt,error))
    // Ease into each waypoint. Turning in place consumes no nitrous.
    limit=gap*1.65
    target*=Math.max(0,1-Math.abs(error)*1.75)
    if(gap<1.05){
      s.path.shift()
      s.speed=target=0
    }
  }else s.yaw+=turnInput*dt*1.2
  const dx=Math.sin(s.yaw),dz=-Math.cos(s.yaw)
  // Shorten the stopping distance only when heading into an apron.
  // Steering away from the same dock immediately releases the limiter.
  for(const p of sites){
    const x=p.x-s.x,z=p.z-s.z
    if(x*dx+z*dz>0&&Math.abs(z*dx-x*dz)<11)
      limit=Math.min(limit,Math.max(1.5,(Math.hypot(x,z)-9.65)*2))
  }
  if(s.x*dx+s.z*dz>0)limit=Math.min(limit,Math.max(1,(148-Math.hypot(s.x,s.z))*2))
  const cruise=Math.min(target,limit)
  s.boost=held&&!s.boostLock&&s.nos>0&&target>tuning.speed*.35&&limit>target+.1
  if(s.boost){
    target=Math.min(limit,target*tuning.boostFactor)
    s.nos=Math.max(0,s.nos-dt/nosDuration)
    s.refillDelay=.55
    if(s.nos<1e-6){s.nos=0;s.boostLock=true}
  }else target=cruise
  const response=s.boost?4.7:s.speed>tuning.speed+.1?4:3.35
  s.speed=target+(s.speed-target)*Math.exp(-dt*response)
  // The guide checks drift with thrusters. Manual steering stays independent
  // of drift: the current can translate the skiff but never rotates the view.
  // While planing, less hull is carried by the surface. Even at minimum
  // cruise, full throttle gives enough authority to escape the roughest eye.
  const planing=Math.abs(s.speed)/tuning.speed
  const grip=Math.min(1,tuning.speed*.045)
  const drift=1-(1-grip)*Math.min(1,planing)
  const flow=currentAt(s.x,s.z,seaLevel(s),tuning.current*drift,s.seaTime,s.path.length?s.speed:undefined)
  s.x+=(dx*s.speed+flow.x)*dt
  s.z+=(dz*s.speed+flow.z)*dt
  s.alert=false
  for(const [i,p] of vents.entries()){
    const gap=lengthTo(s,p)
    if(gap>20)continue
    const jet=jetAt(i,s.atSea,seaLevel(s))
    if((jet.warning||jet.power>.12)&&gap<18&&(p.x-s.x)*dx+(s.z-p.z)*dz>0)s.alert=true
    if(gap>=jet.radius||!jet.power)continue
    const impulse=jet.power*(1-gap/jet.radius)
    s.kick=Math.max(s.kick,impulse)
    s.speed*=Math.exp(-dt*jet.drag*impulse)
  }
  for(const p of shoals){
    const gap=lengthTo(s,p)
    if(gap>=p.r+1.65)continue
    const nx=gap>.001?(s.x-p.x)/gap:1,nz=gap>.001?(s.z-p.z)/gap:0
    s.x=p.x+nx*(p.r+1.65)
    s.z=p.z+nz*(p.r+1.65)
    const into=-(nx*dx+nz*dz)*s.speed
    if(into>0){
      s.impact=Math.max(s.impact,Math.min(1,into/9))
      s.speed*=Math.exp(-dt*22)
      s.boost=false
      if(!s.path.length){s.notice='Basalt shoal · Reverse or steer clear';s.timer=1.25}
    }
  }
  const r=Math.hypot(s.x,s.z)
  if(r>148){s.x*=148/r;s.z*=148/r;s.speed=0}
  for(const [i,p] of sites.entries()){
    const radius=lengthTo(s,p)
    if(radius<9.65){
      s.x=p.x+(s.x-p.x)*9.65/radius
      s.z=p.z+(s.z-p.z)*9.65/radius
      s.speed=0
    }
    if(radius<lengthTo(s,sites[s.site]))s.site=i
  }
}
export function step(s:State,keys:Set<string>,dt:number,pad?:Motion){
  // Smooth the sea state independently of switch order. Integrating the
  // wave clock avoids phase jumps when a field is activated or released.
  s.rough+=(count(s)/4-s.rough)*(1-Math.exp(-dt*1.25))
  if(s.intro>=launch.unlock)s.seaTime+=dt*(1+.64*seaLevel(s))
  if(launching(s)){
    s.intro=Math.min(introDuration,s.intro+dt)
    return
  }
  s.atSea+=dt
  s.kick*=Math.exp(-dt*3.7)
  s.impact*=Math.exp(-dt*4)
  s.fields.forEach((on,i)=>s.ages[i]=on?s.ages[i]+dt:0)
  // Retain every push, even if a lever is released. Reserve the large
  // displacement for the completed array so the storm survives the trip.
  if(s.ending>=0){
    s.ending=Math.min(finaleSeconds,s.ending+dt)
    // The last recoil must finish before cutting to the palace, even
    // after an immediate overboard respawn with four fields latched.
    s.retreat=s.launchRetreat+(1-s.launchRetreat)*ramp(s.ending,0,rescueStart)
    s.heat=Math.max(0,s.heat-tuning.cooling*dt)
    return
  }
  const limit=complete(s)?.32:count(s)*.043
  if(s.retreat<limit&&s.fields.some((on,i)=>on&&s.ages[i]>.6)){
    const age=Math.min(...s.ages.filter((_,i)=>s.fields[i]))
    const acceleration=Math.min(1,Math.max(0,age-.6)*.87)
    const rate=complete(s)?.038:.013
    const brake=.18+.82*Math.min(1,(limit-s.retreat)/(rate*1.7))
    s.retreat=Math.min(limit,s.retreat+rate*acceleration*brake*dt)
  }
  // Integrate the extra heat near the failing ballast. The drops, their
  // vapor trails and the cyclone all advance on one continuous clock.
  if(!s.fields[3])s.boilOffset+=dt*.32*(1-ramp(distance(s,3),10,49))
  s.timer=Math.max(0,s.timer-dt)
  s.boost=false
  if(!s.foot)helm(s,keys,dt,pad)
  if(!s.boost){
    if(s.foot)s.boostLock=false
    s.refillDelay=Math.max(0,s.refillDelay-dt)
    if(!s.refillDelay)s.nos=Math.min(1,s.nos+dt/nosRefill)
  }
  if(s.foot){
    walk(s,keys,dt,pad)
    starter(s,keys.has('KeyE')||keys.has('Lever')||!!pad?.operate,dt)
    // The seal is immediate. The gauge follows the pressure rising in the line.
    if(s.tethered)s.coolant=Math.min(1,s.coolant+dt/1.65)
    if(!s.tethered&&!atPort(s)){
      s.heat+=heatRate(s)*dt
      if(s.heat>=100)board(s,'Suit overheated')
      return
    }
  }
  s.heat=Math.max(0,s.heat-tuning.cooling*dt)
}
export function action(s:State,key:string){
  if(key==='KeyR'){Object.assign(s,start());return}
  if(s.ending>=0)return
  if(launching(s)){
    if(['Space','KeyW','KeyS','KeyA','KeyD'].includes(key))s.intro=introDuration
    return
  }
  if(key==='KeyX')board(s,'Lava contact')
  if(!s.foot&&key==='Enter'&&complete(s))beginEnding(s)
  if(!s.foot&&key==='KeyG'&&!complete(s)){
    const i=destination(s)
    s.path=s.path.length||distance(s,i)<6?[]:course(s,i)
    s.speed=0
  }
  if(key==='KeyF'&&docked(s)){
    if(!s.foot){
      Object.assign(s,pier(s.site,9.7),{yaw:0,speed:0,boost:false,foot:true,walk:0,tethered:false,footYaw:1.14,footPitch:-.04,radius:stairs.radius,pace:0,path:[],notice:'',timer:0})
    }else if(atPort(s))board(s)
  }
  if(key==='KeyQ'&&s.foot)faceStairs(s,!facingDown(s))
  if(key==='KeyE'&&atPort(s))s.tethered=true
  if(key==='KeyE'&&summit(s)&&!s.fields[s.site]&&s.prime===1&&!s.release){
    s.pauseTime=0
    if(++s.taps>=strokes){
      s.fields[s.site]=true
      s.ages[s.site]=0
      resetStarter(s)
      s.release=true
    }
  }
}
