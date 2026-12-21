import {sites} from './route.ts'

// X and Z wave numbers, angular frequency, phase, base height and added
// storm height. One spectrum drives the sea mesh, skiff and ejected slag.
const bands=[
  [.093,.185, .89, .38,.43,1.37],
  [-.284,.178,1.24,2.3,.25,.91],
  [.464,.233,-1.69,1.7,.16,.58],
  [-.31,.792,2.04,4.1,.09,.29],
  [1.123,-.45,2.31,.08,.05,.13]
]
export function smooth(x:number,a:number,b:number){
 const k=Math.min(1,Math.max(0,(x-a)/(b-a)))
 return k*k*(3-2*k)
}
export function elevation(x:number,z:number,t:number,rough:number){
 let h=0
 for(const [kx,kz,rate,phase,base,gain] of bands){
   const v=Math.sin(x*kx+z*kz+t*rate+phase)
   h+=(base+rough*gain)*(v+(.18+.31*rough)*(v*v-.5))
 }
 let gap=1e6
 for(const p of sites)gap=Math.min(gap,(p.x-x)**2+(p.z-z)**2)
 // Smooth approaches to keep the steps, coolant valve and waterline clear.
 return h*smooth(Math.sqrt(gap),7,19)
}
const terms=bands.map(([x,z,rate,phase,a,b])=>
  'makeSwell(dot(v.xz,vec2('+x+','+z+'))+sea.x*('+rate+')+'+phase+','+a+'+'+b+'*sea.y)')
export const swellGLSL=terms.join('+\n')

// The same expanding crest and trailing trough as the lava material.
// Samples use event age so pressure reaches the nearer rail first.
export interface Entry {x:number;y:number;z:number;w:number}
export function impactHeight(x:number,z:number,entry?:Entry,lag=0){
 if(!entry||entry.w<=0)return 0
 const age=entry.z-lag
 if(age<0||age>=1.98)return 0
 const s=(Math.hypot(x-entry.x,z-entry.y)-.68-4.35*age)/(.59+.26*age)
 return entry.w*(1-smooth(age,.22,1.98))/(1+.52*age)*(Math.exp(-s*s)-.49*Math.exp(-.78*(s+1.8)**2))
}
