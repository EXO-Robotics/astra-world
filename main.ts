import {screening} from './screening'
const walkthrough=import.meta.env.MODE==='walkthrough'
import horizon from './nautilus.jpg?inline'
import {comms} from './comms'
import {launch,captionAt,ramp} from './launch'
import {tidalSky} from './tidal-sky'
import {passage} from './passage'
import {cataclysm} from './cataclysm'
import {cut} from './tide'
import {rescueStart,rescueEnd,finaleClock} from './rescue'
import {stationNames} from './deck-challenge'
import {solarWeather} from './plasma'
import {currentAt} from './solar'
import {suit} from './suit'
import {gyreDebris} from './gyre-debris'
import {driveGain,contactTime,floatDeck,deckEvent} from './buoyancy'
import {lavaLife} from './lava-life'
import {padTracker,getPads,padHint,labels,neutral,type Layout} from './controller'
import {sites,crossingCue} from './route'
import {projector} from './projector'
import {frameMeter} from './meter'
import {finishing} from './finishing'
import {reflectionPass} from './reflections'
import * as T from 'three'
import {action,step,start,tuning,strokes,startingPower,resetStarter,facingDown,count,destination,complete,finaleSeconds,remaining,atPort,docked,distance,stairs,summit,launching} from './simulation'
import {lavaLighting,pilot,finish,boat,nautilus,deckGlove,consoleSwitch} from './models'
import {coupling} from './coolant'
import {sky,ocean,water,u} from './surfaces'
import {weather,glowSprite} from './weather'
import {ambience} from './sound'
import {cosmos} from './cosmos'
import {voyage} from './voyage'
import {reservoir,wakeField,cells,width as wakeWidth} from './liquid'
import {quenching} from './quench'
import {createSparks,solarSea,ignition} from './effects'

const el=(id:string)=>document.getElementById(id)!
document.documentElement.style.setProperty('--horizon','url("'+horizon+'")')
const renderer=new T.WebGLRenderer({antialias:false})
renderer.outputColorSpace=T.SRGBColorSpace
renderer.toneMapping=T.NoToneMapping
const pipeline=finishing(renderer)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const canvas=renderer.domElement
document.body.append(canvas)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(68,1,.055,1800)
let bayDirty=true
function resize(){
 bayDirty=true
 if(walkthrough){
   cam.aspect=16/9;cam.updateProjectionMatrix()
   renderer.setSize(1280,720,false)
   return
 }
 cam.aspect=innerWidth/innerHeight
 cam.updateProjectionMatrix()
 // Keep fill cost bounded on Retina screens, independent of CSS HUD scale.
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,Math.sqrt(2250000/(innerWidth*innerHeight)))*tuning.resolution)
 renderer.setSize(innerWidth,innerHeight)
}
resize()
const meter=frameMeter(renderer,el('sample'),el('meter'),pipeline.hdr)
window.onresize=()=>{resize();meter.reset()}
const trackSun=finish(scene,pipeline.hdr)
const hull=boat(),tower=nautilus(),sea=solarSea()
const bounce=lavaLighting(scene,hull),sleeves=pilot()
hull.add(sleeves)
const world=new T.Mesh(new T.SphereGeometry(250,144,86),ocean)
const {stand,lever,update:updateLever}=consoleSwitch()
const glove=deckGlove()
const {mount,reel,update:coolant}=coupling()
const port=glowSprite(0x22ffff,4)
port.position.set(0,1.88,6.46)
const vapor=new T.Group()
vapor.add(glove.root)
const closeup=new T.Group()
closeup.add(tower,stand,port,mount)
scene.add(sea,world,hull,closeup,vapor,new T.Mesh(new T.SphereGeometry(1150,48,36),sky))
const skyMotion=cosmos(scene,world)
const infall=tidalSky(scene)
const sharks=lavaLife(scene)
const plasma=solarWeather(scene)
const approach=passage(scene,world.position)
const debris=gyreDebris(scene)
const finale=cataclysm(scene)
const network=sites.map((_,i)=>{
 const island=projector(i)
 const deck=new T.Group()
 deck.add(island.far,island.badge)
 scene.add(deck)
 return {...island,deck,beam:ignition(scene,i)}
})
let focused=-1
function projectors(time:number,dt:number){
 // Allocate detailed stair, switch, lamps and cached shadow to the
 // nearest site. The other three keep their independent lenses and fields.
 const index=s.ending>=0?0:s.site
 const point=sites[index]
 const deck=network[index].deck
 trackSun(deck,focused!==index)
 if(focused!==index){
   deck.add(closeup)
   closeup.updateMatrixWorld(true)
   renderer.shadowMap.needsUpdate=true
   focused=index
 }
 bounce(time,point.x,point.z,s.intro)
 network.forEach(({far,badge,update,beam,deck},i)=>{
   badge.visible=i!==index||distance(s)>7||s.foot
   far.visible=i!==index
   update(s.fields[i],time,s)
   beam(s,world.position,cam.position,deck)
 })
 updateLever(s.fields[index],dt,usingPad?labels[usingPad].E:'E',s.prime,s.taps,!!tuning.hold)
 coolant(s,time,usingPad?labels[usingPad].E:'E',glove.pose(s,cam,dt,lever,reel))
 port.material.opacity=.72+.28*Math.sin(time*4)
}
const controls=voyage(scene,hull,cam,stand,world.position)
const coolantPool=reservoir(),wake=wakeField()
const impeller=hull.getObjectByName('Coolant impeller')!
const spill=quenching(vapor,wake)
let pumpRate=0
const contactMap=new T.DataTexture(wake.pack(),cells,cells,T.RGFormat,T.UnsignedByteType)
contactMap.magFilter=contactMap.minFilter=T.LinearFilter
contactMap.needsUpdate=true
u.wakeMap.value=contactMap
function contact(dt:number){
 const target=launching(s)?u.splash.value*4:1.03+Math.abs(u.thrust.value)*5.3+u.sea.value.w*2.9
 pumpRate+=(target-pumpRate)*(1-Math.exp(-dt*3.95))
 impeller.rotation.z=(impeller.rotation.z+pumpRate*dt)%(2*Math.PI)
 const h=controls.hydro
 const roll=hull.rotation.z,pitch=hull.rotation.x
 const slam=Math.min(1,Math.max(h.slam,s.kick,s.impact,u.splash.value))
 const action=coolantPool.advance({roll,pitch,accel:h.accel,lateral:h.lateral,slam},dt)
 u.slosh.value.fromArray(coolantPool.field)
 u.contactPose.value.set(roll,pitch,slam,action)
 if(launching(s)||s.ending>=0){
   if(wake.active)wake.reset()
 }else if(wake.advance({x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,slam},dt)&&wake.active){
   wake.pack()
   contactMap.needsUpdate=true
 }
 u.wakeFrame.value.set(wake.x,wake.z,1/wakeWidth,wake.active?1:0)
 if(s.intro>=launch.touchdown&&s.ending<0&&tuning.spill>0){
   const m=u.slosh.value
   spill.update({x:hull.position.x,y:hull.position.y,z:hull.position.z,yaw:s.yaw,roll,pitch,
     speed:s.speed,accel:h.accel,lateral:h.lateral,slam,side:m.x-m.z,aft:m.y-m.w,motion:action,
     amount:s.foot?0:tuning.spill},dt,canvas.height,tuning.steam,pan=>{
       if(!s.foot&&on)sound?.cue('sizzle',pan,.45)
     })
 }else if(u.chillFrame.value.w||u.coolantRun.value.z)spill.reset()
}
const atmosphere=weather(vapor)
const sparks=createSparks(vapor)
const pool=hull.children.find(o=>o instanceof T.Mesh&&o.material===water)!
water.transparent=true
pool.renderOrder=-1
world.onBeforeRender=pool.onBeforeRender=pipeline.capture
vapor.traverse(o=>{if(o instanceof T.Mesh&&o.material.uniforms?.birth)o.onBeforeRender=pipeline.capture})
sea.renderOrder=2
const stars=scene.children.find(o=>o instanceof T.Mesh&&o.material===sky)!
stars.renderOrder=3
stars.layers.enable(1)
const simplified=world.children.filter(o=>o.userData.omitInMirror)
const reflect=reflectionPass(renderer,scene,cam,[sea,pool,vapor,finale.group,...simplified],pipeline.hdr)
const s=start(),keys=new Set<string>()
let on=false,sound:ReturnType<typeof ambience>|undefined
let radio:ReturnType<typeof comms>|undefined
let standby=true,preferSound=true
const begin=el('begin'),skip=el('skip'),captions=el('transmission')
function radioSync(){
 radio?.sync(s.intro,on&&!standby&&!guide.open&&pageFocused&&!document.hidden)
}
function beginBriefing(){
 if(!standby||!launching(s))return
 standby=false
 if(preferSound&&!on)el('audio').click()
 keys.clear()
 panel.hidden=true
 begin.blur()
}
begin.onclick=beginBriefing
skip.onclick=()=>{press('Space');skip.blur()}
function mix(){
 sound?.levels(tuning.volume/100,tuning.rain/100,tuning.fire/100)
 radio?.width(tuning.width/100)
}
function audioFocus(){
 const paused=guide.open||document.hidden||!pageFocused
 sound?.pause(paused)
 radioSync()
}
function boil(x:number,z:number,level:number){
 if(!sound||!on||s.intro<launch.touchdown||s.ending>=0)return
 const m=cam.matrixWorld.elements
 const dx=x-cam.position.x,dz=z-cam.position.z
 const pan=(dx*m[0]+dz*m[2])/Math.max(1,Math.hypot(dx,dz))
 sound.cue('boil',.91*pan,level)
}
el('audio').onclick=()=>{
 sound??=ambience()
 radio??=comms(sound)
 on=!on
 preferSound=on
 mix()
 sound.set(on)
 audioFocus()
 el('audio').textContent=on?'Sound on':'Sound off'
 el('audio').setAttribute('aria-pressed',String(on))
 el('audio').blur()
}
const panel=document.querySelector('aside')!
el('tools').onclick=()=>{panel.hidden=!panel.hidden;el('tools').blur()}
const defaults={...tuning}
const holdControl=el('hold') as HTMLInputElement,steadyControl=el('steady') as HTMLInputElement
holdControl.onchange=()=>{tuning.hold=Number(holdControl.checked)}
steadyControl.onchange=()=>{tuning.motion=steadyControl.checked?0:1;sliders()}
function sliders(){
 mix()
 steadyControl.checked=tuning.motion===0
 holdControl.checked=!!tuning.hold
 el('sliders').replaceChildren()
 function add(k:keyof typeof tuning,name:string,min:number,max:number,inc:number){
   const label=document.createElement('label')
   const input=document.createElement('input'),value=document.createElement('output')
   Object.assign(input,{type:'range',min,max,step:inc,value:tuning[k]})
   value.textContent=k==='preview'&&input.value==='-1'?'Auto':input.value
   input.oninput=()=>{
     bayDirty=true
     tuning[k]=Number(input.value)
     value.textContent=k==='preview'&&input.value==='-1'?'Auto':input.value
     if(k==='motion')steadyControl.checked=tuning.motion===0
     if(k==='resolution')resize()
     if(k==='rain'||k==='volume'||k==='fire'||k==='width')mix()
     meter.reset()
   }
   label.append(name,input,value);el('sliders').append(label)
 }
 add('heat','Foot heat %/s',0,12,.1)
 add('cooling','Cooling %/s',5,60,1)
 add('speed','Speed m/s',3,16,1)
 add('drop','Drop span m',20,110,5)
 add('steam','Steam',0,2,.1)
 add('glow','Lava glow',.2,2,.1)
 add('reflections','Reflections',0,1,.01)
 add('resolution','Resolution',.45,1,.05)
 add('waves','Lava swell',0,1.5,.1)
 add('embers','Embers',0,1,.1)
 add('exposure','Exposure',.6,1.6,.02)
 add('bloom','Bloom',0,.45,.01)
 add('bounce','Lava bounce',0,2,.1)
 add('refraction','Refraction',0,1,.05)
 add('volume','Volume %',0,100,1)
 add('rain','Rain %',0,100,1)
 add('evaporation','Boil intensity',.25,2,.05)
 add('boostFactor','NOS multiplier',1.25,2.5,.25)
 add('preview','Sea preview',-1,4,1)
 add('motion','Deck motion',0,1.25,.05)
 add('current','Whirlpool pull',0,1,.05)
 add('fire','Fire %',0,100,1)
 add('width','Briefing width %',0,100,1)
 add('spill','Coolant splash',0,1.5,.1)
}
sliders()
function preset(id:string,options:Partial<typeof tuning>){
 el(id).onclick=()=>{
   Object.assign(tuning,options)
   sliders();resize();meter.reset()
   el(id).blur()
 }
}
preset('defaults',defaults)
preset('eco',{resolution:.55,reflections:0,refraction:0,bloom:0})
preset('balanced',{resolution:.75,reflections:.5,refraction:.65,bloom:.14})
preset('detail',{resolution:1,reflections:defaults.reflections,refraction:1,bloom:defaults.bloom})
function interact(code:string){
 const before=count(s),foot=s.foot,linked=s.tethered,taps=s.taps
 action(s,code)
 if(!launching(s)&&standby)standby=false
 if(!launching(s))radio?.stop()
 if(foot!==s.foot)keys.clear()
 if(!linked&&s.tethered)sound?.cue('attach')
 if(code==='KeyR'||code==='KeyX'||(code==='KeyG'&&s.path.length)||foot!==s.foot)controls.recenter()
 if(s.taps>taps)sound?.cue('ratchet')
 if(before<count(s)&&code==='KeyE')controls.impact(s)
 if(before!==count(s)&&code==='KeyE')sound?.chime(s.fields[s.site])
 if(!launching(s)&&(code==='KeyX'||(code==='KeyF'&&foot!==s.foot)))sound?.cue('splash',0,code==='KeyX'?.82:.32)
}
let pointerX=0,pointerY=0,travel=0
const pick=new T.Raycaster()
canvas.onpointerdown=e=>{
 usingPad=null
 pointerX=e.clientX;pointerY=e.clientY;travel=0
 canvas.setPointerCapture(e.pointerId)
 if(summit(s)&&onStation(e)&&e.button===0){
   keys.add('Lever')
   interact('KeyE')
 }
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>keys.delete('Lever')
canvas.onpointermove=e=>{
 if(canvas.hasPointerCapture(e.pointerId)&&!launching(s)){
   const dx=e.clientX-pointerX,dy=e.clientY-pointerY
   travel+=Math.hypot(dx,dy)
   if(travel>3&&!keys.has('Lever'))controls.drag(dx,dy,s)
   pointerX=e.clientX;pointerY=e.clientY
 }
}
function onStation(e:MouseEvent){
 if(!summit(s)&&!atPort(s))return false
 pick.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam)
 return pick.intersectObject(summit(s)?stand:reel).length>0
}
canvas.onclick=e=>{if(atPort(s)&&travel<=3&&e.detail===1&&onStation(e))interact('KeyE')}
canvas.ondblclick=e=>{if(!onStation(e))controls.recenter(s)}
const tracker=padTracker()
const guide=el('guide') as HTMLDialogElement
const padButton=el('pad')
let usingPad:Layout|null=null,connected=false,pageFocused=true,stopDrive=false
function showGuide(show:boolean){
 keys.clear()
 if(show){
   resetStarter(s)
   panel.hidden=true
   el('comfort').querySelectorAll('span').forEach((span,i)=>{
     const key=usingPad?(usingPad==='ps'?['□','△']:['X','Y'])[i]+'  ':''
     span.textContent=key+['Hold to crank','Steady decks'][i]
   })
   if(!guide.open)guide.showModal()
 }else{
   guide.close()
   padButton.blur()
 }
 audioFocus()
}
padButton.onclick=()=>showGuide(true)
el('resume').onclick=()=>showGuide(false)
guide.oncancel=e=>{e.preventDefault();showGuide(false)}
const replay=el('replay')
el('restart').onclick=()=>press('KeyR')
function press(code:string){
 if(code==='Enter'&&standby){beginBriefing();return}
 if(s.ending===finaleSeconds&&(code==='Enter'||code==='Space'))code='KeyR'
 if(code==='KeyR'){
   keys.clear()
   time=0;lastMirror=-1;finished=false
   wake.reset();coolantPool.reset();spill.reset();pumpRate=impeller.rotation.z=0
   radio?.stop()
   standby=bayDirty=true
   replay.hidden=true
   document.querySelector('main')!.hidden=false
 }
 if(s.ending>=0&&code!=='KeyR')return
 if(code==='KeyH')document.querySelector('main')!.hidden=!document.querySelector('main')!.hidden
 if(code==='KeyT')el('tools').click()
 if(code==='KeyM')el('audio').click()
 if(code==='KeyQ'&&s.foot)controls.recenter()
 if(code==='KeyL'&&!s.foot&&!launching(s))controls.observe()
 if(code==='KeyV'&&!launching(s)&&(!s.foot||summit(s)||controls.viewingFlow()))controls.changeView(s,world.position)
 interact(code)
}
window.onkeydown=e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return
 if(e.code==='KeyP'&&s.ending<0){showGuide(!guide.open);return}
 if(guide.open)return
 if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'))return
 if(e.code==='Space')e.preventDefault()
 usingPad=null
 keys.add(e.code)
 press(e.code)
}
window.onkeyup=e=>keys.delete(e.code)
window.onblur=()=>{
 resetStarter(s)
 keys.clear()
 pageFocused=false
 audioFocus()
 tracker.suspend()
 if(usingPad&&s.ending<0)showGuide(true)
}
window.onfocus=()=>{pageFocused=true;bayDirty=true;audioFocus()}
document.addEventListener('visibilitychange',audioFocus)
function gamepad(dt:number){
 if(!pageFocused||document.hidden)return neutral
 const pad=tracker.poll(getPads(),dt)
 if(connected!==pad.connected||pad.lost){
   connected=pad.connected
   padButton.classList.toggle('connected',connected)
   el('padStatus').textContent=connected?'Controller connected · '+(pad.layout==='ps'?'PlayStation':'Standard layout'):'Controller disconnected. Reconnect or resume using the keyboard.'
 }
 if(pad.lost&&usingPad){
   usingPad=null
   if(s.ending<0)showGuide(true)
   return neutral
 }
 if(pad.active)usingPad=pad.layout
 const tap=pad.pressed
 if(guide.open){
   if(tap(2))holdControl.click()
   if(tap(3))steadyControl.click()
   if(tap(9)||tap(1)||tap(0))showGuide(false)
   return neutral
 }
 if(pad.reset||s.ending===finaleSeconds&&tap(0)){
   keys.clear()
   press('KeyR')
   document.querySelector('main')!.hidden=false
   tracker.suspend()
   return neutral
 }
 if(s.ending>=0)return neutral
 if(tap(9)){showGuide(true);return neutral}
 if(tap(4))press('KeyH')
 if(launching(s)){
   if(tap(1))press('Space')
   else if(tap(0))standby?beginBriefing():press('Space')
   return neutral
 }
 if(tap(0)){
   const before=s.foot
   press(!s.foot&&complete(s)?'Enter':'KeyF')
   if(before!==s.foot||s.ending>=0){
     keys.clear()
     stopDrive=true
     return neutral
   }
 }
 if(tap(2))press(s.foot?'KeyE':'KeyL')
 if(tap(3))press('KeyG')
 if(tap(5))press('KeyV')
 if(tap(1))s.foot?press('KeyQ'):controls.recenter()
 if(tap(11))controls.recenter(s)
 const {lookX,lookY}=pad.input
 if(lookX||lookY)controls.drag(lookX*dt*540,lookY*dt*425,s)
 if(!pad.input.drive&&!pad.input.steer)stopDrive=false
 return stopDrive?{...pad.input,drive:0,steer:0}:pad.input
}

const instruments=suit()
const marker=el('marker'),boatHint=el('hint').innerHTML
const number=(index:number)=>String(index+1).padStart(2,'0')
const pip=sites.map((_,i)=>{
 const node=document.createElement('span')
 node.textContent=number(i)
 el('progress').append(node)
 return node
})
const bearing=new T.Vector3()
let lastHint='',lastPrompt=''
function hud(){
 const heat=Math.floor(s.heat),intro=launching(s),top=summit(s)
 const seconds=remaining(s),target=destination(s),active=s.fields[s.site],all=complete(s)
 const critical=s.foot&&seconds<=(s.walk/stairs.rate+4)
 const screen=document.querySelector('main')!
 screen.classList.toggle('cinema',s.ending>=0)
 screen.classList.toggle('briefing',intro)
 screen.classList.toggle('standby',intro&&standby)
 el('skipLabel').textContent=standby?'Skip to helm':'Skip'
 el('launchUI').hidden=!intro
 if(intro){
   begin.hidden=!standby
   el('launchLine').hidden=!standby
   const control=usingPad?labels[usingPad].F:'Enter'
   el('startKey').textContent=control
   el('skipKey').textContent=usingPad?labels[usingPad].Q:'Space'
   const line=captionAt(s.intro)
   captions.hidden=!line||standby
   if(el('line').textContent!==line)el('line').textContent=line
   el('playText').textContent=preferSound?'Play briefing with sound':'Play briefing muted'
 }
 const signal=el('rescue')
 signal.hidden=screen.hidden||s.ending<rescueStart+.75||s.ending>rescueEnd+.35
 if(!signal.hidden)signal.style.opacity=String(ramp(s.ending,rescueStart+.75,rescueStart+1.65)*(1-ramp(s.ending,rescueEnd-.36,rescueEnd+.35)))
 if(s.ending>=0){
   panel.hidden=true
   if(s.ending===finaleSeconds&&replay.hidden){
     replay.hidden=false
     el('restart').focus({preventScroll:true})
   }
   return
 }
 el('progress').hidden=intro
 el('progress').setAttribute('aria-label',count(s)+' of 4 projectors active')
 pip.forEach((node,i)=>{
   node.classList.toggle('lit',s.fields[i])
   node.classList.toggle('selected',i===(s.foot?s.site:target))
 })
 el('heat').textContent=heat+'%'
 el('bar').style.width=heat+'%'
 el('bar').style.background=critical?'#ff7746':'#71f8ff'
 el('heatMode').textContent=s.foot?s.tethered?s.coolant<1?'Filling':'Cable linked':atPort(s)?'Port cooling':'Unlinked':'Water cooling'
 const sway=network[s.site].deck.rotation
 instruments(s,Math.hypot(sway.x,sway.z)*180/Math.PI)
 const bearingArrow=el('stairBearing')
 bearingArrow.hidden=!s.foot||atPort(s)||top
 if(!bearingArrow.hidden){
   const back=active||!s.tethered
   const delta=s.footYaw+s.walk*stairs.angle-(back?-1.57:1.57)
   el('courseArrow').style.transform='rotate('+delta+'rad)'
   el('courseTarget').textContent=back?'Boat':'Lever'
 }
 const timer=el('timer')
 timer.hidden=!s.foot||s.tethered||atPort(s)
 timer.classList.toggle('danger',critical)
 if(s.foot)timer.textContent=Number.isFinite(seconds)?'Overheat in '+Math.ceil(seconds)+' s':'Heat disabled'
 el('mode').textContent=s.foot?'Elevation':intro?'Carrier':'Motorboat'
 el('unit').textContent=s.foot||intro?'m':'m/s'
 el('speed').textContent=(s.foot?cam.position.y-1.59:intro?Math.max(0,hull.position.y):Math.abs(s.speed)).toFixed(1)
 const nitrous=el('nitrous')
 nitrous.hidden=s.foot||intro
 if(!nitrous.hidden){
   const percent=Math.round(s.nos*100)
   el('boostKey').textContent=usingPad?'L3':'Shift'
   el('boostLabel').textContent=s.boostLock?'Release':s.boost?'Boost':'NOS'
   el('boostPct').textContent=percent+'%'
   el('boostBar').style.width=percent+'%'
   nitrous.classList.toggle('firing',s.boost)
   nitrous.classList.toggle('locked',s.boostLock)
 }
 const id=number(s.site)+' · '+stationNames[s.site]
 let warning=false
 let phase='Projectors  ·  '+count(s)+' / 4',prompt='Approach port '+number(target),hint=boatHint
 const watching=!s.foot&&controls.viewingFlow(),survey=controls.survey()
 if(intro){
   phase='Solar descent'
   prompt=s.intro<launch.unlock?'Mission briefing':s.intro<20.11?'Opening the launch bay':'Launching the skiff'
   hint='<kbd>Space</kbd> Skip arrival'
 }else if(s.timer>0)prompt=s.notice
 else if(s.foot){
   phase=id+(active?'  /  Active':'  /  Offline')
   const direction=facingDown(s)?'up':'down'
   const look='<kbd>WASD</kbd> Move &nbsp; Drag to look'
   const turn='<kbd>Q</kbd> Face '+direction
   hint=look+' &nbsp; '+turn
   if(top){
     prompt=active?'Hold <kbd>E</kbd> Shut down':s.prime===1?'Tap <kbd>E</kbd> Start drive · '+s.taps+' / '+strokes:'Hold <kbd>E</kbd> Prime projector'
     if(s.prime===1&&!s.taps)prompt='Release, then tap <kbd>E</kbd> × '+strokes
     if(!active&&s.prime===1&&tuning.hold)prompt='Hold <kbd>E</kbd> to crank · '+s.taps+' / '+strokes
     if(all)phase='4 / 4 active · Return to the boat'
     hint=!active&&s.prime===1?(tuning.hold?'Keep holding to spin up the turbine':'Keep tapping to spin up the turbine'):'<kbd>V</kbd> View '+(controls.viewingFlow()?'lever':'flow')+' &nbsp; '+turn+' &nbsp; Drag to look'
     if(active&&!s.prime){
       prompt=facingDown(s)?'Walk down to the boat':'<kbd>Q</kbd> Face down the stairs'
       hint='<kbd>V</kbd> View '+(controls.viewingFlow()?'lever':'flow')+' &nbsp; Hold <kbd>E</kbd> Shut down'
     }
   }else if(atPort(s)){
     phase=id+' · Cooling port'
     prompt=!s.tethered?'<kbd>E</kbd> Attach coolant cable':active?'<kbd>F</kbd> '+(all?'Board to finish':'Board the boat'):s.coolant<1?'Filling suit · '+Math.floor(100*s.coolant)+'%':'Coolant linked · Climb to the lever'
     hint=look+' &nbsp; <kbd>F</kbd> Board'
   }else if(!s.tethered)prompt='No cable · Return to the coolant port'
   else if(active)prompt='Return to the boat'
   else if(s.walk>=stairs.steps)prompt='Follow the gallery to the lever'
   else prompt='Spiral staircase  ·  '+Math.floor(s.walk)+' / '+stairs.steps
   if(s.tethered&&!top&&!atPort(s)){
     const event=deckEvent(s)
     warning=event.warning||event.impulse>.2
     if(warning&&s.site===3)prompt=event.warning?'Stop moving to brace':event.brace>.12?'Footing lost · Steady yourself':'Ballast shift · Hold still'
     if(warning&&s.site===2)phase=id+(event.warning?' · Eruption imminent':' · Surge')
   }
   if(controls.viewingFlow()&&!top)hint='<kbd>V</kbd> View stairs &nbsp; '+hint
 }else if(survey){
   phase=survey===1?'Solar survey  ·  01 / 02':'Lunar orbit  ·  02 / 02'
   prompt=survey===1?'Sunspots and whirlpools':'Earth and Moon'
   hint='<kbd>L</kbd> '+(survey===1?'Lunar orbit':'Return to helm')+' &nbsp; Drag to look'
 }else if(watching){
   phase='Water world'
   prompt='Reefs of Atlantis'
   hint='<kbd>V</kbd> Return to helm &nbsp; Drag to look'
 }else if(all){
   prompt='<kbd>Enter</kbd> Watch the horizon'
   hint='All projectors active'
 }else if(docked(s)&&!active&&!s.path.length){
   phase=id+' · Cooling port'
   prompt='<kbd>F</kbd> Step ashore'
   hint='Tap <kbd>E</kbd> ashore to attach the coolant cable'
 }else if(s.path.length){
   phase='Guide · '+number(target)+' · '+stationNames[target]+(s.alert?' · Jet ahead':'')
   prompt='Hold <kbd>W</kbd> to reach the cooling port'
   hint='<kbd>G</kbd> Cancel assist &nbsp; <kbd>A</kbd> <kbd>D</kbd> Steer manually'
 }else{
   prompt='<kbd>G</kbd> Guide to '+number(target)+' · '+stationNames[target]
   if(s.alert)phase='Lava jet · Steer clear or wait'
   else if(currentAt(s.x,s.z,u.sea.value.y,tuning.current,s.seaTime).inside)phase='Whirlpool · Throttle to exit'
   if(Math.abs(s.speed)<1)hint+=' &nbsp; <kbd>V</kbd> Ocean &nbsp; <kbd>L</kbd> Survey'
   else hint='<kbd>A</kbd> <kbd>D</kbd> Steer &nbsp; Drag to look'
   if(active&&docked(s))hint='<kbd>A</kbd> <kbd>D</kbd> Turn &nbsp; <kbd>S</kbd> Reverse &nbsp; <kbd>F</kbd> Revisit '+number(s.site)
 }
 if(!intro&&!s.foot&&!s.timer&&!all&&!survey&&!watching&&!docked(s)){
   const cue=crossingCue(s,u.sea.value.y,tuning.current)
   if(cue){
     phase=cue.phase;warning=cue.warning
     prompt=cue.hint
     hint=s.path.length?'<kbd>W</kbd> Throttle &nbsp; <kbd>G</kbd> Cancel assist':'<kbd>W</kbd> Throttle &nbsp; <kbd>A</kbd> <kbd>D</kbd> Steer'
   }
 }
 el('phase').classList.toggle('warn',warning)
 if(usingPad){prompt=padHint(prompt,usingPad);hint=padHint(hint,usingPad)}
 if(tuning.preview>=0&&!intro)phase+=' · Test sea '+tuning.preview+' / 4'
 el('phase').textContent=phase
 if(lastPrompt!==prompt){el('prompt').innerHTML=prompt;lastPrompt=prompt}
 if(lastHint!==hint){el('hint').innerHTML=hint;lastHint=hint}
 marker.hidden=!!survey||watching||intro||s.foot||all||(docked(s)&&!active&&!s.path.length)
 if(!marker.hidden){
   const {x,z}=sites[target]
   const p=bearing.set(x,1.88,z+6.46).applyMatrix4(cam.matrixWorldInverse)
   const behind=p.z>=0,side=p.x>=0?1:-1
   p.applyMatrix4(cam.projectionMatrix)
   const edge=behind||Math.abs(p.x)>.86
   const left=edge?50+43*side:50+50*p.x
   marker.style.left=left+'%'
   marker.style.top=(edge?48:T.MathUtils.clamp(51-50*p.y,22,68))+'%'
   marker.classList.toggle('flip',left>68||(target===0&&left>34))
   el('range').textContent=(edge&&side<0?'←  ':'')+number(target)+' · '+Math.round(distance(s,target))+' m'+(edge&&side>0?'  →':'')
 }
}
let finished=false,previous=performance.now(),time=0,lastMirror=-1
const movie=walkthrough?screening(canvas,()=>{
 standby=false
 keys.clear()
 if(!on)el('audio').click()
 controls.recenter()
 wake.reset();coolantPool.reset();spill.reset()
 lastMirror=-1
 return sound!
},()=>radio?.stop(),s,controls,world,cam,keys,interact):undefined
const origin=new T.Vector3(0,23,0)
const recoil=new T.Vector3()
function frame(now:number){
 // The first rAF timestamp can predate the end of scene construction.
 let dt=T.MathUtils.clamp((now-previous)/1000,0,.25)
 previous=now
 // Keep sampling during pause and on the final black frame for pad restart.
 if(movie?.idle()){requestAnimationFrame(frame);return}
 const pad=movie?neutral:gamepad(dt)
 if(guide.open||s.ending===finaleSeconds&&finished){requestAnimationFrame(frame);return}
 finished=s.ending===finaleSeconds
 // The briefing waits on a still frame. Keep the controller live while the
 // GPU rests, and refresh the image after a resize or a settings change.
 if(!movie&&launching(s)&&(!pageFocused||document.hidden||standby)){
   if(!bayDirty&&!meter.active()){
     if(standby)hud()
     requestAnimationFrame(frame)
     return
   }
   dt=0
 }
 bayDirty=false
 meter.begin()
 // Opening the lock starts the exterior weather clock. Skipping the
 // briefing still takes the pilot straight to the original launch time.
 if(!launching(s)||s.intro>=launch.unlock)time+=dt
 const beforeEnd=finaleClock(s.ending),wasImpact=s.impact,wasKick=s.kick
 const foot=s.foot,pace=s.pace,arrival=s.intro,wasActive=s.fields[s.site],priorTaps=s.taps
 const previousImpulse=foot?deckEvent(s).impulse:0
 // Substeps avoid tunneling past the dock on slower renderers.
 if(movie){
   time=movie.advance(dt)
   if(time<lastMirror)lastMirror=-1
 }else for(let left=dt;left>0;left-=1/60)step(s,keys,Math.min(1/60,left),pad)
 const end=finaleClock(s.ending)
 const hit=s.foot?deckEvent(s).impulse:0
 if(!movie&&foot&&s.foot&&!wasActive&&s.fields[s.site])controls.impact(s)
 if(foot!==s.foot){keys.clear();controls.recenter();if(connected)tracker.suspend()}
 if(on&&sound){
   if(wasImpact<.1&&s.impact>.32||wasKick<.15&&s.kick>.22)sound.cue('splash',0,.6)
   if(beforeEnd<8.1&&end>=8.1)sound.cue('boil',0,1)
   if(beforeEnd<20.5&&end>=20.5)sound.cue('splash',0,.7)
   if(beforeEnd<rescueStart&&end>=rescueStart)sound.cue('answer',0,.85)
   if(previousImpulse<.5&&hit>=.5)sound.cue('ballast',0,s.site===3?.89:.57)
   if(!movie&&foot&&s.foot&&s.taps>priorTaps)sound.cue('ratchet')
   if(!movie&&foot&&s.foot&&wasActive!==s.fields[s.site])sound.chime(!wasActive)
   if(movie)sound.levels(tuning.volume/100*movie.volume(),tuning.rain/100,tuning.fire/100)
   sound.briefing(s.intro)
   radioSync()
   radio?.foley(arrival,s.intro)
   if(!movie&&foot&&!s.foot)sound.cue('overheat')
   if(s.foot&&Math.floor(pace/1.14)!==Math.floor(s.pace/1.14))sound.cue('step',0,.78)
 }
 u.time.value=time;u.glow.value=tuning.glow
 network.forEach(({deck},i)=>floatDeck(deck,s,i))
 sharks(s,dt,canvas.height,(pan,impact)=>sound?.cue(impact?'splash':'breach',pan,.85))
 const retreat=s.retreat
 u.strain.value=s.ending>=0?5.3*Math.sin(s.ending*1.82)*Math.exp(-s.ending*.39):0
 world.position.set(122,302,-245).lerp(origin,.062*Math.min(1,time/65)-retreat*.79)
 // Residual motion is perpendicular to the ocean's outward drift.
 // The first impulse arrives with the beam, then damps under gravity.
 for(let i=0;i<4;i++)if(s.fields[i]){
   const age=Math.max(0,s.ages[i]-contactTime)
   const a=Math.sin(age*2.67)*Math.exp(-age*.69)*9.1*driveGain(s)
   world.position.addScaledVector(recoil.set(i%2?-.72:.71,.65,-.52),a)
 }
 controls.update(s,time,dt,keys,network[s.site].deck,pad.steer,pad.drive)
 movie?.pose()
 contact(dt)
 debris(s)
 plasma(canvas.height,tuning.embers)
 approach(s,canvas.height)
 finale.update(end,cam,canvas.height)
 sleeves.visible=!s.foot&&!controls.survey()
 skyMotion(time,s.ending)
 infall(end,cam)
 projectors(time,dt)
 const open=s.intro>=launch.unlock
 sea.visible=world.visible=vapor.visible=open
 const storm=open?atmosphere(time+s.boilOffset,cam.position,canvas.height,retreat,!s.foot&&controls.viewingFlow(),world.position,boil):0
 const age=s.ages[s.site]
 const engine=s.fields[s.site]?Math.max(.07,(s.foot?.28:.12)+.72*Math.exp(-age*.51)):startingPower(s)
 if(on&&sound){
   const current=currentAt(s.x,s.z,u.sea.value.y,tuning.current,s.seaTime)
   const pressure=s.fields[s.site]?driveGain(s)*(.61*Math.exp(-age*3)+.49*Math.exp(-Math.abs(age-contactTime)*3)):0
   const load=Math.max(pressure,hit*.78,s.brace,s.kick,s.impact*.7,Math.hypot(current.x,current.z)/14)
   const axis=cam.matrixWorld.elements
   const ear=controls.survey()||controls.viewingFlow()?hull.position:cam.position
   sound.fire({intro:s.intro,atSea:s.atSea,end,rough:u.sea.value.y,
     x:ear.x,y:ear.y,z:ear.z,rightX:axis[0],rightZ:axis[2],speed:s.speed,kick:s.kick})
   sound.update(s.speed,end,s.foot,storm,u.sea.value.w,u.sea.value.y*tuning.waves,engine,load,s.ending)
 }
 sparks(time,hull,canvas.height,()=>{if(!s.foot)sound?.sizzle()},s.intro>=launch.touchdown&&s.ending<0)
 if(!movie)hud()
 u.reflection.value=tuning.reflections
 if(controls.survey()===2||s.ending>=rescueStart&&end<cut)u.reflection.value=0
 if(u.reflection.value>0&&(launching(s)||time-lastMirror>=1/24)){
   reflect(s.foot||end>=0&&end<cut?0:hull.position.y+.59)
   lastMirror=time
 }
 pipeline.render(scene,cam,end)
 movie?.draw()
 meter.end()
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
