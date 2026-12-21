import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {launch,ramp,switchLift} from './launch'

// The pedestal retracts below the runner once the lock releases.
export function hatchSwitch(sled:T.Object3D){
 const post=new T.Group()
 sled.add(post)
 post.rotation.y=-.22
 const frame=new T.MeshStandardMaterial({color:0x222c3b,roughness:.38,metalness:.58})
 const gold=new T.MeshStandardMaterial({color:0xffae45,roughness:.28,metalness:.65})
 const lamp=new T.MeshBasicMaterial()
 const add=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number)=>{
   const obj=new T.Mesh(g,m)
   post.add(obj)
   obj.position.set(x,y,z)
   return obj
 }
 const block=(w:number,h:number,d:number,r=.012)=>new RoundedBoxGeometry(w,h,d,2,r)
 add(block(.145,1.19,.125),frame,-.02,.54,0)
 add(block(.048,.93,.012),gold,-.02,.56,.063)
 add(block(.444,.49,.139,.034),gold,0,1.37,0)
 add(block(.428,.468,.099,.03),frame,0,1.37,.04)
 const label=document.createElement('canvas')
 label.width=512;label.height=112
 const ctx=label.getContext('2d')!
 ctx.fillStyle='#08101e';ctx.fillRect(0,0,512,112)
 ctx.font='bold 83px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff4d4'
 ctx.fillText('OPEN DOOR',256,84,492)
 const texture=new T.CanvasTexture(label)
 texture.colorSpace=T.SRGBColorSpace
 add(new T.PlaneGeometry(.404,.091),new T.MeshBasicMaterial({map:texture}),0,1.531,.091)
 const disk=(r:number,d:number)=>new T.CylinderGeometry(r,r,d,36).rotateX(Math.PI/2)
 add(disk(.145,.034),gold,0,1.315,.101)
 add(disk(.124,.032),frame,0,1.315,.109)
 const cap=add(disk(.099,.061),lamp,0,1.315,.15)
 const contact=new T.Object3D()
 contact.position.z=.0305;cap.add(contact)
 for(const s of [-1,1]){
   const arrow=new T.Mesh(block(.012,.057,.004,.002),frame)
   arrow.position.set(.051*s,0,.032)
   cap.add(arrow)
   for(const side of [-1,1]){
     const line=new T.Mesh(block(.045,.012,.004,.002),frame)
     line.position.set(.018*s,.012*side,.032)
     line.rotation.z=-.65*side*s
     cap.add(line)
   }
 }
 function update(t:number){
   const lift=switchLift(t)
   post.visible=lift>0
   post.position.set(.677,-1.65*(1-lift),-2.007)
   cap.position.z=.15-.039*ramp(t,18.73,launch.unlock)
   const released=t>=launch.unlock
   if(released)lamp.color.setRGB(.1,2.7,2.6)
   else lamp.color.setRGB(3.1,.31,.016)
 }
 return {update,contact}
}
