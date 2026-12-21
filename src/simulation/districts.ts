// Positions in the palace's frame, before the waterfront is rotated.
// Each edge is a submerged power conduit, with a relay delay at its end.
export const districts = [
  { name: 'Palace', x: 0, z: -12, links: [1, 2, 3] },
  { name: 'Turbines', x: -23, z: -26, links: [0, 4, 7] },
  { name: 'Observatory', x: 23, z: -26, links: [0, 5, 7] },
  { name: 'Transit', x: 0, z: 26, links: [0, 6] },
  { name: 'West residences', x: -46, z: 5, links: [1, 6] },
  { name: 'East residences', x: 46, z: 5, links: [2, 6] },
  { name: 'Harbor', x: 0, z: 59, links: [3, 4, 5] },
  { name: 'Reef gardens', x: 0, z: -60, links: [1, 2] },
]
function relays() {
  const delay = districts.map((_, i) => (i === 0 ? 0.18 : Infinity))
  const visited = new Set<number>()
  for (let pass = 0; pass < districts.length; pass++) {
    let nearest = -1
    for (let i = 0; i < districts.length; i++)
      if (!visited.has(i) && (nearest < 0 || delay[i] < delay[nearest])) nearest = i
    visited.add(nearest)
    const a = districts[nearest]
    for (const j of a.links) {
      const b = districts[j]
      const cost = Math.hypot(a.x - b.x, a.z - b.z) / 38 + 0.16
      delay[j] = Math.min(delay[j], delay[nearest] + cost)
    }
  }
  return delay
}
export const arrivals = relays()
// Emit the eight fixed positions into both shaders. No additional texture
// lookup or per-window draw, and the lanterns use the same relay times.
export const districtGLSL = `
 vec2 relay(vec3 p){
   vec2 point=mat2(cos(.17),-sin(.17),sin(.17),cos(.17))*(p.xz-vec2(0.,61.));
   float best=1.e6;
   vec2 result=vec2(0.);
   ${districts
     .map(
       ({ x, z }, i) => `{
      vec2 q=point-vec2(${x}.,${z}.);
      float d=dot(q,q);
      if(d<best){best=d;result=vec2(${i}.,${arrivals[i]});}
   }`,
     )
     .join('\n')}
   return result+vec2(0.,sqrt(best)*.023+.006*abs(p.y-9.));
 }
 float arrival(vec3 p){return relay(p).y;}
`
