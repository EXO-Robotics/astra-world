import * as T from 'three'
import { lensGLSL } from './lens-table.ts'
import { shader } from './shader.ts'
export const sky = shader(
  `
 // Deflect the star chart about the same bearing that raises the tide.
 // Keep the sky independent of the camera translation, even in survey.
 d=normalize(p-cameraPosition*departure);
 vec3 delta=d-tidalAxis;
 float angle=length(delta);
 float shadowRadius=.003+.038*anomaly*anomaly;
 float b=angle/shadowRadius;
 vec3 ray=normalize(d-delta*(2.3/max(.2,b*b)));

 // A stereographic chart of the upper hemisphere keeps the star field
 // continuous when looking across the poles and the back of the sky.
 vec2 chart=ray.xz/(1.+max(-.87,ray.y));
 float cloud=f(chart*6.5);
 float dust=f(chart*16.+vec2(1.8,-1.3)*cloud);
 float grain=rnd(chart*125.+dust*3.);
 float lane=dot(ray,vec3(.54,.84,.086))+.31*(cloud-.5)+.094*(dust-.5);
 float belt=exp(-lane*lane*18.);
 float mist=belt*smoothstep(.22,.78,dust+.09*(grain-.5));
 float rift=exp(-abs(lane+.066*(grain-.5))*26.);
 vec3 haze=mix(vec3(.19,.13,.26),vec3(.044,.28,.44),smoothstep(.28,.72,cloud));
 c=vec3(.008,.016,.046)+vec3(.072,.11,.19)*cloud*cloud;
 c+=haze*mist*(.92-.68*rift)+vec3(.19,.12,.065)*mist*rift*grain;
 // Two angular scales of light. Fade unresolved dust on small buffers.
 vec2 fine=chart*276.;
 float speck=rnd(floor(fine)+.5);
 float radius=length(fract(fine)-.5);
 float stars=smoothstep(.972,1.,speck)*(1.-smoothstep(.0,.44,radius));
 stars*=1.-smoothstep(.58,1.45,length(fwidth(fine)));
 vec2 cell=chart*52.+vec2(36.,91.);
 vec2 key=floor(cell)+.5;
 float mag=rnd(key);
 vec2 offset=vec2(rnd(key+39.),rnd(key.yx+87.))-.5;
 vec2 r=fract(cell)-.5-offset*.5;
 float size=clamp(.67*length(fwidth(cell)),.041,.14);
 float point=dot(r,r)/(size*size);
 float light=smoothstep(.967,1.,mag)*(1.63*exp(-point)+.16*exp(-point*.105));
 vec3 tint=mix(vec3(.56,.79,1.),vec3(1.,.81,.57),smoothstep(.12,.42,offset.x));
 c+=(tint*light+vec3(.68,.84,1.)*stars*(.5+.68*mist))*max(departure,smoothstep(.025,.15,d.y));
 // Compact inclined disk. Warm material laps the far side of the shadow.
 vec3 east=normalize(cross(tidalAxis,vec3(0.,1.,0.)));
 vec2 q=vec2(dot(delta,east),dot(delta,cross(east,tidalAxis)))/shadowRadius;
 q=mat2(.97,-.24,.24,.97)*q;
 float arc=exp(-abs(b-1.22)*8.)*(1.-.6*q.x/max(b,.01));
 float band=0.;
 if(b<7. && anomaly>.06){
   float theta=1.57079633+atan(q.y,.16*b+.0001);
   vec2 radiusPair=traceDisk(b,theta).xy;
   vec2 gas=smoothstep(vec2(2.38),vec2(3.48),radiusPair)*(1.-smoothstep(vec2(4.),vec2(15.),radiusPair));
   vec2 stream=.87+.13*sin(14.*radiusPair-.34*time+q.x);
   band=dot(gas*stream,vec2(1.,.46))*exp(-.21*b);
 }
 float ring=exp(-abs(b-1.)*21.);
 vec3 gas=mix(vec3(1.,.42,.16),vec3(.71,.85,1.),smoothstep(.12,1.12,-q.x));
 c=mix(c,c*smoothstep(.96,1.58,b)+gas*(arc+1.87*band+ring+.13*exp(-.4*b)),
       smoothstep(.06,.72,anomaly));
 vec3 night=c;
 // Turbulent chromosphere. Use the unit bearing, avoiding a seam at north.
 vec2 radial=d.xz/max(.0001,length(d.xz));
 float alt=d.y+.0026*max(0.,cameraPosition.y);
 float k=f(radial*13.+vec2(alt*9.,-.094*time));
 float smoke=f(radial*28.+vec2(alt*5.+k*3.,alt*11.-time*.15));
 float veil=f(radial*64.+vec2(alt*85.,alt*72.-.35*time)+smoke*3.);
 float height=max(0.,alt-.003-.102*(smoke-.47)-.06*(k-.45)-.035*(veil-.5));
 float spicules=rnd(radial*213.+vec2(alt*24.,-time*.85));
 float line=exp(-height*(26.+54.*spicules));
 c+=vec3(.83,.295,.105)*exp(-height*(7.+16.*k))*(.48+.92*smoke);
 c+=vec3(1.14,.54,.175)*line*(.14+.58*spicules+.39*veil);
 c+=vec3(.51,.121,.059)*smoothstep(.39,.69,smoke)*exp(-height*8.5)*(.35+veil);
 c+=vec3(1.8,.71,.22)*flood.z*exp(-2.1*abs(d.x)-3.*height)*max(0.,d.z);

 c+=vec3(.65,.29,.14)*pow(cloud,3.)*exp(-3.*abs(d.y));
 c=mix(c,night*.82,departure);
`,
  '',
  '1.',
  false,
  lensGLSL + 'uniform vec3 tidalAxis;uniform float anomaly,departure;',
)
sky.side = T.BackSide
