import * as T from 'three'
import {sites} from './route'
import {count,seaLevel,stairs,startingPower,tuning,type State} from './simulation'
import {elevation} from './sea'
import {spring} from './hydrodynamics'
import {u} from './surfaces'

export const driveGain=(s:State)=>1+.25*Math.max(0,count(s)-1)
export const contactTime=.86

// Eight points on the swell outside the sheltered apron. The mean drives
// heave and opposite pairs give the restoring moments about the two axes.
function deckLoads(s:State,i:number){
 const site=sites[i],rough=seaLevel(s)
 const sample=(x:number,z:number)=>elevation(site.x+x,site.z+z,s.seaTime,rough)
 const l=sample(-17,0),r=sample(17,0),a=sample(0,-17),b=sample(0,17)
 const al=sample(-12,-12),ar=sample(12,-12),bl=sample(-12,12),br=sample(12,12)
 const along=a-b+Math.SQRT1_2*(al+ar-bl-br)
 const across=r-l+Math.SQRT1_2*(ar+br-al-bl)
 // The pilot's weight moves around both axes of the spiral.
 const load=s.foot&&s.site===i?.010*s.radius/stairs.radius:0
 const tilt=.080+.009*rough
 return {
   y:.38*Math.tanh((l+r+a+b+al+ar+bl+br)*.48/(1+rough)),
   pitch:tilt*Math.tanh(.58*along/(1+.85*rough))+load*Math.cos(s.walk*stairs.angle),
   roll:tilt*Math.tanh(.58*across/(1+.85*rough))+load*Math.sin(s.walk*stairs.angle)
 }
}
function ballast(){
 return {time:-1,heave:spring(),pitch:spring(),roll:spring()}
}
const decks=new WeakMap<T.Group,ReturnType<typeof ballast>>()

export function deckPose(s:State,i:number,body?:ReturnType<typeof ballast>){
 const target=deckLoads(s,i)
 if(body){
   // Follow the game clock even when rendering is paused. The ballasted
   // tower rolls more slowly than it rises. Rewind clears stored momentum.
   const dt=(s.seaTime-body.time)/(1+.64*seaLevel(s))
   if(body.time<0||dt<0||dt>.3){
     body.heave.reset(target.y);body.pitch.reset(target.pitch);body.roll.reset(target.roll)
   }else{
     const steps=Math.ceil(dt*60-1e-6)
     for(let j=0;j<steps;j++){
       body.heave.step(target.y,3.95,.8,dt/steps)
       body.pitch.step(target.pitch,3.14,.73,dt/steps)
       body.roll.step(target.roll,3.14,.73,dt/steps)
     }
   }
   body.time=s.seaTime
   target.y=body.heave.value;target.pitch=body.pitch.value;target.roll=body.roll.value
 }
 // The starter and the two recoil pulses already have their own time
 // responses. Keep these in phase with the switch and beam contact.
 const strain=s.foot&&s.site===i&&!s.fields[i]?startingPower(s):0
 const t=s.atSea
 const age=s.ages[i],echo=Math.max(0,age-contactTime)
 const kick=s.fields[i]?driveGain(s)*(
   Math.sin(age*7.55)*Math.exp(-age*1.54)+.48*Math.sin(echo*7.8)*Math.exp(-echo*1.95)):0
 const y=tuning.waves*target.y-.34*kick+.024*strain*Math.sin(t*17)
 const pitch=tuning.waves*target.pitch+.064*kick+.004*strain*Math.cos(t*12)
 const roll=tuning.waves*target.roll+.058*kick+.005*strain*Math.sin(t*14)
 // Ease into the 86 cm travel limit so the outer pontoons stay immersed
 // without clipping the tops of the rocking motion into a sudden stop.
 const travel=tuning.motion*(Math.abs(y)+stairs.outer*Math.hypot(pitch,roll))
 const scale=travel>.66?tuning.motion*(.66+.2*Math.tanh((travel-.66)/.2))/travel:tuning.motion
 return {y:y*scale,pitch:pitch*scale,roll:roll*scale}
}
export function floatDeck(deck:T.Group,s:State,i:number){
 let body=decks.get(deck)
 if(!body){body=ballast();decks.set(deck,body)}
 const p=deckPose(s,i,body),site=sites[i]
 deck.position.set(site.x,p.y,site.z)
 deck.rotation.set(p.pitch,0,p.roll)
 deck.updateMatrixWorld(true)
 u.aprons.value[i].set(site.x,site.z)
}
