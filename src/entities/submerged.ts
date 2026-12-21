import * as T from 'three'
import { u } from '../rendering/surfaces.ts'
import { contact, strikeAxis } from '../simulation/meteor.ts'
import { oceanSamples, oceanDuration } from '../simulation/ocean-modes.ts'
import { signalGLSL } from '../cinematics/rescue.ts'

// Both static meshes use sea-local coordinates. The key comes through the
// surface on the upper left, independently of the star lighting the skiff.
const key = new T.Vector3(-0.61, 0.76, 0.4).normalize()
const right = new T.Vector3(key.y, -key.x, 0).normalize()
const up = key.clone().cross(right)
const lightSpace = new T.Matrix3().set(right.x, right.y, right.z, up.x, up.y, up.z, key.x, key.y, key.z)

// Rasterize the sun-facing depth once at creation. No live shadow pass or
// dependency on the active projector's small shadow camera. Heights are in
// metres. One texel spans about half a metre in the city and one on the reef.
function bakeDepth(g: T.BufferGeometry, span: number) {
  const size = 384,
    scale = size / span
  const depth = new Float32Array(size * size).fill(-500)
  const p = g.attributes.position,
    tri = g.index!
  const q = Array.from({ length: p.count }, (_, i) => {
    const v = new T.Vector3().fromBufferAttribute(p, i).applyMatrix3(lightSpace)
    v.x = v.x * scale + size * 0.5 - 0.5
    v.y = v.y * scale + size * 0.5 - 0.5
    return v
  })
  for (let i = 0; i < tri.count; i += 3) {
    const a = q[tri.getX(i)],
      b = q[tri.getX(i + 1)],
      c = q[tri.getX(i + 2)]
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y,
      d = bx * cy - by * cx
    if (d < 1e-5) continue
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)))
    const x1 = Math.min(size - 1, Math.floor(Math.max(a.x, b.x, c.x)))
    const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)))
    const y1 = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y)))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const s = ((x - a.x) * cy - (y - a.y) * cx) / d,
          t = (bx * (y - a.y) - by * (x - a.x)) / d
        if (s < 0 || t < 0 || s + t > 1) continue
        const n = x + size * y
        depth[n] = Math.max(depth[n], a.z + (b.z - a.z) * s + (c.z - a.z) * t)
      }
  }
  const map = new T.DataTexture(depth, size, size, T.RedFormat, T.FloatType)
  map.needsUpdate = true
  return map
}

export function submerged(g: T.BufferGeometry, span: number, signal?: { value: number }) {
  const material = new T.ShaderMaterial({
    defines: signal ? { ATLANTIS: 1 } : {},
    uniforms: {
      time: u.time,
      threat: u.anomaly,
      meteor: u.meteor,
      noiseMap: u.tex,
      profile: u.oceanProfile,
      occluder: { value: bakeDepth(g, span) },
      sunFrame: { value: lightSpace },
      sun: { value: key },
      span: { value: span },
      rescueAge: signal ?? { value: -1 },
    },
    vertexShader: `
     attribute vec3 albedo,finish;varying vec3 worldRadial;
     varying vec3 base,surface,P,N,E;
     #ifdef ATLANTIS
       varying vec2 pane;
     #endif
     void main(){
       #ifdef ATLANTIS
         pane=uv;
       #endif
       P=position;worldRadial=mat3(modelMatrix)*position;
       N=normal;
       base=albedo;
       surface=finish;
       vec4 wp=modelMatrix*vec4(P,1.);
       E=(cameraPosition-wp.xyz)*mat3(modelMatrix);
       gl_Position=projectionMatrix*viewMatrix*wp;
     }`,
    fragmentShader: `
     varying vec3 base,surface,P,N,E;
     uniform sampler2D occluder;
     uniform mat3 sunFrame;
     uniform vec3 sun;
     uniform float time,span,threat;
     uniform vec4 meteor;
     uniform sampler2D noiseMap;
     uniform highp sampler2D profile;
     varying vec3 worldRadial;
     float area(vec2 point){
       vec2 x=dFdx(point), y=dFdy(point);
       return abs(x.x*y.y-x.y*y.x);
     }
     #ifdef ATLANTIS
       uniform float rescueAge;
       varying vec2 pane;
       ${signalGLSL}
     #endif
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
       // Two advected light-space bands break up the caustic network.
       float front=0.;
       if(meteor.z>${contact}&&meteor.z<${contact + oceanDuration}){
          float angle=acos(clamp(dot(normalize(worldRadial),normalize(vec3(${strikeAxis.join(',')}))),-1.,1.));
          vec4 wave=texture2D(profile,vec2((angle*${(oceanSamples - 1) / Math.PI}+.5)/${oceanSamples}.,.5));
          front=smoothstep(2.,31.,abs(wave.x)+.07*abs(wave.w));
       }
       vec2 caustic=st*.54+vec2(time*.17,-time*.16)+front*.7;
       vec2 flow=texture2D(noiseMap,caustic/256.).rr+vec2(0.,.35*sin(st.y*2.));
       float lace=abs(sin(caustic.x+1.5*flow.x)+cos(caustic.y+flow.y));
       float focus=(1.-smoothstep(.02,.21,ray))*.55+(1.-smoothstep(.02,.18,lace))*.88;
       vec3 waterNormal=normalize(vec3(.13*sin(st.x+flow.y),.12*cos(st.y+flow.x),1.));
       vec3 beam=refract(vec3(0.,0.,-1.),waterNormal,1./1.333);
       vec2 landing=q.xy+beam.xy*(128.+front*52.);
       float sourceArea=area(q.xy);
       float concentration=sourceArea/max(.0001,area(landing));
       focus+=smoothstep(1.25,4.25,concentration)*1.3;
       float light=(1.-.91*occ)*(1.18+focus+front*2.15);
       float grain=texture2D(noiseMap,q.xy*.071).r;
       light*=.89+.22*grain;
       vec3 color=(base*(1.-metal*.57)+min(vec3(3.),spec*F))*light*nl;
       color+=base*(.24+.13*n.y)*vec3(.82,1.,1.16)*(1.-.47*occ);
       float rim=pow(1.-min(1.,nv),3.)*(.63+.36*n.y);
       color+=(vec3(.02,.24,.32)+f0*.7)*rim*(1.-occ*.55);
       color+=base*surface.z;
       #ifdef ATLANTIS
       vec2 district=relay(P);
       float jitter=fract(sin(dot(floor(pane),vec2(7.27,51.43))+.7*district.x)*4721.);
       float age=rescueAge-district.y;
       float lit=smoothstep(-.14,.22,age);
       float outage=smoothstep(.13,.89,threat+.09*district.x+.46*front);
       float distress=pow(max(0.,cos(3.8*time-.57*district.x)),8.)*(1.-lit);
       // An occupied pane keeps its own delay and hue throughout the voyage.
       if(pane.x< -1.5 && abs(n.y)<.42){
         vec2 window=abs(fract(pane)-.5);
         vec2 edge=max(fwidth(pane)*.52,vec2(.02));
         vec2 trim=1.-smoothstep(vec2(.24,.29)-edge,vec2(.24,.29)+edge,window);
         float live=mix(.11*(1.-outage),1.2,smoothstep(0.,.25,age-.75*jitter));
         vec3 lamp=mix(vec3(.11,1.14,1.41),vec3(1.57,.81,.24),step(.38,jitter));
         color+=trim.x*trim.y*step(.16,jitter)*(lamp*live+vec3(1.9,.126,.018)*distress);
       }
       if(rescueAge<0.){
         float emergency=step(1.,surface.z);
         color*=1.-emergency*(.42+.51*outage);
         color+=emergency*vec3(2.2,.17,.016)*distress;
       }else{
         // The palace gives the first signal. Windows, domes and copper
         // trim answer it in rings, with a rolling reflection on the stone.
         float pulse=exp(-11.*age*age);
         float lantern=step(1.,surface.z);
         float enamel=(1.-lantern)*step(.05,surface.z);
         float cadence=.86+.14*sin(3.*age+.34*P.y);
         color*=mix(.28,1.,lit)*(1.-lantern*(1.-lit)*.94);
         color+=vec3(1.,.44,.081)*(metal*(.43*lit+1.6*pulse)+lantern*(.76*lit+2.5*pulse));
         color+=vec3(.04,1.5,1.88)*enamel*cadence*(lit*.49+pulse)*(1.04-.85*nv);
         color+=vec3(.58,.80,1.)*(pulse*.30+lit*.06)*(.27+rim+max(0.,n.y));
         // Arch profiles live on the cylinder UVs. Filter their metal
         // dividers as the lanterns on the rear terraces recede.
         float edge=clamp(.54*fwidth(pane.x),.017,.24);
         if(lantern>.5&&pane.x>1.5&&abs(n.y)<.5){
           vec2 w=vec2(fract(pane.x)-.5,pane.y);
           float sill=.10-w.y;
           float arch=length(vec2(w.x,max(0.,w.y-.51)))-.398;
           float paneLight=1.-smoothstep(-edge,edge,max(sill,arch));
           vec3 frame=vec3(.39,.22,.056)*(.4+lit+.7*pulse)*(.56+nl);
           color=mix(frame,color*vec3(.76,.58,.37)*(.84+.48*w.y),paneLight);
         }
       }
       #endif
       // Stop at the near intersection when the eye is outside the sphere.
       float along=dot(P,v);
       float path=min(length(E),max(0.,sqrt(max(0.,along*along+62500.-dot(P,P)))-along));
       vec3 transmission=exp(-vec3(.0057,.0031,.00165)*path);
       vec3 scatter=vec3(.005,.078,.16)*(1.-exp(-.0052*path));
       gl_FragColor=vec4(color*transmission+scatter,1.);
     }`,
  })
  return new T.Mesh(g, material)
}
