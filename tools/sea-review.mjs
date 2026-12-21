import paths from './paths.cjs'
// Build the offline comparison after running "node tools/qa-game.cjs sea".
import { readFileSync, writeFileSync } from 'node:fs'
const shots = Array.from({ length: 5 }, (_, i) =>
  readFileSync(paths.qa + '/sea' + i + '.png').toString('base64'),
)
const images = shots
  .map(
    (s, i) =>
      `<img alt="Lava from the helm with ${i} projectors active" ${i === 0 ? '' : 'hidden'} width="960" height="600" src="data:image/png;base64,${s}">`,
  )
  .join('')
const buttons = shots
  .map(
    (_, i) =>
      `<button aria-label="${i} active projectors" aria-pressed="${i === 0}" value="${i}">${i}</button>`,
  )
  .join('')
writeFileSync(
  paths.qa + '/Waves.html',
  `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;style-src 'unsafe-inline';script-src 'unsafe-inline'">
<title>Astra World · Lava sea</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:3vh 3vw;background:#050e17;color:#f5f2e9;font:15px/1.5 system-ui}
main{max-width:960px;margin:auto}
header,nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header{justify-content:space-between;margin:0 0 16px}
strong{letter-spacing:.28em;text-transform:uppercase;font-size:12px;color:#f6c67d}h1{font-weight:450;font-size:clamp(22px,3vw,30px);margin:2px 0}
button{background:#112331;color:#f8f2db;border:1px solid #315161;border-radius:6px;cursor:pointer;font:600 16px system-ui;min-width:38px;padding:10px 8px}
button[aria-pressed=true]{background:#8eebf1;border-color:#d6fefe;color:#041423}img{width:100%;height:auto;border-radius:10px}p,span{color:#b4c7d7;font-size:14px}p{margin:10px 0}
</style>
<main>
<header><div><strong>Astra World</strong><h1>Lava at the helm</h1></div>
<nav aria-label="Active projectors"><span>Active projectors</span>${buttons}</nav></header>
${images}
<p>Choose a count or use the arrow keys. These are stills from Build ${paths.version} with the camera and wave clock held fixed. Only the sea preview changes.</p>
</main>
<script>
const buttons=[...document.querySelectorAll('button')],shots=document.images
let current=0
function show(n){
  current=Math.max(0,Math.min(4,n))
  buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===current));shots[i].hidden=i!==current})
}
buttons.forEach((b,i)=>b.onclick=()=>show(i))
document.onkeydown=e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')show(current+(e.key==='ArrowRight'?1:-1))
 if(/^[0-4]$/.test(e.key))show(+e.key)
}
</script></html>`,
)
