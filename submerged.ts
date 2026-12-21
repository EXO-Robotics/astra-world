import * as T from 'three'
import {u} from './surfaces'

// Both static meshes use sea-local coordinates. The key comes through the
// surface on the upper left, independently of the star lighting the skiff.
const key=new T.Vector3(-.61,.76,.4).normalize()
const right=new T.Vector3(key.y,-key.x,0).normalize()
const up=key.clone().cross(right)
const lightSpace=new T.Matrix3().set(right.x,right.y,right.z,up.x,up.y,up.z,key.x,key.y,key.z)

// Rasterize the sun-facing depth once at creation. No live shadow pass or
// dependency on the active projector's small shadow camera. Heights are in
// metres. One texel spans about half a metre in the city and one on the reef.
function bakeDepth(g:T.BufferGeometry,span:number){
 const size=384,scale=size/span
 const depth=new Float32Array(size*size).fill(-500)
 const p=g.attributes.position,tri=g.index!
 const q=Array.from({length:p.count},(_,i)=>{
   const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix3(lightSpace)
   v.x=v.x*scale+size*.5-.5
   v.y=v.y*scale+size*.5-.5
   return v
 })
 for(let i=0;i<tri.count;i+=3){
   const a=q[tri.getX(i)],b=q[tri.getX(i+1)],c=q[tri.getX(i+2)]
   const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y,d=bx*cy-by*cx
   if(d<1e-5)continue
   const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)))
   const x1=Math.min(size-1,Math.floor(Math.max(a.x,b.x,c.x)))
   const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)))
   const y1=Math.min(size-1,Math.floor(Math.max(a.y,b.y,c.y)))
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const s=((x-a.x)*cy-(y-a.y)*cx)/d,t=(bx*(y-a.y)-by*(x-a.x))/d
     if(s<0||t<0||s+t>1)continue
     const n=x+size*y
     depth[n]=Math.max(depth[n],a.z+(b.z-a.z)*s+(c.z-a.z)*t)
   }
 }
 const map=new T.DataTexture(depth,size,size,T.RedFormat,T.FloatType)
 map.needsUpdate=true
 return map
}

export function submerged(g:T.BufferGeometry,span:number){
 const material=new T.ShaderMaterial({
   uniforms:{time:u.time,occluder:{value:bakeDepth(g,span)},sunFrame:{value:lightSpace},
     sun:{value:key},span:{value:span}},
   vertexShader:`
     attribute vec3 albedo,finish;
     varying vec3 base,surface,P,N,E;
     void main(){
       P=position;
       N=normal;
       base=albedo;
       surface=finish;
       vec4 wp=modelMatrix*vec4(P,1.);
       E=(cameraPosition-wp.xyz)*mat3(modelMatrix);
       gl_Position=projectionMatrix*viewMatrix*wp;
     }`,
   fragmentShader:`
     varying vec3 base,surface,P,N,E;
     uniform sampler2D occluder;
     uniform mat3 sunFrame;
     uniform vec3 sun;
     uniform float time,span;
     float shadow(vec3 q){
       vec2 st=q.xy/span+.5;
       vec2 texel=vec2(textureSize(occluder,0));
       vec2 f=fract(st*texel-.5);
       vec2 p=st-f/texel;
       vec4 h=vec4(texture2D(occluder,p).r,texture2D(occluder,p+vec2(1.,0.)/texel).r,
          texture2D(occluder,p+vec2(0.,1.)/texel).r,texture2D(occluder,p+1./texel).r);
       vec4 v=smoothstep(vec4(.48),vec4(1.94), (h-q.z)*texel.x/span);
       return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
     }
     void main(){
       vec3 n=normalize(N),v=normalize(E),h=normalize(sun+v);
       vec3 q=sunFrame*P;
       float occ=shadow(sunFrame*(P+n*span/500.));
       float nl=max(0.,dot(n,sun)),nv=max(.001,dot(n,v)),nh=max(0.,dot(n,h));
       float rough=surface.x,metal=surface.y;
       // GGX distribution, Schlick-Smith masking and colored conductor Fresnel.
       float a2=rough*rough*rough*rough;
       float d=nh*nh*(a2-1.)+1.;
       float k=(rough+1.)*(rough+1.)*.125;
       float spec=a2/(4.*d*d*mix(nl,1.,k)*mix(nv,1.,k));
       vec3 f0=mix(vec3(.034),base,metal);
       vec3 F=mix(f0,vec3(1.),pow(1.-clamp(dot(h,v),0.,1.),5.));
       vec2 st=q.xy*.19+time*vec2(.36,-.22);
       float ray=abs(sin(st.x+.86*sin(st.y))+sin(st.y+.72*cos(st.x*1.6)));
       float light=(1.-.85*occ)*(1.54+.74*(1.-smoothstep(.02,.28,ray)));
       vec3 color=(base*(1.-metal*.57)+min(vec3(3.),spec*F))*light*nl;
       color+=base*(.36+.18*n.y)*vec3(.82,1.,1.16)*(1.-.47*occ);
       float rim=pow(1.-min(1.,nv),3.)*(.63+.36*n.y);
       color+=(vec3(.02,.24,.32)+f0*.7)*rim*(1.-occ*.55);
       color+=base*surface.z;
       float haze=1.-smoothstep(-105.,95.,P.z);
       gl_FragColor=vec4(mix(color,vec3(.006,.102,.19),haze*.39),1.);
     }`
 })
 return new T.Mesh(g,material)
}
