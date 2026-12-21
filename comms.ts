import recording from './briefing.mp3?inline'
import {launch} from './launch'
import type {ambience} from './sound'

// The entire launch mix, including the wave and strike, travels in
// the game. Decode directly into the existing mixer, without a fetch or URL.
export function comms(mixer:ReturnType<typeof ambience>){
 const {ctx,radio}=mixer
 const bytes=Uint8Array.from(atob(recording.slice(recording.indexOf(',')+1)),c=>c.charCodeAt(0))
 let audio:AudioBuffer|undefined,source:AudioBufferSourceNode|undefined
 let anchor=0
 const level=ctx.createGain()
 level.gain.value=.74
 level.connect(radio)
 // Blend a mono fold-down of the launch track
 // for players who prefer less motion.
 const stereo=ctx.createGain(),mono=ctx.createGain()
 mono.channelCount=1
 mono.channelCountMode='explicit'
 mono.gain.value=0
 mono.connect(level);stereo.connect(level)
 function width(n:number){
   stereo.gain.setTargetAtTime(n,ctx.currentTime,.024)
   mono.gain.setTargetAtTime(1-n,ctx.currentTime,.024)
 }
 const ready=ctx.decodeAudioData(bytes.buffer).then(b=>{audio=b}).catch(()=>{
   // Subtitles remain available on browsers without MPEG decoding.
   console.warn('Radio audio unavailable. Showing the subtitled briefing.')
 })
 function stop(){if(source){source.stop();source.disconnect();source=undefined}}
 function sync(time:number,play:boolean){
   if(!play||!audio||time>=Math.min(launch.end,audio.duration)||ctx.state==='suspended'){
     stop();return
   }
   if(source&&Math.abs(ctx.currentTime-anchor-time)<.24)return
   stop()
   source=ctx.createBufferSource()
   source.buffer=audio
   source.connect(stereo)
   source.connect(mono)
   anchor=ctx.currentTime-time
   source.start(ctx.currentTime,time)
 }
 // Associate each sound with one crossing, even on reduced frame rates.
 function foley(a:number,b:number){
   if(a===b||b>=launch.end)return
   const pass=(v:number)=>a<v&&b>=v
   for(const when of [.32,.78,1.23,1.71,12.41,13.14])if(pass(when))mixer.cue('step',-.56,.62)
   if(pass(1.02))mixer.cue('comms',-.21,.4)
   if(pass(launch.unlock))mixer.cue('comms',-.11,.76)
   if(pass(20.49))mixer.cue('step',-.46,.84)
   if(pass(launch.touchdown))mixer.cue('boil',-.47,.74)
 }
 return {sync,stop,foley,ready,width}
}
