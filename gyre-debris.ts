import * as T from 'three'
import {gyres,currentAt,bowlAt,footprint} from './solar.ts'
import {seaLevel,tuning,type State} from './simulation.ts'
import {elevation,smooth} from './sea.ts'

// Floating pieces of crust share the helm's drift until a burst throws them
// clear. In flight they retain their tangent velocity and fall under gravity.
// All five pools share one instanced draw, including the hot fracture faces.
export function gyreDebris(scene:T.Scene){
 const perPool=19
 const pieces=gyres.flatMap((g,index)=>Array.from({length:perPool},(_,i)=>{
   const k=index*perPool+i+1
   return {g,k,x:0,y:0,z:0,vx:0,vy:0,vz:0,air:false,age:0,
     size:.14+.38*((k*.7161)%1)**2,cycle:3.9+2.1*((k*.322)%1)}
 }))
 const shape=new T.DodecahedronGeometry(1)
 const faces=shape.getAttribute('position')
 const colors=[]
 for(let i=0;i<faces.count;i++){
   const j=Math.floor(i/3)
   const s=.91+.13*Math.sin(3*faces.getX(i)+2*faces.getZ(i))
   faces.setXYZ(i,faces.getX(i)*s,faces.getY(i)*s,faces.getZ(i)*s)
   if(j%9===2)colors.push(4.9,.69,.018)
   else if(j%5===1)colors.push(1.3,.082,.004)
   else colors.push(.048+.018*Math.sin(j),.013,.019)
 }
 shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const rocks=new T.InstancedMesh(shape,new T.MeshBasicMaterial({vertexColors:true}),pieces.length)
 rocks.name='Gyre • tumbling crust'
 rocks.frustumCulled=false
 rocks.instanceMatrix.setUsage(T.DynamicDrawUsage)
 scene.add(rocks)
 const model=new T.Object3D()
 let previous=-1
 return (s:State)=>{
   const t=s.seaTime,rough=seaLevel(s)
   const reset=previous<0||t<previous
   const dt=reset?0:Math.min(.25,(t-previous)/(1+.64*rough))
   previous=t
   const surface=(x:number,z:number)=>tuning.waves*(elevation(x,z,t,rough)+bowlAt(x,z,rough,t))
   let count=0
   for(const p of pieces){
     const {k,g}=p
     const c=footprint(g,t)
     if(reset){
       const a=k*2.39996,r=c.r*(.34+.48*((k*.3462)%1))
       p.x=c.x+r*Math.cos(a);p.z=c.z+r*Math.sin(a)
       p.age=p.cycle*((k*.618)%1);p.air=false
     }
     p.age+=dt
     if(p.age>=p.cycle){
       const angle=k*2.39996+g.spin*.73*t
       p.x=c.x+.83*c.r*Math.cos(angle)
       p.z=c.z+.83*c.r*Math.sin(angle)
       p.age%=p.cycle;p.air=false
     }
     const d=Math.hypot(p.x-c.x,p.z-c.z)
     if(!p.air){
       const flow=currentAt(p.x,p.z,rough,tuning.current,t)
       p.x+=dt*flow.x;p.z+=dt*flow.z
       p.y=surface(p.x,p.z)
       if(p.age>p.cycle-1.62&&d<.56*c.r&&tuning.current>.05){
         const kick=5.6/Math.max(.1,d)
         p.vx=.8*flow.x+kick*(p.x-c.x)
         p.vz=.8*flow.z+kick*(p.z-c.z)
         p.vy=8.7+3.1*((k*.741)%1)+rough*1.6
         p.air=true
       }
     }else{
       p.x+=p.vx*dt;p.z+=p.vz*dt
       p.y+=dt*(p.vy-8*dt);p.vy-=16*dt
     }
     const gap=Math.hypot(p.x-s.x,p.z-s.z)
     const size=p.size*smooth(gap,2.95,4.5)*smooth(p.age,0,.32)*(1-smooth(p.age,p.cycle-.34,p.cycle))
     if(size<=.001)continue
     model.position.set(p.x,p.y+.17*size,p.z)
     const roll=t*g.spin+(p.air?4.7*(p.age-p.cycle+1.62):0)
     model.rotation.set(k+.83*roll,2.4*k+roll,.35*k+1.6*roll)
     model.scale.set(size*1.43,size*.64,size)
     model.updateMatrix()
     rocks.setMatrixAt(count++,model.matrix)
   }
   rocks.count=count
   rocks.instanceMatrix.needsUpdate=true
 }
}
