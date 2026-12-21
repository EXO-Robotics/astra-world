import { common } from './shader.ts'
// Two adjacent latitude rings coincide while the liquid bridge is intact.
// At pinch-off their radii hit zero and each tip can recoil independently.
export const drop = {
  vertexShader:
    common +
    `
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
  fragmentShader:
    common +
    `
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
 }`,
}
