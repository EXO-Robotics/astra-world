import {launch,switchLift,ramp} from './launch'
import {portSignal} from './signal'
import {localGlow} from './solar'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {glowSprite} from './weather'
import {water,u} from './surfaces'
import {stairs,heightAt,strokes} from './simulation'

const V=T.Vector3
export function finish(scene:T.Scene,hdr:boolean){
 const canvas=document.createElement('canvas')
 canvas.width=512; canvas.height=256
 const ctx=canvas.getContext('2d')!
 const grad=ctx.createLinearGradient(0,0,0,256)
 ;['#0097cb','#80bed2','#0c1823','#ffc481','#af4512','#21080b','#ea6928'].forEach((c,i)=>grad.addColorStop(i/6,c))
 ctx.fillStyle=grad;ctx.fillRect(0,0,512,256)
 ctx.fillStyle='#fff'
 for(let i=0;i<20;i++)ctx.fillRect(Math.random()*512,65,Math.random()*8,80)
 scene.environment=new T.CanvasTexture(canvas)
 scene.environment.colorSpace=T.SRGBColorSpace
 scene.environmentIntensity=.49
 scene.environment.mapping=T.EquirectangularReflectionMapping
 // Three's PMREM convolution needs a floating point target too.
 if(!hdr){
   scene.environment.dispose()
   scene.environment=null
   const rim=new T.DirectionalLight(0xffb469,.87)
   rim.position.set(2,1,-2)
   scene.add(rim)
 }
 scene.add(new T.HemisphereLight(0x99defd,0xe9622c,hdr?.58:.97))
 const sun=new T.DirectionalLight(0xbde6ff,1.72)
 sun.position.set(-19,32,16)
 sun.target.position.y=11
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:1,far:65})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(1024,1024)
 sun.shadow.normalBias=.025
 sun.shadow.bias=-.00015
 scene.add(sun,sun.target)
 // Move the cached shadow projection with the rigid stair assembly.
 const prior=new T.Matrix4(),inverse=new T.Matrix4()
 return (deck:T.Group,changed:boolean)=>{
   const x=deck.position.x,z=deck.position.z
   if(changed){sun.position.set(x-19,32,z+16);sun.target.position.set(x,11,z)}
   else sun.shadow.matrix.multiply(prior).multiply(inverse.copy(deck.matrixWorld).invert())
   prior.copy(deck.matrixWorld)
 }
}
// Multi-scale oxidation and abrasion. Pack pigment and roughness in
// separate channels so scratches also break up specular highlights.
const size=512
const grain=new Uint8Array(size*size*4)
const pits=new Uint8Array(size*size*4)
for(let i=0;i<size*size;i++){
 const x=i%size,y=Math.floor(i/size)
 const cloud=Math.sin(x*.071+Math.sin(y*.14)*2)+Math.cos(y*.032+Math.sin(x*.11))
 const scratch=(y%37===0 && Math.sin(.057*x+y)>0) || Math.random()<.018
 const stain=Math.max(0,cloud-.7)*.32+Math.random()*.16
 const v=scratch?90:250-stain*190
 grain.set([v,v*.986,v*.94,255],i*4)
 pits.set([v,Math.min(255,86+stain*222+(scratch?80:0)),0,255],i*4)
}
function texture(data:Uint8Array){
 const t=new T.DataTexture(data,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.repeat.set(3,1)
 t.generateMipmaps=true
 t.minFilter=T.LinearMipMapLinearFilter
 t.magFilter=T.LinearFilter
 t.needsUpdate=true
 return t
}
const pigment=texture(grain),wear=texture(pits)
pigment.colorSpace=T.SRGBColorSpace
wear.colorSpace=T.NoColorSpace
const metal=(color:number,metalness=.77,roughness=.78)=>new T.MeshStandardMaterial({
 color,metalness,roughness,map:pigment,roughnessMap:wear,bumpMap:wear,bumpScale:.018
})
const gold=metal(0xffb94e,.86,.55),white=metal(0xfff3e1,.21,.89),dark=metal(0x353948,.53,.99),bronze=metal(0xb06331,.78,.77)
const filament=(color:number,intensity:number)=>{
 const m=new T.MeshBasicMaterial({color})
 m.color.multiplyScalar(intensity)
 return m
}
// Analytic strip lights and cavity shading in the moving carrier's own
// coordinates. No shadow cube per lamp. Wear modulates the specular lobe.
function bayFinish(color:number,metalness:number,roughness:number){
 const m=metal(color,metalness,roughness)
 m.onBeforeCompile=shader=>{
   shader.uniforms.hatch=u.hatch
   shader.uniforms.bounce=u.bounce
   shader.vertexShader='varying vec3 bayPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bayPos=position;')
   shader.fragmentShader='varying vec3 bayPos;uniform float hatch,bounce;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 P=vec3(abs(bayPos.x),bayPos.y,bayPos.z);
     vec3 N=inverseTransformDirection(normal,viewMatrix);
     vec3 eye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
     N.x*=sign(bayPos.x);eye.x*=sign(bayPos.x);
     float az=abs(mod(P.z+8.14,2.69)-.135);
     float ribs=1.-.59*exp(-abs(az-.14)*8.);
     float vent=exp(-abs(P.x-4.1)*1.4-abs(P.y+.29)*1.8);
     float deck=1.-smoothstep(-.34,-.28,P.y);
     float seam=abs(fract(P.z)-.5);
     float ao=ribs*(1.-.69*vent)*(1.-.55*deck*smoothstep(.36,.5,seam));
     vec3 chassis=mix(diffuseColor.rgb,vec3(.24,.27,.31),.22);
     vec3 emission=vec3(0.);
     for(int k=0;k<3;k++){
       vec3 source=k==0?vec3(4.28,2.68,P.z):k==1?vec3(3.42,.88,P.z):vec3(1.88,5.71,P.z);
       vec3 tint=k==1?vec3(2.5,.59,.106):vec3(.18,.88,1.55);
       vec3 L=source-P;
       float dist=dot(L,L);
       L=normalize(L);
       float spec=pow(max(0.,dot(N,normalize(L+eye))),mix(98.,12.,roughnessFactor));
       emission+=tint*(chassis*(.08+.74*max(0.,dot(N,L)))+spec*.68)/(.56+dist);
     }
     float gateway=length(vec2(P.x,(P.y-2.38)*1.136));
     float ring=exp(-3.7*abs(gateway-3.93)-abs(P.z+7.7));
     vec3 spill=vec3(1.,.22,.033)*bounce*hatch*exp(-.21*(P.z+8.))*(.27+max(0.,-N.z));
     outgoingLight=ao*(outgoingLight*.39+emission+chassis*spill+vec3(.02,.43,.74)*ring);
     #include <opaque_fragment>
   `)
 }
 return m
}
const light=filament(0xffbf68,3.3),blue=filament(0x41dcff,1.85)
// Bake static parts into a single draw per finish.
function kit(){
 const parts=new Map<T.Material,T.BufferGeometry[]>()
 function put(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,angle=0){
   if(!parts.has(m))parts.set(m,[])
   parts.get(m)!.push((g.index?g.toNonIndexed():g).rotateY(angle).translate(x,y,z))
 }
 function ring(r:number,t:number,m:T.Material,y:number){
   put(new T.TorusGeometry(r,t,7,64).rotateX(Math.PI/2),m,0,y)
 }
 function tube(points:T.Vector3[],radius:number,m:T.Material){
   put(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.ceil(points.length*1.55),radius,8),m)
 }
 function build(){
   const group=new T.Group()
   parts.forEach((gs,m)=>group.add(new T.Mesh(mergeGeometries(gs),m)))
   return group
 }
 return {put,ring,tube,build}
}
const cyl=(r:number,b:number,h:number)=>new T.CylinderGeometry(r,b,h,r<.25?12:48)
const box=(x:number,y:number,z:number)=>new T.BoxGeometry(x,y,z)
export function nautilus(){
 const {put,ring,tube,build}=kit()
 put(cyl(5.8,6.6,1.8),dark)
 ring(5.88,.1,gold,.84)
 put(cyl(1.87,2.68,20),dark,0,10)
 // Each level has recessed amber glazing behind fluted bronze frames.
 for(let j=0;j<10;j++){
   const y=1.9+j*1.75,r=2.68-y*.04
   ring(r+.05,.089,bronze,y-.84)
   ring(r+.11,.026,gold,y-.78)
   for(let i=0;i<28;i++){
     const a=i*Math.PI/14
     function panel(w:number,h:number,offset:number,m:T.Material,angle=a){
       put(box(w,h,.056).rotateX(-.04),m,(r+offset)*Math.sin(angle),y,(r+offset)*Math.cos(angle),angle)
     }
     panel(r*.182,1.48,.025,bronze)
     panel(r*.154,1.3,.056,dark)
     if((i+j)%3!==0)panel(.074,1.12,.09,light)
     panel(.035,1.63,.125,gold,a+.103)
     for(const dy of [-.45,.45])put(box(r*.18,.05,.065),bronze,(r+.118-dy*.04)*Math.sin(a),y+dy,(r+.118-dy*.04)*Math.cos(a),a)
   }
 }
 put(cyl(1.78,1.83,20),light,0,11)
 for(let i=0;i<24;i++){
   const a=i*Math.PI/12
   put(box(.16,20,.2),dark,1.87*Math.sin(a),11,1.87*Math.cos(a),a)
 }
 for(let i=0;i<14;i++)ring(1.94,.085,gold,1+i*1.48)
 for(let j=0;j<6;j++){
   const points=[]
   for(let i=0;i<=40;i++){
     const v=i/40,a=j*Math.PI/3+v*2.3,r=2.23+.44*(1-v)
     points.push(new V(Math.sin(a)*r,1+v*18,Math.cos(a)*r))
   }
   tube(points,.34,white)
   tube(points.map(p=>new V(p.x*1.12,p.y,p.z*1.12)),.043,bronze)
   tube(points.map(p=>new V(p.x*1.137,p.y,p.z*1.137)),.055,gold)
 }
 // Wedge-shaped treads share exact radial boundaries with their neighbors.
 // The tower's bronze glazing and sculpted ribs stay inside the inner stringer.
 function arc(inner:number,outer:number,first:number,last:number,top:number,thick:number,m:T.Material){
   const path=new T.Shape()
   const n=Math.max(1,Math.ceil((last-first)*2))
   for(let k=0;k<=2*n+1;k++){
     const radius=k<=n?outer:inner
     const frac=(k<=n?k:2*n+1-k)/n
     const a=-(first+(last-first)*frac)*stairs.angle
     if(!k)path.moveTo(radius*Math.sin(a),-radius*Math.cos(a))
     else path.lineTo(radius*Math.sin(a),-radius*Math.cos(a))
   }
   path.closePath()
   put(new T.ExtrudeGeometry(path,{depth:thick,bevelEnabled:false}).rotateX(-Math.PI/2),m,0,top-thick)
 }
 const enamel=new T.MeshStandardMaterial({color:0xfff9ef,metalness:.16,roughness:.76,roughnessMap:wear,bumpMap:wear,bumpScale:.0028})
 // Stable contact bands in staircase coordinates. The rise repeats every
 // sixth of a metre. Concentrate wear on the exposed front of each tread.
 enamel.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 tread;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntread=position;')
   shader.fragmentShader='varying vec3 tread;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     float rad=length(tread.xz);
     if(rad>3.24 && rad<6.57 && tread.y<19.12){
       float d=fract(.5+.0001+6.*(tread.y-1.11));
       float groove=abs(d-.5);
       float az=atan(tread.x,tread.z)+.086*floor(6.*(tread.y-1.11)+.5);
       float occlusion=1.-.43*exp(-10.*abs(rad-3.49));
       occlusion*=1.-.35*exp(-70.*abs(atan(sin(az),cos(az))+.043));
       float lip=exp(-38.*abs(groove-.115))*smoothstep(3.55,3.64,rad);
       vec3 pale=outgoingLight*vec3(1.,.97,.94);
       float grain=texture2D(roughnessMap,vRoughnessMapUv).g;
       outgoingLight=occlusion*(pale*(1.05-.15*grain)+vec3(.33,.123,.026)*lip);
     }
     #include <opaque_fragment>
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     // Coolant gathers in the walking lane, with dry outer shoulders.
     float lane=1.-smoothstep(.36,1.22,abs(length(tread.xz)-4.93));
     float wet=texture2D(roughnessMap,tread.xz*.18).g;
     roughnessFactor=mix(roughnessFactor,.12+.15*wet,lane*smoothstep(.24,.58,wet)*.79);
   `)
 }
 const end=stairs.end+6
 const deck=heightAt(stairs.steps)
 const arcStart=-end*stairs.angle
 arc(3.35,stairs.outer,-8,-.5,heightAt(0),.32,enamel)
 const inner=[],rail=[]
 for(let i=0;i<=end;i++){
   const a=-i*stairs.angle,y=heightAt(i),x=Math.sin(a),z=Math.cos(a)
   if(i<=stairs.steps){
     arc(3.35,stairs.outer,i-.5,i+.5,y,.32,enamel)
     arc(3.44,6.38,i-.496,i-.338,y+.006,.012,gold)
     arc(3.53,6.31,i-.47,i-.405,y+.009,.012,light)
     arc(3.49,6.34,i-.22,i-.19,y+.004,.008,bronze)
   }else if(i%3===0)arc(3.36,6.45,i-.51,i-.49,y+.003,.006,bronze)
   inner.push(new V(x*3.34,y,z*3.34))
   rail.push(new V(x*6.49,y,z*6.49))
   if(i%3===0){
     put(cyl(.023,.031,.97),gold,x*6.48,y+.435,z*6.48)
     put(cyl(.052,.073,.074),bronze,x*6.48,y+.027,z*6.48)
     put(cyl(.049,.056,.028),gold,x*6.48,y+.071,z*6.48)
     for(const dy of [.16,.76])put(cyl(.054,.054,.067),bronze,x*6.48,y+dy,z*6.48)
   }
 }
 function follow(list:T.Vector3[],lift:number,rad:number,m:T.Material){
   tube(list.map(p=>new V(p.x,p.y+lift,p.z)),rad,m)
 }
 // A flowing porcelain cheek with an inset brass handrail on the tower side.
 follow(inner,-.1,.23,enamel)
 follow(inner,.13,.16,enamel)
 follow(inner,.23,.112,enamel)
 follow(inner,.34,.046,gold)
 follow(rail,.93,.054,gold)
 follow(rail,.51,.019,gold)
 follow(rail,.27,.018,gold)
 follow(rail,-.213,.154,enamel)
 follow(rail,-.34,.05,gold)
 // The full-width gallery starts beyond the top tread, with an open
 // stairwell below. Only the small central collar encircles the lens.
 put(cyl(2.83,2.36,.68),enamel,0,deck-.346)
 ring(2.78,.052,gold,deck-.06)
 ring(2.54,.042,light,deck-.37)
 arc(2.72,stairs.outer,stairs.steps+.5,end,deck,.32,enamel)
 for(const r of [3.57,3.63,6.26,6.32])arc(r,r+.027,stairs.steps+.5,end,deck+.008,.012,gold)
 for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   put(box(.18,1.44,.18),gold,2.25*Math.sin(a),20,2.25*Math.cos(a),a)
 }
 for(const r of [2.5,6.48])put(cyl(.052,.071,1.03),gold,r*Math.sin(arcStart),deck+.49,r*Math.cos(arcStart))
 for(const y of [.49,.93]){
   tube([2.5,4.5,6.48].map(r=>new V(r*Math.sin(arcStart),deck+y,r*Math.cos(arcStart))),.045,gold)
 }
 put(cyl(2.6,2.1,.52),gold,0,21)
 for(let i=0;i<3;i++){
   put(new T.TorusGeometry(2.45-i*.45,.14,12,72).rotateX(.67+i*.51).rotateY(.48+i*.5),gold,0,23)
 }
 put(new T.SphereGeometry(1),light,0,23)
 ring(6.31,.045,gold,.15)
 ring(6.3,.055,dark,.78)
 // The exterior pump lives beside the embarkation lane.
 const dock=kit()
 dock.put(new RoundedBoxGeometry(2.1,2.1,.8,3,.14),white,0,1.58,5.6)
 for(const [r,z,m] of [[.91,6,dark],[.8,6.1,gold],[.62,6.23,blue],[.5,6.28,dark],[.31,6.31,blue]] as const)
   dock.put(cyl(r,r,.12).rotateX(Math.PI/2),m,0,1.88,z)
 // Recessed coolant fitting, lock ring, studs and feed pipes.
 for(let i=0;i<28;i++){
   const a=i*Math.PI/14
   dock.put(box(.027,.09,.045).rotateZ(-a),i%7===0?light:bronze,.716*Math.sin(a),1.88+.716*Math.cos(a),6.17)
 }
 for(const sign of [-1,1]){
   for(const y of [1.05,2.72]){
     dock.put(new T.CylinderGeometry(.082,.082,.075,6).rotateX(Math.PI/2),dark,sign*.99,y,6.02)
     dock.put(box(.09,.015,.01),gold,sign*.99,y,6.06)
   }
   dock.tube([new V(sign*.81,1.62,6),new V(sign*1.28,1.62,6.1),new V(sign*1.47,1.06,6),new V(sign*1.5,.73,5.5)],.082,bronze)
 }
 dock.put(new T.TorusGeometry(.38,.045,12,48),gold,0,1.88,6.345)
 dock.put(new T.TorusGeometry(.88,.028,12,48),bronze,0,1.88,6.07)
 const pump=dock.build()
 pump.position.set(1.95,0,-.22)
 for(let i=0;i<48;i++){
   const a=i*Math.PI/24
   put(box(.7,1.13,.24),i%2?dark:bronze,6.17*Math.sin(a),.24,6.17*Math.cos(a),a)
   for(const y of [.31,.54]){
     put(new T.SphereGeometry(.047,6,4),gold,6.3*Math.sin(a),y,6.3*Math.cos(a))
   }
   if(i%2)put(box(.34,.065,.29),light,6.21*Math.sin(a),.67,6.21*Math.cos(a),a)
 }
 put(cyl(.09,.15,1.8),dark,3.18,1.7,6.06)
 put(cyl(.22,.22,.59),light,3.18,2.76,6.06)
 put(cyl(.06,.36,.22),gold,3.18,3.15,6.06)
 for(let i=0;i<5;i++)put(cyl(.25,.25,.026),bronze,3.18,2.47+i*.145,6.06)
 const g=build()
 g.add(pump,portSignal())
 for(const m of g.children){m.castShadow=true;m.receiveShadow=true}
 for(const sign of [-1,1]){
   const halo=glowSprite(sign<0?0x28dbff:0xffac47,6)
   halo.position.set(sign*3.18,2.76,6.22)
   g.add(halo)
   const bulb=new T.PointLight(sign<0?0x24dcff:0xffa44f,7,5)
   bulb.position.copy(halo.position);g.add(bulb)
 }
 const lamp=new T.PointLight(0xff992d,75,14)
 lamp.position.y=23;g.add(lamp)
 return g
}
// Two small pools of indirect light stand in for the otherwise unbounded
// emitter. Keep them unshadowed. The deck and skiff have local occlusion.
export function lavaLighting(scene:T.Scene,hull:T.Group){
 const port=new T.PointLight(0xff6b23,0,6.4,2)
 const apron=new T.PointLight(0xff792e,0,13,2)
 hull.add(port)
 scene.add(apron)
 apron.position.set(3.7,.58,7.15)
 const sky=scene.children.find(o=>o instanceof T.HemisphereLight) as T.HemisphereLight
 const ground=new T.Color(0xeb632a)
 return (t:number,x:number,z:number,intro:number)=>{
   apron.position.set(x+3.7,.58,z+7.15)
   const fill=u.bounce.value
   const wave=1+.13*Math.sin(t*1.4+hull.position.z*.52)+.08*Math.sin(t*2.71+hull.position.x)
   const outside=1-u.bay.value*(1-u.hatch.value*.22)
   // Reuse the hull bounce light inside the sealed bay. Changing the
   // light count midway through the strike would recompile the materials.
   if(intro<19.54){
     const lift=switchLift(intro)
     port.position.set(-1.53,1.755-1.65*(1-lift),-1.754)
     port.intensity=.38*lift*(1-ramp(intro,19.06,19.54))
     port.color.setHex(intro<launch.unlock?0xff500e:0x4efaff)
     port.distance=.94
   }else{
     port.color.setHex(0xff6b23)
     port.distance=6.4
     port.position.set(-1.68,.85+.11*Math.sin(t),-1.42+.45*Math.sin(t*.7))
     port.intensity=4.6*wave*outside*fill*localGlow(hull.position.x,hull.position.z,u.sea.value.x)
   }
   apron.intensity=(19+3*Math.cos(t*1.14))*fill
   sky.groundColor.copy(ground).multiplyScalar(.22+.88*outside*fill)
 }
}

// The pilot is attached to the helm, never left in the empty skiff.
// Left pressure glove. Fingers and thumb close independently, with their
// pivots just above the knuckle plates. All poses are visual, drawn with
// scene depth so the hand can pass behind the bar.
export function deckGlove(){
 const palm=kit(),fingers=kit(),thumb=kit(),sleeve=kit()
 const rubber=metal(0x142333,.13,1),canvas=metal(0xe7dfc9,.06,1)
 const pad=(x:number,y:number,z:number,r:number)=>new RoundedBoxGeometry(x,y,z,2,r)
 palm.put(pad(.167,.154,.075,.031),rubber,0,-.032,.089)
 palm.put(pad(.146,.098,.035,.017),white,0,-.041,.127)
 palm.put(pad(.132,.012,.009,.004),gold,0,-.071,.146)
 for(let k=0;k<4;k++){
   const x=(k-1.5)*.041,h=.073+.013*Math.sin(k)
   palm.put(pad(.039,.054,.037,.014),bronze,x,.018,.121)
   palm.put(pad(.033,.04,.027,.012),white,x,.022,.132)
   fingers.put(pad(.04,h,.049,.016).rotateX(-.48),rubber,x,h*.41,-.016)
   fingers.put(pad(.034,h*.65,.022,.009).rotateX(-.48),white,x,h*.49,.006)
   fingers.put(pad(.039,.041,.095,.016),rubber,x,h*.79,-.065)
   fingers.put(pad(.032,.015,.057,.007),gold,x,h*.79+.02,-.063)
   fingers.put(pad(.038,.084,.041,.016).rotateX(.21),rubber,x,h*.79-.027,-.116)
 }
 thumb.put(pad(.062,.068,.11,.026).rotateX(.12),rubber,.016,0,-.035)
 thumb.put(pad(.061,.044,.083,.016).rotateX(.12),white,.019,-.019,-.024)
 thumb.put(pad(.05,.072,.051,.022).rotateZ(.37),rubber,.009,.019,-.092)
 const hand=palm.build(),digits=fingers.build(),opposer=thumb.build()
 digits.position.set(0,.033,.089);opposer.position.set(.062,-.075,.077)
 hand.add(digits,opposer)
 // Local +Y runs from wrist to elbow.
 sleeve.put(cyl(.078,.076,.145),rubber,0,.034)
 for(const [y,r,h,m] of [[.021,.084,.013,blue],[.042,.087,.016,gold],[.077,.092,.055,bronze],[.11,.092,.012,gold]] as const)
   sleeve.put(cyl(r,r,h),m,0,y)
 sleeve.put(cyl(.116,.089,.6),canvas,0,.419)
 for(let i=0;i<9;i++)sleeve.put(cyl(.096+i*.003,.094+i*.003,.053),canvas,0,.154+i*.065)
 sleeve.put(pad(.115,.066,.029,.009),rubber,0,.073,.088)
 for(let i=0;i<5;i++)sleeve.put(box(.012,.032,.007),i===4?gold:blue,.019*(i-2),.073,.105)
 const arm=sleeve.build(),root=new T.Group()
 root.name='Service glove';root.add(hand,arm);root.visible=false
 const {smoothstep:ramp}=T.MathUtils
 const up=new V(0,1,0),axis=new V(),target=new V(),out=new V(),wrist=new V(),rotation=new T.Quaternion()
 const sideAxis=new V(0,0,1),stow=new T.Quaternion().setFromAxisAngle(new V(1,0,0),-.38)
 const grip=new T.Quaternion()
 let hold=0,attached=false
 function pose(s:import('./simulation').State,cam:T.PerspectiveCamera,dt:number,lever:T.Group,reel:T.Group){
   root.visible=false
   if(!s.foot||s.ending>=0){hold=0;attached=false;return}
   const connect=s.tethered&&s.coolant<.72&&s.walk<2
   if(!connect&&s.prime===0&&hold===0)return
   root.position.copy(cam.position);root.quaternion.copy(cam.quaternion)
   let reach=0,curl=0,angle=0
   if(connect){
     // Pay out the quick-disconnect into the open palm, then take the
     // coupled line down to the suit. Skip the pickup if already climbing.
     const t=s.coolant*1.65,draw=ramp(t,.02,.49),seat=ramp(t,.66,1.16)
     cam.worldToLocal(reel.localToWorld(target.set(.28,-.399,.208)))
     if(!attached&&(target.z>-.1||Math.abs(target.x)>-1.46*target.z))return
     attached=true
     target.lerp(out.set(.099,-.123-.58*seat,-.62+.16*seat),draw)
     target.y+=.102*Math.sin(Math.PI*draw)
     reach=ramp(t,.04,.47);curl=ramp(t,.37,.56)
     out.set(.099,-.123-.58*seat,-.62+.16*seat)
     if(draw>.84)out.lerp(target,ramp(draw,.84,1))
     angle=-.22+.23*seat
     hand.position.copy(out)
     reel.getWorldQuaternion(rotation).multiply(stow)
     rotation.slerp(grip.setFromAxisAngle(sideAxis,Math.PI/2+angle).premultiply(cam.quaternion),draw)
   }else{
     hold=T.MathUtils.clamp(hold+dt*(s.prime>0?4.4:-4.7),0,1)
     if(!hold||s.walk<stairs.end-2){hold=0;return}
     cam.worldToLocal(lever.children[0].localToWorld(target.set(0,.381,.006)))
     if(target.z>-.38||Math.abs(target.x)>-1.38*target.z)return
     reach=ramp(hold,0,.9)
     curl=ramp(hold,.69,1)
     angle=lever.rotation.z+lever.children[0].rotation.z
     hand.position.copy(target)
   }
   root.visible=true
   hand.position.x-=.27*(1-reach)
   hand.position.y-=Math.max(.7,-hand.position.z)*(1-reach)
   hand.position.z+=.19*(1-reach)
   hand.rotation.set(-.19*(1-reach),.08*(1-reach),angle*reach-.41*(1-reach),'ZXY')
   digits.rotation.x=1.05*(1-curl);opposer.rotation.y=-.76*(1-curl)
   wrist.set(0,-.099,.096).applyQuaternion(hand.quaternion).add(hand.position)
   arm.position.copy(wrist)
   // Extend the cuff toward an elbow below the bottom of the frustum.
   // The last section must stay out of view even at full lever travel.
   axis.set(-.23,-.59,-.38).sub(wrist)
   arm.scale.y=Math.max(1,axis.length()/.68)
   axis.normalize()
   arm.quaternion.setFromUnitVectors(up,axis)
   if(connect)return {end:cam.localToWorld(target),rotation}
 }
 return {root,pose}
}

export function pilot(){
 const {put,tube,build}=kit()
 put(new RoundedBoxGeometry(.65,.66,.42,2,.14),dark,0,1.235,.865)
 put(new RoundedBoxGeometry(.57,.19,.41,2,.08),white,0,1.49,.842)
 const glove=metal(0x202535,.08,1)
 const fabric=metal(0xf0e3ce,.035,1)
 for(const s of [-1,1]){
   const x=.49*s
   const sleeve=(z:number,r:number,h:number,m:T.Material)=>{
     put(cyl(r,r*.97,h).rotateX(-Math.PI/2),m,x,1.01,z)
   }
   // Padded elbow and upper arm curve into the seat under the camera.
   tube([new V(x,1.01,.25),new V(x,1.02,.46),new V(.415*s,1.16,.65),new V(.284*s,1.48,.8)],.142,fabric)
   tube([new V(.36*s,1.072,.42),new V(.286*s,1.19,.58),new V(.205*s,1.49,.664)],.024,dark)
   put(new T.SphereGeometry(.161,16,12),bronze,x,1.017,.397)
   sleeve(.352,.156,.045,gold)
   sleeve(.307,.147,.025,glove)
   sleeve(-.09,.128,.85,fabric)
   for(let i=0;i<9;i++){
     const z=.3-i*.081
     sleeve(z,.137,.065,fabric)
     sleeve(z-.04,.13,.009,bronze)
   }
   sleeve(-.394,.142,.129,bronze)
   for(const z of [-.452,-.376,-.341])sleeve(z,.145,.018,gold)
   sleeve(-.485,.113,.09,glove)
   sleeve(-.52,.111,.018,blue)
   tube([new V(.36*s,1.072,.44),new V(.339*s,1.085,-.05),new V(.351*s,1.083,-.29),new V(.401*s,1.077,-.39)],.024,dark)
   put(new RoundedBoxGeometry(.14,.054,.105,2,.02),dark,x,1.153,-.393)
   for(let j=0;j<5;j++)put(box(.014,.005,.05),j===4?gold:blue,x+(j-2)*.021,1.181,-.393)
   put(new RoundedBoxGeometry(.195,.156,.223,2,.065),glove,x,1.024,-.617)
   put(new RoundedBoxGeometry(.15,.046,.095,1,.023),white,x,1.095,-.6)
   for(let i=0;i<4;i++){
     const fx=x+(i-1.5)*.045
     put(new RoundedBoxGeometry(.044,.132,.097,2,.02),glove,fx,1.007,-.712)
     put(new RoundedBoxGeometry(.036,.019,.042,1,.009),bronze,fx,1.074,-.711)
   }
   put(new T.SphereGeometry(.046,10,8).scale(1,1,1.81).rotateY(-s*.38),glove,x-s*.096,.982,-.63)
 }
 return build()
}

export function boat(){
 const {put,tube,build}=kit()
 function rim(y:number,s:number){
   return Array.from({length:101},(_,i)=>{
     const a=i*Math.PI/50
     return new V(1.28*Math.sin(a)*s,y+.22*Math.cos(a)**4,-3*Math.cos(a)*s)
   })
 }
 // The coolant surface meets the liner below the gunwale. A submerged
 // heat exchanger and intake ribs give the refracted image a depth cue.
 for(let i=-10;i<=10;i++){
   const z=i*.17
   put(box(1.55-.11*z*z,.026,.037),bronze,0,.34,z)
 }
 for(const s of [-1,1]){
   for(const x of [.29,.68]){
     put(box(.06,.046,3.63),dark,x*s,.357,0)
     put(box(.024,.014,3.58),blue,x*s,.384,0)
   }
   put(cyl(.081,.095,.19),gold,1.148*s,.856,-.67)
   put(cyl(.06,.081,.023),dark,1.148*s,.957,-.67)
   tube([new V(1.16*s,.869,-.67),new V(.94*s,.9,-.67),new V(.77*s,.989,-.67),new V(.3*s,.989,-.67)],.043,bronze)
   for(const x of [.33,.63,.69,.71,.77])put(cyl(.057,.057,.017).rotateZ(1.571),gold,x*s,.989,-.67)
 }
 for(const r of [.147,.19,.23]){
   put(new T.TorusGeometry(r,.016,6,32).rotateX(Math.PI/2),r===.19?blue:gold,0,.385,-.98)
 }
 put(cyl(1,.78,.74).scale(1.32,1,3.07),dark,0,-.05)
 const liner=metal(0x16404a,.48)
 liner.side=T.DoubleSide
 put(new T.CylinderGeometry(1,.84,.66,72,1,true).scale(1.24,1,2.9),liner,0,.46)
 put(cyl(1,1,.09).scale(1.17,1,2.75),liner,0,.28)
 put(new T.RingGeometry(0,1,84,27).rotateX(-Math.PI/2).scale(1.23,1,2.88),water,0,.59)
 tube(rim(.61,.925),.025,gold)
 tube(rim(.64,.93),.012,blue)
 tube(rim(.44,1),.16,dark)
 tube(rim(.77,1),.15,white)
 tube(rim(.89,1),.057,gold)
 tube(rim(.735,.89),.019,blue)
 for(const p of rim(.8,1).filter((_,i)=>i%4===0)){
   const a=Math.atan2(p.x*2.35,p.z)
   put(new RoundedBoxGeometry(.091,.34,.35,1,.043),bronze,p.x,p.y,p.z,a)
   put(new RoundedBoxGeometry(.101,.075,.365,1,.03),gold,p.x,p.y+.136,p.z,a)
   put(cyl(.036,.038,.022),dark,p.x,p.y+.183,p.z)
   put(box(.044,.006,.009),bronze,p.x,p.y+.194,p.z,a)
 }
 for(const sign of [-1,1]){
   const line=[]
   for(let i=0;i<=24;i++){
     const a=.14+i*.036
     line.push(new V(sign*1.28*Math.sin(a),1.1+.26*Math.sin(i*Math.PI/24),-3*Math.cos(a)))
   }
   tube(line,.029,gold)
   for(const p of [line[0],line[12],line[24]])put(cyl(.035,.05,p.y-.78),dark,p.x,(p.y+.78)/2,p.z)
 }
 // Recessed bow light, louvered bronze housing and two guard lamps.
 put(new RoundedBoxGeometry(.52,.36,.42,2,.04),dark,0,1,-2.87)
 put(new RoundedBoxGeometry(.56,.036,.46,1,.018),gold,0,1.18,-2.87)
 put(box(.41,.11,.032),blue,0,1.065,-2.65)
 for(let i=-5;i<=5;i++)put(box(.012,.145,.022),bronze,.038*i,1.06,-2.625)
 for(let i=0;i<4;i++)put(box(.4,.012,.018),gold,0,.87+i*.03,-2.65)
 for(const sign of [-1,1]){
   const x=sign*.7
   put(cyl(.076,.112,.45),bronze,x,1.12,-2.51)
   put(cyl(.078,.078,.18),light,x,1.4,-2.51)
   put(cyl(.052,.113,.072),gold,x,1.52,-2.51)
   for(let i=0;i<4;i++)put(cyl(.087,.087,.009),dark,x,1.31+i*.06,-2.51)
   for(let i=0;i<6;i++){
     const a=i*Math.PI/3
     put(cyl(.006,.006,.19),bronze,x+.082*Math.sin(a),1.4,-2.51+.082*Math.cos(a))
   }
   tube([new V(sign*.28,1,-2.8),new V(sign*.48,.98,-2.46),new V(sign*.8,.82,-1.73),new V(sign*.88,.6,-1.45)],.046,dark)
 }
 // Sealed outboard with a shielded impeller and paired coolant returns.
 // Reuse hull materials so only the rotating impeller needs a new draw.
 const casing=(w:number,h:number,d:number,r:number)=>new RoundedBoxGeometry(w,h,d,2,r)
 put(casing(.83,.64,.74,.117),dark,0,.796,2.85)
 put(casing(.97,.6,.824,.142),white,0,1.165,2.85)
 put(casing(1.012,.434,.852,.106),bronze,0,1.154,2.836)
 put(casing(1.013,.39,.864,.097),dark,0,1.154,2.833)
 put(casing(.79,.109,.58,.054),gold,0,1.444,2.851)
 put(casing(.76,.108,.55,.052),dark,0,1.464,2.851)
 for(let i=-4;i<=4;i++)put(casing(.034,.041,.39,.016),bronze,.073*i,1.516,2.855)
 for(const sign of [-1,1]){
   for(let i=-3;i<=3;i++){
     put(box(.146,.019,.046).rotateX(-.46),bronze,sign*.348,1.154+.043*i,2.389)
     put(box(.128,.015,.008),i===0?blue:gold,sign*.348,1.161+.043*i,2.373)
   }
   put(casing(.068,.68,.116,.028),gold,sign*.249,1.117,2.442)
   for(const y of [.868,1.392]){
     put(cyl(.025,.025,.02).rotateX(Math.PI/2),dark,sign*.249,y,2.378)
     put(box(.029,.005,.005).rotateZ(.74),bronze,sign*.249,y,2.366)
   }
   tube([new V(sign*.314,.842,2.58),new V(sign*.379,.784,2.28),
     new V(sign*.48,.525,2),new V(sign*.609,.351,1.7)],.047,dark)
   for(let i=0;i<4;i++)put(cyl(.06,.06,.025).rotateX(1.06),i===2?blue:gold,sign*.327,.831-.015*i,2.472-.03*i)
   put(casing(.142,.39,.134,.046),bronze,sign*.371,.641,2.605)
 }
 put(cyl(.239,.241,.074).rotateX(Math.PI/2),dark,0,1.151,2.385)
 for(const [r,size,m] of [[.224,.017,gold],[.192,.006,blue],[.166,.012,bronze]] as const)
   put(new T.TorusGeometry(r,size,6,40),m,0,1.151,2.349)
 put(cyl(.056,.045,.062).rotateX(Math.PI/2),gold,0,1.151,2.326)
 put(cyl(.025,.024,.013).rotateX(Math.PI/2),blue,0,1.151,2.291)
 const group=build()
 const vanes=Array.from({length:9},(_,i)=>box(.039,.125,.009).rotateY(.37)
   .translate(.011,.098,0).rotateZ(i*Math.PI*2/9))
 const rotor=new T.Mesh(mergeGeometries(vanes),gold)
 rotor.name='Coolant impeller'
 rotor.position.set(0,1.151,2.336)
 group.add(rotor)
 for(const m of group.children)m.receiveShadow=true
 for(const sign of [-1,1]){
   const lamp=glowSprite(0xffab48,1.22)
   lamp.position.set(sign*.7,1.41,-2.395);group.add(lamp)
   const pool=new T.PointLight(0xffab58,.76,2.1)
   pool.position.copy(lamp.position);group.add(pool)
 }
 return group
}

// A mechanical telegraph. Its engraved face and the HUD share the same E action.
export function consoleSwitch(){
 const {put,build}=kit()
 const midnight=metal(0x123548,.42)
 const pearl=new T.MeshStandardMaterial({color:0xfff6de,metalness:.16,roughness:.28})
 const brass=new T.MeshStandardMaterial({color:0xffbd56,metalness:.78,roughness:.29})
 const status=new T.MeshBasicMaterial({color:0xffbc4c})
 const disc=(r:number,h:number)=>new T.CylinderGeometry(r,r,h,48).rotateX(Math.PI/2)
 const round=(x:number,y:number,z:number,r:number)=>new RoundedBoxGeometry(x,y,z,3,r)
 put(cyl(.39,.48,.124),midnight,0,.065)
 put(cyl(.34,.398,.072),brass,0,.156)
 put(cyl(.15,.34,.62),pearl,0,.50)
 put(cyl(.31,.148,.18),brass,0,.81)
 for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   put(box(.016,.61,.014).rotateX(-.30),brass,.245*Math.sin(a),.5,.245*Math.cos(a),a)
 }
 put(round(1.35,.76,.44,.155),pearl,0,1.124)
 put(round(1.28,.69,.17,.083),brass,0,1.124,.168)
 put(round(1.23,.64,.14,.068),midnight,0,1.124,.193)
 for(const x of [-.555,.555])for(const y of [.875,1.376]){
   put(disc(.022,.02),brass,x,y,.264)
   put(box(.027,.005,.004).rotateZ(.77),dark,x,y,.274)
 }
 const x=-.286,y=1.037
 put(disc(.202,.023),bronze,x,1.125,.266)
 put(disc(.191,.023),dark,x,1.125,.275)
 put(new T.TorusGeometry(.205,.009,8,64),brass,x,1.125,.28)
 for(let i=-12;i<=12;i++){
   const a=i*.076
   put(box(i%4?.005:.009,i%4?.02:.04,.009).rotateZ(-a),i%4?brass:light,x+.33*Math.sin(a),y+.33*Math.cos(a),.285)
 }
 put(new T.TorusGeometry(.275,.023,10,40,1.73).rotateZ(.705),bronze,x,y,.29)
 for(const side of [-1,1])put(disc(.028,.02),side<0?light:blue,x+side*.183,y+.205,.31)
 put(disc(.112,.078),brass,x,y,.32)
 put(disc(.092,.081),dark,x,y,.335)
 const arm=kit()
 arm.put(round(.092,.4,.068,.02),brass,0,.174)
 arm.put(round(.048,.313,.018,.009),midnight,0,.2,.034)
 arm.put(round(.011,.21,.008,.003),status,0,.208,.046)
 arm.put(disc(.087,.08),brass)
 arm.put(disc(.067,.04),bronze,0,0,.04)
 arm.put(disc(.04,.03),status,0,0,.053)
 arm.put(new T.CylinderGeometry(.064,.064,.255,24).rotateZ(Math.PI/2),dark,0,.381,.006)
 for(let i=-5;i<=5;i++)arm.put(cyl(.065,.065,.009).rotateZ(Math.PI/2),bronze,i*.021,.381,.006)
 for(const sign of [-1,1]){
   arm.put(cyl(.072,.072,.034).rotateZ(Math.PI/2),brass,sign*.13,.381,.006)
   arm.put(cyl(.057,.057,.009).rotateZ(Math.PI/2),status,sign*.151,.381,.006)
 }
 const lever=arm.build()
 lever.scale.setScalar(.94)
 lever.position.set(x,y,.399)
 lever.rotation.z=.88
 const screen=document.createElement('canvas')
 screen.width=768;screen.height=512
 const ctx=screen.getContext('2d')!
 const map=new T.CanvasTexture(screen)
 map.colorSpace=T.SRGBColorSpace
 const panel=new T.MeshBasicMaterial({map})
 put(round(.54,.393,.039,.019),brass,.218,1.135,.274)
 put(new T.PlaneGeometry(.51,.357),panel,.218,1.135,.295)
 put(round(.37,.019,.02,.008),status,.218,.901,.267)
 let state:boolean|undefined,lastKey='',priorTaps=0,strokeAge=10
 function update(active:boolean,dt:number,key='E',prime=0,taps=0,assist=false){
   const stage=active?(prime?'STOPPING':'HOLD OFF'):prime===1?(assist?'HOLD ':'TAP ')+taps+' / '+strokes:'HOLD'
   // The handle kicks past each detent, then springs back. Use elapsed
   // time so a long render frame cannot destabilise the mechanism.
   const fired=state===false&&active
   strokeAge=fired||taps>priorTaps?0:strokeAge+dt
   priorTaps=taps
   const resistance=active?-.88+prime*1.26:.88-.41*prime-1.12*taps/strokes
   const strike=Math.exp(-strokeAge*10)*Math.cos(23*strokeAge)
   lever.rotation.z=T.MathUtils.damp(lever.rotation.z,resistance,18,dt)
   lever.rotation.y=-strike*.22
   lever.position.z=.399+.036*strike
   lever.children.forEach(m=>m.rotation.z=-(active?.18:.33)*strike)
   if(state===active&&lastKey===key+stage)return
   state=active;lastKey=key+stage
   const color=active?'#83fff3':'#ffcf77'
   status.color.set(color)
   ctx.fillStyle='#041522';ctx.fillRect(0,0,768,512)
   ctx.textAlign='center';ctx.fillStyle=color
   ctx.font='bold 44px sans-serif';ctx.fillText(active?'F I E L D   O N':'F I E L D   O F F',384,85)
   ctx.strokeStyle=color;ctx.lineWidth=8
   if(key==='E')ctx.strokeRect(278,131,212,197)
   else{
     ctx.beginPath();ctx.arc(384,229,102,0,Math.PI*2);ctx.stroke()
   }
   if(key==='□'){
     ctx.lineWidth=15;ctx.strokeRect(329,174,110,110)
   }else{
     ctx.font='bold 160px sans-serif';ctx.fillText(key,384,285)
   }
   // Split the six ratchet lamps either side of the input symbol.
   for(let i=0;i<strokes;i++){
     const lit=active||i<taps
     ctx.fillStyle=lit?'#87fffa':'#274454'
     ctx.fillRect(i<3?119:578,144+63*(i%3),71,41)
   }
   ctx.fillStyle='#ffffff';ctx.font='bold 78px sans-serif';ctx.fillText(stage,384,448)
   map.needsUpdate=true
 }
 const stand=build()
 stand.add(lever)
 const a=-stairs.end*stairs.angle
 stand.position.set(stairs.radius*Math.sin(a),heightAt(stairs.end),stairs.radius*Math.cos(a))
 stand.rotation.y=a+1.34
 stand.translateZ(-1.56)
 return {stand,update,lever}
}

// The skiff launches through a pressure tunnel under a swept twin prow.
export function carrier(){
 const {put,tube,build}=kit()
 const alloy=bayFinish(0xc9d0cd,.38,.88),steel=bayFinish(0x62748a,.67,.72),recess=bayFinish(0x1c252e,.32,1)
 const strut=bayFinish(0xb97c45,.77,.57),paint=bayFinish(0xe9bb78,.15,.96)
 const glow=filament(0xffb864,5.1),blue=filament(0x44d6ff,2.3)
 const red=bayFinish(0xbf3e28,.31,.93),ice=filament(0xbcf4ff,3.6)
 const amber=filament(0xff6324,3.8)
 const mid=2.38
 function arc(r:number,width:number,z:number,depth:number,a:number,b:number,m:T.Material){
   const s=new T.Shape()
   s.absarc(0,0,r+width,a,b,false)
   s.absarc(0,0,r,b,a,true)
   s.closePath()
   put(new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:16}).scale(1,.88,1),m,0,mid,z)
 }
 function lug(r:number,a:number,z:number,w:number,h:number,d:number,m:T.Material){
   put(box(h,w,d).rotateZ(a),m,r*Math.cos(a),mid+r*.88*Math.sin(a),z)
 }
 put(box(10.7,.29,16.5),recess,0,-.62)
 // Ribbed pressure hull. Hundreds of little pieces are baked by finish.
 for(let j=0;j<6;j++){
   const z=-8.14+2.69*j
   arc(5.32,.16,z,2.72,-.76,Math.PI+.76,recess)
   arc(4.73,.6,z,.27,-.76,Math.PI+.76,steel)
   arc(4.9,.1,z+.27,.04,-.76,Math.PI+.76,alloy)
   arc(4.79,.031,z+.266,.078,-.76,Math.PI+.76,strut)
   arc(4.73,.04,z+.019,.028,-.76,Math.PI+.76,paint)
   for(const sign of [-1,1]){
     // Repeating pressure joints. The copper band seats the two shells.
     for(const h of [0,1,2]){
       const angle=.282+h*.157
       lug(4.68,sign===1?angle:Math.PI-angle,z+.14,.39,.24,.38,steel)
       lug(4.53,sign===1?angle:Math.PI-angle,z+.14,.26,.09,.25,strut)
     }
     for(let i=0;i<4;i++){
       const a=.25+i*.063
       lug(5.06,sign===1?a:Math.PI-a,z+1.51,.08,.17,2.45,i===2?strut:recess)
     }
   }
   for(let k=-3;k<19;k++){
     const a=k*Math.PI/16
     if(k<0||k>16||k%4!==0)arc(5.19,.11,z+.41,2.13,a+.008,a+.189,k%3?steel:alloy)
     if(k%2===0)lug(4.75,a,z+.18,.16,.1,.42,alloy)
     if(k===1||k===15||k===6||k===10||k===0||k===16){
       lug(4.82,a,z+1.4,.55,.45,2.64,recess)
       for(let b=0;b<3;b++){
         const center=z+.57+b*.75
         lug(4.58,a,center,.319,.096,.708,steel)
         lug(4.51,a,center,.25,.067,.652,recess)
         lug(4.46,a,center,k%2?.14:.092,.055,.57,k%2?ice:blue)
         for(const d of [-1,1])lug(4.44,a+d*.029,center,.021,.041,.66,strut)
       }
     }
   }
 }
 for(let i=0;i<16;i++){
   put(box(10,.086,.91),i%2?recess:steel,0,-.45,-7.5+i)
   for(const side of [-1,1]){
     put(box(1.53,.06,.79),recess,3.07*side,-.38,-7.5+i)
     for(let k=0;k<6;k++)put(box(1.52,.05,.044),steel,3.07*side,-.344,-7.82+i+k*.12)
     put(box(.29,.042,.7).rotateY(-side*.5),i%3===0?amber:ice,1.99*side,-.355,-7.52+i)
   }
 }
 // Triple-lipped iris with inset lamps, removable tiles and locking dogs.
 arc(3.97,1.45,-8.34,.56,-.85,Math.PI+.85,recess)
 arc(3.92,.09,-7.74,.08,-.85,Math.PI+.85,blue)
 arc(4.23,.11,-7.7,.08,-.85,Math.PI+.85,steel)
 for(let i=-4;i<24;i++){
   const a=i*Math.PI/20
   arc(4.37,.64,-7.74,.22,a+.008,a+.15,i%7===0?red:alloy)
   arc(4.43,.066,-7.51,.04,a+.016,a+.142,steel)
   lug(4.115,a,-7.64,.34,.08,.12,i%2?ice:steel)
   if(i%4===2){
     lug(4.7,a,-7.43,.42,.88,.3,steel)
     for(let j=-2;j<=2;j++)lug(4.69+j*.107,a,-7.26,.32,.057,.08,j===2?amber:recess)
   }
 }
 for(const side of [-1,1]){
   put(box(.21,.14,16.2),steel,side*1.56,-.34)
   put(box(.06,.04,16.2),blue,side*1.56,-.257)
   for(let k=0;k<3;k++){
     const x=side*(4.13+.17*k)
     tube([new V(x,1.1,-7.4),new V(x,1.5,-6),new V(x,1.3,-3),new V(x,.93,1),new V(x,1,6)],.088,k===2?alloy:steel)
   }
   for(let i=0;i<5;i++){
     const z=-5.95+2.69*i
     put(new RoundedBoxGeometry(.61,1.44,1.86,2,.12),alloy,side*4.03,.34,z)
     // Foot, heat shield, latches and a removable grille on each pump.
     put(new RoundedBoxGeometry(.82,.23,2.04,1,.069),steel,side*4.04,-.31,z)
     put(new RoundedBoxGeometry(.73,.074,1.78,1,.022),strut,side*4.01,1.075,z)
     for(const end of [-1,1]){
       put(box(.16,1.09,.079),steel,side*3.7,.34,z+end*.799)
       for(const rise of [-.09,.76])put(new T.CylinderGeometry(.039,.039,.073,6).rotateZ(Math.PI/2),strut,side*3.613,rise,z+end*.8)
       put(box(.19,.28,.114),recess,side*3.639,.63,z+end*.65)
     }
     put(new RoundedBoxGeometry(.21,.24,1.37,1,.05),recess,side*3.64,.796,z)
     put(box(.123,.091,1.14),glow,side*3.556,.8,z)
     for(let j=-3;j<=3;j++)put(box(.086,.189,.024),strut,side*3.49,.796,z+j*.164)
     for(let j=0;j<5;j++)put(box(.046,.095,.054).rotateX(.47),paint,side*3.69,-.231,z+.41+j*.068)
     put(box(.086,.98,1.51),recess,side*3.72,.34,z)
     for(let k=0;k<6;k++){
       put(box(.123,.055,1.31).rotateZ(side*.16),steel,side*3.68,-.07+k*.117,z)
     }
   }
   // Swept external stabilizers and armored engines extend past the hatch.
   put(box(11,.94,15).rotateY(side*.44),steel,side*13.64,2.88,-1)
   put(box(6,.56,16).rotateY(side*.41),alloy,side*11.5,3.41,-1)
   put(cyl(1.42,1.96,21).rotateX(-Math.PI/2),alloy,side*6.55,1.65,-3.4)
   for(let j=0;j<6;j++){
     put(cyl(1.59,1.61,.24).rotateX(-Math.PI/2),j===3?blue:steel,side*6.55,1.65,-12.8+j*.56)
   }
 }
 // Raised service identification painted onto the pressure wall.
 const canvas=document.createElement('canvas')
 canvas.width=768;canvas.height=256
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle='#0f1e28';ctx.fillRect(0,0,768,256)
 ctx.fillStyle='#e7a349';ctx.fillRect(21,18,8,220)
 ctx.font='bold 184px sans-serif';ctx.fillText('07',52,199)
 ctx.fillStyle='#bbced2';ctx.font='bold 61px sans-serif';ctx.fillText('L A U N C H',334,108)
 ctx.font='bold 31px sans-serif';ctx.fillText('ASTRA    /    SKIFF  BAY',336,177)
 for(let j=0;j<11;j++)ctx.fillRect(337+j*32,208,19,9)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const plaque=new T.MeshBasicMaterial({map})
 for(const side of [-1,1]){
   for(const z of [-4.45,.93]){
     put(new RoundedBoxGeometry(.18,.68,1.98,1,.049),steel,side*4.64,1.77,z)
     put(new T.PlaneGeometry(1.86,.62),plaque,side*4.538,1.77,z,-side*Math.PI/2)
   }
   for(let i=0;i<5;i++){
     const z=-7.15+i*2.69
     put(box(.38,1.85,.17),steel,side*4.42,.59,z)
     put(new T.CylinderGeometry(.16,.16,.14,18).rotateZ(Math.PI/2),strut,side*4.19,1.25,z)
     put(box(.109,1.13,.073),amber,side*4.196,.36,z)
   }
 }
 const ship=build()
 const seal=new T.MeshBasicMaterial({color:0x63faff})
 const doors=[-1,1].map(side=>{
   const d=kit()
   d.put(box(5.43,8.5,.33),recess,side*2.72,mid)
   for(let i=-3;i<=3;i++){
     d.put(new RoundedBoxGeometry(4.83,1.025,.19,2,.082),steel,side*2.82,mid+i*1.09,.24)
     d.put(box(4.61,.052,.046),alloy,side*2.83,mid+i*1.09+.344,.33)
     for(let k=0;k<7;k++)d.put(box(.085,.45,.03).rotateZ(-side*.52),i%3?recess:red,side*(2.2+.19*k),mid+i*1.09,.353)
   }
   d.put(box(.37,7.9,.23),alloy,side*.21,mid,.32)
   d.put(box(.053,7.95,.09),seal,side*.082,mid,.445)
   for(const [r,w,m] of [[1.33,.16,recess],[1.24,.06,ice],[1.04,.16,alloy],[.89,.1,red],[.68,.19,recess],[.61,.044,seal]] as const){
     d.put(new T.RingGeometry(r,r+w,40,1,side>0?-Math.PI/2:Math.PI/2,Math.PI),m,side*.055,mid,.53)
   }
   for(let i=0;i<12;i++){
     const a=(i+.5)*Math.PI/12-Math.PI/2
     const x=side*(.055+1.426*Math.cos(a)),y=mid+1.426*Math.sin(a)
     d.put(new T.CylinderGeometry(.039,.048,.035,6).rotateX(Math.PI/2),strut,x,y,.55)
     d.put(box(.19,.029,.07).rotateZ(a*side),i%3?steel:glow,side*(.055+1.17*Math.cos(a)),mid+1.17*Math.sin(a),.552)
   }
   d.put(new T.CylinderGeometry(.27,.27,.13,32).rotateX(Math.PI/2),strut,side*.36,mid,.531)
   d.put(new T.CylinderGeometry(.208,.208,.15,32).rotateX(Math.PI/2),recess,side*.36,mid,.541)
   for(let k=-1;k<=1;k++)d.put(box(.211,.035,.035),glow,side*.36,mid+.077*k,.625)
   const door=d.build()
   ship.add(door)
   return door
 })
 return {ship,doors,seal}
}

// The brass-tipped runner travels on the port rail, alongside the skiff.
// The leading pad gives the flight lead a real surface to jump from.
export function boardingSled(){
 const {put,build}=kit()
 for(let j=0;j<8;j++){
   const z=-(.15+j*.70)
   put(new RoundedBoxGeometry(1.27,.16,.69,1,.035),dark,0,-.095,z)
   put(box(1.17,.026,.62),bronze,0,-.017,z)
   for(let k=0;k<7;k++)put(box(.94,.026,.06),dark,0,-.009,z-.261+k*.085)
   for(const s of [-1,1]){
     put(box(.054,.021,.61),j===7?light:blue,s*.564,-.001,z)
     put(cyl(.036,.035,.035),white,s*.49,-.003,z+.28)
   }
   if(j>5)for(let k=-2;k<=2;k++)put(box(.077,.011,.27).rotateY(-.53),gold,.172*k,.005,z)
 }
 for(const s of [-1,1]){
   put(box(.098,.21,5.62),white,s*.557,-.218,-2.59)
   put(box(.062,.04,5.44),gold,s*.608,-.184,-2.59)
   for(let i=0;i<4;i++){
     put(box(.17,.41,.38),dark,s*.46,-.413,-.65-1.33*i)
     put(box(.21,.054,.4),light,s*.46,-.61,-.65-1.33*i)
   }
 }
 return build()
}
