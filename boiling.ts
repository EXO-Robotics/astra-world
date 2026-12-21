// Dimensions are in metres. The width is calibrated at 150 feet. Below
// that height a thin layer of liquid is lost, then the body disintegrates.
export const boilingLayer=45.72
export function liquidFraction(y:number,top:number){
 if(y>boilingLayer)return 1+.08*(y-boilingLayer)/top
 const k=Math.max(0,(y-4)/(boilingLayer-4))
 return k*k*(3-2*k)
}
function smooth(x:number,a:number,b:number){
 const k=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return k*k*(3-2*k)
}
// The underside starts to foam before the core reaches the hot layer.
export function breakup(y:number,r:number){
 return .42*(1-smooth(y-.7*r,14,55))+.58*(1-smooth(y,6,boilingLayer))
}
export function phaseAtHeight(y:number,top:number){
 return .84*(Math.sqrt(.31**2+2.76*(1-y/top))-.31)/1.38
}
// -d(volume fraction)/dt for the shrinking body. Normalize with the
// reference descent rate so a fast fall releases steam more abruptly.
export function conversion(y:number,top:number,period:number){
 const k=(y-4)/(boilingLayer-4)
 if(k<=0||k>=1)return 0
 const r=liquidFraction(y,top)
 const speed=top*Math.sqrt(.31**2+2.76*(1-y/top))/(.84*period)
 return Math.min(1,3*r*r*6*k*(1-k)*speed/(boilingLayer-4)*.73)
}

// Height on the drop in material coordinates, from the pole (-1) to
// the neck (+1). The same front opens the film in the water shader.
export function foamFront(heat:number){
 return -1.32+2.77*heat**1.38
}

// Sample the bell in surfaces.ts at the instant a bead or wisp left it.
// Attached emitters stay on the lower bell, away from the moving neck.
// Theta is measured from +Z toward +X, as it is in the vortex.
export function releasePoint(p:{x:number,y:number,z:number},index:number,t:number,age:number,
                             radius:number,heat:number,theta:number,y:number){
 const seed=index*7.93,wave=1.74*t+seed
 const recoil=smooth(age,.525,.61)
 const phase=wave*1.8+Math.acos(-y)*(.75*3/Math.PI)
 const stretch=.09*Math.sin(phase)+.055*Math.cos(wave*.84)+.12*Math.sin(seed)
               +.28*Math.sin(recoil*Math.PI)-.17*heat
 const x=Math.sin(theta),z=Math.cos(theta),r=Math.sqrt(Math.max(0,1-y*y))
 const height=y*(.92+stretch)
 const waist=smooth(y,-.18,.94)*(1-recoil)
 const neck=(.36-.22*smooth(age,.04,.4))*(1-smooth(age,.44,.525))
 const ripple=.046*Math.sin(7*height+wave*2.4+x*3)+.024*Math.sin(12*height-wave*3+z*4)
 const lump=Math.sin(2*x+phase)*Math.cos(3*z+height*2-wave)
 const boil=smooth(heat,0,.28)*(1-smooth(y,1.95*heat-1.2,1.95*heat-.43))
 const a=theta+Math.PI/2
 const lobe=.65*Math.sin(a*6+y*3.2-wave*2)+.35*Math.sin(a*11-y*4+wave*2.3)
 const width=(r+(neck-.84*r)*waist)*(1+ripple+.096*lump-.36*stretch+boil*(.13*lobe-.06))
 const elapsed=Math.max(0,age-.525)
 const rebound=.086*r*smooth(elapsed,0,.024)*Math.exp(-12*elapsed)*Math.sin(84*elapsed-(1-y)*6)
 const dx=x*(width+rebound)+.15*Math.sin(y*2.9+wave),dz=z*(width+rebound)+.11*Math.cos(y*3.9-wave)
 p.x+=radius*dx
 p.z+=radius*dz
 p.y+=radius*(height+.083*Math.sin(dz*4+wave)*Math.cos(dx*4-wave)+boil*(.16+.22*r*lobe))
}

// The centre passes y=37 at the sound cue. Expand the same quadratic
// trajectory used by weather.falling around that instant, in seconds.
export function descentRate(top:number,period:number){
 return top*Math.sqrt(.31**2+2.76*(1-37/top))/(.84*period)
}
export function halfAcceleration(top:number,period:number){
 return .69*top/(.84*period)**2
}

// Only the mass entering the hot layer feeds the explosive plume. The
// nominal radius above the layer includes a separate, slow surface loss.
export function remainingVolume(lag:number,speed:number,halfG:number){
 const y=37-lag*(speed+lag*halfG)
 const r=smooth(y,4,boilingLayer)
 return r*r*r
}
// Integrate the incoming volume over short and long residence times.
// Each moving integral equals the difference of its endpoint volumes.
// These two age bands represent rapidly mixing and recirculating steam.
export function plumePulse(lag:number,speed:number,halfG:number){
 return .56*remainingVolume(lag-1.25,speed,halfG)+.44*remainingVolume(lag-2.4,speed,halfG)
        -remainingVolume(lag,speed,halfG)
}
export const plumeGLSL=`
 float remainingVolume(float lag,vec2 descent){
   float y=37.-lag*(descent.x+lag*descent.y);
   float r=smoothstep(4.,${boilingLayer},y);
   return r*r*r;
 }
 float plumePulse(float lag,vec2 descent){
   return .56*remainingVolume(lag-1.25,descent)+.44*remainingVolume(lag-2.4,descent)
          -remainingVolume(lag,descent);
 }
`

// Exact displacement for linear drag, expressed as time spent at the
// release velocity. The rest is spent at the local terminal velocity.
// A closed form keeps historical wake samples independent of frame rate.
export function dragTime(seconds:number,response:number){
 return -response*Math.expm1(-seconds/response)
}

// Radius squared decreases linearly after the liquid ligament separates.
// The corresponding released fraction of its original volume is 1-r³.
export function beadRadius(age:number,lifetime:number){
 return Math.sqrt(Math.max(0,1-age/lifetime))
}
