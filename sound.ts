import {rescueStart,rescueEnd} from './rescue'
import {fireMix} from './fire'
import {makeCues,type CueName} from './cues'

const unit=(n:number)=>Math.max(0,Math.min(1,n))
function ease(n:number){
 const t=unit(n)
 return t*t*(3-2*t)
}

// Short, rising resonances as pockets of gas break the surface. Much smaller,
// higher pockets make soft drops. Write across the seam so no tail gets cut.
function texture(ctx:BaseAudioContext,kind:'air'|'lava'|'rain'){
 const rate=16000,seconds=kind==='air'?7.37:kind==='lava'?13.17:9.43
 const b=ctx.createBuffer(2,Math.round(rate*seconds),rate)
 let seed=b.length
 function random(){
   seed=Math.imul(seed,1664525)+1013904223>>>0
   return seed/4294967296
 }
 if(kind==='air'){
   for(let channel=0;channel<2;channel++){
     const data=b.getChannelData(channel)
     for(let i=0;i<data.length;i++){
       seed=Math.imul(seed,1664525)+1013904223|0
       data[i]=seed/2147483648
     }
   }
   return b
 }

 // Reuse a bank of different-size bubbles so enabling sound doesn't have
 // to synthesize every one of the hundreds of drops from scratch.
 const wet=kind==='rain'
 const bank=Array.from({length:21},(_,n)=>{
   const size=(n+random())/21,freq=wet?900+size*1750:145+size*390
   const wave=new Float32Array(Math.round(rate*(wet ? .026 : .15)*(1.25-size*.7)))
   let phase=0
   for(let i=0;i<wave.length;i++){
     const t=i/wave.length,tail=1-t
     phase+=2*Math.PI*freq*(1+.31*t)/rate
     wave[i]=t*tail*tail*tail*tail*tail*14*(Math.sin(phase)+(random()-.5)*(wet ? 1.6 : .49))
   }
   return wave
 })
 for(let channel=0;channel<2;channel++){
   const data=b.getChannelData(channel)
   for(let n=0;n<seconds*(wet?38:7);n++){
     let k=Math.floor(random()*data.length)
     const wave=bank[Math.floor(random()*bank.length)],amp=.12+.55*random()**2
     for(let i=0;i<wave.length;i++){
       data[k++]+=amp*wave[i]
       if(k===data.length)k=0
     }
   }
 }
 return b
}

export function ambience(ctx:AudioContext|OfflineAudioContext=new AudioContext()){
 function gain(level:number){
   const n=ctx.createGain()
   n.gain.value=level
   return n
 }
 function filter(type:BiquadFilterType,hz:number,q=0){
   const f=ctx.createBiquadFilter()
   f.type=type
   f.frequency.value=hz
   f.Q.value=q
   return f
 }
 function loop(buffer:AudioBuffer,offset=0){
   const source=ctx.createBufferSource()
   source.buffer=buffer
   source.loop=true
   source.start(0,offset)
   return source
 }
 function tone(hz:number,wave?:PeriodicWave){
   const osc=ctx.createOscillator()
   if(wave)osc.setPeriodicWave(wave)
   osc.frequency.value=hz
   osc.start()
   return osc
 }
 function modulate(param:AudioParam,hz:number,depth:number){
   tone(hz).connect(gain(depth)).connect(param)
 }
 // Set targets only when input actually changes. The audio clock keeps
 // slewing smoothly between simulation updates even at low frame rates.
 const targets=new WeakMap<AudioParam,number>()
 function glide(param:AudioParam,value:number,seconds:number){
   if(targets.get(param)===value)return
   targets.set(param,value)
   param.setTargetAtTime(value,ctx.currentTime,seconds)
 }

 const bus=gain(1),space=gain(1),fade=gain(1),volume=gain(.6),gate=gain(0)
 const safety=ctx.createDynamicsCompressor()
 safety.threshold.value=-6
 safety.knee.value=5
 safety.ratio.value=12
 safety.attack.value=.003
 safety.release.value=.17
 bus.connect(space)
 // Dark, asymmetric early reflections from the hull and nearby structures.
 const send=filter('lowpass',1900)
 bus.connect(send)
 for(const [seconds,pan,level] of [[.041,-.72,.108],[.067,.73,.083],[.128,-.18,.041]]){
   const delay=ctx.createDelay(.15),side=ctx.createStereoPanner()
   delay.delayTime.value=seconds
   side.pan.value=pan
   send.connect(delay).connect(side).connect(gain(level)).connect(space)
 }
 space.connect(filter('highpass',32)).connect(fade).connect(safety)
   .connect(volume).connect(gate).connect(ctx.destination)

 // Independent sections of one stereo noise buffer. Filter centres and
 // levels drift at different rates so the sea never pulses in lockstep.
 const air=texture(ctx,'air')
 const fire=fireMix(ctx,bus,air,glide)
 function bed(offset:number,hz:number,q:number,level:number,period:number,sweep:number){
   const band=filter('bandpass',hz,q),breath=gain(1),levelNode=gain(level)
   loop(air,offset).connect(band).connect(breath).connect(levelNode).connect(bus)
   modulate(band.frequency,1/period,sweep)
   modulate(breath.gain,1/(period*1.51),.27)
   return {band,level:levelNode.gain}
 }
 const sun=bed(0,86,.91,.28,11.3,21)
 // Broad pressure noise and a strained harmonic. The second partial
 // carries the motion through smaller speakers with little sub-bass.
 const undertow=bed(1.68,62,1.8,0,5.1,13)
 const body=bed(4.52,129,2.4,0,4.1,19)
 const strain=tone(45,ctx.createPeriodicWave(new Float32Array(5),new Float32Array([0,.74,.55,.28,.08])))
 const tremor=gain(0),beat=gain(.89)
 modulate(beat.gain,4.7,.1)
 modulate(strain.frequency,1.81,1.8)
 strain.connect(beat).connect(tremor).connect(bus)
 const surf=bed(2.41,337,1.12,.079,6.2,87)
 const wind=bed(5.05,785,1.7,.022,8.7,186)
 const simmer=gain(.049)
 loop(texture(ctx,'lava')).connect(filter('lowpass',950)).connect(simmer).connect(bus)

 // Rain has its own trim. Keep constant high-frequency energy very low,
 // even during a large impact. Individual droplets carry the detail.
 const rain=gain(.12),cloud=gain(.62)
 loop(texture(ctx,'rain')).connect(gain(.096)).connect(cloud)
 loop(air,3.88).connect(filter('bandpass',1510,.86)).connect(gain(.038)).connect(cloud)
 cloud.connect(filter('lowpass',2720)).connect(rain).connect(bus)

 // Hull vibration, a slightly uneven propeller and a slower wake. Higher
 // partials let the throttle read on speakers that roll off below 120 Hz.
 const rotor=ctx.createPeriodicWave(new Float32Array(8),
   new Float32Array([0,.73,.85,.52,.21,.28,.09,.09]))
 const motor=tone(48,rotor),throttle=gain(0),housing=filter('lowpass',174)
 const blades=tone(7),flutter=gain(1)
 blades.connect(gain(.13)).connect(flutter.gain)
 blades.connect(gain(.44)).connect(motor.frequency)
 modulate(motor.frequency,.49,.73)
 modulate(motor.frequency,.18,1.23)
 motor.connect(housing).connect(flutter).connect(throttle).connect(bus)
 const jet=bed(1.8,1410,.72,0,2.9,130)
 const wake=bed(1.15,300,.93,0,3.4,69)

 // The sea and engine recede under a slowly opening suspended chord.
 // Staggered entrances leave room for the beacon's last resonance.
 const glass=ctx.createPeriodicWave(new Float32Array(5),
   new Float32Array([0,1,.29,.13,.05]))
 const voices=[110,164.81,220.41,329.21,493.88].map((hz,i)=>{
   const voice=tone(hz,glass),swell=gain(1),pan=ctx.createStereoPanner(),out=gain(0)
   pan.pan.value=[0,.29,-.34,-.53,.51][i]
   modulate(voice.detune,.097+i*.023,4)
   modulate(swell.gain,.13+i*.037,.23)
   voice.connect(swell).connect(pan).connect(out).connect(bus)
   return out.gain
 })

 // Two heavy rotors slip against each other as the field locks. Higher
 // partials and the bearing noise keep the motor audible on laptop speakers.
 const winding=ctx.createPeriodicWave(new Float32Array(10),
   new Float32Array([0,1,.65,.35,.086,.19,.13,.05,.03,.07]))
 const whir=bed(3.06,480,1.9,0,3.6,111)
 const rotors=[-1,1].map(side=>{
   const coil=tone(40,winding),pan=ctx.createStereoPanner(),out=gain(0),chop=gain(1)
   const blades=tone(4)
   blades.connect(gain(.24)).connect(chop.gain)
   pan.pan.value=.48*side
   coil.connect(chop).connect(pan).connect(out).connect(bus)
   return {coil,out,blades,side}
 })
 let enabled=false,paused=false,lastSide=1
 function open(){
   const audible=enabled&&!paused
   if(audible&&'close' in ctx&&ctx.state!=='running'&&ctx.state!=='closed')void ctx.resume()
   glide(gate.gain,audible?1:0,audible ? .065 : .018)
 }
 const play=makeCues(ctx,bus)
 function cue(name:CueName,pan=0,strength=1){
   if(enabled&&!paused)play(name,pan,strength)
 }
 function update(speed:number,end:number,foot:boolean,storm:number,boost=0,rough=0,engine=0,load=0,elapsed=-1){
   const drive=Math.tanh(Math.abs(speed)/13)
   const breaker=ease((end-9)/11)*(1-ease((end-22)/6))
   const weather=unit(storm+breaker),shadow=ease((end-21)/11)
   // Cut below the surface as the last drops boil off. Allow the returning
   // flare to break back through only as the view cuts to the hull.
   const submerged=ease((elapsed-rescueStart+.25)/.82)*(1-ease((elapsed-rescueEnd)/.68))
   const world=(1-.88*shadow)*(1-.86*submerged)
   glide(sun.level,(.28+.084*weather+.18*breaker)*world,.69)
   glide(surf.level,(.079+.053*weather+.047*rough+.11*breaker)*(foot ? .82 : 1)*world,.46)
   glide(wind.level,(.022+.038*weather+.01*drive)*world,.37)
   glide(simmer.gain,(foot ? .027 : .049)*world,.45)
   glide(cloud.gain,(.62+.38*weather)*world*(1-ease((end-1)/2)),.48)

   const flare=ease((end-6.4)/2.4)*(1-ease((end-10)/4))
   const undertowHit=ease((end-9.1)/4.5)*(1-ease((end-14.2)/1.7))
   const collapse=ease((end-19)/3.2)*(1-ease((end-25)/6))
   const thrust=unit(load+.23*storm+.23*engine+.7*flare+.65*undertowHit+.34*breaker+.84*collapse)
   glide(undertow.level,.12*weather+.67*thrust,.15)
   glide(body.level,.24*thrust,.095)
   glide(strain.frequency,52+14*thrust-21*collapse-11*undertowHit,.29)
   glide(tremor.gain,.052*thrust*thrust,.103)
   const rpm=unit(engine)
   for(const r of rotors){
     glide(r.coil.frequency,29+rpm*36+r.side*(.39+.73*rpm),.27)
     glide(r.blades.frequency,3+rpm*21,.18)
     glide(r.out.gain,world*rpm*.165,.16)
   }
   glide(whir.band.frequency,226+rpm*750,.23)
   glide(whir.level,world*rpm*.105,.12)
   const aboard=foot?0:1-ease(end/4)
   glide(jet.level,aboard*boost*.062,.08)
   glide(motor.frequency,48+drive*(speed<0?33:46)+boost*24,.11)
   glide(blades.frequency,6.4+drive*8,.13)
   glide(housing.frequency,168+drive*417,.13)
   glide(throttle.gain,aboard*(.025+.083*drive),.17)
   glide(wake.band.frequency,235+drive*540,.24)
   glide(wake.level,aboard*drive*.084,.43)
   voices.forEach((level,i)=>glide(level,ease((end-i*2.25)/6)*(.047-.007*i),.35))
   glide(fade.gain,1-ease((end-28)/6.3),.097)
 }
 update(0,-1,false,0)
 return {
   ctx,output:gate,radio:space,fire:fire.update,
   briefing(t:number){glide(bus.gain,.42+.58*ease((t-22.1)/1.9),.084)},
   set(on:boolean){enabled=on;open()},
   pause(value:boolean){paused=value;open()},
   levels(master:number,drops:number,flames=.75){
     fire.trim(flames)
     glide(volume.gain,unit(master),.036)
     glide(rain.gain,unit(drops),.064)
   },
   update,cue,
   sizzle(){lastSide*=-1;cue('sizzle',.37*lastSide)},
   chime(active:boolean){cue(active?'engage':'release')}
 }
}
