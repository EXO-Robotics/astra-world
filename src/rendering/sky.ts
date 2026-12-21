import * as T from 'three'
import { shader } from './shader.ts'
export const sky = shader(`
 // A stereographic chart of the upper hemisphere keeps the star field
 // continuous when looking across the poles and the back of the sky.
 vec2 chart=d.xz/(1.+max(0.,d.y));
 float cloud=f(chart*6.5);
 float dust=f(chart*16.+vec2(1.8,-1.3)*cloud);
 float grain=rnd(chart*125.+dust*3.);
 float lane=dot(d,vec3(.54,.84,.086))+.31*(cloud-.5)+.094*(dust-.5);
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
 c+=(tint*light+vec3(.68,.84,1.)*stars*(.5+.68*mist))*smoothstep(.025,.15,d.y);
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
`)
sky.side = T.BackSide
