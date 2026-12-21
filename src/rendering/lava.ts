import { seaLiftGLSL } from '../cinematics/tide.ts'
import { impactFrontGLSL } from '../simulation/meteor.ts'
import { photosphereGLSL, regionGLSL, spotGLSL } from '../simulation/solar.ts'
import { swellGLSL, swellMotionGLSL } from '../simulation/sea.ts'
import { shader } from './shader.ts'

const crustGLSL = `
// Horizontal velocity, crest curvature and a slowly varying phase offset.
varying vec4 crustMotion;
void sampleSwell(float phase,float amplitude,vec3 coeff,inout float height,inout vec4 motion){
  float s=sin(phase);
  float a=.18+.31*sea.y;
  height+=amplitude*(s+a*(s*s-.5));
  // Linear horizontal orbital speed; retain the harmonic in -laplacian(height).
  motion.xyz+=amplitude*coeff*vec3(s,s,s+2.*a*(2.*s*s-1.));
}
// Approximate the local surface current in solar.ts, slowed for the heavy
// crust. Cartesian rotation avoids a branch cut at the centre of the gyre.
vec2 crustCurrent(vec4 field,float r){
  vec2 radial=field.xy/max(.26,r);
  float falloff=currentStrength*(1.-smoothstep(.76,1.,r));
  if(abs(field.z)<.5)return radial*falloff*(.47*sin(field.w*2.7-6.*r)-.25)*.28;
  float band=.345+.07*sin(field.w);
  float spin=field.z*(.94+.09*sin(2.*field.w));
  return falloff*(.21*tanh(5.1*(band-r))*radial+.44*spin*vec2(-radial.y,radial.x));
}
// Approximate the original five-octave mean and variance with fewer taps.
// One phase costs 10 reads, including both components of the domain warp.
const mat2 octave=mat2(1.7,1.2,-1.2,1.7);
float warpNoise(vec2 a){
  return .0525+.505*rnd(a)+.25*rnd(octave*a)+.14*rnd(octave*octave*a);
}
float plateNoise(vec2 a){
  return .11+.52*rnd(a)+.26*rnd(octave*a);
}
vec4 plate(vec2 a,float t){
  vec2 w=vec2(warpNoise(a*.53+t),warpNoise(a*.81-t));
  return vec4(w,plateNoise(a+2.82*w+vec2(t,0.)),plateNoise(a*6.7+w*3.-t*2.6));
}
`

// Legacy palettes are decoded here. Radiometric shaders opt in to linear output.
export const lava = shader(
  `
 vec2 q=hull(p.xz);
 float edge=length(q/vec2(1.28,3.0));
 if(edge<.97)discard;
 vec2 moving=p.xz-vec2(0.,outflow.x);
 vec2 a=moving*.34+vec2(.09,-.065)*p.y;
 a.y*=1.-.6*outflow.y;
 // The crust tears on a rising ridge. Keep solid islands between the cracks.
 float lip=smoothstep(.18,.98,breaker)+1.36*max(0.,impactWave(p.xz));
 float r=length(cameraPosition-p);
 if(strike.w>0.){
   float ring=length(p.xz-strike.xy)-1.05-4.1*strike.z;
   lip+=strike.w*exp(-ring*ring*3.8);
 }
 ${regionGLSL}
 float t=time*.012;
 vec4 skin;
 float compression=0.;
 if(r<84.){
   float detail=1.-smoothstep(48.,84.,r);
   vec2 flow=.34*crustMotion.xy;
   if(rho<1.)flow+=crustCurrent(field,rho);
   // Only the active bow and propeller push sideways relative to the hull.
   // The old scar remains fixed to the wake solver's world-space cells.
   float wash=disturbed.y*(1.-smoothstep(3.,8.,length(q)));
   flow+=wash*(.35*boat.zw*q.x*inversesqrt(.5+q.x*q.x)+.21*thrust*vec2(-boat.w,boat.z));
   // Two half-period offsets. A phase resets only at zero weight and zero
   // weight derivative. Stagger the handover spatially to avoid pulsing.
   float phase=fract(sea.x/3.+crustMotion.w);
   float blend=smoothstep(0.,.5,abs(phase-.5));
   vec2 drift=detail*flow*inversesqrt(1.+2.8*dot(flow,flow));
   vec4 first=plate(a-drift*(phase-.5),t);
   vec4 second=plate(a-drift*(fract(phase+.5)-.5),t);
   skin=mix(first,second,blend);
   // Blend signed distances before thresholding to keep one crust. Recover
   // contrast only as samples decorrelate, leaving still patches unchanged.
   float span=dot(drift,drift);
   vec4 separated=smoothstep(vec4(0.),vec4(.4,.28,.21,.035),vec4(span));
   skin=clamp(.5+(skin-.5)*inversesqrt(1.-2.*blend*(1.-blend)*separated),0.,1.);
   float bend=crustMotion.z/(1.+2.2*sea.y)+.16*max(0.,disturbed.x);
   compression=detail*smoothstep(.055,.235,bend)*smoothstep(.03,.43,breaker+disturbed.x);
   lip+=.065*compression;
 }else{
   skin=plate(a,t);
 }
 vec2 w=skin.xy;
 float h=skin.z;
 float fine=skin.w;
 float flake=rnd(a*39.+w*9.);
 float b=abs(h-.5+.115*(fine-.5))*(1.-.14*compression);
 float melt=exp(-b*54.);
 float micro=exp(-abs(fine-.51)*88.)*smoothstep(.48,.66,w.y);
 float pulse=.68+.32*sin(.6*time+w.x*16.+h*4.);
 float heat=(melt*(.47+1.15*smoothstep(.24,.69,w.y))+.28*micro)*(.74+.36*pulse);
 // Spectral bands: ember-red edges, orange seams and a tiny pale centre.
 float core=smoothstep(.57,1.24,heat);
 vec3 fire=vec3(.45,.031,.004)*exp(-17.*b)
   +vec3(3.8,.43,.011)*heat*heat+vec3(4.6,2.51,.38)*core;
 vec3 face=normalize(cross(dFdx(p),dFdy(p)));
 float crust=smoothstep(.004,.089,b);
 float relief=crust*(fine+.24*flake)+.14*h;
 vec2 gx=vec2(dFdx(relief),dFdy(relief));
 vec3 tangent=cross(dFdy(p),face)*gx.x+cross(face,dFdx(p))*gx.y;
 vec3 N=normalize(face-.24*tangent/max(.001,length(cross(dFdx(p),dFdy(p)))));
 float rough=clamp(.41+.41*crust+.16*(fine-.5),.24,.95);
 float ridge=max(0.,dot(N,normalize(vec3(-.34,.77,-.47))));
 float v=clamp(dot(-d,N),0.,1.);
 c=mix(vec3(.006,.004,.008),vec3(.064,.051,.069),smoothstep(.23,.78,relief)*ridge);
 c+=vec3(.015,.033,.055)*(1.-v)*ridge;
 float split=smoothstep(.41,.72,fine+.16*(w.x-.5)+.24*(flake-.5));
 float scarp=lip*(.05+1.06*split)*(.29+.66*sea.y);
 c+=glow*(fire*(1.+1.7*scarp)+vec3(2.4,.32,.012)*scarp
           +vec3(2.68,.76,.044)*lip*lip*split*split);
 vec3 mirrored=vec3(0.);
 if(reflection>.0){
   vec4 projected=project*vec4(p.x,0.,p.z,1.);
   vec2 uv=projected.xy/max(.001,projected.w)*.5+.5;
   vec2 scan=uv+clamp(N.xz,-.48,.48)*vec2(.034,.063)+vec2(fine-.5,h-.5)*.041;
   vec2 edgeUV=min(scan,1.-scan);
   float mask=smoothstep(.0,.045,min(edgeUV.x,edgeUV.y));
   vec3 seen=texture2D(mirror,clamp(scan,.001,.999)).rgb;
   mirrored=min(seen,vec3(3.))*reflection*mask;
   c+=mirrored*(.12+.58*pow(1.-v,3.))*(1.-rough);
 }
 ${photosphereGLSL}
 // Lower the radiance of the broad orange beds before bloom. The white-hot
 // cores retain their contrast. Hull spray, pressure wakes and fresh glass
 // are shaded afterwards so these near-field signals remain easy to read.
 c*=.705+.19*smoothstep(.7,3.8,c.g);
 float power=abs(thrust)*(1.+.72*sea.w);
 float trail=q.y*sign(thrust);
 float bow=power*exp(-6.*abs(edge-1.34-.13*fine))*smoothstep(1.,2.8,-trail);
 float contact=exp(-5.*abs(edge-1.08))*(.4+power);
 float churn=(disturbed.y*.82+max(0.,disturbed.x)*1.14)*(.035+1.16*smoothstep(.38,.69,fine));
 c*=1.-.54*smoothstep(.04,.39,-disturbed.x);
 c+=glow*vec3(2.1,.71,.033)*churn*smoothstep(.41,.61,flake);
 float shock=splash*exp(-1.8*abs(edge-1.-(1.-splash)*3.));
 for(int i=0;i<3;i++){
   vec2 offset=p.xz-predators[i].xy;
   if(dot(offset,offset)<36.&&predators[i].z>0.){
     float a=predators[i].w;
     vec2 delta=mat2(cos(a),-sin(a),sin(a),cos(a))*offset;
     float trace=length(delta*vec2(.23,1.));
     float wash=exp(-3.*abs(trace-.53-.47*fine))+.34*exp(-7.*abs(trace-1.5+.19*sin(time*8.+h*12.)));
     float fade=1.-smoothstep(8.,35.,dot(offset,offset));
     c+=vec3(3.28,.74,.048)*wash*predators[i].z*fade*(.32+.66*fine);
   }
 }
 float apron=100.;
 for(int i=0;i<4;i++)apron=min(apron,length(p.xz-aprons[i])-6.55);
 c*=1.-.61*exp(-abs(apron)*2.9)-.24*exp(-abs(edge-1.03)*7.);
 c+=vec3(2.76,.53,.043)*glow*(contact+churn+shock+bow)*(.15+fine);
 // Quenched volcanic glass. Sample in the sea's horizontal coordinates,
 // then shade on the actual displaced surface. The rim softens, cracks open
 // and lava shows through again as the skin reheats.
 float frozen=0.;
 if(chillFrame.w>.5){
   vec2 uvC=(p.xz-chillFrame.xy)*chillFrame.z+.5+.5/vec2(textureSize(chillMap,0));
   if(all(greaterThan(uvC,vec2(.01)))&&all(lessThan(uvC,vec2(.99)))){
     frozen=texture2D(chillMap,uvC).r;
   }
 }
 // Expanding quench on the same glass material as spilled coolant.
 if(meteor.w>=0.&&meteor.w<8.){
   float radius=23.*smoothstep(0.,.85,meteor.w);
   float shell=length(p.xz-meteor.xy)+7.*(w.x-.29)+3.*(fine-.44);
   frozen=max(frozen,(1.-smoothstep(radius-4.,radius+1.,shell))*(1.-smoothstep(3.,8.,meteor.w)));
 }
 if(frozen>.018){
     float cold=frozen-.49*(fine-.38)-.44*(w.x-.26)-.23*(flake-.48);
     if(cold>.012){
       vec2 tile=mat2(2.6,-.64,1.24,2.)*p.xz+1.52*w+.49*vec2(h,fine);
       float seam=2.,nearest=2.;
       vec2 cellId=vec2(0.);
       for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
         vec2 id=floor(tile)+vec2(float(i),float(j));
         vec2 center=id+.17+.66*vec2(rnd(id),rnd(id.yx+87.));
         float dist=length(center-tile);
         if(dist<nearest){seam=nearest;nearest=dist;cellId=id;}
         else seam=min(seam,dist);
       }
       float chip=seam-nearest;
       float fissure=exp(-chip*(33.+cold*64.));
       float crustEdge=1.-smoothstep(.05,.22,cold);
       vec2 tilt=vec2(rnd(cellId+6.),rnd(cellId+19.))-.5;
       vec3 panel=normalize(.44*N+.56*face+vec3(tilt.x,0.,tilt.y)*.48);
       float fres=pow(1.-clamp(dot(panel,-d),0.,1.),4.);
       vec3 ray=reflect(d,panel);
       float streak=pow(max(0.,dot(ray,normalize(vec3(.19,.39,-.78)))),16.);
       vec3 glass=vec3(.002,.003,.007)+vec3(.005,.009,.013)*(fine+tilt.x);
       glass+=vec3(.042,.113,.172)*(fres*.67+1.22*streak*streak+.36*exp(-chip*16.));
       glass+=mirrored*(.026+.21*fres);
       glass+=vec3(1.9,.26,.026)*glow*(fissure*(.016+1.22*pow(1.-min(1.,cold),3.))+.81*crustEdge);
       c=mix(c,glass,smoothstep(.012,.089,cold));
     }
 }
 // The airborne ash between towers attenuates distant fissures. Blend
 // towards a cooler smoke layer before the distant chromosphere takes over.
 float ash=smoothstep(18.,126.,r);
 float farSea=smoothstep(94.,345.,r);
 float tongues=f(p.xz*.037+vec2(.035,-.08)*time);
 vec3 band=mix(vec3(.18,.016,.012),vec3(2.1,.35,.044),smoothstep(.26,.76,tongues+.16*lip));
 c=mix(c,glow*band,.75*farSea);
 c*=.92-.55*ash+.25*farSea;
 vec3 scatter=mix(vec3(.255,.077,.057),vec3(.64,.138,.047),farSea);
 c+=glow*scatter*(1.-exp(-max(0.,r-16.)*.0054));
 if(outflow.y>0.){
   vec2 streak=moving*vec2(2.6,.145)+vec2(sin(moving.y*.27),0.);
   float foam=smoothstep(.48,.9,f(streak))*smoothstep(.47,.7,f(streak*.33));
   c+=outflow.y*foam*vec3(6.,1.9,.13);
 }
 c+=glow*vec3(2.61,.62,.065)*flood.z*max(0.,d.z)*(.054+heat+.29*lip);
`,
  `
 vec2 q=hull(v.xz);
 float edge=length(q/vec2(1.28,3.0));
 // Decode the local wave solver once per sea vertex. This disturbance
 // stays in the world as the boat changes course, reverses or coasts.
 disturbed=vec2(0.);
 if(wakeFrame.w>.5){
   vec2 delta=(v.xz-wakeFrame.xy)*wakeFrame.z;
   float border=max(abs(delta.x),abs(delta.y));
   if(border<.495){
     vec2 uv=delta+.5+.5/vec2(textureSize(wakeMap,0));
     vec2 field=texture2D(wakeMap,uv).rg;
     disturbed=vec2((field.x*255.-128.)/180.,field.y)*(1.-smoothstep(.39,.495,border));
   }
 }
 vec2 viewOffset=v.xz-cameraPosition.xz;
 v.z-=outflow.x*.68;
 float swell=0.;
 crustMotion=vec4(0.);
 if(dot(viewOffset,viewOffset)<96.*96.){
   crustMotion.w=dot(v.xz,vec2(.037,.018))+.18*sin(.27*v.z-.13*v.x);
   ${swellMotionGLSL}
 }else{
   swell=${swellGLSL};
 }
 swell*=1.-.72*outflow.y;
 v.z+=outflow.x*.68;
 float dist=500.,front=impactWave(v.xz)*.735;
 for(int i=0;i<4;i++){
   float gap=length(v.xz-aprons[i]);
   dist=min(dist,gap);
   // Each lever also sends one widening pressure front out from its base.
   float age=rings[i];
   if(age>0.&&age<8.){
     float offset=(gap-6.-age*13.)/(1.5+.3*age);
     front+=exp(-offset*offset)*(1.-smoothstep(3.,8.,age));
   }
 }
 if(strike.w>0.){
   float ring=length(v.xz-strike.xy)-1.05-4.1*strike.z;
   front+=strike.w*exp(-ring*ring*1.05);
 }
 float harbor=smoothstep(7.,19.,dist);
 float openSea=harbor*smoothstep(1.1,3.1,edge);
 crustMotion.xyz*=openSea*waves*(1.-.72*outflow.y);
 float ridge=(swell+1.36*front+depression(v.xz,sea.y))*waves;
 breaker=(swell/(.66+1.93*sea.y)+front)*openSea*min(1.,waves);
 float nearHull=1.-smoothstep(1.04,2.8,edge);
 float seat=sea.z+clamp(q.x*contactPose.x-q.y*contactPose.y,-.28,.28)*(1.-smoothstep(.1,.8,flood.x));
 float breakerHeight=strikeHeight(v.xz,harbor)*waves;
 breaker+=.52*max(0.,breakerHeight);
 float surge=mix(ridge*harbor+breakerHeight,seat,nearHull);
 // At the bow the hull ploughs through peaks and bridges short troughs.
 float freeboard=1.-smoothstep(3.8,12.,length(q));
 surge=mix(surge,clamp(surge,sea.z-1.2,sea.z+1.02),freeboard);
 v.y=surge+disturbed.x*smoothstep(1.04,1.64,edge)
   +(.34+.14*sea.w+.15*contactPose.z)*abs(thrust)*exp(-3.8*abs(edge-1.29));
 // A traveling oblique front on the actual lava grid. Keep the molten
 // crest outside the hull and tear the crust where it breaks.
 if(podWave.y>0.){
   float line=v.z-podWave.x+.21*v.x+.16*sin(v.x*1.83);
   float crest=podWave.y*exp(-.49*line*line)*(1.-smoothstep(6.,17.,abs(v.x)));
   v.y+=crest*smoothstep(1.04,1.51,edge)*(2.48+.23*sin(2.7*v.x)+.2*swell);
   breaker+=1.16*crest;
 }
 float range=length(v.xz);
 float beyond=max(range-153.,0.);
 float distant=smoothstep(145.,370.,range);
 float ridges=sin(.08*v.x+.045*v.z+.47*time)+sin(.051*v.z-.65*time);
 v.y+=distant*(5.*ridges+3.7*sin(.125*v.z-.084*v.x+.56*time))-beyond*beyond*.00116;
 ${seaLiftGLSL}
`,
  '1.',
  true,
  spotGLSL + impactFrontGLSL + crustGLSL,
)
