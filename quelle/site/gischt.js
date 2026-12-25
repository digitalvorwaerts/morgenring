// Spritzwasser: Reifen werfen beim Durchfahren von Pfützen Tropfen und Wasserfahnen zur Seite.
// Die Flugbahnen rechnet die Grafikkarte aus Startpunkt, Startgeschwindigkeit und Zeit, der Prozessor trägt nur neue Teilchen ein.
import * as THREE from 'three';
import * as T from './track.js';
import {HEAD as UU,ENV} from './gfx.js';
let px,PN,N,g,mesh,U,cur=0,lo=1e9,hi=-1,alive=-9,dens=1;
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);},R=Math.random;
// Rauschbild wie im Straßenshader abtasten (wiederholt, geglättet)
function tap(u,v,c){u=(u-Math.floor(u))*PN-.5;v=(1-(v-Math.floor(v)))*PN-.5;const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,m=PN-1,q=(x,y)=>px[(((y&m)*PN+(x&m))<<2)+c];return((q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b)/255;}
// Wassertiefe unter einem Punkt, 0..1. Gleiche Formel wie die sichtbaren Pfützen in world.js
export function nass(s,lat){if(ENV.snow>.5||Math.abs(lat)>6.3)return 0;s=T.mod(s,T.LEN);const n=tap(lat*.021,s*.021,1),mb=tap(lat*.11,s*.013,2);
  if(ENV.wet>.9)return .16+.84*sm(.48,.62,n*.6+mb*.4);
  const mg=tap(lat*.11,s*.013,1),rl=lat-T.at(T.LINE,s),rub=Math.exp(-(((Math.abs(rl)-.82)/.52)**2))*(.35+.65*mg)+Math.exp(-rl*rl*.12)*.25;return sm(.22,.70,sm(.56,.74,n*.62+mb*.42)*(1-rub*.6));}
export function initGischt(scene,noise){const c=document.createElement('canvas');PN=c.width=c.height=noise.image.width;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(noise.image,0,0);px=x.getImageData(0,0,PN,PN).data;
  N=matchMedia('(pointer:coarse)').matches?1400:3200;g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  for(const a of['a0','a1','a2'])g.setAttribute(a,new THREE.InstancedBufferAttribute(new Float32Array(N*4),4).setUsage(THREE.DynamicDrawUsage));
  U={now:{value:0},lum:{value:1},cv:{value:new THREE.Vector3()},tN:{value:noise},uSun:UU.uSun,uSunC:UU.uSunC,uHL:UU.uHL,uHP:UU.uHP,uHD:UU.uHD};
  const m=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,vertexShader:`
attribute vec4 a0,a1,a2;uniform float now;uniform vec3 cv;varying vec2 q;varying vec4 k;varying vec3 w;varying float gy;
void main(){float t=now-a0.w,L=a1.w;if(t<0.||t>=L){gl_Position=vec4(2.,2.,2.,1.);return;}
  bool f=a2.y>.5;float a=t/L,D=f?2.6:1.15,x=exp(-D*t),e=(1.-x)/D;vec3 p=a0.xyz+a1.xyz*e;p.y-=9.81/D*(t-e);vec3 v=a1.xyz*x;v.y-=9.81/D*(1.-x);
  vec3 c=p-cameraPosition;float d=length(c),al;vec3 ax,si;
  if(f){float S=a2.x*(.45+2.3*sqrt(a));ax=normalize(v+vec3(0.,.4,0.));si=normalize(cross(c,ax));p+=si*position.x*S*.8+ax*position.y*S*1.15;al=smoothstep(0.,.10,a)*pow(1.-a,1.25)*.60;}
  else{vec3 r=v-cv;float l=length(r),s=a2.x*(1.-.35*a),W=max(s,.0011*d);ax=l>.01?r/l:vec3(0.,1.,0.);si=normalize(cross(c,ax)+vec3(1e-5));p+=si*position.x*W+ax*position.y*(W+min(l*.0024,.055));al=min(1.,s/W+.10)*smoothstep(1.,.70,a)*.8;}
  al*=smoothstep(.45,1.5,d)*smoothstep(75.,45.,d);q=position.xy;k=vec4(al,f?1.:0.,a2.z,a);w=p;gy=a2.w;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
   fragmentShader:`uniform sampler2D tN;uniform float lum,uHL;uniform vec3 uSun,uSunC,uHD[4];uniform vec4 uHP[4];varying vec2 q;varying vec4 k;varying vec3 w;varying float gy;
void main(){float a,r=length(q);if(k.y>.5){ // Wasserfahne: Schleier aus Strähnen, der mit der Zeit in Tropfen zerreißt
    vec2 u=q*vec2(.21,.045)+k.z*vec2(7.3,3.1);float n=texture2D(tN,u).r*.5+texture2D(tN,q*vec2(.55,.16)+k.z*5.7).g*.5,h=.40+.17*k.w+.20*r*r,fn=texture2D(tN,q*vec2(1.7,.9)+k.z*2.3).b;
    a=smoothstep(h,h+.13,n)*smoothstep(1.,.30,r);a*=mix(1.,smoothstep(.42,.62,fn)*1.5,smoothstep(.15,.7,k.w));}
  else a=smoothstep(1.,.25,length(vec2(q.x,q.y*q.y*q.y)));
  a*=k.x*smoothstep(-.01,.07,w.y-gy);if(a<.008)discard;
  vec3 V=normalize(w-cameraPosition),c=vec3(.44,.49,.54)*lum;c+=uSunC*lum*(.10+.85*pow(max(dot(V,uSun),0.),7.));if(k.y<.5)c*=1.15;
  if(uHL>0.)for(int i=0;i<4;i++){vec3 o=w-uHP[i].xyz;float z=dot(o,uHD[i]),d2=dot(o,o);if(z>.3)c+=vec3(1.,.93,.82)*uHL*.035*smoothstep(.72,.97,z/sqrt(d2))/(1.+d2*.06);}
  gl_FragColor=vec4(c,a);}`});
  mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=9;mesh.visible=false;scene.add(mesh);}
function put(x,y,z,vx,vy,vz,life,size,art,born,gy){const A=g.attributes,i=cur;cur=(cur+1)%N;A.a0.array.set([x,y,z,born],i*4);A.a1.array.set([vx,vy,vz,life],i*4);A.a2.array.set([size,art,R(),gy],i*4);if(i<lo)lo=i;if(i>hi)hi=i;alive=Math.max(alive,born+life);}
export const setDichte=d=>dens=d;
export const show=b=>{mesh.visible=b&&U.now.value<alive;};
export const stat=()=>({n:cur,alive:alive-U.now.value});
const RAD=[[.90,1.49],[-.90,1.49],[.92,-1.31],[-.92,-1.31]],last=new Map();
// Gibt zurück, wie stark das Auto gerade spritzt (für den Klang)
export function spritzen(c,i,dt,nah){const v=Math.abs(c.vx);if(v<2||ENV.snow>.5||c.off&&Math.abs(c.lat)>8)return 0;const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),rel=c.yaw-T.yawAt(c.s),cr=Math.cos(rel),sr=Math.sin(rel),wx=Math.sign(c.vx),amp=Math.min(1.15,v/32),t0=U.now.value;let sum=0;
  for(let w=0;w<4;w++){const[a,b]=RAD[w],sg=Math.sign(a),lat=c.lat+a*cr+b*sr,s=c.s+b*cr-a*sr,step=v*dt,k=Math.max(nass(s,lat),step>.6?nass(s-step*.5*wx,lat):0),id=i*4+w,vor=last.get(id)||0;last.set(id,k);if(k<.05)continue;sum+=k;
    const stoss=1+2.2*Math.max(0,k-vor),m=step*k*dens*nah*stoss,front=w<2,y=c.y+.05*(1-Math.min(1,Math.abs(lat)/6.5));let n=m*(front?15:10),q=m*(front?2.0:1.4);n=Math.floor(n+R());q=Math.floor(q+R());n=Math.min(n,80);q=Math.min(q,12);
    for(let j=0;j<n+q;j++){const F=j>=n,f=R(),o=R()<.84?sg:-sg*.4,z=b-.12-R()*.2,x0=a+sg*(.06+R()*.12),h=.03+R()*.12,p=c.x+cs*x0+sn*z-sn*wx*step*f,r=c.z-sn*x0+cs*z-cs*wx*step*f,e=R();
      const side=o*(F?.8+3.3*amp*(.5+.5*e):.7+5.6*amp*Math.pow(e,.7)),up=F?.7+2.1*amp*(.4+.6*R()):.5+(front?3.9:3.1)*amp*Math.pow(R(),.8)+.6*R(),fw=c.vx*(front?.42+.34*R():.30+.34*R());
      put(p,y+h,r,cs*side+sn*fw,up,-sn*side+cs*fw,F?.30+.38*R():.45+.55*R(),F?(.13+.27*amp)*(.7+.6*R()):.0028+.0075*R()*R()*R()+.0012*amp,F?1:0,t0+dt*(1-f),y);}}
  return sum*.25*Math.min(1,v/25);}
const lc=new THREE.Vector3(),cvn=new THREE.Vector3();
export function tick(dt,cam,lum){U.now.value+=dt;U.lum.value=lum;if(dt>0){cvn.copy(cam.position).sub(lc).divideScalar(dt);if(cvn.lengthSq()<14400)U.cv.value.copy(cvn);lc.copy(cam.position);}mesh.visible=U.now.value<alive;
  if(hi>=0){for(const n of['a0','a1','a2']){const a=g.attributes[n];if(a.updateRanges.length>40){a.clearUpdateRanges();a.addUpdateRange(0,N*4);}else a.addUpdateRange(lo*4,(hi-lo+1)*4);a.needsUpdate=true;}lo=1e9;hi=-1;}}
