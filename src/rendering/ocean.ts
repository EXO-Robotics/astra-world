import * as T from 'three'
import { tideGLSL } from '../simulation/gravity-anomaly.ts'
import { strikeAxis, contact } from '../simulation/meteor.ts'
import { oceanModes, oceanSamples, oceanDuration } from '../simulation/ocean-modes.ts'
import { u } from './uniforms.ts'
import { shader } from './shader.ts'

// One filtered vertex lookup per surface point, shared by the globe and
// the ribbon endpoints. Half floats keep the upload at 4 KiB and support
// hardware linear filtering in WebGL 2 without float-linear extensions.
const impact = oceanModes()
export const waveProfile = impact.profile
const pixels = new Uint16Array(impact.profile.length)
const texture = new T.DataTexture(pixels, oceanSamples, 1, T.RGBAFormat, T.HalfFloatType)
texture.magFilter = texture.minFilter = T.LinearFilter

export function updateOceanModes(clock: number) {
  if (!impact.update(clock)) return
  for (let i = 0; i < pixels.length; i++) pixels[i] = T.DataUtils.toHalfFloat(impact.profile[i])
  u.oceanProfile.value = texture
  texture.needsUpdate = true
}

// The ribbon tips and the ocean sample the same deformed sphere. The wind
// carries the pressure waveform at flight speed. push holds seconds since
// contact, so the response has no separate clock or duplicated flight delay.
export const gravityWindGLSL = `
${tideGLSL}
uniform vec4 meteor;
uniform sampler2D oceanProfile;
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
 float latitude=dot(axis,tidalAxis);
 radius+=tidalHeight(latitude);
 gradient+=3.*tidalShape.x*latitude*tidalAxis;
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
 // Angle runs pole to pole, including the centres of both end texels.
 if(meteor.z>${contact}&&meteor.z<${contact + oceanDuration}){
   vec3 pole=normalize(vec3(${strikeAxis.join(',')}));
   float mu=clamp(dot(axis,pole),-1.,1.);
   vec3 tangent=axis*mu-pole;
   float sine=length(tangent);
   float angle=atan(sine,mu);
   vec4 wave=texture2D(oceanProfile,vec2((angle*${(oceanSamples - 1) / Math.PI}+.5)/${oceanSamples}.,.5));
   radius+=wave.x;
   gradient+=wave.y*tangent/max(.0001,sine);
   // White water collects on convex crests. Rising faces shed spray
   // before the crest arrives, and the cavity darkens behind it.
   float fold=smoothstep(.003,.065,wave.z);
   float white=smoothstep(0.,14.,wave.x)*(.68+.76*fold+.85*smoothstep(18.,90.,wave.x));
   spray+=vec3(.68*smoothstep(0.,19.,-wave.x),white,.87*smoothstep(25.,240.,wave.w)+.48*fold);
 }
 surfaceNormal=normalize(axis-(gradient-axis*dot(axis,gradient))/radius);
 return axis*radius+drift;
}
`
export const ocean = shader(
  `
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
`,
  `
 v=oceanPoint(normal,slopeNormal,spray,local.x);
`,
  'coverage',
  true,
  'varying vec3 slopeNormal,spray;' + gravityWindGLSL,
)
