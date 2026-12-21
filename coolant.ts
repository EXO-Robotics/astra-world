import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {stairs,heightAt,type State} from './simulation'

const V=T.Vector3
// The reel sits just inside the porcelain stringer. All coordinates are
// relative to the current tower, including the moving end of the hose.
export function coupling(){
 const mount=new T.Group(),reel=new T.Group()
 mount.name='Suit coolant'
 mount.add(reel)
 reel.position.set(-1.82,3.06,2.68)
 reel.rotation.y=.69
 const brass=new T.MeshStandardMaterial({color:0xf9bd62,metalness:.77,roughness:.27})
 const blue=new T.MeshBasicMaterial({color:0x40e4ff})
 blue.color.multiplyScalar(1.55)
 const white=new T.MeshStandardMaterial({color:0xfff7e5,metalness:.22,roughness:.3})
 const dark=new T.MeshStandardMaterial({color:0x132635,metalness:.5,roughness:.4})
 const parts=new Map<T.Material,T.BufferGeometry[]>()
 function place(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
   if(!parts.has(m))parts.set(m,[])
   parts.get(m)!.push((g.index?g.toNonIndexed():g).translate(x,y,z))
 }
 place(new RoundedBoxGeometry(.91,1.44,.27,3,.11),white,0,.095,-.11)
 place(new RoundedBoxGeometry(.84,1.36,.09,2,.09),brass,0,.095,.036)
 place(new RoundedBoxGeometry(.798,1.32,.07,2,.07),dark,0,.095,.078)
 for(const [r,z,m] of [[.361,.12,brass],[.324,.14,dark],[.278,.168,blue],[.241,.19,dark],[.179,.22,brass],[.124,.254,dark],[.095,.288,blue],[.076,.32,brass]] as const)
   place(new T.CylinderGeometry(r,r,.055,48).rotateX(Math.PI/2),m,0,-.048,z)
 for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   place(new T.BoxGeometry(.028,.061,.018).rotateZ(-a),i%3===0?blue:brass,.315*Math.sin(a),.315*Math.cos(a)-.048,.182)
 }
 for(const side of [-1,1]){
   place(new T.CylinderGeometry(.056,.067,.77,12),brass,.27*side,-.75,-.064)
   place(new T.CylinderGeometry(.065,.065,.076,12),blue,.27*side,-.67,-.064)
 }
 parts.forEach((gs,m)=>reel.add(new T.Mesh(mergeGeometries(gs),m)))
 // Brass quick-disconnect rests in a cradle when the hose is stowed.
 const plug=new T.Group()
 for(const [h,r,y,m] of [[.21,.062,0,dark],[.042,.075,-.089,brass],[.04,.073,.08,brass],[.045,.048,.12,blue]] as const){
   const band=new T.Mesh(new T.CylinderGeometry(r,r,h,18),m)
   band.position.y=y
   plug.add(band)
 }
 plug.position.set(.28,-.399,.208)
 plug.rotation.x=-.38
 reel.add(plug)
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=204
 const ctx=canvas.getContext('2d')!,map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const sign=new T.Mesh(new T.PlaneGeometry(.76,.303),new T.MeshBasicMaterial({map}))
 sign.position.set(0,.522,.116)
 reel.add(sign)
 let caption=''
 function label(text:string){
   if(text===caption)return
   caption=text
   ctx.fillStyle='#071926';ctx.fillRect(0,0,512,204)
   ctx.fillStyle='#92faff';ctx.textAlign='center'
   ctx.font='bold 78px sans-serif';ctx.fillText('COOLANT',256,79)
   ctx.fillStyle=text==='LINKED'?'#6cffe5':'#ffd483'
   ctx.font='bold 62px sans-serif';ctx.fillText(text,256,172)
   map.needsUpdate=true
 }

 // A single reusable tube with distance-based bands. The line pays out
 // against the inner rail so a full revolution never cuts through the tower.
 const rings=170,sides=8
 const points=Array.from({length:rings},()=>new V())
 const geometry=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(rings*sides*3),3).setUsage(T.DynamicDrawUsage)
 const uv=new T.BufferAttribute(new Float32Array(rings*sides*2),2).setUsage(T.DynamicDrawUsage)
 const indices=[]
 for(let i=0;i<rings-1;i++)for(let k=0;k<sides;k++){
   const j=i*sides+k,n=i*sides+(k+1)%sides
   indices.push(j,n,j+sides,n,n+sides,j+sides)
 }
 geometry.setIndex(indices)
 geometry.setAttribute('position',pos)
 geometry.setAttribute('uv',uv)
 const material=new T.ShaderMaterial({
   uniforms:{clock:{value:0},linked:{value:0}},side:T.DoubleSide,
   vertexShader:`varying vec2 st;
   void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 st;uniform float clock,linked;
   void main(){
     float sleeve=step(.87,fract(st.x*1.24));
     float flow=pow(max(0.,cos(4.6*st.x-clock*6.)),10.)*linked;
     float stripe=.5+.5*cos(2.*st.y+st.x*2.9);
     vec3 c=vec3(.009,.2,.42)+vec3(.04,.7,1.06)*stripe*(.52+linked*.61);
     c=mix(c,vec3(.035,.061,.082),sleeve);
     gl_FragColor=vec4(c+flow*vec3(.34,1.8,2.7),1.);
   }`
 })
 const cable=new T.Mesh(geometry,material)
 cable.name='Live supply hose';cable.frustumCulled=false
 mount.add(cable)
 const anchor=new V(0,-.048,.345).applyQuaternion(reel.quaternion).add(reel.position)
 const tip=new V(),tangent=new V(),right=new V(),up=new V()
 function update(s:State,t:number,key:string,grip?:{end:T.Vector3;rotation:T.Quaternion}){
   const linked=s.foot&&s.tethered
   plug.visible=!linked||!!grip
   if(!linked){
     plug.position.set(.28,-.399,.208);plug.rotation.set(-.38,0,0)
   }
   label(linked?'LINKED':key+'   ATTACH')
   material.uniforms.clock.value=t
   material.uniforms.linked.value=Number(linked)
   let n=0
   points[n++].copy(anchor)
   if(linked&&grip){
     plug.position.copy(reel.worldToLocal(tip.copy(grip.end)))
     reel.getWorldQuaternion(plug.quaternion).invert().multiply(grip.rotation)
     tip.set(0,-.108,0).applyQuaternion(grip.rotation).add(grip.end)
     mount.worldToLocal(tip)
     for(let i=1;i<=24;i++){
       const f=i/24
       const p=points[n++].lerpVectors(anchor,tip,f)
       p.y-=(.27+.21*Math.sin(Math.PI*s.coolant))*Math.sin(f*Math.PI)
       p.z+=.12*Math.sin(f*Math.PI)
     }
   }else if(!linked){
     // The free end loops underneath the socket into a retaining clip.
     for(let i=1;i<=18;i++){
       const f=i/18
       points[n++].set(.28*f,-.048-.44*f-.25*Math.sin(f*Math.PI),.345-.095*f+.19*Math.sin(f*Math.PI))
          .applyQuaternion(reel.quaternion).add(reel.position)
     }
   }else{
     const length=Math.max(0,s.walk-7)
     for(let j=0;j<=Math.ceil(length);j++){
       const step=5+Math.min(j,length),a=-step*stairs.angle
       points[n++].set(3.54*Math.sin(a),heightAt(step)+.46,3.54*Math.cos(a))
     }
     const a=-s.walk*stairs.angle,last=points[n-1]
     tip.set(s.radius*Math.sin(a)+.18*Math.cos(s.footYaw),heightAt(s.walk)+.92,
       s.radius*Math.cos(a)-.18*Math.sin(s.footYaw))
     for(let i=1;i<=14;i++){
       const f=i/14
       const p=points[n++].lerpVectors(last,tip,f)
       p.y-=(.21+.028*Math.sin(t*2.7))*Math.sin(f*Math.PI)
     }
   }
   let metres=0
   up.set(0,1,0)
   for(let i=0;i<n;i++){
     if(i)metres+=points[i].distanceTo(points[i-1])
     tangent.subVectors(points[Math.min(i+1,n-1)],points[Math.max(0,i-1)]).normalize()
     if(Math.abs(tangent.dot(up))>.999)up.set(1,0,0)
     right.crossVectors(tangent,up).normalize()
     up.crossVectors(right,tangent)
     const p=points[i]
     for(let k=0;k<sides;k++){
       const a=k*Math.PI*2/sides,c=.044*Math.cos(a),d=.044*Math.sin(a),id=i*sides+k
       pos.setXYZ(id,p.x+c*right.x+d*up.x,p.y+c*right.y+d*up.y,p.z+c*right.z+d*up.z)
       uv.setXY(id,metres,a)
     }
   }
   geometry.setDrawRange(0,(n-1)*sides*6)
   pos.needsUpdate=uv.needsUpdate=true
 }
 return {mount,reel,update}
}
