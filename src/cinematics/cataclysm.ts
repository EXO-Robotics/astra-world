import { signal, signalLight, signalFragment } from '../entities/signal.ts'
import * as T from 'three'
import { u } from '../rendering/surfaces.ts'
import { cut, sink, surge } from './tide.ts'

// All three draws use the same profile. The lip rolls past the vertical,
// beyond the shape that can be represented by the sea height field.
const profile = `
uniform float clock,reach,weight,roll,pull,flare;
uniform vec3 drain;
uniform vec4 boat;
float hash(float n){return fract(sin(n*9.284)*475.38);}
vec3 wall(float x,float v){
 float t=clock;
 float scallop=sin(.23*x-t*1.6)+.5*cos(.66*x+t*2.3)+.37*sin(x*1.34-t*4.);
 // The steep side builds before the centre. The other shoulder
 // leaves a piece of the horizon visible until the last instant.
 float rightBank=smoothstep(-5.,21.,-x);
 float leftBank=smoothstep(4.,36.,x);
 float over=smoothstep(12.,18.,t);
 float focus=(1.+.54*rightBank*over-.37*leftBank*(1.-smoothstep(19.,23.,t)));
 float height=focus*(41.+4.*sin(.13*x+.68*t)+2.2*scallop+4.*cos(.052*x-t))*weight;
 float y=-6.+v*(height+6.);
 float breakAt=smoothstep(.67-.14*rightBank,1.,v);
 float fold=roll+.38*(1.-roll)*rightBank*over;
 float z=reach-min(58.,reach*.68)*pow(1.-v,2.)+4.*sin(v*3.14);
 z-=fold*breakAt*(13.+1.76*scallop+8.*rightBank);
 // Lean across the frame as the upper sheet starts to overtake its foot.
 x+=rightBank*fold*v*v*6.;
 z+=v*(1.+roll)*scallop+.0015*x*x;
 y+=fold*6.*sin(breakAt*3.14)-fold*breakAt*(2.+rightBank*6.);
 x+=v*(1.5*sin(x*.18+t+v*2.5)+.4*scallop);
 return vec3(x,y,z+boat.y);
}
vec3 ingest(vec3 p,float a,float twist){
 vec3 q=mix(p,drain,a);
 float bend=sin(3.14159*a);
 float phi=twist+5.7*a-clock*.81;
 q.x+=bend*(7.*cos(phi)-.24*p.x);
 q.y+=bend*(4.6*sin(phi)+6.);
 q.z-=bend*3.;
 return q;
}
`

export function cataclysm(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'The last swell'
  scene.add(group)
  const drain = new T.Vector3()
  const uniforms = {
    tex: u.tex,
    boat: u.boat,
    clock: { value: 0 },
    reach: { value: 0 },
    weight: { value: 0 },
    roll: { value: 0 },
    pull: { value: 0 },
    flare: { value: 0 },
    drain: { value: drain },
    pixels: { value: 0 },
  }
  const face = new T.Mesh(
    new T.PlaneGeometry(2, 1, 304, 86),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms,
      vertexShader:
        profile +
        `
   varying vec3 p;
   varying vec2 cell;
   varying float shatter;
   void main(){
     float x=position.x*(87.+reach*.48);
     float v=uv.y;
     vec3 root=wall(x,v);
     // At closest approach the crest unzips from the middle outwards.
     float gap=abs(x)*.0034+.013*sin(x*.87)+.034*sin(x*.29+clock);
     float w=smoothstep(.0,.83,pull*1.43-gap-.57*(1.-v));
     p=ingest(root,w,x*.17);
     cell=vec2(x,v*42.);
     shatter=w;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
      fragmentShader: `
   uniform sampler2D tex;uniform float clock;
   varying vec3 p; varying vec2 cell; varying float shatter;
   float noise(vec2 a){return texture2D(tex,a/256.).r;}
   float f(vec2 a){return .48*noise(a)+.28*noise(a*2.3)+.16*noise(a*4.8)+.08*noise(a*13.7);}
   void main(){
     vec2 q=cell*vec2(.35,.172)+vec2(.0,-.73*clock);
     float foam=smoothstep(31.,42.,cell.y);
     float flow=f(q*.47+vec2(.072*clock,.17*clock));
     q+=3.7*vec2(flow,f(q*1.25+flow));
     float grain=f(q*5.4+.32*clock);
     float flakes=f(cell*vec2(3.7,1.95)+grain*4.+.49*clock);
     float h=f(q+grain*.44);
     if(shatter>.1&&mix(h,flakes,.32)<shatter*.98)discard;
     float fissure=exp(-abs(h-.49)*34.);
     float hot=smoothstep(.48,.73,flow+grain*.13);
     float lace=smoothstep(.32,.8,grain+flow*.22);
     vec3 n=normalize(cross(dFdx(p),dFdy(p)));
     float glint=abs(n.y)*.55+.1*grain;
     vec3 c=vec3(.027,.009,.015)+vec3(.155,.03,.009)*(hot+glint);
     c+=vec3(1.14,.077,.005)*(hot*lace+.29*fissure+.15*foam);
     c+=vec3(3.7,.64,.031)*fissure*(.27+hot+.36*foam);
     c+=vec3(3.5,1.12,.06)*foam*lace*(.21+hot)+vec3(4.5,2.4,.43)*pow(fissure,3.)*hot;
     c+=vec3(1.,.17,.026)*smoothstep(36.,188.,distance(p,cameraPosition));
     c*=.38+.8*smoothstep(.23,.72,flakes);
     c+=vec3(1.48,.23,.02)*exp(-abs(flakes-.5)*72.)*hot;
     // Cooler, folded underside. Long incandescent folds curl forward
     // through its edge instead of covering the whole sheet in yellow.
     float fold=exp(-pow(abs(cell.y-30.+flow*2.)*.157,2.));
     float laceLine=cell.y+2.3*flow+.9*grain+.38*flakes;
     float vein=exp(-abs(sin(laceLine*1.42-clock*1.8))*5.);
     c*=1.-fold*.76;
     c+=vec3(3.6,.65,.04)*vein*smoothstep(24.,35.,cell.y)*(.26+grain*hot);
     c+=vec3(4.6,2.58,.51)*smoothstep(40.4,43.,laceLine)*(.12+lace*grain);
     gl_FragColor=vec4(c,1.);
   }`,
    }),
  )
  face.frustumCulled = false
  group.add(face)
  // Magnetic ribbons tear out of the far horizon first. The second bank
  // starts at the rolling lip and winds into the moving optical centre.
  const strips: number[] = [],
    indices: number[] = []
  for (let j = 0; j < 152; j++) {
    for (let k = 0; k <= 64; k++) {
      const n = strips.length / 3
      strips.push(k / 64, -1, j, k / 64, 1, j)
      if (k < 64) indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(strips, 3))
  geo.setIndex(indices)
  const ribbons = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader:
        profile +
        `
   varying vec4 st;
   vec3 curve(float a,float id,float s,float h){
     if(id<68.){
       float q=a*3.14159;
       float loop=sin(q);
       float twist=clock+s*6.28+8.*q;
       // One foot stays anchored while a magnetic loop peels up and out.
       // Its upper filaments graze the space below Earth's limb, and the
       // returning leg divides into a wide, cooler curtain of falling plasma.
       float crown=pow(max(0.,loop),1.65)*flare;
       float fold=sin(q*3.-.73*clock+3.*h);
       float strand=sin(twist+.72*sin(q*13.+clock));
       float x=cos(q)*(68.+61.*s)+loop*(75.*(h-.55)+8.*strand)
          +crown*(209.+19.*fold+9.*sin(q*7.+clock));
       float y=loop*(265.+106.*h+18.*s)*flare-9.+crown*(14.*fold+9.*strand);
       float z=285.+33.*h+loop*14.*cos(q*3.+clock)+crown*(351.+24.*strand);
       if(id<18.){
         // Shorter loops snap back beneath the crown.
         x-=154.*crown;
         z-=268.*crown;
         y*=.35;
       }
       return vec3(x,y,z);
     }
     float x=(s-.5)*82.+3.*sin(clock+h*16.);
     vec3 root=wall(x,.53+.46*h);
     float thread=smoothstep(.0,.73,pull-.12*abs(x)/41.);
     return ingest(root,a*thread,x*.17);
   }
   void main(){
     float a=position.x,id=position.z,s=hash(id+3.7),h=hash(id*11.+4.);
     vec3 p=curve(a,id,s,h);
     vec3 tangent=curve(a+.002,id,s,h)-p;
     vec3 side=normalize(cross(tangent,cameraPosition-p)+vec3(.00001));
     float thick=step(.74,h);
     float width=id<68.?(.72+1.7*s+thick*15.):(.055+.23*h+.82*thick);
     float power=id<68.?flare:smoothstep(.0,.13,pull)*(1.-smoothstep(.79,1.,pull));
     p+=side*position.y*width*(.31+.69*sin(a*3.14159));
     st=vec4(position.y,a*16.-clock*(1.4+3.3*h),id,power*(1.-.79*thick));
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
      fragmentShader: `
   varying vec4 st;
   uniform sampler2D tex;
   void main(){
     float k=texture2D(tex,st.yz/256.).r;
     float spark=texture2D(tex,st.yz*5.3/256.).r;
     float a=pow(1.-abs(st.x),2.)*st.w;
     gl_FragColor=vec4(mix(vec3(1.58,.093,.01),vec3(5.,2.7,.24),k*k*spark),a*(.22+k));
   }`,
    }),
  )
  ribbons.frustumCulled = false
  group.add(ribbons)
  const spray = new T.BufferGeometry(),
    particles: number[] = []
  let seed = 98765
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 3200; i++) particles.push(random(), random(), random())
  spray.setAttribute('position', new T.Float32BufferAttribute(particles, 3))
  const drops = new T.Points(
    spray,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        profile +
        `
   uniform float pixels;
   varying float light;
   void main(){
     float age=fract(position.x+clock*(.47+.71*position.y));
     float x=(position.z-.5)*148.;
     vec3 p=wall(x,.82+.18*position.y);
     float fade=1.;
     p.y+=age*(1.-age)*(14.+32.*position.y);
     p.x+=3.8*age*cos(position.x*27.);
     p.z-=age*(4.+9.*position.y);
     float catchUp=smoothstep(.01,.54,pull);
     p=ingest(p,catchUp*age,x*.17);
     if(position.x<.32&&clock<15.){
       fade=1.-smoothstep(12.,15.,clock);
       float shoot=age*(1.-age)*4.*flare*(.28+.72*position.y);
       p=vec3(x+shoot*(210.+24.*sin(7.*age)),shoot*391.,256.+shoot*389.);
     }else if(position.x<.58&&clock<15.){
       // Tattered coals ride the retreating crust past both sides of the hull.
       float draw=smoothstep(8.4,14.6,clock);
       fade=smoothstep(8.,10.,clock)*(1.-smoothstep(13.,15.,clock));
       float flow=fract(position.z+1.66*draw+.04*clock);
       float side=position.y-.5;
       p=vec3(sign(side)*(2.9+abs(side)*(13.+44.*flow)),boat.x,boat.y+flow*64.-9.);
       p.y=sin(flow*3.14)*(1.+8.*age*age)-7.8*smoothstep(8.9,13.8,clock)*(1.-smoothstep(14.,17.6,clock));
     }
     vec4 eye=viewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp((.052+.25*position.y*position.y)*pixels/max(1.,-eye.z),1.,8.);
     light=fade*sin(age*3.14)*smoothstep(1.,9.,-eye.z)*(1.-smoothstep(27.,30.,clock));
   }`,
      fragmentShader: `
   varying float light;
   void main(){
     vec2 q=gl_PointCoord-.5;
     float f=1.-smoothstep(.0,.5,length(vec2(q.x*1.65+q.y*.35,q.y)));
     gl_FragColor=vec4(vec3(4.9,1.25,.071),f*light*.8);
   }`,
    }),
  )
  drops.frustumCulled = false
  group.add(drops)
  // A familiar full-size object tips under a different load from the
  // viewer. Sample the same moving face and sink as the spray, once per
  // vertex, so neither crest timing nor camera movement drives it by hand.
  const marker = new T.Mesh(
    signal(),
    new T.ShaderMaterial({
      uniforms,
      fragmentShader: signalFragment,
      vertexShader:
        profile +
        signalLight +
        `
   void main(){
     float climb=smoothstep(14.,21.3,clock);
     float crest=smoothstep(18.,22.,clock);
     float x=-27.+19.*climb+1.4*sin(clock*1.24);
     float v=.195+.399*climb+.171*crest+.017*sin(2.6*clock);
     vec3 pin=wall(x,v);
     pin.z-=1.32+3.8*crest;
     pin.y+=.22;
     float away=smoothstep(.025,.53,pull);
     pin=ingest(pin,away,x*.17);
     float a=.27*sin(clock*2.7)+1.27*crest+7.*away;
     mat3 rollLamp=mat3(cos(a),sin(a),0.,-sin(a),cos(a),0.,0.,0.,1.);
     shine=paint(rollLamp*normal);
     float size=smoothstep(11.8,14.4,clock)*(1.-smoothstep(.72,1.,away));
     vec3 p=pin+rollLamp*position*size;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    }),
  )
  marker.frustumCulled = false
  group.add(marker)
  return {
    group,
    update(t: number, camera: T.Camera, pixels: number) {
      group.visible = t >= cut && t < 30
      if (!group.visible) return
      const shot = surge(t),
        center = sink(t)
      uniforms.clock.value = t
      uniforms.reach.value = shot.reach
      uniforms.weight.value = shot.wave
      uniforms.roll.value = shot.curl
      uniforms.pull.value = shot.pull
      uniforms.flare.value = shot.flare
      uniforms.pixels.value = pixels
      face.visible = shot.wave > 0.01
      marker.visible = t > 11.8 && shot.pull < 0.53
      ribbons.visible = shot.flare > 0 || shot.pull > 0
      // Project into the same optical axis as the relativistic resolve.
      drain.set(center.x * 2 - 1, center.y * 2 - 1, 0.5).unproject(camera)
      drain.sub(camera.position).normalize().multiplyScalar(110).add(camera.position)
    },
  }
}
