import * as T from 'three'
import {ramp} from './launch'

// A palm-size tactical model over the pilot's console explains the four
// field sources during the cooling and gravity briefing.
export function briefingMap(parent:T.Group){
 const display=new T.Group(),system=new T.Group()
 display.add(system)
 parent.add(display)
 const luminous=(hex:number,opacity=1)=>new T.MeshBasicMaterial({color:hex,transparent:true,
   blending:T.AdditiveBlending,opacity,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
 const pale=luminous(0xb5fbff,.9),blue=luminous(0x42c8ff,.54),amber=luminous(0xffad41,.96)
 function ring(root:T.Object3D,r:number,w:number,y:number,mat:T.Material,flat=true){
   const m=new T.Mesh(new T.RingGeometry(r-w,r,96),mat)
   if(flat)m.rotateX(-Math.PI/2)
   m.position.y=y
   root.add(m)
   return m
 }
 const sea=new T.Mesh(new T.SphereGeometry(.357,32,18),new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`varying vec3 p,n;
   void main(){p=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec3 p,n;
   void main(){
     float fresnel=pow(1.-max(0.,normalize(n).z),2.);
     float grid=max(smoothstep(.98,1.,cos(96.*p.y)),smoothstep(.99,1.,sin(atan(p.x,p.z)*16.)));
     float bands=.5+.5*sin(p.y*369.);
     gl_FragColor=vec4(vec3(.09,.67,1.2),.16+.91*fresnel+.13*bands+.39*grid);
   }`
 }))
 const equator=ring(sea,.414,.003,0,pale)
 equator.rotation.x+=.39
 system.add(sea)
 const table=new T.Group()
 system.add(table)
 table.rotation.x=.30
 ring(table,.572,.004,-.37,amber)
 ring(table,.485,.006,-.37,blue)
 const sun=new T.Mesh(new T.SphereGeometry(.47,32,5,0,2*Math.PI,0,1.31),luminous(0xff6421,.63))
 sun.scale.y=.21;sun.position.y=-.397
 table.add(sun)
 const beams:T.Mesh[]=[]
 for(let i=0;i<4;i++){
   const a=Math.PI*.5*i+.43,x=.454*Math.sin(a),z=.454*Math.cos(a)
   const spire=new T.Mesh(new T.CylinderGeometry(.019,.064,.19,9),pale)
   spire.position.set(x,-.28,z)
   const lens=new T.Mesh(new T.SphereGeometry(.032,10,6),amber)
   lens.position.set(x,-.164,z)
   table.add(spire,lens)
   const beam=new T.Mesh(new T.CylinderGeometry(.004,.009,1,6).translate(0,.5,0),pale)
   beam.position.copy(lens.position)
   table.add(beam)
   beams.push(beam)
 }
 const d=new T.Vector3(),axis=new T.Vector3(0,1,0)
 return (t:number,hull:T.Vector3)=>{
   display.visible=t>6.95&&t<16.74
   if(!display.visible)return
   display.position.copy(hull).add(d.set(-.57,1.91,-2.68))
   display.rotation.set(.008,.21,0)
   system.scale.setScalar(ramp(t,6.95,7.75)*(1-ramp(t,16,16.74)))
   sea.rotation.y=.22*t
   sea.position.y=.16+.23*ramp(t,10,15.66)+.018*Math.sin(t*1.56)
   table.rotation.y=.33*t
   beams.forEach((b,i)=>{
     d.set(b.position.x*-.52,sea.position.y+.026,b.position.z*-.52)
     b.scale.y=ramp(t,9.42+i*.55,10+i*.55)*d.length()
     b.quaternion.setFromUnitVectors(axis,d.normalize())
   })
 }
}
