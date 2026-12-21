import * as T from 'three'
import {u} from './surfaces'

// The two half-sections meet along the hinge axis. The same rings continue
// up the snout and back inside the mouth, so there is no open end to the mesh.
const hinge=1.42,line=-.15,upper=.51,lower=-.805
const {PI,sin,cos,abs}=Math
const {lerp,smoothstep}=T.MathUtils
const skull=[
 [1.32,0,0],[1.29,.26,.63],[1.2,.49,1.19],[1.06,.69,1.72],
 [.87,.84,2.13],[.68,.949,2.46],[.5,1.02,2.7],[.32,1.062,2.84],
 [.2,1.075,2.79],[.1,1.074,2.66],[.032,1.07,2.54],[0,1.065,2.48]]
const chin=[
 [.97,0,0],[.95,.25,.6],[.89,.48,1.09],[.79,.66,1.53],
 [.66,.82,1.95],[.53,.93,2.23],[.39,1.015,2.41],[.24,1.052,2.495],
 [.14,1.068,2.513],[.075,1.072,2.51],[.03,1.07,2.5],[0,1.065,2.48]]
// Longitudinal offset, breadth, height, centreline offset.
const spine=[
 [-3.96,.04,.066,.24],[-3.69,.13,.18,.21],[-3.45,.15,.21,.18],[-3.12,.157,.23,.15],
 [-2.67,.201,.305,.14],[-2.19,.29,.42,.13],[-1.66,.4,.561,.11],[-1.14,.536,.7,.094],
 [-.61,.678,.807,.072],[-.17,.782,.875,.056],[.23,.876,.935,.032],[.69,.953,.978,.018],
 [1.08,.986,.997,.005],[hinge,1,1,0]]

type Vertex=[number,number,number,number,number?,number?,number?]
const enum Part {Stone,Fin,Palate,Web,Enamel,Eye,Socket}

function anatomy(){
 const points:number[]=[],indices:number[]=[],tags:number[]=[],uv:number[]=[]
 // A single indexed mesh, with the local hinge angle and surface type
 // attached to every vertex. All deformation takes place on the GPU.
 function patch(part:Part,cols:number,rows:number,sample:(s:number,t:number,i:number,j:number)=>Vertex){
   const base=points.length/3
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
     const [x,y,z,angle,u=i/cols,v=j/rows,axis=line]=sample(i/cols,j/rows,i,j)
     points.push(x,y,z)
     tags.push(angle,part,axis)
     uv.push(u,v)
     if(!i||!j)continue
     const k=base+j*(cols+1)+i
     indices.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1)
   }
 }
 for(const sign of [1,-1]){
   const profile=sign>0?skull:chin,angle=sign>0?upper:lower
   for(const side of [1,-1]){
     patch(Part.Stone,spine.length-1,profile.length-1,(_s,_t,i,j)=>{
       const [x,b,h,dy]=spine[i], [y,z]=profile[j]
       return [x,line+dy+sign*y*h,z*b*side,angle*smoothstep(x,-.91,hinge),0,0,line+dy]
     })
   }
   patch(Part.Stone,48,profile.length-1,(s,_t,_i,j)=>{
     const [y,z,x]=profile[j],a=PI*(s-.5)
     return [hinge+x*cos(a),line+sign*y,z*sin(a),angle]
   })
   patch(Part.Palate,48,20,(s,t)=>{
     const a=PI*(s-.5),r=1-t
     const folds=.027*sin(t*44)*sin(PI*t)
     const arch=.29*sin(PI*t)+folds-.056*sin(PI*Math.min(t*12,1))
     return [hinge+2.48*r*cos(a),line+sign*arch*cos(a),1.065*r*sin(a),angle]
   })
   // Spacing is measured along the elliptical gum rather than by angle.
   // Each tooth is a curved blade, with a second staggered row behind it.
   for(let row=0;row<2;row++){
     const inset=.066+.134*row+(sign<0?.077:0)
     const rx=2.48-inset,rz=1.065-inset
     const arc=[0]
     for(let i=1;i<=160;i++){
       const a=1.29*(i-.5)/160
       arc.push(arc[i-1]+1.29/160*Math.hypot(rx*sin(a),rz*cos(a)))
     }
     const start=sign>0?0:.5
     for(let n=-12;n<=12;n++){
       const distance=abs(n+start)*.201
       const k=arc.findIndex(d=>d>=distance)
       if(k<0)continue
       const a=Math.sign(n+start)*1.29*(k? k-1+(distance-arc[k-1])/(arc[k]-arc[k-1]):0)/160
       const axis=Math.atan2(rx*sin(a),rz*cos(a))
       const length=(.436-.111*abs(a)+.038*cos(n*2.7))*(row?.72:1)*(sign>0?1:.88)
       patch(Part.Enamel,8,5,(s,t)=>{
         const width=(1-t**1.5)*(.099+.01*sin(n*3.7))
         const across=width*sin(2*PI*s)-.055*sin(a)*t
         const radial=width*.46*cos(2*PI*s)-.094*t*t
         return [hinge+rx*cos(a)+radial*cos(axis)-across*sin(axis),
           line+sign*(.11-length*t),rz*sin(a)+radial*sin(axis)+across*cos(axis),angle,s,t]
       })
     }
   }
 }
 for(const side of [1,-1]){
   patch(Part.Web,12,18,(s,t)=>{
     const a=.347*s*(1-.32*sin(t*PI))
     return [hinge+2.48*sin(a),line,side*(1.065*cos(a)-.1*s*sin(t*PI)),lerp(lower,upper,t)]
   })
   // An angled lens in a recessed orbit keeps the far eye visible head-on.
   function lens(part:Part,x:number,y:number,z:number,w:number,h:number,depth:number,yaw:number){
     patch(part,32,9,(s,t)=>{
       const a=2*PI*s,r=sin(t*PI*.5)
       const l=r*cos(a),b=r*sin(a),d=depth*cos(t*PI*.5)
       return [x+w*l*cos(yaw)+d*sin(yaw),y+h*b-.063*l,
         side*(z-w*l*sin(yaw)+d*cos(yaw)),upper,l,b]
     })
   }
   lens(Part.Socket,2.98,.394,.79,.36,.247,.114,.39)
   lens(Part.Eye,3.01,.389,.863,.233,.144,.09,.39)
 }

 // Each foil is a stack of tapered airfoils, their thicker leading edge
 // rolling the highlights around the fin as the animal banks.
 function fin(knots:number[][],wing=0){
   patch(Part.Fin,16,knots.length-1,(s,t,_i,j)=>{
     const [front,back,height,breadth,lift=0]=knots[j],a=2*PI*s
     const x=lerp(front,back,.5-.5*cos(a))
     const cross=breadth*sin(a)*(1+.38*cos(a))
     return wing?[x,lift+cross,height*wing,0,s,t]:[x,height,cross,0,s,t]
   })
 }
 fin([[.78,-1.02,.65,.142],[.47,-.82,1.01,.131],[.16,-.683,1.39,.107],
   [-.23,-.649,1.74,.073],[-.52,-.7,1.956,.04],[-.758,-.758,2.024,0]])
 fin([[-2.15,-2.99,.224,.07],[-2.51,-2.83,.51,.053],[-2.82,-2.82,.677,0]])
 fin([[-3.18,-4.025,0,.166],[-3.65,-4.07,.53,.134],[-3.96,-4.18,.986,.082],
   [-4.32,-4.434,1.45,.045],[-4.65,-4.65,1.684,0]])
 fin([[-3.18,-4.025,0,.166],[-3.65,-4.114,-.363,.129],[-3.97,-4.271,-.715,.085],
   [-4.272,-4.51,-1.05,.065],[-4.59,-4.59,-1.132,0]])
 for(const side of [1,-1]){
   fin([[1.05,-.31,.549,.154,-.27],[.727,-.424,1.1,.145,-.39],[.298,-.568,1.58,.106,-.598],
     [-.27,-.903,2.04,.079,-.79],[-.8,-1.29,2.405,.038,-.947],[-1.37,-1.37,2.485,0,-.97]],side)
   fin([[-1.39,-2.21,.207,.085,-.34],[-1.74,-2.097,.51,.068,-.479],[-2.32,-2.32,.85,0,-.635]],side)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('joint',new T.Float32BufferAttribute(tags,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices)
 geo.computeVertexNormals()
 // Blend the normals at the joins of the crown, cheeks and body. Keep
 // opposing jaw edges and the ridges on the teeth sharp.
 const seams=new Map<string,number[]>()
 const normals=geo.getAttribute('normal')
 for(let i=0;i<normals.count;i++){
   if(tags[i*3]===0||tags[i*3+1]!==Part.Stone)continue
   const key=points.slice(i*3,i*3+3).map(v=>Math.round(v*10000)).join(',')
   if(!seams.has(key))seams.set(key,[])
   seams.get(key)!.push(i)
 }
 const sum=new T.Vector3(),next=new T.Vector3()
 seams.forEach(ids=>{
   if(ids.length===1)return
   sum.set(0,0,0)
   for(const i of ids){
     next.fromBufferAttribute(normals,i)
     sum.addScaledVector(next,next.dot(sum)<0?-1:1)
   }
   sum.normalize()
   for(const i of ids){
     const flip=next.fromBufferAttribute(normals,i).dot(sum)<0?-1:1
     normals.setXYZ(i,flip*sum.x,flip*sum.y,flip*sum.z)
   }
 })
 return geo
}

export function breachShark(){
 const root=new T.Group(),bite=new T.Object3D()
 root.name='Cinder shark • breach'
 bite.name='Catch'
 bite.position.set(2.96,-.18,0)
 const clock={value:0},mouth={value:0}
 const skin=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:{clock,mouth,noiseMap:u.tex},
   vertexShader:`
     attribute vec3 joint;
     uniform float clock,mouth;
     varying vec3 P,N,V;
     varying vec2 st;
     varying float part,slitX;
     void main(){
       P=position;
       st=uv;
       part=joint.y;
       float a=joint.x*mouth;
       mat2 jaw=mat2(cos(a),sin(a),-sin(a),cos(a));
       vec2 pin=vec2(min(position.x,${hinge}),joint.z);
       vec3 p=position,n=normal;
       p.xy=pin+jaw*(p.xy-pin);
       slitX=p.x+.078*mouth;
       n.xy=jaw*n.xy;
       float bend=max(.56-P.x,0.);
       float phase=P.x*1.12+clock*5.2;
       float sweep=.043*bend*bend;
       p.z+=sweep*sin(phase);
       n.x-=n.z*(1.12*sweep*cos(phase)-.086*bend*sin(phase));
       p.y+=.086*sin(clock*3.1+.69*P.x)*max(abs(P.z)-1.08,0.);
       p.y-=.017*bend*bend;
       vec4 w=modelMatrix*vec4(p,1.);
       N=mat3(modelMatrix)*n;
       V=cameraPosition-w.xyz;
       gl_Position=projectionMatrix*viewMatrix*w;
     }`,
   fragmentShader:`
     uniform sampler2D noiseMap;
     uniform float clock;
     varying vec3 P,N,V;
     varying vec2 st;
     varying float part,slitX;
     float grain(vec2 p){return texture2D(noiseMap,p/256.).r;}
     // The gap between the two closest seeds is zero on a fracture.
     // Warp the tile coordinates in rest space to keep the rock attached.
     vec3 plates(vec2 p){
       vec2 id=floor(p),local=fract(p),slope=vec2(0.);
       vec2 dist=vec2(9.);
       for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
         vec2 q=vec2(float(x),float(y));
         vec2 seed=id+q;
         vec3 h=fract(seed.xyx*vec3(.1031,.103,.0973));
         h+=dot(h,h.yzx+33.33);
         vec2 d=q-local+.19+.62*fract((h.xx+h.yz)*h.zy);
         float r=dot(d,d);
         if(r<dist.x){
           dist=vec2(r,dist.x);
           slope=d;
         }else dist.y=min(dist.y,r);
       }
       return vec3(slope,sqrt(dist.y)-sqrt(dist.x));
     }
     vec3 ember(float h){
       return vec3(2.91,.31,.008)*h+vec3(1.2,.62,.066)*h*h;
     }
     void main(){
       vec3 view=normalize(V),n=normalize(N);
       if(dot(n,view)<0.)n=-n;
       vec3 c;
       float rim=pow(1.-clamp(dot(n,view),0.,1.),2.);
       if(part<1.5){
         bool fin=part>.5;
         float across=atan(P.y+.15,max(abs(P.z),.001));
         across=mix(across,P.y+.27*abs(P.z),smoothstep(3.57,4.09,P.x));
         if(fin)across=P.y<0.&&P.x>-3.?abs(P.z):P.y;
         vec2 uv=vec2(P.x+.21*P.y+.13*abs(P.z),across);
         float ash=grain(uv*8.3),pits=grain(uv*72.),flake=grain(uv*27.5);
         vec2 warp=vec2(ash,grain(uv*11.3))-.5;
         vec3 cell=plates(uv*vec2(2.54,3.94)+.17*warp+.065*flake);
         float rough=ash*.47+flake*.33+pits*.2;
         float crust=smoothstep(.004,.092,cell.z);
         vec3 rock=normalize(n+crust*vec3(cell.xy,.12)*.284+(rough-.5)*vec3(.23,-.16,.13));
         float sky=max(rock.y,0.);
         float glint=pow(max(0.,dot(reflect(-view,rock),normalize(vec3(-.7,.72,-.23)))),24.);
         c=vec3(.012,.017,.026)*(.33+crust*(.42+rough*2.))*(.53+sky*1.78);
         c+=vec3(.19,.24,.34)*rim+vec3(.78,.68,.5)*glint*.39;
         c+=vec3(.33,.05,.003)*max(.14-rock.y,0.)*(.23+.87*rough)*crust;
         float heat=smoothstep(.37,.772,grain(uv*2.26)+.16*(ash-.5)+.065*sin(clock*2.+uv.x*1.6));
         float lava=(.069+.93*heat)*exp(-cell.z*34.)*(.33+.96*rough);
         lava+=.17*heat*exp(-cell.z*7.);
         if(fin){
           lava+=.56*smoothstep(.53,.98,st.y)*(.34+rim);
         }else{
           float arch=P.y-.03;
           float slit=slitX+.49*arch*arch+.105*arch+.021*(flake-.5);
           float g=clamp(floor((slit-.58)/.177+.5),0.,4.);
           float cut=slit-.58-g*.177;
           float height=1.-smoothstep(.22,.46+.041*g,abs(arch));
           float vent=height*exp(-cut*cut*1710.);
           float edge=height*exp(-cut*cut*288.);
           c*=1.-.87*edge;
           lava=lava*(1.-edge)+vent*1.72+.132*edge;
           float eye=length((P.xy-vec2(2.98,.4))*vec2(.75,1.));
           float orbit=smoothstep(.24,.391,eye);
           c*=.17+.83*orbit;
           lava*=orbit;
           vec2 snout=P.xy-vec2(3.916,.19);
           float nostril=length(vec2(snout.x*9.,(snout.y+.28*snout.x)*21.));
           float pore=smoothstep(.76,1.15,nostril);
           c=mix(vec3(.003,.002,.004),c,pore);
           lava*=pore;
           float lip=smoothstep(1.55,2.38,P.x)*(1.-smoothstep(.0,.105,abs(P.y+.15)));
           c*=1.-.8*lip;
           lava=lava*(1.-lip)+.087*lip;
         }
         c+=ember(lava);
       }else if(part<3.5){
         float web=step(2.5,part);
         float fold=sin(st.y*(44.+web*14.));
         float glow=web>.5?st.x:.08+smoothstep(.56,1.,1.-st.y);
         float lip=web>.5?0.:exp(-abs(st.y-.049)*68.);
         c=vec3(.012,.002,.004)+vec3(.137,.008,.002)*glow*(1.+.43*fold);
         c+=ember(.076*glow*glow+.16*lip+.015*rim);
       }else if(part<4.5){
         float light=.65+.3*n.y+.28*abs(dot(n,view));
         float ridge=pow(abs(cos(st.x*6.283)),5.);
         c=mix(vec3(.8,.18,.021),vec3(1.84,1.28,.686),smoothstep(.18,.92,st.y));
         c*=light+.18*ridge;
         c+=vec3(.48,.31,.14)*rim;
       }else{
         float eye=1.-step(5.5,part);
         vec2 p=st-vec2(.074,-.027);
         float iris=1.-smoothstep(.706,.795,length(p));
         float pupil=smoothstep(.29,.365,length(p*vec2(1.36,1.)));
         float ring=exp(-abs(length(p)-.61)*16.);
         float spark=1.-smoothstep(.038,.128,length(p-vec2(-.255,.337)));
         c=vec3(.004,.003,.006)+eye*(ember(iris*pupil*(1.13+ring))+vec3(4.8)*spark+.162*rim);
       }
       gl_FragColor=vec4(c,1.);
     }`
 })
 const mesh=new T.Mesh(anatomy(),skin)
 mesh.frustumCulled=false
 root.add(bite,mesh)
 function pose(time:number,gape:number){
   clock.value=time
   mouth.value=T.MathUtils.clamp(gape,0,1)
 }
 return {root,bite,pose}
}
