// Private cover photographer. Re-render directly from the game scene, without
// including any camera hooks or automation dependencies in the player's file.
import {build} from 'vite'
import {createRequire} from 'node:module'
import {mkdirSync,readFileSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright')
const shots=[
 [-17,4,29,-.12,.245,54,3.68],
 [-19,6,28,-.13,.24,57,10.55],
 [-18,7,38,-.04,.24,54,8.8],
 [-15,4,29,-.14,.21,52,2.65]
]
const folder='.qa/21/covers'
mkdirSync(folder,{recursive:true})
const full=process.argv.includes('--full')
const width=full?1920:768,height=width*9/16
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--use-angle=swiftshader']})
try{
 const index=Number(process.argv[2])
 for(const [i,[x,y,z,yaw,pitch,fov,clock]] of shots.entries()){
  if(Number.isFinite(index)&&index!==i)continue
  const js=await build({configFile:false,logLevel:'error',build:{write:false},plugins:[{
   name:'photo',enforce:'pre',transform(src,id){
    if(!id.endsWith('/main.ts'))return
    return src.replace('function frame(now:number){',`
    standby=false
    s.intro=24
    time=s.atSea=s.seaTime=${clock}
    document.querySelector('main').hidden=true
    tuning.reflections=.65
    function frame(now:number){
    previous=now
    `).replace('contact(dt)',`cam.fov=${fov};cam.position.set(${x},${y},${z})
    cam.rotation.set(${pitch},${yaw},0,'YXZ')
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    contact(dt)`).replace('projectors(time,dt)','projectors(time,dt); network.forEach(p=>p.badge.visible=false)')
    .replace('pipeline.render(scene,cam,s.ending)','pipeline.render(scene,cam,s.ending)')
    .replace('meter.end()', "meter.end(); window.printed=true; return")
   }
  }]})
  const page=await browser.newPage({offline:true,viewport:{width,height}})
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>console.error(e))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-800))})
  await page.setContent(readFileSync('index.html','utf8').replace('<script type="module" src="/main.ts"></script>',()=>'<script>'+js.output.find(chunk=>chunk.type==='chunk').code+'</script>'))
  await page.waitForFunction(()=>window.printed,{},{timeout:140000})
  const path=full?'nautilus.jpg':folder+'/angle'+i+'.jpg'
  await page.screenshot({path,type:'jpeg',quality:94,timeout:160000})
  await page.close()
  console.log('Rendered',path)
 }
}finally{await browser.close()}
