// Metres on the lava plane. Spin is the sign in (x,z) coordinates.
// Zero marks a magnetic spot with convection instead of circulation.
// The mouth of the second crossing straddles the course from 01.
// Its wider throat is shared by the sea, skiff, wildlife and debris.
export const passageGyre = { x: 46, z: -1.6, r: 13.3, spin: -1 }
export const regions = [
  { x: 9.4, z: 62, r: 9, spin: 1 },
  { x: -19, z: 40, r: 14, spin: -1 },
  passageGyre,
  { x: 49, z: -48, r: 14, spin: 1 },
  { x: -26, z: -53, r: 15, spin: 1 },
  { x: -7.9, z: 64.5, r: 5.6, spin: 0 },
  { x: -14.8, z: 55.4, r: 2.4, spin: 0 },
  { x: 22.5, z: 57.8, r: 3.4, spin: 0 },
  { x: 19, z: 20, r: 8.4, spin: 0 },
  { x: -43, z: -12, r: 10.2, spin: 0 },
  { x: 9, z: -46, r: 8.5, spin: 0 },
]
export const gyres = regions.filter((r) => r.spin)
export function nearestGyre(x: number, z: number) {
  let nearest = gyres[0],
    distance = Infinity
  for (const site of gyres) {
    const d = (x - site.x) ** 2 + (z - site.z) ** 2
    if (d < distance) {
      distance = d
      nearest = site
    }
  }
  return nearest
}
function fade(r: number, inner: number, outer: number) {
  const u = Math.max(0, Math.min(1, (outer - r) / (outer - inner)))
  return u * u * (3 - 2 * u)
}
// The two broadest swells in sea.ts advect the footpoints. Compute this at
// the anchor, not the sample, to preserve each eddy's shape as it moves.
type Region = (typeof regions)[number]
export function footprint(g: Region, t: number) {
  const a = 0.093 * g.x + 0.185 * g.z + 0.89 * t + 0.38
  const b = -0.284 * g.x + 0.178 * g.z + 1.24 * t + 2.3
  const u = Math.cos(a),
    v = Math.cos(b),
    spot = !g.spin
  return {
    x: g.x + 0.15 * u - 0.17 * v,
    z: g.z + 0.3 * u + 0.1 * v,
    r: g.r * (1 + (spot ? 0.105 : 0.032) * Math.sin(a * 0.71) + (spot ? 0.055 : 0.017) * Math.sin(b * 0.93)),
    phase: a * 0.71,
  }
}
// Capture coasting boats on a circulating band. The outer flank drains,
// while the upwelling at the throat prevents convergence to a dead stop.
// Return metres per second, independently of which way the pilot is facing.
export function currentAt(x: number, z: number, level: number, strength: number, t = 0, guideSpeed?: number) {
  let vx = 0,
    vz = 0,
    inside = false
  if (strength)
    for (const g of regions) {
      const throat = g === passageGyre
      if (guideSpeed !== undefined && !throat) continue
      if ((x - g.x) ** 2 + (z - g.z) ** 2 > (1.26 * g.r + 1) ** 2) continue
      const c = footprint(g, t)
      const dx = x - c.x,
        dz = z - c.z,
        d = Math.hypot(dx, dz),
        r = d / c.r
      if (r >= 1) continue
      const scale = (strength * (1 + 0.64 * level) * fade(r, 0.76, 1)) / Math.max(d, c.r * 0.26)
      if (g.spin) {
        const band = 0.345 + 0.07 * Math.sin(c.phase)
        const radial = (throat ? 4.9 : 3.75) * Math.tanh((band - r) * 5.1)
        const tangent = g.spin * (6.2 + 0.18 * g.r) * (0.94 + 0.09 * Math.sin(2 * c.phase))
        // The station keeper cancels most of the shear at 02. The rest
        // bends the guided track, fading to zero when waiting or braking.
        // Limit the remaining current to two thirds of forward speed
        // even with a barely pressed trigger in the roughest conditions.
        const slip = guideSpeed === undefined ? 1 : Math.min(0.48, Math.abs(guideSpeed) * 0.032)
        const load = scale * slip * (throat ? 1.19 : 1)
        vx += load * (dx * radial - dz * tangent)
        vz += load * (dz * radial + dx * tangent)
        inside = true
      } else {
        const pulse = scale * (0.47 * Math.sin(c.phase * 2.7 - r * 6) - 0.25)
        vx += dx * pulse
        vz += dz * pulse
      }
    }
  return { x: vx, z: vz, inside }
}
// The same profile is sampled by the hull, wildlife, flotsam and GLSL.
// Rotating crests run down the walls of the funnel. For a sunspot the
// penumbra wrinkles as the cool centre swells, sending waves outwards.
export function bowlAt(x: number, z: number, level: number, t = 0) {
  let height = 0
  for (const g of regions) {
    if ((x - g.x) ** 2 + (z - g.z) ** 2 > (1.46 * g.r + 1) ** 2) continue
    const c = footprint(g, t)
    const dx = x - c.x,
      dz = z - c.z,
      r = Math.hypot(dx, dz) / c.r
    if (r >= 1.24) continue
    const a = Math.atan2(dz, dx)
    if (g.spin) {
      const spiral = 3 * (g.spin * a - 1.18 * t + 5.4 * r)
      height +=
        -(3.45 + 0.4 * Math.sin(c.phase)) * fade(r, 0.025, 0.685) +
        0.78 * fade(Math.abs(r - 0.74), 0.035, 0.31) +
        0.34 * Math.cos(spiral) * fade(Math.abs(r - 0.46), 0.06, 0.39)
    } else {
      const q = r * (1 + 0.12 * Math.sin(3 * a + c.phase) + 0.055 * Math.sin(5 * a - 0.53 * t))
      const depth = Math.min(1, g.r / 6)
      height +=
        depth *
        fade(r, 0.97, 1.24) *
        (-(1.63 + 0.51 * Math.sin(c.phase * 1.7)) * fade(q, 0.14, 0.77) +
          0.79 * fade(Math.abs(q - 0.705), 0, 0.31) +
          0.26 * Math.sin(17 * q - 2.35 * t) * fade(Math.abs(q - 0.72), 0.03, 0.53))
    }
  }
  return height * (1 + 0.32 * level)
}
export function localGlow(x: number, z: number, t = 0) {
  let scale = 1
  for (const site of regions) {
    const g = footprint(site, t)
    const r = Math.hypot(x - g.x, z - g.z) / g.r
    scale += 0.38 * fade(Math.abs(r - 0.69), 0.02, 0.26) - 0.71 * fade(r, 0.16, 0.59)
  }
  return scale
}

const constants = regions.map(
  ({ x, z, r, spin }) => 'vec4(' + [x, z, r, spin].map((n) => n.toFixed(2)).join(',') + ')',
)
export const spotGLSL = `
const vec4 sites[${regions.length}]=vec4[${regions.length}](${constants.join(',')});
vec4 footpoint(vec2 p,vec4 site){
  float a=dot(site.xy,vec2(.093,.185))+.89*sea.x+.38;
  float b=dot(site.xy,vec2(-.284,.178))+1.24*sea.x+2.3;
  vec2 drift=vec2(.15,.3)*cos(a)+vec2(-.17,.1)*cos(b);
  vec2 swell=mix(vec2(.105,.055),vec2(.032,.017),abs(site.w));
  float radius=site.z*(1.+dot(swell,sin(vec2(a*.71,b*.93))));
  return vec4((p-site.xy-drift)/radius,site.w,a*.71);
}
vec4 region(vec2 p){
  vec4 field=vec4(2.,0.,0.,0.);
  float minD=1.54;
  for(int i=0;i<${regions.length};i++){
    vec2 delta=p-sites[i].xy;
    float range=1.46*sites[i].z+1.;
    if(dot(delta,delta)>range*range)continue;
    vec4 v=footpoint(p,sites[i]);
    float d=dot(v.xy,v.xy);
    if(d<minD){minD=d;field=v;}
  }
  return field;
}
float spotRadius(float r,float a,float phase){
  return r*(1.+.12*sin(3.*a+phase)+.055*sin(5.*a-.53*sea.x));
}
float spiralAngle(float r,float a,float spin){
  return spin*a-1.18*sea.x+5.4*r;
}
float depression(vec2 p,float intensity){
  float h=0.;
  for(int i=0;i<${regions.length};i++){
    vec2 delta=p-sites[i].xy;
    float range=1.46*sites[i].z+1.;
    if(dot(delta,delta)>range*range)continue;
    vec4 cell=footpoint(p,sites[i]);
    float r=length(cell.xy);
    if(r>=1.24)continue;
    float a=atan(cell.y,cell.x+.00001);
    if(abs(cell.z)>.5){
      float spiral=3.*spiralAngle(r,a,cell.z);
      h+=-(3.45+.4*sin(cell.w))*(1.-smoothstep(.025,.685,r))
        +.78*(1.-smoothstep(.035,.31,abs(r-.74)))
        +.34*cos(spiral)*(1.-smoothstep(.06,.39,abs(r-.46)));
    }else{
      float q=spotRadius(r,a,cell.w);
      h+=min(1.,sites[i].z/6.)*(1.-smoothstep(.97,1.24,r))*(
        -(1.63+.51*sin(cell.w*1.7))*(1.-smoothstep(.14,.77,q))
        +.79*(1.-smoothstep(0.,.31,abs(q-.705)))
        +.26*sin(17.*q-2.35*sea.x)*(1.-smoothstep(.03,.53,abs(q-.72))));
    }
  }
  return h*(1.+.32*intensity);
}`

// Resolve the nearest region once for both crust transport and shading.
export const regionGLSL = `
 vec4 field=region(p.xz);
 float rho=length(field.xy);
`

// Wrap polar noise to avoid a seam at the branch cut of atan. The three
// bright arms follow the same phase as the physical ridges. In the spot,
// heat climbs the radial fibres and breaks through the floor in small cells.
export const photosphereGLSL = `
 if(rho<1.24){
   float spiral=abs(field.z);
   float phi=atan(field.y,field.x+.00001);
   float dist=mix(spotRadius(rho,phi,field.w),rho,spiral);
   dist+=.11*(h-.5)+.047*(fine-.5)+.068*(w.x-.5);
   float angle=spiralAngle(rho,phi,field.z)+.54*(w.x-.5);
   float fibre=phi+.067*sin(7.*phi+field.w)+.045*sin(dist*8.-sea.x*1.6);
   float heading=mix(fibre,angle,spiral);
   vec2 thread=vec2(cos(heading),sin(heading));
   float band=rnd(thread*14.+dist*1.8+.33*w);
   float streak=rnd(thread*54.+dist*6.1+.3*band);
   float filament=.55*band+.45*streak;
   float coreRadius=mix(.48+.06*sin(1.7*field.w),.195,spiral)+.055*(w.x-.5);
   float radius=dist+.04*(streak-.5);
   float penumbra=smoothstep(coreRadius-.05,coreRadius+.087,radius);
   float rim=1.-smoothstep(.75,1.12,radius);
   float pulse=.5+.5*sin(17.*dist-2.35*sea.x);
   float cell=f(field.xy*9.+.13*sea.x+2.*w);
   vec3 umbra=vec3(.01,.003,.011)+vec3(.17,.011,.006)*pow(fine,4.);
   umbra+=glow*vec3(1.94,.24,.014)*smoothstep(.69,.87,cell)*(.2+.8*pulse);
   float needles=pow(filament,3.)*(.32+.68*pulse);
   vec3 shade=vec3(.068,.012,.017)*(.48+.76*streak)+vec3(2.1,.22,.01)*needles;
   vec3 ground=mix(umbra,shade,penumbra);
   float ring=exp(-abs(radius-.707-.035*band)*17.)*(.18+filament);
   float plumes=pow(max(0.,.5+.5*cos(angle*3.+.64*(band-.5))),5.);
   float strands=pow(max(0.,.5+.5*cos(angle*9.+.73*streak)),13.);
   float lanes=spiral*(plumes*(.17+.8*filament)+.31*strands);
   float grain=clamp(.4*flake+.53*fine+.29*streak,0.,1.);
   float plage=penumbra*((.28+1.28*grain)*(ring+lanes)+smoothstep(.56,.95,radius)*heat*.68);
   plage+=(1.-spiral)*penumbra*(.29+.58*pulse)*needles;
   ground+=glow*vec3(1.1,.18,.01)*micro*penumbra;
   ground+=glow*(vec3(2.55,.29,.009)*plage+vec3(4.3,1.94,.16)*plage*plage);
   ground*=.55+.65*ridge;
   c=mix(c,ground,rim*(1.-smoothstep(.98,1.24,rho)));
 }
`
