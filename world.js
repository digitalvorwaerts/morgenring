// Landschaft: Asphalt, Randsteine, Leitplanken, Gras, Bäume
import * as THREE from 'three';
import * as T from './track.js';
import {SUN,SUNCOL,fogGLSL,depthMat,NEARONLY} from './gfx.js';
const {N,DS,mod}=T;
export const DETAIL={value:95};
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const geo=(p,uv,idx,extra)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));if(extra)for(const k in extra)g.setAttribute(k,new THREE.Float32BufferAttribute(extra[k][0],extra[k][1]));g.setIndex(idx);return g;};
// Band entlang der Strecke. prof(i) -> Liste [lat, höhe]
function ribbon(prof,i0=0,i1=N,ex){const p=[],uv=[],ix=[],e=[];let c=0;for(let i=i0;i<=i1;i++){const k=mod(i,N),q=prof(k,i);c=q.length;q.forEach(([l,h,v])=>{p.push(T.X[k]+T.TZ[k]*l,T.Y[k]+h,T.Z[k]-T.TX[k]*l);uv.push(v??l,i*DS);if(ex)e.push(ex(k));});}
  for(let r=0;r<i1-i0;r++)for(let j=0;j<c-1;j++){const a=r*c+j,b=a+c;ix.push(a,b,a+1,a+1,b,b+1);}
  const g=geo(p,uv,ix,ex?{ex:[e,1]}:null);g.computeVertexNormals();return g;}
const GROUND=`
uniform sampler2D tG,tD,tN,tT;varying vec3 vW;
vec3 groundCol(vec3 w,float lat){vec4 n1=texture2D(tN,w.xz*.0045),n2=texture2D(tN,w.xz*.031),n3=texture2D(tN,w.xz*.19);
  vec3 g=texture2D(tG,w.xz*.42).rgb*.6+texture2D(tG,w.zx*.097+.3).rgb*.6;float lum=dot(g,vec3(.3,.6,.1));
  float dry=smoothstep(.38,.68,n1.r*.6+n2.g*.45);vec3 a=mix(vec3(.62,.86,.2),vec3(1.35,1.02,.36),dry);g=mix(g,vec3(lum),.35)*a*2.1*(.62+.75*n2.r)*(.75+.5*n3.b);
  vec3 d=texture2D(tD,w.xz*.35).rgb*vec3(1.9,1.65,1.35);float k=smoothstep(.60,.72,n2.b*.7+n3.r*.35)*.55;
  k=max(k,smoothstep(9.2,7.2,lat+(n3.g-.5)*4.)*.9);g=mix(g,d,k);
  vec4 q=texture2D(tT,vec2((w.x+40.)/2048.+.5,(w.z-80.)/2048.+.5));vec4 n4=texture2D(tN,mat2(.8,.6,-.6,.8)*w.xz*.137)*.55+texture2D(tN,mat2(.36,.93,-.93,.36)*w.xz*.071+.3)*.45;n4=clamp((n4-.5)*1.5+.5,0.,1.);float lf=q.r*smoothstep(.62-q.r*.28,.70-q.r*.2,n4.g*.65+n4.r*.35);g=mix(g,mix(vec3(.34,.15,.025),vec3(.5,.30,.05),n4.b)*(.5+n4.r),lf*.85);return g*(1.-q.g*.5);}`;
function groundMat(tx,lat){const m=new THREE.MeshStandardMaterial({roughness:1,envMapIntensity:.75});m.onBeforeCompile=s=>{s.uniforms.tG={value:tx.grass};s.uniforms.tD={value:tx.dirt};s.uniforms.tN={value:tx.noise};s.uniforms.tT={value:tx.treeMap};
  s.vertexShader='varying vec3 vW;varying float vL;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvW=position;vL=${lat?'abs(uv.x)':'99.'};`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vL;'+GROUND).replace('#include <map_fragment>','diffuseColor.rgb=groundCol(vW,vL);').replace('#include <normal_fragment_maps>',`{float D=length(vViewPosition),k=.02;vec2 a=vW.xz*.11,b=vW.xz*.55;float h0=texture2D(tN,a).g*1.6+texture2D(tN,b).r*.45,hx=texture2D(tN,a+vec2(.0066,0.)).g*1.6+texture2D(tN,b+vec2(.033,0.)).r*.45,hz=texture2D(tN,a+vec2(0.,.0066)).g*1.6+texture2D(tN,b+vec2(0.,.033)).r*.45;
    vec3 g=vec3(h0-hx,0.,h0-hz)*1.5*smoothstep(260.,20.,D);normal=normalize(normal+(viewMatrix*vec4(g,0.)).xyz);}`);};if(lat)m.defines={...m.defines,USE_UV:''};m.customProgramCacheKey=()=>'g'+lat;return m;}

// Instanzen räumlich in Kacheln aufteilen, damit nur sichtbare gezeichnet werden
function tiled(scene,g,mat,src,size,cast=true){const B=new Map(),m=new THREE.Matrix4(),c=new THREE.Color();for(let i=0;i<src.count;i++){src.getMatrixAt(i,m);const k=Math.floor(m.elements[12]/size)+'_'+Math.floor(m.elements[14]/size);if(!B.has(k))B.set(k,[]);B.get(k).push(i);}
  for(const l of B.values()){const im=new THREE.InstancedMesh(g,mat,l.length);l.forEach((i,j)=>{src.getMatrixAt(i,m);im.setMatrixAt(j,m);if(src.instanceColor){src.getColorAt(i,c);im.setColorAt(j,c);}});im.castShadow=cast;im.receiveShadow=true;im.computeBoundingSphere();scene.add(im);}src.dispose();}
export function buildWorld(scene,tx){
  const tc=document.createElement('canvas');tc.width=tc.height=1024;const tg=tc.getContext('2d');tg.fillStyle='#000';tg.fillRect(0,0,1024,1024);tx.treeCanvas=tg;tx.treeMap=new THREE.CanvasTexture(tc);tx.treeMap.flipY=false;tx.treeMap.colorSpace=THREE.NoColorSpace;
  // Gelände
  const line=[];for(let i=0;i<=300;i++)line.push(-660+i*4.4);let st=6;const lo=[],hi=[];let a=-660,b=660;for(let i=0;i<30;i++){a-=st;b+=st;lo.unshift(a);hi.push(b);st*=1.105;}
  const ax=[...lo,...line,...hi],M=ax.length,p=[],ix=[];
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){const x=ax[i]-40,z=ax[j]+80,n=T.nearest(x,z);p.push(x,T.height(x,z,n)-(n[0]<12.4?1.2:0),z);}
  for(let j=0;j<M-1;j++)for(let i=0;i<M-1;i++){const q=j*M+i;ix.push(q,q+M,q+1,q+1,q+M,q+M+1);}
  const gg=geo(p,null,ix);gg.computeVertexNormals();const tm=groundMat(tx,0),td=depthMat(false),Q=30;for(let J=0;J<M-1;J+=Q)for(let I=0;I<M-1;I+=Q){const l=[],bb=new THREE.Box3(),v=new THREE.Vector3();for(let j=J;j<Math.min(M-1,J+Q);j++)for(let i=I;i<Math.min(M-1,I+Q);i++){const o=(j*(M-1)+i)*6;for(let k=0;k<6;k++)l.push(ix[o+k]);const a=(j*M+i)*3;bb.expandByPoint(v.set(p[a],p[a+1],p[a+2]));const b=((j+1)*M+i+1)*3;bb.expandByPoint(v.set(p[b],p[b+1],p[b+2]));}
    const t=new THREE.BufferGeometry();for(const k in gg.attributes)t.setAttribute(k,gg.attributes[k]);t.setIndex(l);t.boundingSphere=bb.getBoundingSphere(new THREE.Sphere());t.boundingSphere.radius+=3;t.boundingBox=bb;const e=new THREE.Mesh(t,tm);e.receiveShadow=e.castShadow=true;e.customDepthMaterial=td;scene.add(e);}
  const gm=groundMat(tx,1);
  for(const s of[1,-1]){const g=ribbon(k=>{const r=[[6.3,-.02],[7.6,-.03],[9.5,-.02],[12,.03],[14,.02],[16.5,0],[19.2,-.35]].map(([l,h])=>{if(l>14){const x=T.X[k]+T.TZ[k]*l*s,z=T.Z[k]-T.TX[k]*l*s;h+=T.height(x,z)-T.Y[k]+.02;}return[l*s,h];});return s>0?r:r.reverse();});
    const m=new THREE.Mesh(g,gm);m.receiveShadow=true;scene.add(m);}
  // Asphalt
  const rm=new THREE.MeshStandardMaterial({map:tx.asphalt,normalMap:tx.asphaltN,normalScale:new THREE.Vector2(.5,.5),roughness:.9,envMapIntensity:1});
  rm.onBeforeCompile=s=>{s.uniforms.tN={value:tx.noise};s.vertexShader='attribute float ex;varying float vEx;varying vec2 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvEx=ex;vR=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vEx;varying vec2 vR;uniform sampler2D tN;float wetK,paintK;').replace('#include <map_fragment>',`
      vec2 r=vR;vec3 A=texture2D(map,r*.5).rgb,B=texture2D(map,r.yx*.081+.37).rgb;vec4 n=texture2D(tN,r*.021),m=texture2D(tN,vec2(r.x*.11,r.y*.013)),f=texture2D(tN,r*.43);
      vec3 c=A*.62+A*B*1.25;c*=.72+.5*n.r;
      float seam=smoothstep(.05,.0,abs(r.x+.12+(f.r-.5)*.05))*.5;c*=1.-seam*.6;
      float rl=r.x-vEx;float rub=exp(-pow((abs(rl)-.82)/.52,2.))*(.35+.65*m.g)+exp(-rl*rl*.12)*.25;c*=1.-rub*.44;
      float patchy=step(.66,texture2D(tN,floor(r*vec2(.3,.09))*.171+.05).r);c*=mix(1.,.74,patchy*.6);
      float W=smoothstep(.56,.74,n.g*.62+m.b*.42)*(1.-rub*.6);wetK=W;c*=mix(1.,.5,W);
      float wear=smoothstep(.22,.42,f.g*.7+n.b*.3);float e=abs(r.x);paintK=smoothstep(5.86,5.89,e)*smoothstep(6.08,6.05,e)*wear;
      float sl=mod(r.y+20.,${T.LEN.toFixed(1)})-20.;float ck=step(-1.2,sl)*step(sl,1.2)*step(e,5.9);float chk=mod(floor(r.x/.6)+floor((sl+1.2)/.6),2.);
      vec3 P=vec3(.72,.71,.68)*(.75+.3*f.r);c=mix(c,P,paintK);c=mix(c,mix(vec3(.03),P,chk),ck*mix(.6,1.,wear));
      for(int g=0;g<6;g++){float gs=-9.-float(g)*9.,gl=mod(float(g),2.)<.5?2.6:-2.6;vec2 q=vec2(r.x-gl,sl-gs);if(sl<0.||true){float ls=r.y-${T.LEN.toFixed(1)}-gs;q.y=abs(ls)<6.?ls:q.y;float bx=step(abs(q.x),1.35)*step(abs(q.y-2.6),.09)+step(abs(abs(q.x)-1.3),.06)*step(q.y,2.6)*step(1.2,q.y);c=mix(c,P,clamp(bx,0.,1.)*wear);}}
      diffuseColor.rgb=c;`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.86,.55,paintK),.16,wetK*.85);').replace('#include <normal_fragment_maps>',`vec3 mapN=texture2D(normalMap,vNormalMapUv*.5).xyz*2.-1.;mapN.xy*=normalScale*mix(1.,.12,wetK);mapN.xy*=smoothstep(45.,4.,length(vViewPosition));normal=normalize(tbn*mapN);`);};
  const road=new THREE.Mesh(ribbon(()=>[[-6.5,0],[-3.2,.035],[0,.05],[3.2,.035],[6.5,0]].reverse().reverse(),0,N,k=>T.LINE[k]),rm);road.receiveShadow=true;scene.add(road);
  // Randsteine
  const km=new THREE.MeshStandardMaterial({roughness:.62});km.onBeforeCompile=s=>{s.uniforms.tN={value:tx.noise};s.vertexShader='varying vec2 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vR;uniform sampler2D tN;').replace('#include <map_fragment>',`float k=step(.5,fract(vR.y/3.2));vec4 n=texture2D(tN,vR*vec2(.6,.13)),f=texture2D(tN,vR*.9);diffuseColor.rgb=mix(vec3(.66,.65,.61),vec3(.46,.025,.02),k);
      diffuseColor.rgb*=.55+.7*n.r;float j=smoothstep(.02,.0,abs(fract(vR.y/1.6+.5)-.5));diffuseColor.rgb*=1.-j*.6;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05),smoothstep(.55,.8,n.g*.6+f.r*.4)*.8);`);};
  km.defines={...km.defines,USE_UV:''};
  const need=(k,s)=>{for(let j=-9;j<=9;j++){const q=mod(k+j,N);if(Math.abs(T.K[q])>1/230&&(Math.sign(T.K[q])===s||T.LINE[q]*s>3))return true;}return false;};
  for(const s of[1,-1]){let i=0;while(need(i,s))i++;const o=i;for(;i<o+N;i++)if(need(mod(i,N),s)){let e=i;while(need(mod(e,N),s)&&e<o+N)e++;
    if(e-i>4){const g=ribbon((k,q)=>{const r=Math.min(1,(q-i)/3,(e-q)/3);const l=[[6.28,-.01],[6.36,.03*r],[7.2,.075*r],[7.5,.06*r],[7.62,-.06]].map(([a,h])=>[a*s,h]);return s>0?l:l.reverse();},i,e);const m=new THREE.Mesh(g,km);m.receiveShadow=true;scene.add(m);}i=e;}}
  // Leitplanken
  const rail=new THREE.MeshStandardMaterial({color:0x9aa0a4,metalness:.85,roughness:.42,side:THREE.DoubleSide});rail.onBeforeCompile=s=>{s.uniforms.tN={value:tx.noise};s.vertexShader='varying vec2 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vR;uniform sampler2D tN;').replace('#include <map_fragment>','vec4 n=texture2D(tN,vR*vec2(.5,.07)),f=texture2D(tN,vR*vec2(1.7,.6));diffuseColor.rgb*=.55+.7*n.r;float rust=smoothstep(.6,.78,n.g*.55+f.b*.45);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.07,.035),rust*.7);float jn=smoothstep(.006,.0,abs(fract(vR.y/4.)-.5));diffuseColor.rgb*=1.-jn*.7;').replace('#include <metalnessmap_fragment>','float metalnessFactor=metalness*(1.-rust*.8);').replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness+f.r*.2-.05+rust*.3;');};
  rail.defines={...rail.defines,USE_UV:''};
  const W=[[0,.42],[.05,.46],[.05,.52],[-.03,.58],[-.03,.62],[.05,.68],[.05,.74],[0,.78]];
  for(const s of[1,-1])for(let q=0;q<N;q+=160){const g=ribbon(()=>{const r=W.map(([o,h])=>[(T.RAIL+.15-o)*s,h+.02,h]);return s>0?r:r.reverse();},q,q+160);const m=new THREE.Mesh(g,rail);m.castShadow=m.receiveShadow=true;scene.add(m);}
  const pn=Math.floor(T.LEN/2),pg=new THREE.BoxGeometry(.07,1.1,.12);const pm=new THREE.MeshStandardMaterial({color:0x777c80,metalness:.7,roughness:.6});const o=new THREE.Object3D(),q={};
  for(let c=0;c<16;c++){const n=Math.ceil(pn/16),im=new THREE.InstancedMesh(pg,pm,n*2);let k=0;for(let i=0;i<n;i++)for(const s of[1,-1]){T.pos((c*n+i)*2,(T.RAIL+.22)*s,q);o.position.set(q.x,q.y+.22,q.z);o.rotation.y=q.yaw;o.updateMatrix();im.setMatrixAt(k++,o.matrix);}im.computeBoundingSphere();im.castShadow=true;scene.add(im);}
  props(scene,tx,o,q);
  return {grass:grass(scene,tx)};
}
function sign(txt,bg,fg,w=512,h=128,size=88){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font=`700 ${size}px "Saira Condensed","Arial Narrow",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+4);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return new THREE.MeshStandardMaterial({map:t,roughness:.6});}
function props(scene,tx,o,q){
  const add=(g,m,x,y,z,ry)=>{const e=new THREE.Mesh(g,m);e.position.set(x,y,z);e.rotation.y=ry;e.castShadow=e.receiveShadow=true;scene.add(e);return e;};
  // Startbrücke aus Gitterträgern
  const st=new THREE.MeshStandardMaterial({color:0x2a2d30,metalness:.6,roughness:.45});T.pos(0,0,q);const G=new THREE.Group();G.position.set(q.x,q.y,q.z);G.rotation.y=q.yaw;scene.add(G);
  const bar=(ax,ay,az,bx,by,bz,r=.045)=>{const A=new THREE.Vector3(ax,ay,az),B=new THREE.Vector3(bx,by,bz),m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,A.distanceTo(B),7),st);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.sub(A).normalize());m.castShadow=true;G.add(m);};
  const X=14.2,Hh=6.3;for(const s of[1,-1]){for(const dx of[0,.7])for(const z of[-.35,.35])bar((X+dx)*s,-.5,z,(X+dx)*s,Hh+.8,z,.06);for(let y=0;y<9;y++){const a=y*.78,b=a+.78,f=y%2;for(const z of[-.35,.35])bar((X+(f?.7:0))*s,a,z,(X+(f?0:.7))*s,b,z,.03);bar(X*s,a,f?.35:-.35,X*s,b,f?-.35:.35,.03);}}
  for(const y of[Hh,Hh+.8])for(const z of[-.35,.35])bar(-X-.7,y,z,X+.7,y,z,.06);for(let i=0;i<34;i++){const a=-X+i*X*2/34,b=a+X*2/34;for(const z of[-.35,.35])bar(a,i%2?Hh:Hh+.8,z,b,i%2?Hh+.8:Hh,z,.03);}
  const bd=sign('MORGENRING      START / ZIEL','#15181b','#f3f0e8',2048,128,104);for(const s of[1,-1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(17,1.06),bd);m.position.set(0,Hh+.42,.43*s);if(s<0)m.rotation.y=Math.PI;m.castShadow=true;G.add(m);}
  // Ampel
  const lamps=[];const box=new THREE.Mesh(new THREE.BoxGeometry(3.6,.75,.25),st);box.position.set(0,Hh-.55,0);box.castShadow=true;G.add(box);for(let i=0;i<5;i++){const m=new THREE.Mesh(new THREE.CircleGeometry(.24,24),new THREE.MeshStandardMaterial({color:0x140202,emissive:0xff1408,emissiveIntensity:0,roughness:.3}));m.position.set(1.36-i*.68,Hh-.55,-.14);m.rotation.y=Math.PI;G.add(m);lamps.push(m.material);}scene.userData.lamps=lamps;
  // Reifenstapel an den Außenseiten, Bremstafeln, Werbefreie Banden
  const tg=new THREE.TorusGeometry(.24,.115,6,11);tg.rotateX(Math.PI/2);const spots=[];for(let i=0;i<N;i++){const k=T.K[i];if(Math.abs(k)>1/95&&i%1===0)for(const h of[0,1,2])spots.push([i*DS,-Math.sign(k)*(T.RAIL-.42),h]);}
  const tm=new THREE.InstancedMesh(tg,new THREE.MeshStandardMaterial({roughness:.85}),spots.length*3);const C=new THREE.Color();let n=0;for(const[s,l,h]of spots)for(let j=0;j<3;j++){T.pos(s+j*.7,l+(rnd()-.5)*.06,q);o.position.set(q.x,q.y+.1+h*.23,q.z);o.rotation.set(0,rnd()*6,0);o.updateMatrix();tm.setMatrixAt(n,o.matrix);const band=Math.floor((s+j*.7)/2.8)%3;tm.setColorAt(n++,h===2||band===2?C.setRGB(.018,.018,.019):band?C.setRGB(.5,.03,.02):C.setRGB(.6,.59,.55));}tiled(scene,tg,tm.material,tm,60);
  o.rotation.set(0,0,0);
  const B={};for(const d of[150,100,50])B[d]=sign(String(d),'#eeeae0','#111',256,192,150);const pg=new THREE.PlaneGeometry(1.3,.95),bk=new THREE.MeshStandardMaterial({color:0x888c90,roughness:.6,metalness:.4}),pole=new THREE.CylinderGeometry(.04,.04,2.2,8);
  for(let i=0;i<N;i++){const j=mod(i+1,N);if(Math.abs(T.K[i])<1/170&&Math.abs(T.K[j])>=1/170){let str=0;while(str<90&&Math.abs(T.K[mod(i-str,N)])<1/170)str++;if(str<78)continue;const side=-Math.sign(T.K[j]);for(const d of[150,100,50]){T.pos(i*DS-d,(T.RAIL+1.2)*side,q);const y=q.y;add(pg,B[d],q.x,y+1.9,q.z,q.yaw+Math.PI).position.addScaledVector(new THREE.Vector3(Math.sin(q.yaw),0,Math.cos(q.yaw)),-.05);add(pg,bk,q.x,y+1.9,q.z,q.yaw);add(pole,bk,q.x,y+1,q.z,0);}}}
  // Tribüne an der Start-Ziel-Geraden
  const gm=new THREE.MeshStandardMaterial({color:0x8d8f8e,roughness:.85}),steps=9,len=46;const S=new THREE.Group();T.pos(-16,0,q);S.position.set(q.x+Math.cos(q.yaw)*26,q.y,q.z-Math.sin(q.yaw)*26);S.rotation.y=q.yaw;scene.add(S);
  const sb=(w,h,d,x,y,z,m)=>{const e=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);e.position.set(x,y,z);e.castShadow=e.receiveShadow=true;S.add(e);return e;};
  for(let i=0;i<steps;i++)sb(.9,.5+i*.42+2,len,i*.9,(.5+i*.42)/2-.6,0,gm);
  const seat=new THREE.BoxGeometry(.36,.06,.42),sm=new THREE.InstancedMesh(seat,new THREE.MeshStandardMaterial({roughness:.5}),steps*80*2);n=0;for(let i=0;i<steps;i++)for(let j=0;j<80;j++){const z=-len/2+.6+j*.57;if(Math.abs(z)<.8||Math.abs(Math.abs(z)-12)<.7)continue;const y=.9+i*.42;const cc=(i+Math.floor(j/9))%4?C.setRGB(.03,.07,.16):C.setRGB(.55,.55,.53);o.rotation.set(0,0,0);o.position.set(i*.9+.05,y,z);o.updateMatrix();sm.setMatrixAt(n,o.matrix);sm.setColorAt(n++,cc);o.position.set(i*.9+.24,y+.2,z);o.rotation.set(0,0,Math.PI/2-.15);o.updateMatrix();sm.setMatrixAt(n,o.matrix);sm.setColorAt(n++,cc);}sm.count=n;sm.castShadow=true;sm.receiveShadow=true;S.add(sm);
  for(let j=-3;j<=3;j++){sb(.18,8.4,.18,8.4,3.2,j*7.4,st);const e=sb(9.6,.22,.16,4,7.35,j*7.4,st);e.rotation.z=-.06;}
  const roof=sb(10,.1,len+1.4,3.9,7.55,0,new THREE.MeshStandardMaterial({color:0xb9bdbf,metalness:.6,roughness:.45}));roof.rotation.z=-.06;
  for(const h of[.55,1.0])sb(.05,.05,len,-.9,h,0,st);for(let j=0;j<=20;j++)sb(.05,1.1,.05,-.9,.5,-len/2+j*len/20,st);
}
function grass(scene,tx){
  // Büschel aus gebogenen Halmen, je Streckenabschnitt ein Instanz-Block
  const p=[],uv=[],ix=[];for(let b=0;b<7;b++){const a=b*2.4+.3,r=.05+.09*((b*37%10)/10),h=.10+.13*((b*53%10)/10),lean=.05+.08*((b*29%10)/10),w=.0065,cx=Math.cos(a)*r,cz=Math.sin(a)*r,px=-Math.sin(a),pz=Math.cos(a),o=p.length/3;
    [[0,1],[.55,.8]].forEach(([t,k])=>{const l=lean*t*t;for(const s of[-1,1]){p.push(cx+Math.cos(a)*l+px*w*k*s,h*t,cz+Math.sin(a)*l+pz*w*k*s);uv.push(b/7,t);}});p.push(cx+Math.cos(a)*lean,h,cz+Math.sin(a)*lean);uv.push(b/7,1);ix.push(o,o+1,o+2,o+1,o+3,o+2,o+2,o+3,o+4);}
  const base=geo(p,uv,ix);const time={value:0};
  const m=new THREE.MeshStandardMaterial({roughness:.75,side:THREE.DoubleSide,envMapIntensity:.8});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tG:{value:tx.grass},tD:{value:tx.dirt},tN:{value:tx.noise},tT:{value:tx.treeMap},tm:time,dMax:DETAIL});
    s.vertexShader='attribute vec4 inst;uniform sampler2D tN;varying vec3 vC;varying vec2 vB;varying float vL;uniform float tm,dMax;\n'+s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(vec3(sin(inst.w*40.)*.3,1.,cos(inst.w*40.)*.3));').replace('#include <begin_vertex>',`float d=distance(inst.xyz,cameraPosition);float k=smoothstep(dMax,dMax*.55,d+fract(inst.w*17.)*dMax*.35);float an=inst.w*6.283;mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an));vec3 q=position*(.7+fract(inst.w*7.3)*.9)*vec3(1.+d*.028,1.,1.+d*.028);q.xz=R*q.xz;float tl=step(1.,inst.w)*smoothstep(.47,.66,texture2D(tN,inst.xz*.017).g+fract(inst.w*11.)*.12);q.y*=1.+tl*2.1;q.xz*=1.+tl*.5;q.y*=k;
      float wi=sin(tm*1.7+inst.x*.35+inst.z*.22)*.5+sin(tm*3.1+inst.x*1.3)*.25;q.xz+=vec2(.7,.4)*wi*uv.y*uv.y*.05;vec3 transformed=inst.xyz+q;{vec4 a=texture2D(tN,inst.xz*.0045),b=texture2D(tN,inst.xz*.031);float dry=smoothstep(.38,.68,a.r*.6+b.g*.45);vC=vec3(.052,.066,.028)*mix(vec3(.80,1.0,.36),vec3(1.35,1.06,.5),dry)*2.1*(.62+.75*b.r)*(.8+.4*fract(inst.w*5.3));}vB=vec2(uv.y,fract(inst.w*31.+uv.x*3.));vL=k;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vB;varying float vL;varying vec3 vC;').replace('#include <map_fragment>','vec3 c=vC;diffuseColor.rgb=mix(c*.55,mix(c*1.5,vec3(.42,.36,.12),step(.78,vB.y)*.75),vB.x)*(.75+.5*vB.y);').replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
     .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\nvec3 sv=normalize((viewMatrix*vec4(${SUN.toArray().map(v=>v.toFixed(4))},0.)).xyz);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(${SUNCOL.toArray().map(v=>v.toFixed(3))})*vB.x*pow(max(dot(-normalize(vViewPosition),sv),0.),3.)*1.6;`);};
  const list=[];for(let c=0;c<N;c+=10){const at=[];for(let k=0;k<5200;k++){const lat=(7.75+34*Math.pow(rnd(),1.75))*(rnd()<.5?-1:1),s=(c+rnd()*10)*DS;const y=T.yawAt(s),x=T.at(T.X,s)+Math.cos(y)*lat,z=T.at(T.Z,s)-Math.sin(y)*lat,al=Math.abs(lat);if(al<9.2&&rnd()<.55)continue;
      at.push(x,al<14?T.at(T.Y,s)-.03:T.height(x,z)-.03,z,rnd()*.999+(al>13.2?1:0));}
    const g=new THREE.InstancedBufferGeometry();g.index=base.index;g.attributes.position=base.attributes.position;g.attributes.uv=base.attributes.uv;g.setAttribute('normal',base.attributes.position);g.setAttribute('inst',new THREE.InstancedBufferAttribute(new Float32Array(at),4));g.instanceCount=at.length/4;
    const i=mod(c+5,N);g.boundingSphere=new THREE.Sphere(new THREE.Vector3(T.X[i],T.Y[i],T.Z[i]),46);const e=new THREE.Mesh(g,m);e.receiveShadow=true;scene.add(e);list.push([e,g.instanceCount]);}
  return{time,hide(){for(const[e]of list)e.visible=false;},update(cam,q){for(const[e,n]of list){const d=e.geometry.boundingSphere.center.distanceTo(cam);e.visible=d<DETAIL.value+42;const f=d<48?1:d<80?.62:.36;e.geometry.instanceCount=n*q*f|0;}}};
}
export function buildTrees(renderer,scene,tx,bin,meta,env,rocks){
  const TINT={oak:[1.25,.82,.36],ash:[.72,.68,.36],aspen:[1.22,.92,.36],pine:[.5,.58,.42],bush:[.85,.72,.4]},TEX={oak:'oak',ash:'ash',aspen:'aspen',pine:'pine',bush:'aspen'};
  const wood=new THREE.MeshStandardMaterial({map:tx.bark,roughness:.95}),kinds=[];const NEAR=78,CAP=34;
  for(const t of meta){const g=k=>{const r=t[k],b=new THREE.BufferGeometry();const f=(A,[o,n])=>new A(bin,o,n);b.setAttribute('position',new THREE.BufferAttribute(f(Float32Array,r.p),3));const nn=f(Int8Array,r.n);b.setAttribute('normal',new THREE.BufferAttribute(nn,4,true));b.setAttribute('uv',new THREE.BufferAttribute(f(Float32Array,r.u),2));b.setIndex(new THREE.BufferAttribute(f(Uint32Array,r.i),1));return b;};
    const B=g('b'),L=g('l');{const p=L.attributes.position,n=new Float32Array(p.count*3),v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.set(p.getX(i),(p.getY(i)-t.h*.5)*.7,p.getZ(i)).normalize();v.y+=.25;v.x+=Math.sin(i>>2)*.35;v.z+=Math.cos((i>>2)*1.7)*.35;v.normalize();v.toArray(n,i*3);}L.setAttribute('normal',new THREE.BufferAttribute(n,3));}
    const lm=new THREE.MeshStandardMaterial({map:tx['leaf_'+TEX[t.name]],alphaTest:.42,side:THREE.DoubleSide,roughness:.7,color:new THREE.Color(...TINT[t.name]),envMapIntensity:.9});
    lm.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\nvec3 sv=normalize((viewMatrix*vec4(${SUN.toArray().map(v=>v.toFixed(4))},0.)).xyz);reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(${SUNCOL.toArray().map(v=>v.toFixed(3))})*(max(dot(normal,-sv),0.)*.45+pow(max(dot(-normalize(vViewPosition),sv),0.),4.)*.7);`);};
    L.computeBoundingBox();const bb=L.boundingBox,rad=Math.max(-bb.min.x,bb.max.x,-bb.min.z,bb.max.z);kinds.push({t,B,L,lm,rad,W:Math.max(t.h*1.06,rad*2.05)});}
  // Fernansichten vorab aus 8 Richtungen rendern, mit echter Sonne
  const C=256,rt=new THREE.WebGLRenderTarget(C*8,C*kinds.length,{type:THREE.HalfFloatType,samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});rt.texture.anisotropy=4;
  const bs=new THREE.Scene();bs.environment=env;bs.environmentIntensity=scene.environmentIntensity;const l=new THREE.DirectionalLight(SUNCOL,scene.userData.sun.intensity);l.position.copy(SUN).multiplyScalar(40);l.castShadow=true;l.shadow.mapSize.set(1024,1024);Object.assign(l.shadow.camera,{left:-12,right:12,top:18,bottom:-6,near:1,far:90});l.shadow.normalBias=.05;bs.add(l);
  renderer.setClearColor(0,0);renderer.setRenderTarget(rt);renderer.clear();renderer.autoClear=false;
  kinds.forEach((k,j)=>{const a=new THREE.Mesh(k.B,wood),b=new THREE.Mesh(k.L,k.lm);a.castShadow=b.castShadow=a.receiveShadow=b.receiveShadow=true;bs.add(a,b);const cam=new THREE.OrthographicCamera(-k.W/2,k.W/2,k.W,0,1,100);
    for(let v=0;v<8;v++){const an=v*Math.PI/4;cam.position.set(Math.sin(an)*50,0,Math.cos(an)*50);cam.lookAt(0,0,0);cam.updateMatrixWorld();rt.viewport.set(v*C,j*C,C,C);rt.scissor.set(v*C,j*C,C,C);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.render(bs,cam);}bs.remove(a,b);});
  rt.scissorTest=false;rt.viewport.set(0,0,C*8,C*5);renderer.autoClear=true;renderer.setRenderTarget(null);l.shadow.map?.dispose();
  // Standorte
  const trees=[];const add=(x,z,k,s)=>trees.push([x,0,z,s,k]);let tries=0;
  while(trees.length<8500&&tries++<120000){const R=1000,x=-40+(rnd()*2-1)*R,z=80+(rnd()*2-1)*R,n=T.nearest(x,z)[0];if(n<21)continue;const f=T.fbm(x*.009+5,z*.009),r=Math.hypot(x+40,z-80);let dens=T.smooth(.44,.58,f)*(n<70?.85:.95)+(r>520?.75:0)+.025;if(rnd()>dens)continue;const v=T.fbm(x*.011+50,z*.011);let k=v<.47?3:v<.54?1:v<.61?0:2;if(rnd()<.25)k=Math.floor(rnd()*4);add(x,z,k,1.05+rnd()*.75);}
  for(let i=0;i<700;i++){const s=rnd()*T.LEN,l=(15.5+rnd()*rnd()*24)*(rnd()<.5?-1:1),q=T.pos(s,l);if(T.fbm(q.x*.02,q.z*.02+8)>.5&&T.nearest(q.x,q.z)[0]>14.6)add(q.x,q.z,4,.6+rnd()*.9);}
  T.pos(-16,30,Q);const keep=trees.filter(t=>Math.hypot(t[0]-Q.x,t[2]-Q.z)>34);keep.forEach(t=>t[1]=T.height(t[0],t[2])-.12);
  {const c=tx.treeCanvas;c.globalCompositeOperation='lighter';for(const[x,,z,s,k]of keep){if(k===4)continue;const X=(x+40)/2+512,Z=(z-80)/2+512,R=kinds[k].rad*s*.62+1,g=c.createRadialGradient(X,Z,0,X,Z,R);g.addColorStop(0,k===3?'rgb(20,150,0)':'rgb(190,130,0)');g.addColorStop(1,'rgb(0,0,0)');c.fillStyle=g;c.fillRect(X-R,Z-R,2*R,2*R);}tx.treeMap.needsUpdate=true;}
  // Findlinge am Streckenrand und auf den Hügeln
  if(rocks){const rm=new THREE.MeshStandardMaterial({color:0x8c867c,map:tx.dirt,normalMap:tx.rockN,normalScale:new THREE.Vector2(1.4,1.4),roughness:.92});rm.color.setRGB(1.5,1.55,1.6);const o=new THREE.Object3D();rocks.forEach((r,j)=>{const g=geo(r.p,r.u,r.i);g.setAttribute('normal',new THREE.Float32BufferAttribute(r.n,3));const im=new THREE.InstancedMesh(g,rm,130);let n=0,t=0;while(n<130&&t++<4000){const s=rnd()*T.LEN,l=(16+rnd()*60)*(rnd()<.5?-1:1),q=T.pos(s,l);if(T.fbm(q.x*.03+j*9,q.z*.03)<.56||T.nearest(q.x,q.z)[0]<15.5||Math.hypot(q.x-Q.x,q.z-Q.z)<36)continue;const z=.25+rnd()*rnd()*1.5;o.position.set(q.x,T.height(q.x,q.z)-.05*z,q.z);o.rotation.set((rnd()-.5)*.6,rnd()*6.3,(rnd()-.5)*.6);o.scale.set(z*(1+rnd()*.5),z*(.6+rnd()*.4),z);o.updateMatrix();im.setMatrixAt(n++,o.matrix);}im.count=n;tiled(scene,g,rm,im,110);});}
  const at=new Float32Array(keep.length*5);keep.forEach((t,i)=>at.set(t,i*5));const ib=new THREE.InstancedInterleavedBuffer(at,5),g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setIndex([0,1,2,0,2,3]);g.setAttribute('ip',new THREE.InterleavedBufferAttribute(ib,3,0));g.setAttribute('ik',new THREE.InterleavedBufferAttribute(ib,2,3));g.instanceCount=keep.length;
  const far=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{nc:{value:NEAR},a:{value:rt.texture},W:{value:kinds.map(k=>k.W)}},vertexShader:`attribute vec3 ip;attribute vec2 ik;uniform float W[5],nc;varying vec2 u;varying vec3 f;void main(){vec3 d=cameraPosition-ip;float l=length(d.xz);int k=int(ik.y+.5);float w=W[k]*ik.x;vec2 r=l>.01?d.xz/l:vec2(0.,1.);float an=atan(r.x,r.y)/.78539816;float v=mod(floor(an+.5),8.);
      vec3 p=ip+vec3(r.y,0.,-r.x)*position.x*w+vec3(0.,position.y*w,0.);u=vec2((v+(position.x+.5)*.992+.004)/8.,(float(k)+position.y*.99+.005)/5.);f=p-cameraPosition;gl_Position=length(d)<nc?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:fogGLSL()+`uniform sampler2D a;varying vec2 u;varying vec3 f;void main(){vec4 c=texture2D(a,u);if(c.a<.38)discard;gl_FragColor=vec4(mix(c.rgb/c.a,hzCol(f),fogAmt(f)),1.);}`}));far.frustumCulled=false;scene.add(far);
  {const h=Math.hypot(SUN.x,SUN.z),sx=(SUN.x/h).toFixed(5),sz=(SUN.z/h).toFixed(5),v=((Math.round(Math.atan2(SUN.x,SUN.z)/(Math.PI/4))%8)+8)%8;
   far.castShadow=true;far.customDepthMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{a:{value:rt.texture},W:{value:kinds.map(k=>k.W)}},vertexShader:`attribute vec3 ip;attribute vec2 ik;uniform float W[5];varying vec2 u;void main(){int k=int(ik.y+.5);float w=W[k]*ik.x;vec3 p=ip+vec3(${sz},0.,${-sx})*position.x*w+vec3(0.,position.y*w,0.);u=vec2((${v}.+(position.x+.5)*.992+.004)/8.,(float(k)+position.y*.99+.005)/5.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:'uniform sampler2D a;varying vec2 u;void main(){if(texture2D(a,u).a<.4)discard;gl_FragColor=vec4(1.);}'});}
  const nearG=new THREE.Group();scene.add(nearG);kinds.forEach(k=>{const n=k.t.name==='bush'?70:CAP;k.b=new THREE.InstancedMesh(k.B,wood,n);k.l=new THREE.InstancedMesh(k.L,k.lm,n);k.n=n;for(const m of[k.b,k.l]){m.frustumCulled=false;m.castShadow=false;m.receiveShadow=true;m.count=0;nearG.add(m);}});
  const mt=new THREE.Matrix4();let near=NEAR;const ld=new THREE.Vector3();let last=new THREE.Vector3(1e9,0,0);
  return{cube(b){nearG.visible=!b;far.material.uniforms.nc.value=b?0:near;},setNear(d){near=d;far.material.uniforms.nc.value=d;last.set(1e9,0,0);},update(c,dir){if(last.distanceTo(c)<1.2&&ld.dot(dir)>.9995)return;last.copy(c);ld.copy(dir);const n=[0,0,0,0,0];for(const t of keep){const dx=t[0]-c.x,dy=t[1]-c.y,dz=t[2]-c.z;const d2=dx*dx+dy*dy+dz*dz;if(d2>=near*near)continue;{const f=dx*dir.x+dz*dir.z;if(f<-9||(d2>260&&f<Math.sqrt(dx*dx+dz*dz)*.34-9))continue;}const k=t[4];if(n[k]>=kinds[k].n)continue;mt.makeScale(t[3],t[3],t[3]).setPosition(t[0],t[1],t[2]);kinds[k].b.setMatrixAt(n[k],mt);kinds[k].l.setMatrixAt(n[k]++,mt);}kinds.forEach((k,i)=>{for(const m of[k.b,k.l]){m.count=n[i];m.visible=n[i]>0;m.instanceMatrix.needsUpdate=true;}});}};
}
const Q={};
