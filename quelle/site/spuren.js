// Reifenspuren in Schnee, Wasser und Erde: Streifen in Ringpuffern, daraus entsteht um die Kamera jedes Bild eine Reliefkarte.
// Bei Schnee: R eingedrückt, G aufgeworfener Rand, B Profil. Sonst: R verdrängtes Wasser, G Erde und Furchen, B Ränder.
// Außerhalb des Kartenausschnitts genügen flache Streifen.
import * as THREE from 'three';
import {HEAD as UU,ENV,fogGLSL,share} from './gfx.js';
const HALF=54,AHEAD=40,W=.60,TW=9,NOW={value:0}; // Streifenbreite samt Rand (Reifen rund 0,32 m), Wasser läuft in TW Sekunden zu
let scR,camR,rt,far,solid,water;
export const SCHNEE=0,WASSER=1,FURCHE=2,ERDE=3;
const VS=`attribute vec4 s0,s1,s2;varying vec2 q;varying vec3 k;uniform float now;`,
 PT=`vec4 e=mix(s0,s1,position.y);vec2 nn=vec2(cos(e.w),-sin(e.w));vec3 w=vec3(e.x+nn.x*position.x*${W.toFixed(2)},e.y,e.z+nn.y*position.x*${W.toFixed(2)});q=vec2(position.x*2.,s2.x+position.y*distance(s0.xz,s1.xz));k=vec3(s2.y,max(now-s2.z,0.),s2.w);`;
class Ring{ // älteste Streifen werden überschrieben
  constructor(n){this.n=n;this.last=new Map();const g=this.g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setIndex([0,1,2,0,2,3]);
    for(const a of['s0','s1','s2'])g.setAttribute(a,new THREE.InstancedBufferAttribute(new Float32Array(n*4),4).setUsage(THREE.DynamicDrawUsage));this.clear();}
  clear(){this.cur=0;this.full=false;this.last.clear();this.g.instanceCount=0;this.lo=1e9;this.hi=-1;}
  put(i,a,b,d,k,kind){const A=this.g.attributes;A.s0.array.set(a,i*4);A.s1.array.set(b,i*4);A.s2.array.set([d,k,NOW.value,kind],i*4);this.lo=Math.min(this.lo,i);this.hi=Math.max(this.hi,i);}
  next(){const i=this.cur++;if(this.cur>=this.n){this.cur=0;this.full=true;}this.g.instanceCount=this.full?this.n:this.cur;return i;}
  add(id,p,k,step,kind){let l=this.last.get(id);if(k<=0){this.last.delete(id);return;} // das letzte Stück wächst mit, bis es lang genug ist
    if(l&&l.kind===kind){const d=Math.hypot(p[0]-l.p[0],p[2]-l.p[2]);if(d<7){if(d<.02)return;this.put(l.i,l.p,p,l.d,k,kind);if(d<step)return;l.p=p;l.d=(l.d+d)%1000;l.i=this.next();this.put(l.i,p,p,l.d,0,kind);return;}}
    const q=l&&Math.hypot(p[0]-l.p[0],p[2]-l.p[2])<7?l.p:p;l={p:q,d:0,i:this.next(),kind};this.put(l.i,q,p,0,q===p?0:k,kind);this.last.set(id,l);}
  flush(){if(this.hi<0)return;for(const n of['s0','s1','s2']){const a=this.g.attributes[n];a.clearUpdateRanges();if(this.hi-this.lo<this.n/2)a.addUpdateRange(this.lo*4,(this.hi-this.lo+1)*4);a.needsUpdate=true;}this.lo=1e9;this.hi=-1;}
}
export function initTracks(scene){solid=new Ring(72000);water=new Ring(5000);
  const S=matchMedia('(pointer:coarse)').matches?1024:2048;rt=new THREE.WebGLRenderTarget(S,S,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});rt.texture.anisotropy=4;UU.tTr.value=rt.texture;
  const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.MaxEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,uniforms:{uTR:UU.uTR,now:NOW},
    vertexShader:VS+`uniform vec4 uTR;void main(){${PT}gl_Position=k.z>.5&&k.z<1.5&&k.y>${TW}.?vec4(2.,2.,2.,1.):vec4((w.xz-uTR.xy)*uTR.z*2.,0.,1.);}`,
    fragmentShader:`varying vec2 q;varying vec3 k;void main(){float x=abs(q.x),in_=smoothstep(.60,.48,x),rim=smoothstep(.50,.64,x)*smoothstep(1.,.70,x);
      float tr=smoothstep(.25,.5,abs(fract(q.y*5.5+x*1.1)-.5)*2.)*smoothstep(.04,.10,x);vec3 c;
      if(k.z<.5)c=vec3(in_,rim,in_*tr);
      else if(k.z<1.5){float a=k.y/${TW}.,h=.60*(1.-a*.85)+.03*sin(q.y*2.3)*a*4.*(1.-a);c=vec3(smoothstep(h,h-.10-.22*a,x)*(1.-a*a),0.,smoothstep(h-.06,h+.08,x)*smoothstep(h+.40,h+.12,x)*exp(-k.y*.55));}
      else if(k.z<2.5)c=vec3(0.,in_*(.72+.28*tr),rim);
      else c=vec3(0.,in_*(.45+.55*tr),0.);
      gl_FragColor=vec4(c*k.x,1.);}`});
  scR=new THREE.Scene();for(const r of[solid,water]){r.m=new THREE.Mesh(r.g,mat);r.m.frustumCulled=false;scR.add(r.m);}camR=new THREE.Camera();
  far=new THREE.Mesh(solid.g,share(new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:{lum:{value:1},now:NOW},
    vertexShader:VS+`varying vec3 f;varying vec2 g;uniform vec4 uTR;void main(){${PT}g=abs(w.xz-uTR.xy)*uTR.z*2.;f=w-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:fogGLSL()+`varying vec2 q,g;varying vec3 k;varying vec3 f;uniform float lum;void main(){float a=smoothstep(.86,.98,max(g.x,g.y))*smoothstep(.75,.45,abs(q.x))*k.x*.42*(1.-fogAmt(f))*smoothstep(420.,200.,length(f));if(a<.01)discard;gl_FragColor=vec4((k.z<.5?vec3(.17,.19,.22):vec3(.13,.09,.055))*lum,a);}`})));
  far.frustumCulled=false;far.visible=false;scene.add(far);}
export const trackStats=()=>({fest:solid.cur,voll:solid.full,wasser:water.cur,wVoll:water.full,zeit:NOW.value});
export function clearTracks(){if(!solid)return;solid.clear();water.clear();NOW.value=0;}
export const tickTracks=dt=>{NOW.value+=dt;};
export function track(id,x,y,z,yaw,k,step,kind=SCHNEE){(kind===WASSER?water:solid).add(id,[x,y,z,yaw],k,step,kind);}
export function warmTracks(r){const a=r.autoClear;r.setRenderTarget(rt);r.render(scR,camR);r.setRenderTarget(null);r.autoClear=a;}
export function drawTracks(r,cam){const a=solid.g.instanceCount>0,b=ENV.wet>.9&&water.g.instanceCount>0,on=a||b;UU.uTR.value.w=on?1:0;far.visible=a;if(!on)return;far.material.uniforms.lum.value=Math.min(1.2,ENV.lum);solid.m.visible=a;water.m.visible=b;solid.flush();water.flush();
  const e=cam.matrixWorld.elements,h=Math.hypot(e[8],e[10])||1,t=HALF*2/rt.width*4;UU.uTR.value.set(Math.round((cam.position.x-e[8]/h*AHEAD)/t)*t,Math.round((cam.position.z-e[10]/h*AHEAD)/t)*t,.5/HALF,1);
  r.setRenderTarget(rt);r.setClearColor(0,1);r.clear();const ac=r.autoClear;r.autoClear=false;r.render(scR,camR);r.autoClear=ac;r.setRenderTarget(null);r.setClearColor(0,0);}
// Schneeoberfläche: Höhe aus Verwehungen, Windriffeln und Körnung
export const SNOW=`
uniform sampler2D tTr;uniform vec4 uTR;
vec3 trk(vec2 p){vec2 q=(p-uTR.xy)*uTR.z+.5,e=abs(q-.5)*2.;float f=(1.-smoothstep(.86,.98,max(e.x,e.y)))*uTR.w;return f<=0.?vec3(0.):texture2D(tTr,q).rgb*f;}
vec2 trG(vec2 p,vec3 t,vec3 k){const float s=.06;return vec2(dot(trk(p+vec2(s,0.))-t,k),dot(trk(p+vec2(0.,s))-t,k))/s;}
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
