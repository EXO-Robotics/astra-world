import { shader } from './shader.ts'
// The tank has a real floor. Its opaque render is viewed through a displaced
// lookup, with analytic depth to the bottom or wall and a Fresnel interface.
export const water = shader(
  `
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
`,
  `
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
`,
  '1.',
  true,
)
