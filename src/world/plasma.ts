import * as T from 'three'
import { regions, spotGLSL } from '../simulation/solar.ts'
import { u } from '../rendering/surfaces.ts'
import { swellGLSL } from '../simulation/sea.ts'

// Magnetic arcades. Each bundle has two roots below the horizon. Narrow
// strands carry packets of bright gas while larger ones scatter their glow.
// x, z, vector between footpoints, maximum height, phase in the cycle.
const arches = [
  [-206, -190, 76, -45, 58, 0.04],
  [89, -212, 69, 21, 42, 0.28],
  [225, -128, 53, 72, 74, 0.14],
  [239, 91, -20, 78, 47, 0.51],
  [56, 240, -109, 33, 81, 0.8],
  [-203, 172, -83, -74, 55, 0.21],
  [-11.35, 59.95, 6.9, 9.1, 4.1, 0.36],
]
export function solarWeather(scene: T.Scene) {
  const rows = 52,
    segments = 60
  const uv = [],
    base = [],
    style = [],
    indices = []
  for (const [x, z, dx, dz, height, phase] of arches) {
    for (let k = 0; k < rows; k++) {
      const first = uv.length / 3
      for (let j = 0; j <= segments; j++) {
        for (const sign of [-1, 1]) {
          uv.push(j / segments, sign, k)
          base.push(x, z, dx, dz)
          style.push(height, phase)
        }
        const a = first + 2 * j
        if (j < segments) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(uv, 3))
  g.setAttribute('anchor', new T.Float32BufferAttribute(base, 4))
  g.setAttribute('bundle', new T.Float32BufferAttribute(style, 2))
  g.setIndex(indices)
  const material = new T.ShaderMaterial({
    uniforms: {
      time: u.time,
      glow: u.glow,
      sea: u.sea,
      rings: u.rings,
      tex: u.tex,
      tidalAxis: u.tidalAxis,
      threat: u.anomaly,
    },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
   attribute vec4 anchor;
   attribute vec2 bundle;
   uniform float time,threat;uniform vec3 tidalAxis;
   uniform vec4 sea,rings;
   varying vec4 arc;
   varying float intensity;
   float hash(float a){return fract(52.982*fract(a*.06711056));}
   vec3 loop(float t,float k,float cycle,float spread,float scale){
     float a=3.141593*t;
     float h=sin(a);
     float braid=hash(k*5.1)*6.28;
     float twist=a*4.+braid-time*.36;
     vec2 tangent=anchor.zw,normal=vec2(-tangent.y,tangent.x);
     float s=hash(k*4.51)-.5;
     float bend=.07*sin(time*.29+t*5.)+.2*spread+.069*cos(twist);
     vec2 xz=anchor.xy+tangent*(-.5*cos(a)*(1.+spread*.48)+h*bend+.03*s);
     xz+=normal*(.29*s+.1*h*sin(twist));
     float lift=scale*(.76+.37*spread+.065*sin(twist)+.013*sin(13.*a+time*.77+braid));
     float top=h*lift+.042*cos(3.*a+cycle*4.)-.072;
     return vec3(xz.x,bundle.x*top,xz.y)+tidalAxis*(.51*threat*h*h*bundle.x);
   }
   void main(){
     float k=position.z,t=position.x;
     float cycle=6.283185*(time*(.042+.012*bundle.y)+bundle.y);
     float burst=pow(.5+.5*sin(cycle),5.);
     float kick=0.;
     for(int i=0;i<4;i++){
       float age=rings[i];
       kick+=smoothstep(0.,1.3,age)*(1.-smoothstep(1.3,6.,age));
     }
     float spread=hash(k+3.)-.41;
     // The pressure wave travels along each rope. Taller loops lag behind
     // and rain out after the initial ejection.
     float delay=1.47*t+.69*spread;
     float crest=pow(.5+.5*sin(cycle-delay),5.);
     float scale=.75+.43*crest+.18*sea.y+.22*kick;
     vec3 p=loop(t,k,cycle,spread,scale);
     vec3 along=loop(t+.001,k,cycle,spread,scale)-p;
     vec3 toEye=cameraPosition-p;
     float fog=step(39.5,k);
     vec3 side=normalize(cross(toEye,along));
     float size=bundle.x*mix(.0035+.005*hash(k*9.),.076,fog);
     // Maintain a luminous strand at the far side of the sea.
     float width=max(size,.00125*length(toEye));
     p+=side*position.y*width;
     float advect=t-time*(.14+hash(k*4.9)*.11)+hash(k*3.);
     intensity=(.74+.46*burst+.39*crest+.38*kick)*size/width*(bundle.x<5.?.56:.95);
     arc=vec4(advect,position.y,k,fog);
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `
   uniform float glow;
   uniform sampler2D tex;
   varying vec4 arc;
   varying float intensity;
   void main(){
     float lane=arc.x*6.28318;
     float packet=pow(max(0.,cos(lane)),6.);
     float speck=texture2D(tex,vec2(arc.x*71.,arc.z*3.6+arc.y)/256.).r;
     float fine=texture2D(tex,vec2(arc.x*159.,arc.z*8.+arc.y*4.)/256.).r;
     float brightness=(.13+packet+.36*speck)*(.34+speck)*(.46+.95*fine);
     float feather=max(0.,1.-abs(arc.y));
     vec3 hot=mix(vec3(.92,.069,.009),vec3(4.2,1.48,.09),packet);
     vec3 c=mix(hot,vec3(.64,.066,.008),arc.w);
     gl_FragColor=vec4(glow*c,feather*feather*intensity*brightness);
   }`,
  })
  const loops = new T.Mesh(g, material)
  loops.name = 'Solar prominences'
  loops.frustumCulled = false
  loops.renderOrder = -3
  scene.add(loops)

  // One batched field of rising and falling sparks. Spicules on the
  // stationary rims rise vertically. Ejected slag spirals into the eddies.
  const cells: number[] = [],
    params: number[] = []
  regions.forEach(({ x, z, r, spin }, i) => {
    for (let j = 0; j < (spin ? 135 : 62); j++) {
      cells.push(i * 10 + j * 0.618, j * 0.391, j * 0.883)
      params.push(x, z, r, spin)
    }
  })
  const bits = new T.BufferGeometry()
  bits.setAttribute('position', new T.Float32BufferAttribute(cells, 3))
  bits.setAttribute('spot', new T.Float32BufferAttribute(params, 4))
  const needles = new T.Points(
    bits,
    new T.ShaderMaterial({
      uniforms: { sea: u.sea, glow: u.glow, waves: u.waves, height: { value: 1 }, embers: { value: 1 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
     uniform vec4 sea;
     uniform float height,waves,embers;
     attribute vec4 spot;
     varying vec2 opacity;
     ${spotGLSL}
     float makeSwell(float a,float h){
       float k=sin(a);
       return h*(k+(.18+.31*sea.y)*(k*k-.5));
     }
     void main(){
       vec3 seed=fract(position);
       float life=fract(seed.x+sea.x*(.43+.37*seed.z));
       float spin=spot.w;
       // Match the rotating ridges and carry hot fragments down the funnel.
       float angle=6.283*seed.y+spin*(sea.x*1.18+2.05*life);
       vec2 dir=vec2(cos(angle),sin(angle));
       float r=mix(.73+.11*seed.z+.02*life,.93-.38*life+.12*seed.z,abs(spin));
       vec3 v=vec3(spot.x,0.,spot.y);
       v.xz+=spot.z*r*dir;
       float swell=${swellGLSL};
       float high=seed.z*seed.z*(3.-abs(spin));
       v.y=(swell+depression(v.xz,sea.y))*waves+.16+4.*life*(1.-life)*(.25+high);
       vec4 clip=projectionMatrix*viewMatrix*vec4(v,1.);
       gl_Position=clip;
       gl_PointSize=clamp((.047+.078*seed.y)*height/max(1.,clip.w),1.,31.);
       opacity=vec2(embers*sin(3.14159*life)*(1.-smoothstep(42.,85.,clip.w)),abs(spin));
     }`,
      fragmentShader: `varying vec2 opacity;uniform float glow;
     void main(){
       vec2 d=(gl_PointCoord-.5)*2.;
       d.x*=mix(6.,1.4,opacity.y);
       float f=max(0.,1.-length(d));
       gl_FragColor=vec4(vec3(6.,1.+f,.12)*glow,f*opacity.x);
     }`,
    }),
  )
  needles.name = 'Spicules and cinders'
  needles.frustumCulled = false
  scene.add(needles)
  return (pixels: number, embers: number) => {
    needles.material.uniforms.height.value = pixels
    needles.material.uniforms.embers.value = embers
    needles.visible = embers > 0
  }
}
