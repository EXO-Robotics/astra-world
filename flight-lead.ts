import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

import {ramp,type LaunchPose} from './launch'
type Point=[number,number,number]
type Finish=[number,number,number,number?] // pigment, roughness, metalness, emission
const ivory:Finish=[0xfff7e4,.36,.16], cloth:Finish=[0xdddcd0,.79,.025], seam:Finish=[0x989d9c,.76,.08]
const rubber:Finish=[0x111821,.68,.06], rib:Finish=[0x303946,.44,.21], steel:Finish=[0x8998a4,.3,.72]
const brass:Finish=[0xffb049,.24,.77], yellow:Finish=[0xffa713,.32,.26], orange:Finish=[0xe54b0b,.48,.12]
const blue:Finish=[0x24609c,.38,.19], navy:Finish=[0x203753,.5,.25], cyan:Finish=[0x5bedff,.2,.15,2.3]
const {sin,cos,PI}=Math, V=T.Vector3


// A spherical window cut with a rounded rectangular perimeter. Its nested
// gasket, retaining ring and glass all follow the helmet's curvature.
function windowCap(radius:number,width:number,height:number){
 const pos:number[]=[],idx:number[]=[]
 for(let j=0;j<=12;j++)for(let i=0;i<64;i++){
   const a=i*PI/32, curve=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.53)*j/12
   const lon=width*curve(cos(a)),lat=height*curve(sin(a))+.03
   pos.push(radius*.94*sin(lon)*cos(lat),radius*sin(lat),radius*cos(lon)*cos(lat))
   const k=j*64+i,l=j*64+(i+1)%64
   if(j)idx.push(k-64,k,l,k-64,l,l-64)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setIndex(idx)
 geo.computeVertexNormals()
 // Smooth the polar seam at the optical centre.
 for(let i=0;i<64;i++)geo.attributes.normal.setXYZ(i,0,.03,1)
 return geo
}

function goldGlass(){
 const mat=new T.MeshStandardMaterial({color:0xf99a32,roughness:.105,metalness:.94})
 // Real scene IBL plus the silhouettes of two banks of cabin lamps. The
 // latter also work on the low-end path without a floating-point PMREM.
 mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
     float sky = smoothstep(-.055,.5,r.y);
     float rim = pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
     float horizon = exp(-abs(r.y-.05)*14.);
     vec3 tint = vec3(.033,.009,.006) + vec3(.67,.29,.04)*(sky*.55+horizon*.63+rim);
     tint += vec3(.21,.058,.003)*(1.-smoothstep(-.95,-.33,r.y));
     float lamp = smoothstep(.984,.999,dot(r,normalize(vec3(-.76,.4,.47))));
     float bar = 1.-smoothstep(.015,.05,abs(r.y-.52+.17*r.x));
     float bank = smoothstep(.08,.14,r.x)*(1.-smoothstep(.76,.78,r.x))*smoothstep(.08,.14,fract(7.*r.x));
     tint += vec3(3.5,2.5,.94)*lamp + vec3(1.15,2.14,2.4)*bar*bank*step(0.,r.z);
     tint += vec3(.1,.46,.65)*pow(max(0.,-r.x),13.)*smoothstep(-.7,.06,r.y);
     outgoingLight = outgoingLight*.69 + tint;
     #include <opaque_fragment>`)
 }
 return mat
}

export function flightLead(){
 const root=new T.Group(), bones:T.Bone[]=[], parts:T.BufferGeometry[]=[]
 function joint(name:string,parent:T.Bone|null,x:number,y:number,z:number){
   const b=new T.Bone()
   b.name=name
   b.position.set(x,y,z)
   if(parent)parent.add(b)
   bones.push(b)
   return b
 }
 const pelvis=joint('Pelvis',null,0,.95,0),body=joint('Torso',pelvis,0,.1,0)
 const head=joint('Helmet',body,0,.695,.024)

 // Rigid bone weights preserve hard panel edges. Bake the entire articulated
 // suit, including all the finger segments, into one indexed mesh.
 function add(b:T.Bone,g:T.BufferGeometry,f:Finish,x=0,y=0,z=0,rx=0,ry=0,rz=0){
   b.updateWorldMatrix(true,false)
   g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z).applyMatrix4(b.matrixWorld)
   g.deleteAttribute('uv')
   const n=g.attributes.position.count,id=bones.indexOf(b),c=new T.Color(f[0])
   if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i))
   const color=new Float32Array(n*3),material=new Float32Array(n*3)
   const indices=new Uint16Array(n*4),weights=new Float32Array(n*4)
   for(let i=0;i<n;i++){
     c.toArray(color,i*3)
     material[i*3]=f[1];material[i*3+1]=f[2];material[i*3+2]=f[3]??0
     indices[i*4]=id;weights[i*4]=1
   }
   g.setAttribute('color',new T.BufferAttribute(color,3))
   g.setAttribute('finish',new T.BufferAttribute(material,3))
   g.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
   g.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
   parts.push(g)
 }
 function panel(b:T.Bone,f:Finish,x:number,y:number,z:number,w:number,h:number,d:number,r=.006,rz=0,rx=0,ry=0){
   add(b,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),f,x,y,z,rx,ry,rz)
 }
 function oval(b:T.Bone,f:Finish,x:number,y:number,z:number,w:number,h:number,d:number,n=16){
   add(b,new T.SphereGeometry(1,n,Math.max(6,n/2)).scale(w,h,d),f,x,y,z)
 }
 function drum(b:T.Bone,f:Finish,x:number,y:number,z:number,r:number,h:number,axis:'x'|'y'|'z'='y',depth=1,n=20){
   add(b,new T.CylinderGeometry(r,r,h,n).scale(1,1,depth),f,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0)
 }
 function shell(b:T.Bone,f:Finish,profile:[number,number][],depth=1,x=0,z=0){
   const geo=new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),24)
   geo.scale(1,1,depth)
   add(b,geo,f,x,0,z)
 }
 function bellows(b:T.Bone,y:number,r:number,length:number,n:number,depth=1){
   const profile:[number,number][]=[]
   for(let i=0;i<n;i++){
     const h=length/n,k=y-length/2+i*h
     profile.push([k,r*.90],[k+h*.26,r],[k+h*.62,r],[k+h*.9,r*.9])
   }
   shell(b,rib,profile,depth)
   drum(b,rubber,0,y,0,r*.91,length+.008,'y',depth)
 }
 function pipe(b:T.Bone,f:Finish,points:Point[],r:number,grooves=0){
   const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
   const tube=new T.TubeGeometry(path,grooves?grooves*4:24,r,10,false)
   if(grooves){
     const {position,normal}=tube.attributes
     for(let i=0;i<position.count;i++){
       const a=Math.floor(i/11)%4
       if(a!==0)continue
       const v=new V().fromBufferAttribute(position,i).addScaledVector(new V().fromBufferAttribute(normal,i),-.22*r)
       position.setXYZ(i,v.x,v.y,v.z)
     }
     tube.computeVertexNormals()
   }
   add(b,tube,f)
 }

 // Helm, sunshade and pressure seals
 oval(head,ivory,0,0,-.006,.181,.196,.186,40)
 add(head,windowCap(.203,1.32,.762),rubber)
 add(head,windowCap(.206,1.26,.697),brass)
 add(head,windowCap(.208,1.22,.659),rib)
 head.add(new T.Mesh(windowCap(.21,1.185,.62),goldGlass()))
 panel(head,ivory,0,-.135,.124,.124,.035,.039,.012,0,.61)
 panel(head,rubber,0,-.132,.145,.067,.011,.008,.003,0,.61)
 panel(head,ivory,0,.157,.098,.112,.044,.09,.016,0,-.47)
 panel(head,navy,0,.165,.139,.075,.022,.014,.004,0,-.47)
 panel(head,cyan,0,.167,.146,.048,.007,.006,.002,0,-.47)
 for(const s of [-1,1]){
   drum(head,rubber,s*.17,.002,-.009,.085,.031,'x')
   drum(head,steel,s*.186,.002,-.009,.076,.016,'x')
   drum(head,ivory,s*.198,.002,-.009,.067,.018,'x')
   drum(head,navy,s*.209,.002,-.009,.046,.009,'x')
   drum(head,brass,s*.215,.002,-.009,.036,.006,'x')
   drum(head,steel,s*.22,.002,-.009,.024,.008,'x')
   for(let i=0;i<6;i++)drum(head,rib,s*.209,.002+.055*sin(i*PI/3),-.009+.055*cos(i*PI/3),.005,.005,'x',1,8)
   pipe(head,steel,[[s*.154,-.063,.065],[s*.126,-.118,.102],[s*.062,-.137,.136]],.007)
   panel(head,yellow,s*.104,.128,-.093,.027,.118,.036,.008,-s*.32,-.75)
 }
 // Pressurised waist, hard upper torso and neck bearing
 oval(pelvis,cloth,0,.002,0,.231,.142,.156)
 bellows(body,.066,.2,.143,7,.77)
 drum(pelvis,navy,0,.067,0,.235,.074,'y',.731)
 drum(pelvis,steel,0,.096,0,.236,.009,'y',.735)
 panel(pelvis,steel,0,.067,.166,.123,.066,.033,.011)
 panel(pelvis,rubber,0,.067,.185,.087,.043,.011)
 panel(pelvis,yellow,0,.067,.192,.042,.026,.006,.002)
 shell(body,ivory,[[.116,.177],[.12,.203],[.144,.227],[.29,.246],[.363,.26],[.421,.227],[.453,.173],[.457,.135]],.735)
 drum(body,steel,0,.458,0,.19,.03,'y',.93)
 drum(body,rubber,0,.48,0,.184,.024,'y',.93)
 drum(body,ivory,0,.497,0,.196,.021,'y',.93)
 drum(body,brass,0,.514,0,.18,.014,'y',.95)
 // Life support unit, raised rails and redundant pressure bottles
 panel(body,navy,0,.231,-.201,.432,.568,.219,.054)
 panel(body,steel,0,.239,-.283,.409,.525,.103,.043)
 panel(body,ivory,0,.298,-.335,.307,.352,.055,.027)
 panel(body,navy,0,.35,-.362,.24,.166,.024,.011)
 for(let i=0;i<7;i++)panel(body,steel,0,.292+i*.019,-.379,.207,.008,.012,0)
 panel(body,yellow,0,.206,-.364,.239,.041,.021)
 for(const s of [-1,1]){
   panel(body,blue,s*.182,.242,-.334,.053,.471,.037,.016)
   drum(body,blue,s*.227,.192,-.219,.057,.327)
   for(const y of [.035,.348]){
     oval(body,steel,s*.227,y,-.219,.057,.052,.057)
     drum(body,rib,s*.227,y,-.219,.061,.036)
   }
   panel(body,navy,s*.159,.324,.132,.057,.241,.039,.012,-s*.19,0,s*.46)
   panel(body,steel,s*.168,.354,.152,.069,.044,.031,.007,-s*.19,0,s*.46)
   panel(body,yellow,s*.168,.354,.165,.043,.015,.019,.002,-s*.19,0,s*.46)
   panel(pelvis,ivory,s*.157,.048,.125,.092,.103,.059,.015,0,0,s*.64)
   panel(pelvis,rib,s*.171,.052,.154,.05,.023,.009,.004,0,0,s*.64)
 }
 // Instrument bay with inset display, status lights and rotary oxygen valve
 panel(body,rubber,0,.286,.181,.274,.187,.07,.025)
 panel(body,steel,0,.286,.206,.266,.174,.041,.018)
 panel(body,ivory,0,.286,.219,.249,.156,.029,.015)
 panel(body,navy,-.028,.306,.237,.149,.082,.015)
 panel(body,rubber,-.028,.306,.245,.13,.068,.004,0)
 for(let i=0;i<9;i++)panel(body,i>6?yellow:cyan,-.079+i*.012,.305,.248,.007,.039-i*.002,.003,0)
 drum(body,rib,.071,.306,.239,.035,.021,'z')
 drum(body,orange,.071,.306,.252,.026,.018,'z')
 panel(body,ivory,.071,.306,.262,.034,.008,.004,0,-.78)
 for(let i=0;i<5;i++)panel(body,[rib,blue,blue,rib,orange][i],-.08+i*.04,.236,.24,.029,.02,.015,.003)
 for(const s of [-1,1])for(const h of [.222,.349])drum(body,rib,s*.11,h,.235,.005,.004,'z',1,8)
 // Corrugated supply line hugs the left flank and returns to the pack
 pipe(body,blue,[[.154,.175,.201],[.182,.094,.216],[.24,-.008,.172],[.281,-.04,.024],[.285,.002,-.127],[.245,.099,-.208]],.03,41)
 for(const s of [-1,1]){
   drum(body,navy,s*.154,.175,.132,.05,.076,'z')
   drum(body,steel,s*.154,.175,.176,.045,.024,'z')
   drum(body,s>0?blue:brass,s*.154,.175,.195,.034,.021,'z')
 }

 const limbs=[-1,1].map(s=>{
   const side=s<0?'R':'L'
   const hip=joint(side+' thigh',pelvis,.122*s,0,0)
   const shin=joint(side+' shin',hip,0,-.407,0)
   const boot=joint(side+' boot',shin,0,-.409,0)
   // Rolled fabric under a utility pocket, articulated knee and shin armour
   shell(hip,cloth,[[-.395,.081],[-.366,.096],[-.344,.101],[-.338,.094],[-.313,.105],[-.304,.097],
     [-.24,.112],[-.157,.115],[-.092,.114],[-.074,.118],[-.065,.107],[-.05,.114],[.018,.095]],1.057)
   drum(hip,rib,0,-.18,0,.117,.043,'y',1.065)
   drum(hip,seam,0,-.28,0,.109,.016,'y',1.065)
   panel(hip,seam,s*.076,-.193,.081,.104,.158,.061,.016,0,0,s*.77)
   panel(hip,ivory,s*.084,-.192,.087,.097,.148,.064,.017,0,0,s*.77)
   panel(hip,navy,s*.105,-.164,.11,.088,.025,.009,.004,0,0,s*.77)
   panel(hip,brass,s*.11,-.164,.115,.027,.017,.009,.001,0,0,s*.77)
   bellows(hip,-.385,.099,.112,6)
   oval(shin,rubber,0,-.003,0,.094,.107,.098)
   panel(shin,steel,0,-.019,.074,.158,.166,.085,.034)
   panel(shin,ivory,0,-.017,.087,.15,.146,.083,.035)
   panel(shin,yellow,0,.012,.125,.105,.019,.011,.003)
   drum(shin,steel,s*.092,0,0,.05,.017,'x')
   drum(shin,rib,s*.104,0,0,.027,.011,'x')
   shell(shin,cloth,[[-.323,.079],[-.302,.09],[-.287,.085],[-.252,.09],[-.244,.085],[-.185,.092],
     [-.129,.097],[-.084,.092],[-.068,.098],[-.044,.089],[0,.08]],1.098)
   panel(shin,ivory,0,-.176,.076,.113,.18,.054,.019,0,.056)
   panel(shin,seam,0,-.176,.104,.011,.127,.003,0,0,.056)
   drum(shin,navy,0,-.273,0,.094,.032,'y',1.06)
   drum(shin,orange,0,-.3,0,.093,.022,'y',1.06)
   bellows(shin,-.357,.093,.085,5)
   oval(boot,rib,0,0,0,.091,.089,.103)
   panel(boot,ivory,0,-.041,.024,.193,.132,.235,.044)
   panel(boot,ivory,0,-.066,.118,.197,.091,.206,.035)
   panel(boot,rubber,0,-.104,.059,.207,.053,.338,.018)
   panel(boot,steel,0,-.089,.182,.207,.052,.091,.016)
   for(let i=0;i<8;i++)panel(boot,rib,0,-.132,-.081+i*.04,.188,.016,.023,0)
   for(let i=0;i<3;i++)panel(boot,navy,0,-.005-i*.016,.123+i*.02,.158,.018,.032,.005,0,.51)

   const upper=joint(side+' shoulder',body,.285*s,.38,0)
   const fore=joint(side+' elbow',upper,0,-.318,0)
   const hand=joint(side+' wrist',fore,0,-.272,0)
   oval(upper,rubber,0,-.006,0,.118,.117,.126)
   shell(upper,cloth,[[-.302,.074],[-.278,.083],[-.263,.077],[-.241,.088],[-.232,.08],
     [-.192,.094],[-.167,.089],[-.148,.096],[-.104,.103],[-.047,.101],[0,.084]],1.06)
   // Two-piece ochre shoulder shell with a dark underside and rolled lip
   shell(upper,orange,[[-.103,.108],[-.097,.123],[-.08,.128],[-.066,.127]],1,.011*s)
   shell(upper,yellow,[[-.078,.128],[-.035,.131],[.015,.128],[.065,.11],[.091,.084],[.112,.048],[.118,0]],1,.011*s)
   drum(upper,rubber,0,-.115,0,.112,.026)
   drum(upper,steel,0,-.133,0,.108,.014)
   drum(upper,navy,0,-.17,0,.099,.044)
   drum(upper,ivory,0,-.167,0,.102,.011)
   drum(upper,rib,s*.134,-.012,0,.056,.018,'x')
   drum(upper,steel,s*.145,-.012,0,.043,.009,'x')
   drum(upper,blue,s*.152,-.012,0,.034,.009,'x')
   panel(upper,ivory,s*.158,-.012,0,.006,.041,.012,0,0,-.57)
   for(const a of [-1,1])drum(upper,rib,s*.052,-.055,a*.123,.008,.008,'z',1,8)
   bellows(upper,-.284,.084,.108,6)
   oval(fore,rubber,0,-.01,0,.085,.087,.084)
   drum(fore,steel,s*.077,0,0,.041,.019,'x')
   drum(fore,rib,s*.089,0,0,.026,.012,'x')
   shell(fore,ivory,[[-.218,.064],[-.195,.079],[-.082,.093],[-.069,.095],[-.05,.086],[-.048,.073]])
   panel(fore,s<0?navy:steel,0,-.128,.08,.089,.116,.037,.014,0,-.1)
   panel(fore,s<0?cyan:rib,0,-.116,.1,.058,.015,.003,0,0,-.1)
   drum(fore,steel,0,-.208,0,.08,.02)
   drum(fore,orange,0,-.226,0,.077,.019)
   bellows(fore,-.254,.069,.043,3)

   // The palm faces local -Z, so a raised hand faces the observer.
   panel(hand,rubber,0,-.054,0,.146,.117,.078,.025)
   panel(hand,ivory,0,-.053,.015,.147,.109,.066,.021)
   panel(hand,rib,0,-.05,-.035,.117,.081,.022,.011)
   panel(hand,yellow,0,-.047,.048,.08,.022,.005,.002)
   const fingers=[.108,.123,.112,.089,.09].map((len,i)=>{
     const thumb=i===4
     const base=joint(side+' digit '+i,hand,thumb?-s*.058:s*(i-1.5)*.036,thumb?-.038:-.098,thumb?-.013:0)
     const end=joint(side+' tip '+i,base,0,-len*.53,0)
     const r=thumb?.02:.016
     for(const [index,b] of [base,end].entries()){
       const length=len*(index?.47:.53)
       oval(b,rubber,0,0,0,r,r,r,10)
       panel(b,ivory,0,-length*.53,0,r*1.94,length-.004,r*2,.011)
       if(index)oval(b,rib,0,-length,0,r*.94,r*.77,r*.94,10)
     }
     return {base,end}
   })
   return {s,hip,shin,boot,upper,fore,hand,fingers}
 })

 const suit=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1})
 suit.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec3 finish; varying vec3 vFinish;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvFinish=finish;')
   shader.fragmentShader='varying vec3 vFinish;\n'+shader.fragmentShader
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=vFinish.x;')
     .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=vFinish.y; totalEmissiveRadiance+=vFinish.z*diffuseColor.rgb;')
 }
 const mesh=new T.SkinnedMesh(mergeGeometries(parts),suit)
 mesh.name='Flight lead'
 mesh.add(pelvis)
 mesh.bind(new T.Skeleton(bones))
 mesh.frustumCulled=false
 root.add(mesh)
 parts.length=0

 // All clips can be sampled out of sequence. Angles are in radians. Arm
 // pitches measure forward elevation from straight down, independent of
 // the elbow, so the raised glove can hold steady while the shoulder moves.
 type Arm=[pitch:number,yaw:number,forePitch:number,foreYaw:number,roll:number,wrist:number,grip:number]
 type Leg=[flex:number,knee:number,toe:number,spread:number]
 const idle:Leg=[.12,.24,0,.115]
 const blend=<A extends number[]>(a:A,b:A,t:number)=>a.map((v,i)=>v+(b[i]-v)*t) as A
 const orientation=(pitch:number,yaw:number,twist:number)=>new T.Quaternion()
   .setFromEuler(new T.Euler(-pitch,yaw,0,'YXZ'))
   .multiply(new T.Quaternion().setFromAxisAngle(new V(0,1,0),twist))
 // Place the leading knuckles on the moving switch. Solve the elbow in
 // suit space, then express both bones in their respective parent frames.
 const knuckle=new T.Object3D()
 knuckle.position.y=-.142
 limbs[0].hand.add(knuckle)
 function reach(target:T.Vector3,amount:number){
   const {upper,fore,hand}=limbs[0]
   const origin=upper.position.clone().applyQuaternion(body.quaternion).add(body.position).add(pelvis.position)
   const push=new V(.45,0,-.89).normalize().applyQuaternion(root.quaternion.clone().invert())
   const delta=target.clone().addScaledVector(push,-.142).sub(origin)
   const d=T.MathUtils.clamp(delta.length(),.07,.589)
   delta.normalize()
   const elbow=new V(-.74,-1,.16)
   elbow.addScaledVector(delta,-elbow.dot(delta)).normalize()
   const along=(d*d+.318**2-.272**2)/(2*d)
   elbow.multiplyScalar(Math.sqrt(.318**2-along**2)).addScaledVector(delta,along)
   const down=new V(0,-1,0)
   const orient=(v:T.Vector3)=>new T.Quaternion().setFromUnitVectors(down,v.normalize())
   const lower=orient(delta.multiplyScalar(d).sub(elbow))
   const arm=orient(elbow)
   upper.quaternion.slerp(body.quaternion.clone().invert().multiply(arm),amount)
   fore.quaternion.slerp(arm.invert().multiply(lower),amount)
   hand.quaternion.slerp(lower.invert().multiply(orient(push)),amount)
 }
 function pose(t:number,p:LaunchPose,target:T.Vector3){
   const {turn,caught}=p
   const walk=1-ramp(t,1.19,1.88),stride=PI*(t/.457+.31)
   const explain=ramp(t,7.14,8.32)*(1-ramp(t,10.96,12.06))
   const reassure=ramp(t,6.76,7.15)*(1-ramp(t,7.36,8.13))
   const emphasize=ramp(t,1.72,2.33)*(1-ramp(t,3.17,3.99))
   const lastLook=ramp(t,15.78,16.93)*(1-ramp(t,17.96,18.51))
   const press=ramp(t,17.89,18.73)*(1-ramp(t,19.03,19.53))
   const brace=ramp(t,20.17,20.56),fall=ramp(t,20.57,21.27)
   const nod=.072*sin(5.8*t)*sin(2.3*t)
   body.rotation.set(.047+.021*sin(2.84*t)+.096*press-.26*brace+.47*fall+.31*caught,
     .031*sin(1.53*t)+.106*walk*cos(stride)+.19*explain-.224*lastLook+.20*press-.28*fall,
     -.024+.051*walk*sin(stride)+.19*brace-.29*fall,'YXZ')
   body.position.y=.1+.005*sin(2.84*t)
   // Helmet leads the turn, looks back to the pilot for the final line,
   // then follows the hand and the opening iris.
   const glance=ramp(t,11.43,12.44)
   head.rotation.set(nod-.075+.18*explain+.39*glance-.27*lastLook-.38*ramp(t,18.95,19.62)-.29*brace+.84*caught,
      -.72*walk+.03*sin(t*1.4)+.75*explain+1.15*glance-1.15*turn-.98*lastLook+.88*ramp(t,18.91,19.63)-.77*fall,
      -.034-.085*emphasize+.08*reassure+.17*fall,'YXZ')
   head.quaternion.premultiply(body.quaternion.clone().invert())
   let support=0
   for(const {s,hip,shin,boot,upper,fore,hand,fingers} of limbs){
     const right=s<0,sway=sin(t*2.15+s)
     const calm:Arm=[.25+.016*sway,1.37,.41+.06*sway,.11,1.46,.03,.57]
     const u=s*cos(stride),lift=Math.max(0,-s*sin(stride))
     let leg=blend(idle,[.19+.46*u+.11*lift,.34+.76*lift,.36*lift*Math.max(0,-u),.095],walk)
     const pivot=Math.sin(PI*ramp(t,right?12.68:11.78,right?13.66:12.68))
     leg=blend(leg,[.35,.65,.12,.17],pivot)
     leg=blend(leg,right?[.87,1.42,.17,.22]:[.28,.92,0,.22],brace)
     leg=blend(leg,right?[-.38,.46,.62,.18]:[1.10,1.02,.03,.26],fall)
     leg=blend(leg,[1.53,2.15,.59,.23],caught)
     let arm=blend(calm,[.23-.53*u,.17,1.02-.51*u,.09,1.43,.011,.84],walk)
     if(right){
       arm=blend(arm,[.34,.71,1.64,.19,2.64,.04,.33],emphasize)
       arm=blend(arm,[.32,.66,1.45,.31,2.52,.05,.12],reassure)
       arm=blend(arm,[.37,.46,1.32,.086,1.31,.03,.92],turn)
       arm[6]+=(1-arm[6])*press
     }else{
       arm=blend(arm,[1.49,1.27,1.98,1.29+.12*sin(4*t),1.52,.02,.93],explain)
     }
     arm=blend(arm,right?[1.83,1.21,2.04,1.28,.19,.24,.03]:[1.3,1.09,1.46,1.17,.84,.12,.16],brace)
     arm=blend(arm,right?[2.31,.74,2.54,.69,.19,.32,0]:[1.81,.44,2.23,.31,.78,-.09,.21],fall)
     arm=blend(arm,[.64,.69,1.82,-.89,1.32,.14,.89],caught)
     const [flex,knee,toe,spread]=leg
     hip.rotation.set(-flex,0,s*spread,'ZXY')
     shin.rotation.x=knee
     boot.rotation.set(toe,s*.076,0)
     const shank=hip.quaternion.clone().multiply(shin.quaternion)
     boot.quaternion.premultiply(shank.invert())
     const length=(.407*cos(flex)+.409*cos(knee-flex))*cos(spread)
     support=Math.max(support,length+.14*cos(toe)+.217*sin(toe))
     const [a,y,b,h,roll,wrist,fist]=arm
     upper.quaternion.copy(orientation(a,s*y,-s*y))
     const elbow=orientation(b,s*h,s*roll)
     fore.quaternion.copy(upper.quaternion).invert().multiply(elbow)
     hand.quaternion.copy(elbow).invert().multiply(orientation(b+wrist,s*h,s*roll))
     fingers.forEach(({base,end},i)=>{
       const thumb=i===4
       const grip=!right&&i===0?fist*(1-explain):fist
       const fan=thumb?-s*(.94-1.61*grip):s*(i-1.5)*(.189-.17*grip)
       base.rotation.set((thumb?.27:.028)+(thumb?.72:1.44)*grip,0,fan,'ZXY')
       end.rotation.x=.066+(thumb?.31:1.41)*grip
     })
   }
   const floating=ramp(t,20.8,21.12)
   pelvis.position.y=support*(1-floating)+.947*floating
   if(press>0)reach(target,press)
 }
 return {root,pose,knuckle}
}
