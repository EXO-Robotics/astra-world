import * as T from 'three'
import { u } from './uniforms.ts'
export const common = `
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
uniform float time,glow,currentStrength;
varying vec3 p,n;
float rnd(vec2 a){return texture2D(tex,a/256.).r;}
float f(vec2 a){
 mat2 m=mat2(1.7,1.2,-1.2,1.7);
 return .5*rnd(a)+.25*rnd(m*a)+.14*rnd(m*m*a)+.075*rnd(m*m*m*a)+.035*rnd(m*m*m*m*a);
}
`
export function shader(body: string, displace = '', alpha = '1.', linear = false, extra = '') {
  return new T.ShaderMaterial({
    uniforms: u,
    vertexShader:
      common +
      extra +
      `
 void main(){
 vec3 v=position;local=v;
 ${displace}
 p=(modelMatrix*vec4(v,1.)).xyz;
 n=mat3(modelMatrix)*normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader:
      common +
      extra +
      `
 void main(){
 vec3 d=normalize(p-cameraPosition);
 vec3 c;
 ${body}
 gl_FragColor=vec4(max(c,vec3(0.)),${alpha});
 ${linear ? '' : 'gl_FragColor=sRGBTransferEOTF(gl_FragColor);'}
 }`,
  })
}
