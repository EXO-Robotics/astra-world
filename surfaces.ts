import {seaLiftGLSL} from './tide'
import {photosphereGLSL,spotGLSL} from './solar'
import {swellGLSL} from './sea'
import {sites} from './route'
import * as T from 'three'
const data=new Uint8Array(256*256)
for(let i=0;i<data.length;i++)data[i]=Math.random()*256
const noise=new T.DataTexture(data,256,256,T.RedFormat)
noise.wrapS=noise.wrapT=T.RepeatWrapping
noise.magFilter=noise.minFilter=T.LinearFilter
noise.needsUpdate=true
export const u={
  background:{value:null as T.Texture|null},refractAmount:{value:0},texel:{value:new T.Vector2()},
  bounce:{value:1},hatch:{value:0},bay:{value:0},
  sharkImpact:{value:new T.Vector4()},slosh:{value:new T.Vector4()},contactPose:{value:new T.Vector4()},
  coolantRun:{value:new T.Vector4()},chillFrame:{value:new T.Vector4()},
  chillMap:{value:null as T.DataTexture|null},
  wakeMap:{value:null as T.DataTexture|null},wakeFrame:{value:new T.Vector4()},
  podWave:{value:new T.Vector2()},strike:{value:new T.Vector4()},predators:{value:Array.from({length:3},()=>new T.Vector4())},
  tides:{value:Array.from({length:6},()=>new T.Vector4())},
  outflow:{value:new T.Vector2()},strain:{value:0},flood:{value:new T.Vector4()},push:{value:new T.Vector4()},
  aprons:{value:sites.map(p=>new T.Vector2(p.x,p.z))},pressure:{value:sites.map(()=>new T.Vector3())},force:{value:new T.Vector4(0,0,0,0)},
  sea:{value:new T.Vector4()},rings:{value:new T.Vector4(-1,-1,-1,-1)},
  boat:{value:new T.Vector4()},thrust:{value:0},waves:{value:1},splash:{value:0},
  spark:{value:new T.Vector3(0,0,2)},mirror:{value:null as T.Texture|null},project:{value:new T.Matrix4()},reflection:{value:.69},tex:{value:noise},time:{value:0},glow:{value:1}}

const common=`
uniform sampler2D tex,mirror,background;
uniform vec2 texel;
uniform float refractAmount,bounce,bay;
uniform mat4 project;
uniform float reflection,thrust,waves,splash,birth,seed,breakup;
uniform vec4 boat,sea,rings,sharkImpact,slosh,contactPose,wakeFrame;
uniform sampler2D wakeMap,chillMap;
uniform vec4 chillFrame,coolantRun;
varying vec2 disturbed;
float impactWave(vec2 point){
 if(sharkImpact.w<=0.)return 0.;
 float age=sharkImpact.z;
 float s=(length(point-sharkImpact.xy)-.68-4.35*age)/(.59+.26*age);
 return sharkImpact.w*(1.-smoothstep(.22,1.98,age))/(1.+.52*age)*(exp(-s*s)-.49*exp(-.78*(s+1.8)*(s+1.8)));
}
varying float breaker;
float makeSwell(float a,float height){
 float v=sin(a);
 return height*(v+(.18+.31*sea.y)*(v*v-.5));
}
uniform vec2 outflow,podWave;uniform vec4 strike,predators[3];uniform vec4 tides[6]; uniform vec2 aprons[4]; uniform vec3 spark,pressure[4];uniform vec4 force, flood,push;uniform float strain;
varying vec3 local;
vec2 hull(vec2 world) {
  vec2 offset=world-boat.xy;
  return vec2(dot(offset,boat.zw),dot(offset,vec2(-boat.w,boat.z)));
}
uniform float time,glow;
varying vec3 p,n;
float rnd(vec2 a){return texture2D(tex,a/256.).r;}
float f(vec2 a){
 mat2 m=mat2(1.7,1.2,-1.2,1.7);
 return .5*rnd(a)+.25*rnd(m*a)+.14*rnd(m*m*a)+.075*rnd(m*m*m*a)+.035*rnd(m*m*m*m*a);
}
`
function shader(body:string,displace='',alpha='1.',linear=false,extra=''){
 return new T.ShaderMaterial({uniforms:u,vertexShader:common+extra+`
 void main(){
 vec3 v=position;local=v;
 ${displace}
 p=(modelMatrix*vec4(v,1.)).xyz;
 n=mat3(modelMatrix)*normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,fragmentShader:common+extra+`
 void main(){
 vec3 d=normalize(p-cameraPosition);
 vec3 c;
 ${body}
 gl_FragColor=vec4(max(c,vec3(0.)),${alpha});
 ${linear?'':'gl_FragColor=sRGBTransferEOTF(gl_FragColor);'}
 }`})
}
// Legacy palettes are decoded here. Radiometric shaders opt in to linear output.
export const lava=shader(`
 vec2 q=hull(p.xz);
 float edge=length(q/vec2(1.28,3.0));
 if(edge<.97)discard;
 vec2 moving=p.xz-vec2(0.,outflow.x);
 vec2 a=moving*.34+vec2(.22,-.16)*p.y;
 a.y*=1.-.6*outflow.y;
 // The crust tears on a rising ridge. Keep solid islands between the cracks.
 float lip=smoothstep(.18,.98,breaker)+1.36*max(0.,impactWave(p.xz));
 float r=length(cameraPosition-p);
 if(strike.w>0.){
   float ring=length(p.xz-strike.xy)-1.05-4.1*strike.z;
   lip+=strike.w*exp(-ring*ring*3.8);
 }
 float t=time*.024;
 vec2 w=vec2(f(a*.53+t),f(a*.81-t));
 float h=f(a+2.82*w+vec2(t,0.));
 float fine=f(a*6.7+w*3.-t*2.6);
 float flake=rnd(a*39.+w*9.);
 float b=abs(h-.5+.115*(fine-.5));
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
 if(chillFrame.w>.5){
   vec2 uvC=(p.xz-chillFrame.xy)*chillFrame.z+.5+.5/vec2(textureSize(chillMap,0));
   if(all(greaterThan(uvC,vec2(.01)))&&all(lessThan(uvC,vec2(.99)))){
     float frozen=texture2D(chillMap,uvC).r;
     float cold=frozen-.49*(fine-.38)-.44*(w.x-.26)-.23*(flake-.48);
     if(frozen>.018&&cold>.012){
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
 }
 // The airborne ash between towers attenuates distant fissures. Blend
 // towards a cooler smoke layer before the distant chromosphere takes over.
 float ash=smoothstep(18.,126.,r);
 float farSea=smoothstep(94.,345.,r);
 float tongues=f(p.xz*.037+vec2(.035,-.08)*time);
 vec3 band=mix(vec3(.18,.016,.012),vec3(2.1,.35,.044),smoothstep(.26,.76,tongues+.16*lip));
 c=mix(c,glow*band,.75*farSea);
 c*=1.-.54*ash+.32*farSea;
 vec3 scatter=mix(vec3(.255,.077,.057),vec3(.64,.138,.047),farSea);
 c+=glow*scatter*(1.-exp(-max(0.,r-16.)*.0054));
 if(outflow.y>0.){
   vec2 streak=moving*vec2(2.6,.145)+vec2(sin(moving.y*.27),0.);
   float foam=smoothstep(.48,.9,f(streak))*smoothstep(.47,.7,f(streak*.33));
   c+=outflow.y*foam*vec3(6.,1.9,.13);
 }
 c+=glow*vec3(2.61,.62,.065)*flood.z*max(0.,d.z)*(.054+heat+.29*lip);
`,`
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
 v.z-=outflow.x*.68;
 float swell=(${swellGLSL})*(1.-.72*outflow.y);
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
 float ridge=(swell+1.36*front+depression(v.xz,sea.y))*waves;
 breaker=(swell/(.66+1.93*sea.y)+front)*openSea*min(1.,waves);
 float nearHull=1.-smoothstep(1.04,2.8,edge);
 float seat=sea.z+clamp(q.x*contactPose.x-q.y*contactPose.y,-.28,.28)*(1.-smoothstep(.1,.8,flood.x));
 float surge=mix(ridge*harbor,seat,nearHull);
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
`,'1.',true,spotGLSL)

export const sky=shader(`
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
sky.side=T.BackSide
// The ribbon tips and the ocean sample the same deformed sphere. The wind
// carries the pressure waveform at flight speed. push holds seconds since
// contact, so the response has no separate clock or duplicated flight delay.
export const gravityWindGLSL=`
float windPulse(float seconds){
 float p=.5+.5*cos(5.6*seconds);
 return p*p;
}
vec3 oceanPoint(vec3 axis,out vec3 surfaceNormal,out vec3 spray,out float draw){
 draw=0.;
 vec3 drift=vec3(0.),shoulder=vec3(0.);
 for(int i=0;i<6;i++){
   vec3 delta=axis-tides[i].xyz;
   float stretch=exp(-dot(delta,delta)*38.)*tides[i].w;
   draw+=stretch;
   shoulder-=76.*stretch*delta;
 }
 drift.y=-23.*draw;
 float a=axis.x*26.+time*.73,b=axis.z*14.-time*.55,h=axis.y*51.+axis.z*16.+time*.91;
 float radius=250.+9.*draw+1.02*sin(a)*cos(b)+.64*sin(h);
 vec3 gradient=vec3(26.52*cos(a)*cos(b),32.64*cos(h),10.24*cos(h)-14.28*sin(a)*sin(b));
 gradient+=shoulder*(9.-23.*axis.y);
 spray=vec3(0.);
 float power=1.+.25*max(0.,dot(force,vec4(1.))-1.);
 for(int i=0;i<4;i++){
   float load=force[i];
   if(load<=0.)continue;
   float age=push[i];
   float r=length(axis-pressure[i]);
   float mu=dot(axis,pressure[i]);
   vec3 tangent=(axis*mu-pressure[i])/max(.005,r);
   // A depression surrounded by a raised lip. The weighted integral
   // of (s-1)exp(-s) over a circular patch vanishes to first order.
   float pulse=windPulse(age);
   float depth=18.+power*(4.+8.*windPulse(age-.115)+19.*exp(-age*1.02)*sin(age*5.45));
   float s=52.*r*r;
   float core=depth*exp(-s);
   float dent=core*(s-1.);
   float slope=104.*r*core*(2.-s);
   // The first crest travels at constant speed along the spherical arc.
   // A weaker, slower train follows each new compression through the lip.
   float front=r-2.*sin(.5*(.093+.322*min(age,3.6)));
   float height=12.2*power*(1.-smoothstep(.6,3.6,age));
   float crest=height*exp(-306.*front*front);
   float trough=.66*height*exp(-281.*(front+.094)*(front+.094));
   slope+=-612.*front*crest+562.*(front+.094)*trough;
   float phase=5.6*(age-.115)-32.*r;
   float gate=clamp((.058-front)/.15,0.,1.);
   float arrival=gate*gate*(3.-2.*gate);
   float tail=5.6*power*exp(-13.*r*r);
   float wake=-tail*cos(phase)*arrival;
   slope+=-26.*r*wake+tail*(40.*gate*(1.-gate)*cos(phase)-32.*sin(phase)*arrival);
   // Broad, damped recoil redistributes the load towards the flanks.
   float heave=1.65+strain+11.2*power*sin(age*2.95)*exp(-age*.63);
   radius+=load*(dent+crest-trough+wake+(1.-3.*mu*mu)*heave);
   gradient+=load*(slope*tangent-6.*mu*heave*(pressure[i]-axis*mu));
   drift+=load*tangent*(.51*tail*arrival*sin(phase)*smoothstep(.0,.075,r));
   // Carry compression, aerated crests and fresh spray to the fragment.
   // No per-pixel loop over distant fields. Shading follows actual heights.
   float rim=exp(-235.*(r-.194)*(r-.194));
   spray+=load*vec3(.72*exp(-125.*r*r)+.049*trough,
                    .077*crest+.117*max(wake,0.)+rim*(.32+.21*pulse),
                    pulse*exp(-136.*r*r)+.046*crest);
 }
 surfaceNormal=normalize(axis-(gradient-axis*dot(axis,gradient))/radius);
 return axis*radius+drift;
}
`
export const ocean=shader(`
 // The displaced face tilts reflections and refraction at the dent.
 vec3 shell=normalize(n);
 vec3 N=normalize(slopeNormal);
 float chord=clamp(abs(dot(N,d)),0.,1.);
 float rim=pow(1.-chord,3.);
 // Anchor small eddies to the water as the larger waves bend its normal.
 vec2 a=shell.xz*14.+shell.y*3.;
 a.y*=2.1;
 vec2 w=vec2(f(a+time*.05),f(a*1.4-time*.06));
 float h=f(a*2.+w*6.);
 float silk=f(8.*a+w*8.+h*3.);
 float line=exp(-70.*abs(silk-.51));
 c=mix(vec3(.004,.045,.105),vec3(.0,.49,.66),pow(w.x,2.)+h*.33);
 c*=.35+1.4*silk;
 c+=vec3(.14,.86,1.)*(line*h*.96+pow(h,6.)*3.+rim);
 c+=vec3(.75,.95,1.)*(pow(rim,5.)+smoothstep(.77,.87,silk));
 // Draw the surrounding skin inward and wrinkle the collar under tension.
 float draw=abs(local.x);
 float collar=smoothstep(.02,.65,draw);
 float curl=sin(28.*draw+8.*time+3.*h);
 float foam=.49*collar*smoothstep(.55,1.,curl)*(.29+silk);
 c*=1.-.41*collar;
 c+=vec3(.04,.74,.94)*foam;
 // Foam tears into streaks on the rising face. Let the dark trough and
 // refracted city remain visible between crests.
 float broken=smoothstep(.36,.68,.56*h+.44*silk);
 c*=1.-clamp(spray.x,0.,.76);
 foam+=spray.y*(.24+.89*broken);
 c+=vec3(.62,.99,1.06)*foam+vec3(.13,.61,.88)*spray.z*(.22+line+.43*broken);
 vec3 layer=sRGBTransferEOTF(vec4(max(c,vec3(0.)),1.)).rgb;
 vec2 slope=(w-.5)*.077+vec2(silk-.51,h-.48)*.029;
 vec3 perturbed=normalize(N+vec3(slope.x,slope.y,-slope.x));
 float fres=pow(1.-min(1.,abs(dot(perturbed,d))),5.);
 float coverage=clamp(.12+.52*foam+.23*line+.82*rim+.17*silk,.16,.97);
 c=layer;
 if(refractAmount>0.){
   vec2 uv=gl_FragCoord.xy*texel;
   vec2 bend=(mat3(viewMatrix)*(N-shell)).xy;
   vec2 delta=(slope*(.057+.19*min(foam,1.))-.035*bend)*smoothstep(.05,.44,chord)*refractAmount;
   vec3 under=texture2D(background,clamp(uv+delta,.001,.999)).rgb;
   vec3 transmit=exp(-vec3(.24,.066,.017)*chord);
   c=mix(under*transmit+vec3(.0,.021,.029)*chord,layer,coverage);
   coverage=1.;
 }
 c+=vec3(.18,.97,1.28)*fres*(.3+silk);
`,`
 v=oceanPoint(normal,slopeNormal,spray,local.x);
`,'coverage',true,'varying vec3 slopeNormal,spray;'+gravityWindGLSL)
// The tank has a real floor. Its opaque render is viewed through a displaced
// lookup, with analytic depth to the bottom or wall and a Fresnel interface.
export const water=shader(`
 vec2 a=local.xz;
 float radius=length(a/vec2(1.2,2.83));
 float age=spark.z;
 float dist=length(a-spark.xy);
 float wave=sin(57.*dist-age*49.)*exp(-13.*abs(dist-age*.86))*max(0.,1.-age);
 vec2 st=a*vec2(4.,6.)+vec2(.25,-.48)*time;
 float layer=f(st*.75+vec2(-time*.53,.23*time));
 vec2 slope=vec2(f(st+2.6*layer+time*.39),f(st.yx*1.26+vec2(.47,.53)*time))-.5;
 slope+=.092*sin(vec2(13.*a.y-time*2.,9.*a.x+4.*a.y+time*1.65));
 slope*=.36+.26*abs(thrust)+.22*contactPose.w;
 slope+=wave*.22*(a-spark.xy)/max(.01,dist);
 vec3 tankNormal=normalize(cross(dFdx(p),dFdy(p)));
 vec3 N=normalize(tankNormal+vec3(dot(slope,vec2(boat.z,-boat.w)),0.,dot(slope,boat.wz)));
 float NoV=clamp(dot(N,-d),0.,1.);
 float fres=.021+.979*pow(1.-NoV,5.);
 vec3 transmitted=refract(d,N,.7519);
 float depth=min((.27+breaker)/max(.4,-transmitted.y),max(.0,1.-radius)*2.25+.06);
 float caustic=pow(1.-abs(sin(layer*9.+slope.x*2.8)),5.);
 vec3 trans=exp(-vec3(6.5,2.2,1.6)*depth);
 vec3 liner=vec3(.031,.19,.235)*(1.+.48*layer);
 if(refractAmount>0.){
   vec2 screen=gl_FragCoord.xy*texel;
   vec2 offset=(slope+(tankNormal-n).xz)*vec2(.036,.055)*smoothstep(0.,.24,1.-radius);
   liner=mix(liner,texture2D(background,clamp(screen+offset,.001,.999)).rgb,refractAmount*.83);
 }
 vec3 scatter=vec3(.002,.14,.236)*(.37+1.13*layer);
 c=mix(scatter,liner,trans);
 c+=vec3(.016,.223,.251)*caustic*(.55+.45*layer);
 vec3 bounceColor=vec3(.058,.34,.52);
 if(reflection>0.){
   vec4 projected=project*vec4(p,1.);
   vec2 uv=.5+.5*projected.xy/max(.01,projected.w);
   vec2 delta=vec2(slope.x,-slope.y)*.14+(tankNormal-n).xz*.105;
   vec2 hit=clamp(uv+delta,.001,.999);
   float edgeFade=smoothstep(0.,.05,min(min(hit.x,hit.y),min(1.-hit.x,1.-hit.y)));
   vec3 seen=texture2D(mirror,hit).rgb;
   bounceColor=mix(bounceColor,seen,edgeFade);
   c=mix(c,bounceColor,min(.85,(.26+1.36*fres)*reflection));
 }
 // Below a three-metre bow the lamps subtend less than a mirror texel at
 // some angles. Integrate the two local specular highlights analytically.
 vec3 ray=reflect(d,N);
 for(int i=0;i<2;i++){
   vec2 q=vec2(i==0?-.7:.7,-2.51)-a;
   vec3 L=normalize(vec3(dot(q,vec2(boat.z,-boat.w)),.82,dot(q,boat.wz)));
   float s=max(dot(ray,L),0.);
   c+=vec3(2.95,1.18,.24)*(pow(s,132.)+.1*pow(s,22.))*reflection;
 }
 c+=vec3(.005,.45,.63)*smoothstep(.89,.997,radius)*(.46+layer);
 c+=vec3(.38,.8,1.)*max(0.,wave)+vec3(3.,1.42,.22)*max(0.,1.-age*4.)*exp(-dist*15.);
 c+=vec3(.16,.51,.57)*smoothstep(.094,.245,breaker)*(.3+layer);
 float runup=smoothstep(.017,.114,breaker)*smoothstep(.72,.98,radius+.055*layer);
 c+=vec3(.34,.94,1.05)*runup*(.13+.91*smoothstep(.45,.78,rnd(a*37.+layer+time*.36)));
`,`
 vec2 uvTank=v.xz/vec2(1.195,2.805);
 vec2 angle=clamp(uvTank,-1.,1.)*1.5707963;
 float longWave=dot(slosh,sin(vec4(angle,angle*3.)));
 float gap=length(v.xz-spark.xy);
 float ring=.008*sin(57.*gap-spark.z*49.)*exp(-13.*abs(gap-spark.z*.86))*max(0.,1.-spark.z);
 float chop=sin(8.*v.z-time*4.)*sin(10.*v.x+time*4.8)*(.002+.011*contactPose.w);
 breaker=clamp(longWave+chop+ring+.013*smoothstep(.92,.995,length(uvTank)),-.131,.142);
 float side=uvTank.x<0.?coolantRun.x:coolantRun.y;
 vec2 wall=vec2(sin(coolantRun.w),-cos(coolantRun.w));
 vec2 delta=vec2(abs(uvTank.x),uvTank.y)-wall;
 float climb=side*exp(-dot(delta,delta)*13.)*smoothstep(.48,.99,length(uvTank));
 breaker+=.21*climb-coolantRun.z;
 v.y+=breaker;
`,'1.',true)
// Two adjacent latitude rings coincide while the liquid bridge is intact.
// At pinch-off their radii hit zero and each tip can recoil independently.
export const drop={
 vertexShader:common+`
 uniform vec3 anchor,sourceNormal;
 uniform float age;
 varying float level;
 vec3 skin(float a,float latitude){
   float t=1.74*time+seed;
   float snap=smoothstep(.44,.525,age);
   float recoil=smoothstep(.525,.61,age);
   float attached=1.-recoil;
   float swell=smoothstep(.0,.23,age);
   float tension=smoothstep(.04,.4,age);
   float phase=t*1.8+min(latitude,.75)*3.;
   float stretch=.09*sin(phase)+.055*cos(t*.84)+.12*sin(seed)
                 +.28*sin(recoil*3.14159)-.17*breakup;
   float ht=.92+stretch;
   // Lower bell and its tapered tip. After release the bulb rebounds
   // through a series of oblate / prolate oscillations.
   float q=min(1.,latitude/.75);
   float y=-cos(3.141593*q);
   float r=q<1.?sin(3.141593*q):0.;
   vec2 dir=vec2(-cos(a),sin(a));
   float pull=smoothstep(.05,1.,y);
   vec3 tip=mix(vec3(0.,ht,0.),anchor*.68,tension);
   tip.y=max(.78*ht,tip.y);
   vec3 v=vec3(dir.x*r,y*ht,dir.y*r);
   float neck=(.36-.22*tension)*(1.-snap);
   float waist=smoothstep(-.18,.94,y);
   float radius=mix(r,r*(1.-.84*waist)+neck*waist,attached);
   v+=attached*pull*(tip-vec3(0.,ht,0.));
   if(latitude>.75){
     // Keep the first filament ring coincident with the bell until
     // both radii close. The degenerate strip lets the two tips part.
     float s=clamp((latitude*48.-37.)/11.,0.,1.);
     float k=smoothstep(.06,.94,s);
     vec3 socket=anchor-sourceNormal*.48;
     v=mix(tip,socket,s+recoil*(1.-s));
     float constrict=sin(3.14159*s)*(1.-k)*snap;
     radius=(neck+(.57-.23*constrict)*k)*(1.-smoothstep(.69,1.,s))*attached;
     v.y+=.52*dot(dir,sourceNormal.xz)*radius*k;
     v.xz+=.034*sin(3.14159*s)*vec2(sin(t+s*3.),cos(t-s*3.))*attached;
     pull=1.;
   }
   float wave=sin(7.*v.y+t*2.4+dir.x*3.)*.046+sin(12.*v.y-t*3.+dir.y*4.)*.024;
   float lump=sin(2.*dir.x+phase)*cos(3.*dir.y+v.y*2.-t);
   // Lobes fold back up the sides as the thermal front advances.
   float heat=smoothstep(.0,.28,breakup)*(1.-smoothstep(1.95*breakup-1.2,1.95*breakup-.43,y));
   float plume=sin(a*6.+y*3.2-t*2.)*.65+sin(a*11.-y*4.+t*2.3)*.35;
   radius*=1.+wave+.096*lump-.36*stretch+heat*(.13*plume-.06);
   v.xz+=dir*(radius-(latitude>.75?0.:r));
   // A damped wave runs away from the pinch point across the cap.
   float elapsed=max(0.,age-.525);
   float ring=elapsed*84.-(1.-y)*6.;
   v.xz+=dir*r*.086*smoothstep(0.,.024,elapsed)*exp(-elapsed*12.)*sin(ring);
   float body=1.-pull*attached;
   v.xz+=body*vec2(.15*sin(y*2.9+t),.11*cos(y*3.9-t));
   v.y+=body*.083*sin(v.z*4.+t)*cos(v.x*4.-t);
   v.y+=body*heat*(.16+.22*r*plume);
   v=mix(anchor,v,mix(.07,1.,swell));
   return v;
 }
 void main(){
   float a=uv.x*6.283185;
   local=skin(a,uv.y);
   level=-cos(3.141593*min(1.,uv.y/.75));
   // Differentiate the displaced skin at vertices to avoid faceted glints.
   vec3 across=skin(a+.012,uv.y)-skin(a-.012,uv.y);
   vec3 along=skin(a,min(1.,uv.y+.002))-skin(a,max(0.,uv.y-.002));
   vec3 face=cross(across,along);
   n=mat3(modelMatrix)*(dot(face,face)>1.e-15?normalize(face):vec3(0.,level,0.));
   p=(modelMatrix*vec4(local,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:common+`
 uniform float age;
 varying float level;
 void main(){
   vec3 d=normalize(p-cameraPosition);
   vec3 N=normalize(n);
   vec2 a=local.xz*2.9+local.y*vec2(1.7,3.)+seed;
   float h=f(a*1.6+time*.32);
   float k=f(a*3.9+h*2.6-time*.51);
   float hot=0.,foam=0.,liquid=1.,lip=0.;
   if(breakup>.001){
     // Advect boiling cells up the sides faster than the thermal front.
     // The liquid film ruptures in patches, exposing steam behind it.
     vec2 flow=local.xz*vec2(6.6,4.2)+vec2(.9,3.2)*(level-time*1.37)+seed;
     flow+=vec2(1.8*h,.86*k)+.54*sin(flow.yx*1.5+time);
     float cells=f(flow);
     float bubbles=rnd(flow*3.7+cells*2.);
     float onset=smoothstep(0.,.27,breakup);
     float front=-1.32+2.77*pow(breakup,1.38);
     float gap=level-front+onset*(1.38*(cells-.5)+.29*(bubbles-.5)+.34*(k-.5));
     float width=clamp(.66*fwidth(gap),.021,.12);
     liquid=smoothstep(-width,width,gap);
     hot=onset*(1.-smoothstep(.0,.71,gap));
     lip=hot*(1.-smoothstep(width,width+.135,gap));
     // Bright collapsed cell walls and clear, darker interiors.
     float froth=1.-smoothstep(.028,.108,abs(cells-.52));
     float shells=1.-smoothstep(.035,.13,abs(bubbles-.61));
     foam=hot*(.46*froth+.38*shells+.48*lip+.22*smoothstep(.69,.91,bubbles));
   }
   N=normalize(N+(.133+hot*.38)*(vec3(h,k,h*k+.25)-.5));
   float v=clamp(abs(dot(N,d)),0.,1.);
   float edge=pow(1.-v,3.);
   vec3 R=reflect(d,N);
   float glint=max(0.,dot(R,normalize(vec3(-.43,.69,.35))));
   float caustic=exp(-48.*abs(k-.52))*smoothstep(.32,.76,h);
   float horizon=exp(-39.*abs(R.y+.06-.085*k))*(.33+.67*h);
   float fire=smoothstep(.21,.89,-R.y)*(1.-.75*edge);
   float sky=smoothstep(.05,.86,R.y+h*.27);
   vec3 c=mix(vec3(.002,.036,.082),vec3(.0,.43,.68),.13+sky*h);
   if(refractAmount>0.){
     vec2 dir=(mat3(viewMatrix)*N).xy;
     vec2 scan=gl_FragCoord.xy*texel-.078*dir*(.4+.6*v);
     vec3 behind=texture2D(background,clamp(scan,.001,.999)).rgb;
     c+=behind*exp(-vec3(2.5,.86,.51)*v)*refractAmount*.6;
   }
   c+=vec3(.06,1.,1.48)*(.36*caustic+.89*edge+sky*k*k*.63);
   c+=vec3(.34,.74,.91)*horizon*(1.-hot);
   c+=vec3(1.42,.44,.065)*fire*(.1+1.84*k*k+.32*hot)*bounce;
   c+=vec3(.96,1.42,1.57)*(2.7*pow(glint,48.)+edge*edge*1.44+2.1*pow(k,8.));
   float seam=smoothstep(.18,.43,local.y)*(1.-smoothstep(.45,.6,age));
   c=mix(c,vec3(.012,.17,.256)+c*.5,.65*seam);
   c=mix(c,vec3(.82,.94,1.14),min(.86,foam));
   c+=vec3(1.5,.54,.11)*bounce*(lip+.24*hot);
   gl_FragColor=vec4(c,birth*liquid*min(.99,.67+.48*edge+.17*h+.24*fire+.34*hot));
 }`
}
