import paths from './paths.cjs'
// Embed the actual offline checks so they can be inspected without WebGL.
import { readFileSync, writeFileSync } from 'node:fs'
const intro = process.argv.includes('--launch')
const audio = intro ? readFileSync('assets/briefing.mp3').toString('base64') : ''
const opening = [
  ['ready', 'Skiff bay 07', 0],
  ['enter', 'On deck', 0.52],
  ['soldier', 'Training day', 1.18],
  ['sun', 'Solar approach', 3.74],
  ['spires', 'Cooling stations', 8.01],
  ['targets', 'The four beacons', 9.77],
  ['turn', 'Whatever happens out there', 11.74],
  ['warning', 'The water planet', 13.21],
  ['earth', 'The whole Earth', 16.79],
  ['touch', 'At the switch', 18.66],
  ['press', 'Released', 18.86],
  ['doors', 'Bay doors opening', 19.29],
  ['wave', 'Breaking crest', 19.96],
  ['jolt', 'Impact', 20.32],
  ['tumble', 'Lost footing', 20.62],
  ['breach', 'Starboard breach', 20.91],
  ['catch', 'Contact', 21.24],
  ['snap', 'The jaws close', 21.49],
  ['swallowed', 'Across the bow', 21.84],
  ['dive', 'Port side', 22.16],
  ['splash', 'Splashdown', 22.65],
  ['pilot', 'You have the helm', 23.82],
]
const shots = (
  intro
    ? opening
    : [
        ['sea', 'At the helm', 'Solar sea'],
        ['gyre', 'Cinders in the current', 'Solar survey'],
        ['plume', 'At the waterline', 'Prominence'],
        ['fall', 'The liquid core', 'Descent'],
        ['boil', 'The steam front', 'Evaporation'],
        ['twist', 'Vortex wake', 'Updraft'],
        ['world', 'Atlantis and the reefs', 'Water world'],
        ['jet', 'Between the shoals', 'Approach'],
        ['brace1', 'The field opens', 'Projector 01'],
        ['hit1', 'Water displacement', 'Projector 01'],
        ['pressure', 'Spreading wave', 'Projector 01'],
        ['flow1', 'Collar and recoil', 'Projector 01'],
        ['hit4', 'Fourth impact', 'Projector 04'],
        ['flow4', 'Four pressure points', 'Projector 04'],
        ['array', 'The array', '1 s'],
        ['release', 'Deflection', '5.5 s'],
        ['eruption', 'Solar flare', '10 s'],
        ['drain', 'The sea drains away', '12.75 s'],
        ['swell', 'The front arrives', '15 s'],
        ['climbWave', 'Up the face', '18 s'],
        ['tidal', 'Tidal pull', '19.75 s'],
        ['lip', 'Under the crest', '21.25 s'],
        ['rescue', 'The pull', '23.75 s'],
        ['drawOff', 'The crest breaks apart', '25.5 s'],
        ['eclipse9', 'Infall', '28.5 s'],
        ['plunge', 'Eclipse', '32 s'],
        ['restart', 'Signal lost', '36 s'],
      ]
).map(([file, title, time]) => ({
  title,
  time,
  image: 'data:image/png;base64,' + readFileSync(paths.qa + '/' + file + '.png').toString('base64'),
}))
writeFileSync(
  intro ? paths.qa + '/Intro.html' : paths.qa + '/Scenes.html',
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'">
<title>Astra World · Playtest 20</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#05080e;color:#f7f2e5;font:15px system-ui}
main{width:min(94vw,1040px);margin:3vh auto}header,footer,nav{display:flex;align-items:center;justify-content:space-between;gap:12px}
small{letter-spacing:3px;color:#f7cf85}span{color:#a8becc;font-size:13px}
img{width:100%;max-height:70vh;object-fit:contain;display:block;margin:15px 0}
input{width:100%;accent-color:#7ed9e5;cursor:pointer;margin:0 0 14px}
button{color:#edf3f8;background:#101721;border:1px solid #48616f;border-radius:5px;padding:10px 15px;cursor:pointer}
#listen{background:#ffe0a1;color:#162239;border-color:#ffe0a1}button:hover{border-color:#ffd298}button:disabled{opacity:.32;cursor:default}h1{font-size:clamp(16px,2.5vw,26px);font-weight:400;margin:0 0 4px}
@media(max-width:540px){header{flex-wrap:wrap}nav{gap:5px}button{padding:10px}}
</style>
<main>
<header><small>ASTRA WORLD &nbsp; / &nbsp; 20</small><span>${intro ? 'Opening storyboard · In-game stills with sound' : 'In-game stills · Use ← and → to step through'}</span></header>
<img id="shot" alt="">
<input id="frame" type="range" min="0" max="${shots.length - 1}" value="0" aria-label="Scene">
<footer><div aria-live="polite"><h1></h1><span id="label"></span></div><nav>${intro ? '<button id="listen">Play with sound</button>' : ''}<button id="prev">← Back</button><button id="next">Next →</button></nav></footer>
</main>
${intro ? '<audio preload="auto" src="data:audio/mpeg;base64,' + audio + '"></audio>' : ''}
<script>
const shots=${JSON.stringify(shots)}, slider=document.querySelector('input'), image=document.querySelector('img')
const prev=document.getElementById('prev'), next=document.getElementById('next')
const track=document.querySelector('audio'), listen=document.getElementById('listen')
function show(n,manual=true){
 if(track&&manual)track.pause()
 n=Math.max(0,Math.min(shots.length-1,n))
 slider.value=n
 const item=shots[+slider.value]
 document.querySelector('h1').textContent=item.title
 document.getElementById('label').textContent=(+slider.value+1)+' / '+shots.length+'   ·   '+(track?item.time.toFixed(2)+' s':item.time)
 image.alt=item.title
 image.src=item.image
 prev.disabled=+slider.value===0
 next.disabled=+slider.value===shots.length-1
}
slider.oninput=()=>show(+slider.value)
prev.onclick=()=>show(+slider.value-1)
next.onclick=()=>show(+slider.value+1)
document.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(+slider.value+(e.key==='ArrowRight'?1:-1))}}
show(0)
if(track){
 const progress=()=>{
   if(track.paused)return
   const now=track.currentTime
   let i=0
   while(i+1<shots.length&&now>=shots[i+1].time)i++
   if(i!==+slider.value)show(i,false)
   requestAnimationFrame(progress)
 }
 let pausedAt=-1
 track.onpause=()=>{listen.textContent='Play with sound'}
 track.onended=()=>{show(shots.length-1,false);listen.textContent='Play again'}
 track.onplay=()=>{listen.textContent='Pause';progress()}
 listen.onclick=()=>{
   if(!track.paused){pausedAt=+slider.value;track.pause();return}
   const restart=track.ended||+slider.value===shots.length-1
   if(restart||pausedAt!==+slider.value)track.currentTime=restart?0:shots[+slider.value].time
   pausedAt=-1
   track.play().catch(()=>{listen.textContent='Retry audio'})
 }
}
</script></html>`,
)
