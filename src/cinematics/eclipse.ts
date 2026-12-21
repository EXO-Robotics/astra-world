import { lensGLSL } from '../rendering/lens-table.ts'
// Appended to the linear resolve pass. All distances on screen are in
// viewport heights, so the shadow stays circular on wide and tall screens.
export const eclipseGLSL = /* glsl */ `
uniform float ending;uniform vec2 sinkUV;

float gasHash(highp vec2 p) {
  highp vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
  q += dot(q, q.yzx + 11.71);
  return fract((q.x + q.y)*q.z);
}

float gasNoise(vec2 p) {
  vec2 cell = floor(p), t = fract(p);
  t = t*t*(3. - 2.*t);
  return mix(mix(gasHash(cell), gasHash(cell + vec2(1,0)), t.x),
             mix(gasHash(cell + vec2(0,1)), gasHash(cell + 1.), t.x), t.y);
}

${lensGLSL}

// Sample a shearing flow in the disk's own plane. Angular coordinates
// remain continuous across the back. Suppress unresolved fine filaments.
vec4 plasma(float r, vec2 az, float footprint, float doppler) {
  if (r < 2.28 || r > 16.) return vec4(0.);
  float heat = 3./r;
  float phase = 1.36*(ending - 8.)*heat*sqrt(heat) - .82*r;
  float s = sin(phase), c = cos(phase);
  vec2 orbit = mat2(c,s,-s,c)*az;
  float band = log(r);
  float eddy = gasNoise(orbit*3.8 + vec2(4.8*band, 2.3));
  band += .038*(eddy - .5) + .012*orbit.y;
  float stream = gasNoise(vec2(band*15.,3.2) + 1.5*orbit);
  float fine = gasNoise(vec2(band*54.,7.9) + 2.8*orbit + stream*.43);
  float silk = gasNoise(vec2(band*158.,.2) + 4.6*orbit + fine*.8);
  float gas = .78*(eddy-.5) + 1.48*(stream-.5)
            + 1.19*(fine-.5)*(1.-smoothstep(.004,.029,footprint))
            + .92*(silk-.5)*(1.-smoothstep(.001,.011,footprint));
  gas *= 1.-smoothstep(.045,.28,footprint);
  float hot = smoothstep(2.28,3.17,r + .23*(eddy-.5));
  float opacity = hot*(1.-smoothstep(6.,16.,r));
  // Bounded bolometric transfer for a circular orbit. Preserve fine
  // plasma structure at the approaching edge instead of clipping it.
  float beta=inversesqrt(2.*(r-1.));
  float shift=clamp(sqrt((1.-1./r)*(1.-beta*beta))/(1.-.76*doppler*beta),.52,1.55);
  float flux=opacity*heat*heat*exp2(2.27*gas)*pow(shift,4.);
  vec3 tint = mix(vec3(1.,.136,.027), vec3(1.,.57,.235),
                  smoothstep(.28,1.03,heat*shift + .19*gas));
  tint = mix(tint, vec3(.62,.86,1.25), smoothstep(.58,1.34,doppler*heat));
  return vec4(1.92*tint*flux, opacity*clamp(.78 + .26*gas, .27, .97));
}

vec3 eclipse(vec3 c, vec2 uv) {
  if (ending <= 1.5) return c;
  if (ending >= 15.) return vec3(0.);
  float approach = smoothstep(3.,13.6,ending);
  float plunge = max(0., ending-11.);
  float radius = .002 + .024*(exp(.285*(ending - 1.5))-1.) + .1*plunge*plunge;
  vec2 center = sinkUV;
  vec2 aspect = vec2(texel.y/texel.x, 1.);
  vec2 p = (uv - center)*aspect;
  float d = length(p);
  float b = d/radius;
  float pixel = texel.y/radius;
  float awake = smoothstep(1.5,2.55,ending);
  vec2 dir = p/max(d,.00006);

  float tilt = .25 - .13*approach;
  vec2 q = mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*dir;
  float slope = .135 + .075*approach + .17*smoothstep(11.,14.,ending);
  float angle = 1.57079633 + atan(q.y,slope);
  vec4 beam=traceDisk(b,angle);
  // The apparent direction crosses the optical axis at the Einstein ring.
  // Beyond the available image let the light fall off into space.
  float bend=radius*mix(min(5.,2.55*beam.z),2.55/max(b,1.),smoothstep(5.,8.,b));
  vec2 src = uv - dir*bend/aspect;
  vec2 margin = min(src,1.-src);
  vec2 sampleUV = clamp(src, .5*texel, 1.-.5*texel);
  vec3 sky = texture2D(frame,sampleUV).rgb;
  if (strength>0.) sky += texture2D(glare,sampleUV).rgb*strength;
  // Off-frame rays see distant stars rather than a stretched image edge.
  vec2 chart=dir*(1.+.33*sin(beam.z))+src;
  float seed=gasHash(floor(chart*84.));
  float stars=step(.983,seed)*exp(-38.*dot(fract(chart*84.)-.5,fract(chart*84.)-.5));
  vec3 distant=vec3(.004,.011,.031)*gasNoise(chart*5.)+stars*vec3(.45,.64,1.);
  sky=mix(distant,sky,smoothstep(.0,.022,min(margin.x,margin.y)));
  sky = mix(c, sky, smoothstep(0.,1.5,bend/texel.y));
  sky *= mix(vec3(1.),vec3(.18,.24,.33),smoothstep(4.,12.,ending));
  sky *= (1.-beam.w)*smoothstep(1.,1.46,b) * (.29 + .71*smoothstep(1.46,4.9,b));

  vec2 az = normalize(vec2(q.x*slope, q.y*sqrt(1.+slope*slope)) + vec2(.00006,0.));
  highp vec2 radii = beam.xy;
  vec2 footprint = fwidth(radii)/radii;
  vec4 front = plasma(radii.x, az, footprint.x, -az.x);
  vec4 back = plasma(radii.y, -az, footprint.y, -az.x);
  back *= smoothstep(1.003,1.059,b)*(1.-smoothstep(.16,.75,footprint.y));
  sky = sky*(1.-back.a) + .57*back.rgb;

  // Scattered light around the disk and a pixel-filtered critical curve.
  // The nearby disk can occult the photon ring as well as the background.
  float edge = abs(b-1.);
  float w = .006 + .71*pixel;
  float line = exp(-edge/w) * min(1.,.023/w);
  float corona = exp(-edge*23.)*.32 + exp(-edge*5.3)*.076;
  vec3 rim = mix(vec3(1.,.36,.11),vec3(.4,.75,1.),smoothstep(.17,.99,-q.x));
  sky += rim*(line*4.8 + corona*smoothstep(.44,.94,b))*(1.13-.63*q.x);
  sky = sky*(1.-front.a) + front.rgb;
  float height = abs(q.y*b + 1.48*slope);
  float haze = exp(-height*3.9 - .47*b)*smoothstep(.16,.98,b);
  sky += rim * haze * (.19-.12*q.x) * smoothstep(.44,.99,b);
  float fade = 1.-smoothstep(12.15,15.,ending);
  return mix(c,sky,awake) * fade*fade;
}
`
