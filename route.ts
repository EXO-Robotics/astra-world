// Projector centers in metres. Docks and gallery entrances face local +Z.
export const sites = [
 {x:0,z:0}, {x:66,z:-22}, {x:18,z:-82}, {x:-62,z:-32}
]
// The throat of the first passage is wide enough for the skiff.
// Later passages force a turn around solid blocks of cooling crust.
export const shoals=[
 {x:-18.3,z:60.9,r:3.65,h:8.8},{x:10,z:35,r:5.8,h:11},
 {x:31,z:-18,r:5.1,h:9.2},{x:43,z:20,r:6,h:13.5},
 {x:34,z:-31,r:6.3,h:12},{x:69,z:-62,r:7.3,h:15.4},
 {x:-11,z:-34,r:6.4,h:14.8},{x:-38,z:-73,r:6.1,h:10.3},
 {x:-40,z:-6,r:7,h:9.9},{x:-54,z:23,r:6.8,h:11.6},
 {x:12,z:-33,r:5.5,h:11.7}
]
export const vents=[
 {x:0,z:37,phase:.11}, {x:32,z:4,phase:.35},
 {x:50,z:-46,phase:.61}, {x:-26,z:-54,phase:.82}, {x:-34,z:6,phase:.28}
]
export function jetAt(i:number,seconds:number,rough:number){
 const q=(seconds/5.8+vents[i].phase)%1
 // Precursor, eruption and receding spray. The pressure shares this clock.
 const burst=Math.max(0,Math.sin(Math.PI*Math.min(1,Math.max(0,(q-.34)/(.42+.13*rough)))))
 return {warning:q>.13&&q<.4,power:burst*burst*(1+.38*rough)}
}
type Point = {x:number,z:number}
export const lengthTo=(p:Point,q:Point)=>Math.hypot(q.x-p.x,q.z-p.z)
export const pier=(i:number,offset=6)=>({x:sites[i].x,z:sites[i].z+offset})

// Only planned on request. A small visibility graph keeps the assisted
// course clear of the aprons, even from the far side of an island.
export function course(from:Point,site:number):Point[]{
 const start={x:from.x,z:from.z}, approach=pier(site,17)
 const blocks=[...sites.map(p=>({...p,r:12})),...shoals.map(p=>({...p,r:p.r+2.4}))]
 const points=[start,approach,...blocks.flatMap(({x,z,r})=>Array.from({length:8},(_,i)=>({
   x:x+(1.14*r+1.1)*Math.sin(i*Math.PI/4),z:z+(1.14*r+1.1)*Math.cos(i*Math.PI/4)
 })))]
 function clear(a:Point,b:Point){
   const dx=b.x-a.x,dz=b.z-a.z
   for(const c of blocks){
     const f=Math.min(1,Math.max(0,((c.x-a.x)*dx+(c.z-a.z)*dz)/(dx*dx+dz*dz||1)))
     const gap=Math.hypot(a.x+dx*f-c.x,a.z+dz*f-c.z)
     if(gap<Math.min(c.r,lengthTo(a,c)-.001))return false
   }
   return true
 }
 const costs=points.map(()=>Infinity),previous=points.map(()=>-1)
 const used=new Set<number>()
 costs[0]=0
 while(!used.has(1)){
   let i=-1
   for(let j=0;j<points.length;j++)if(!used.has(j)&&costs[j]<(i<0?Infinity:costs[i]))i=j
   if(i<0)return []
   used.add(i)
   for(let j=1;j<points.length;j++){
     if(used.has(j))continue
     const cost=costs[i]+lengthTo(points[i],points[j])
     if(cost<costs[j]&&clear(points[i],points[j])){costs[j]=cost;previous[j]=i}
   }
 }
 const path=[pier(site,10)]
 for(let i=1;i>0;i=previous[i])path.unshift(points[i])
 return path
}
