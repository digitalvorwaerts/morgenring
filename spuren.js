// Reifenspuren im Schnee: alle Autos zeichnen Streifen in einen Ringpuffer. Um die Kamera herum entsteht
// daraus jedes Bild eine Reliefkarte (R eingedrückt, G aufgeworfener Rand, B Profil), dahinter genügen flache Streifen.
import * as THREE from 'three';
import {HEAD as UU,ENV,fogGLSL,share} from './gfx.js';
const N=72000,HALF=54,AHEAD=40,W=.60; // Streifenbreite samt Rand, Reifen selbst rund 0,32 m
let geo,scR,camR,rt,far,cur=0,full=false,lo=1e9,hi=-1;const last=new Map();
const VS=`attribute vec4 s0,s1;attribute vec2 s2;varying vec2 q;varying float k;`,
 PT=`vec4 e=mix(s0,s1,position.y);vec2 nn=vec2(cos(e.w),-sin(e.w));vec3 w=vec3(e.x+nn.x*position.x*${W.toFixed(2)},e.y,e.z+nn.y*position.x*${W.toFixed(2)});q=vec2(position.x*2.,s2.x+position.y*distance(s0.xz,s1.xz));k=s2.y;`;
export function initTracks(scene){
  geo=new THREE.InstancedBufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));geo.setIndex([0,1,2,0,2,3]);
  for(const[n,c]of[['s0',4],['s1',4],['s2',2]])geo.setAttribute(n,new THREE.InstancedBufferAttribute(new Float32Array(N*c),c).setUsage(THREE.DynamicDrawUsage));geo.instanceCount=0;
  const S=matchMedia('(pointer:coarse)').matches?1024:2048;rt=new THREE.WebGLRenderTarget(S,S,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});rt.texture.anisotropy=4;UU.tTr.value=rt.texture;
  const m=new THREE.Mesh(geo,new THREE.ShaderMaterial({side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.MaxEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,uniforms:{uTR:UU.uTR},
    vertexShader:VS+`uniform vec4 uTR;void main(){${PT}gl_Position=vec4((w.xz-uTR.xy)*uTR.z*2.,0.,1.);}`,
    fragmentShader:`varying vec2 q;varying float k;void main(){float x=abs(q.x),in_=smoothstep(.60,.48,x),rim=smoothstep(.50,.64,x)*smoothstep(1.,.70,x);
      float tr=smoothstep(.25,.5,abs(fract(q.y*5.5+x*1.1)-.5)*2.)*smoothstep(.04,.10,x);gl_FragColor=vec4(in_*k,rim*k,in_*tr*k,1.);}`}));
  m.frustumCulled=false;scR=new THREE.Scene();scR.add(m);camR=new THREE.Camera();
  far=new THREE.Mesh(geo,share(new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:{lum:{value:1}},
    vertexShader:VS+`varying vec3 f;varying vec2 g;uniform vec4 uTR;void main(){${PT}g=abs(w.xz-uTR.xy)*uTR.z*2.;f=w-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:fogGLSL()+`varying vec2 q,g;varying float k;varying vec3 f;uniform float lum;void main(){float a=smoothstep(.86,.98,max(g.x,g.y))*smoothstep(.75,.45,abs(q.x))*k*.42*(1.-fogAmt(f))*smoothstep(420.,200.,length(f));if(a<.01)discard;gl_FragColor=vec4(vec3(.17,.19,.22)*lum,a);}`})));
  far.frustumCulled=false;far.visible=false;scene.add(far);}
export const trackStats=()=>({cur,full,N});
export function clearTracks(){cur=0;full=false;last.clear();if(geo)geo.instanceCount=0;lo=1e9;hi=-1;}
function put(i,a,b,d,k){const A=geo.attributes;A.s0.array.set(a,i*4);A.s1.array.set(b,i*4);A.s2.array[i*2]=d;A.s2.array[i*2+1]=k;lo=Math.min(lo,i);hi=Math.max(hi,i);}
// Ein Rad an neuer Stelle; das letzte Stück wächst mit, bis es lang genug ist
export function track(id,x,y,z,yaw,k,step){let l=last.get(id);if(k<=0){last.delete(id);return;}
  if(l){const d=Math.hypot(x-l.p[0],z-l.p[2]);if(d>7){l=null;}else{if(d<.02)return;put(l.i,l.p,[x,y,z,yaw],l.d,k);if(d<step)return;l.p=[x,y,z,yaw];l.d=(l.d+d)%1000;l.i=next();put(l.i,l.p,l.p,l.d,0);return;}}
  l={p:[x,y,z,yaw],d:0,i:next()};put(l.i,l.p,l.p,0,0);last.set(id,l);}
function next(){const i=cur;cur++;if(cur>=N){cur=0;full=true;}geo.instanceCount=full?N:cur;return i;}
const f=new THREE.Vector3();
export function drawTracks(r,cam){const on=ENV.snow>.5&&geo.instanceCount>0;UU.uTR.value.w=on?1:0;far.visible=on;if(!on)return;far.material.uniforms.lum.value=Math.min(1.2,ENV.lum);
  if(hi>=0){for(const n of['s0','s1','s2']){const a=geo.attributes[n];a.clearUpdateRanges();if(hi-lo<N/2)a.addUpdateRange(lo*a.itemSize,(hi-lo+1)*a.itemSize);a.needsUpdate=true;}lo=1e9;hi=-1;}
  const e=cam.matrixWorld.elements,h=Math.hypot(e[8],e[10])||1,t=HALF*2/rt.width*4;UU.uTR.value.set(Math.round((cam.position.x-e[8]/h*AHEAD)/t)*t,Math.round((cam.position.z-e[10]/h*AHEAD)/t)*t,.5/HALF,1);
  r.setRenderTarget(rt);r.setClearColor(0,1);r.clear();const ac=r.autoClear;r.autoClear=false;r.render(scR,camR);r.autoClear=ac;r.setRenderTarget(null);r.setClearColor(0,0);}
// Schneeoberfläche: Höhe aus Verwehungen, Windriffeln und Körnung
export const SNOW=`
uniform sampler2D tTr;uniform vec4 uTR;
vec3 trk(vec2 p){vec2 q=(p-uTR.xy)*uTR.z+.5,e=abs(q-.5)*2.;float f=(1.-smoothstep(.86,.98,max(e.x,e.y)))*uTR.w;return f<=0.?vec3(0.):texture2D(tTr,q).rgb*f;}
float snH(vec2 p){vec2 w=mat2(.91,.41,-.41,.91)*p;vec4 a=texture2D(tN,w*vec2(.022,.062)),b=texture2D(tN,w*vec2(.13,.33)+a.rg*.10);float d=texture2D(tN,p*1.13).b;
  float rip=sin(w.y*7.5+a.g*16.+b.r*4.)*smoothstep(.50,.66,a.b);return a.r*.62+b.g*.26+rip*.030+d*.07;}
float hs2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// c: Grundfarbe, D: Entfernung, g: Neigung für die Beleuchtung, gl: Glätte vereister Stellen, t: Spur
vec3 snowC(vec2 p,float D,out vec2 g,out float gl,out vec3 t){float h=snH(p),nr=smoothstep(70.,25.,D);g=vec2(0.);t=trk(p);
  if(nr>0.){const float e=.05;g=vec2(snH(p+vec2(e,0.))-h,snH(p+vec2(0.,e))-h)*(nr*.9/e);if(uTR.w>0.){const float s=.06;vec3 tx=trk(p+vec2(s,0.)),tz=trk(p+vec2(0.,s));vec3 k=vec3(-.085,.055,.030);g+=vec2(dot(tx-t,k),dot(tz-t,k))/s*nr;}}
  vec4 L=texture2D(tN,p*.0125+.17),M=texture2D(tN,p*.047+.6);gl=smoothstep(.55,.68,L.g*.65+M.r*.35)*(1.-t.r*.3);
  vec3 c=mix(vec3(.55,.62,.73),vec3(.86,.875,.90),smoothstep(.30,.66,h));c=mix(c,vec3(.50,.60,.70)*(.85+.4*M.b),gl*.50);c*=.93+.16*texture2D(tN,p*.71).g;
  c=mix(c,vec3(.47,.52,.59)*(.80+.34*t.b),t.r*.80);c+=vec3(.07,.07,.065)*t.g*(1.-t.r);
  vec2 sd=normalize(uSun.xz);c*=1.+clamp(-dot(g,sd)*.55,-.34,.30);
  if(D<26.){vec2 q=p*46.;vec2 i=floor(q);float r=hs2(i+floor(cameraPosition.xz*3.));float s=step(.9965,r)*smoothstep(.42,.12,length(fract(q)-.5));c+=s*(1.-t.r)*(1.-gl*.5)*smoothstep(26.,6.,D)*.55*vec3(.95,1.,1.1);}
  return c;}`;
