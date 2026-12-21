import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { u } from '../rendering/uniforms.ts'
import { arrivals } from '../simulation/districts.ts'

// Twelve protected outbound corridors above the breakwater. Small ferries
// fan out towards the shelter ring. Endpoints are fixed to the city, so
// the same formation can be seen through the shell and from inside.
export function convoy(signal: { value: number }) {
  const hull = new T.SphereGeometry(1, 9, 6).scale(2.38, 0.68, 0.8)
  const canopy = new T.SphereGeometry(1, 7, 4).scale(1.2, 0.53, 0.64).translate(0.37, 0.41, 0)
  const fin = new T.BoxGeometry(1.25, 0.16, 3.12).translate(-0.6, 0, 0)
  const lamp = new T.CylinderGeometry(0.26, 0.15, 0.88, 6).rotateZ(Math.PI / 2).translate(-2.28, 0, 0)
  const shape = mergeGeometries([hull, canopy, fin, lamp])
  const fleet = new T.InstancedMesh(
    shape,
    new T.ShaderMaterial({
      uniforms: { time: u.time, signal, threat: u.anomaly, meteor: u.meteor },
      vertexShader: `
   uniform float time,signal,threat;
   uniform vec4 meteor;
   varying vec3 color;
   void main(){
     float i=float(gl_InstanceID);
     float side=mod(i,2.)*2.-1.;
     float lane=mod(floor(i*.5),6.);
     float convoy=floor(i/12.);
     float seed=fract(i*.618);
     float relay=mix(${arrivals[4]},${arrivals[5]},step(0.,side));
     float inbound=smoothstep(relay-.6,relay+2.3,signal);
     float alarm=smoothstep(0.,1.8,meteor.z)*(1.-smoothstep(3.,6.,meteor.z));
     // Lanes beyond the gate are farther back and above the domes.
     float back=step(2.5,lane);
     float slot=mod(lane,3.);
     float phase=fract(.041*time+.2*convoy+.11*lane+.07*side);
     float run=mix(phase,.82+.035*convoy,smoothstep(0.,.9,signal));
     float travel=mix(run,.09+.144*convoy,inbound);
     float height=sin(3.14159*travel);
     vec3 center=vec3(side*(8.+95.*travel),
        -49.+slot*14.+height*14.+back*52.+4.*sin(.72*time+i)+alarm*9.,
        111.+slot*7.-back*109.-29.*travel);
     float approach=1.-2.*smoothstep(.04,.32,inbound);
     float yaw=atan(-.3,side)+side*3.14159*smoothstep(.04,.32,inbound);
     float size=mix(1.,.64,back)*mix(.76,1.28,seed);
     size*=mix(smoothstep(0.,.09,phase)*(1.-smoothstep(.87,1.,phase)),1.,smoothstep(0.,.8,signal));
     vec3 p=position*size;
     float tilt=.34*cos(travel*3.14159)*approach;
     p.xy=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.xy;
     p.xz=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*p.xz;
     vec3 nav=mix(vec3(2.7,.31,.048),vec3(.19,2.5,3.),inbound);
     color=vec3(.043,.12,.18)+max(0.,normal.y)*vec3(.31,.58,.59);
     if(position.y>.64)color=vec3(.33,1.38,1.6);
     if(position.x< -1.9)color=nav*(.68+.32*sin(time*6.+i)+.4*threat);
     if(abs(position.z)>1.4)color=nav;
     color*=1.-.52*back;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(center+p,1.);
   }`,
      fragmentShader: 'varying vec3 color;void main(){gl_FragColor=vec4(color,1.);}',
    }),
    60,
  )
  fleet.frustumCulled = false
  fleet.name = 'Atlantis civilian ferries'
  return fleet
}
