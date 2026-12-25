#!/bin/bash
# Baut Morgenring aus den Quellen: im Ordner "quelle" ausführen, Ergebnis liegt in Morgenring-App/
set -e
# --- kleine Hilfsskripte anlegen: Bäume, Felsen, Karosseriemaße, App-Icon
cat > build/trees.mjs <<'ENDE'
import fs from 'fs';
const el=()=>({style:{},addEventListener(){},removeEventListener(){},set src(v){}});
globalThis.document={createElementNS:el,createElement:el};globalThis.self=globalThis;
const {Tree}=await import('@dgreenheck/ez-tree');
const L=[['oak','Oak Medium',13],['ash','Ash Small',11],['aspen','Aspen Medium',14],['pine','Pine Medium',16],['bush','Bush 2',2.6]];
const chunks=[];let off=0;const out=[];
const put=a=>{const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);const p=(4-b.length%4)%4;const o=off;chunks.push(b,Buffer.alloc(p));off+=b.length+p;return[o,a.length]};
for(const [n,pre,h] of L){const t=new Tree();t.loadPreset(pre);const b=t.options.branch;
 for(const k in b.sections)b.sections[k]=Math.max(2,Math.round(b.sections[k]*(k==0?.7:.4)));
 for(const k in b.segments)b.segments[k]=Math.max(3,Math.round(b.segments[k]*(k==0?.8:.5)));
 if(n==='pine')t.options.leaves.count=Math.round(t.options.leaves.count*.6);
 if(n==='pine')t.options.leaves.size*=1.35;
 t.generate();const r={name:n,h};
 let Y=0;const lp=t.leavesMesh.geometry.attributes.position.array;for(let i=1;i<lp.length;i+=3)Y=Math.max(Y,lp[i]);const s=h/Y;
 for(const [k,m] of [['b',t.branchesMesh],['l',t.leavesMesh]]){const g=m.geometry,A=g.attributes;
  const p=Float32Array.from(A.position.array,v=>v*s),nn=Int8Array.from({length:A.position.count*4},(_,i)=>i%4==3?0:Math.max(-127,Math.min(127,Math.round(A.normal.array[(i>>2)*3+i%4]*127))));
  r[k]={p:put(p),n:put(nn),u:put(Float32Array.from(A.uv.array)),i:put(Uint32Array.from(g.index.array))};
  console.log(n,k,g.index.count/3)}
 out.push(r)}
fs.writeFileSync('build/trees.bin',Buffer.concat(chunks));fs.writeFileSync('build/trees.json',JSON.stringify(out));console.log(off);
ENDE
cat > build/rocks.mjs <<'ENDE'
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {weld,simplify} from '@gltf-transform/functions';import {MeshoptSimplifier} from 'meshoptimizer';import draco from 'draco3dgltf';import fs from 'fs';import sharp from 'sharp';
await MeshoptSimplifier.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco.createDecoderModule()});
const out=[];for(const i of[1,2,3]){const d=await io.read(`node_modules/@dgreenheck/ez-tree/src/app/public/rock${i}.glb`);await d.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.4,error:.02}));const R=d.getRoot(),p=R.listMeshes()[0].listPrimitives()[0];
 const a=n=>[...p.getAttribute(n).getArray()],q=p.getAttribute('POSITION');const pos=[];for(let k=0;k<q.getCount();k++)pos.push(...q.getElement(k,[]).map(v=>+v.toFixed(3)));const f=n=>{const A=p.getAttribute(n),o=[];for(let k=0;k<A.getCount();k++)o.push(...A.getElement(k,[]).map(v=>+v.toFixed(3)));return o;};
 out.push({p:pos,n:f('NORMAL'),u:f('TEXCOORD_0'),i:[...p.getIndices().getArray()]});console.log(p.getIndices().getCount()/3,R.listTextures().map(t=>t.getName()+t.getMimeType()+t.getSize()));if(i===1)for(const t of R.listTextures()){await sharp(Buffer.from(t.getImage())).resize(512,512).jpeg({quality:86}).toFile('site/rock_n.jpg');}}
fs.writeFileSync('site/rocks.json',JSON.stringify(out));
ENDE
cat > build/skin.mjs <<'ENDE'
// Vermisst Front und Heck der Karosserie per Strahltest, damit die Anbauteile (carkit.js) genau aufliegen
import fs from 'fs';import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const d=await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('site/car.glb'),T=[];
const mul=(m,p)=>[0,1,2].map(i=>m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12]);
for(const n of d.getRoot().listNodes()){let p=n,top=n;while(p){top=p;p=p.getParentNode();}if(!n.getMesh()||top.getName()!=='Body')continue;const M=n.getWorldMatrix();
  for(const q of n.getMesh().listPrimitives()){const a=q.getAttribute('POSITION'),name=q.getMaterial().getName();if(a.getCount()<=300||/Glass|Interior|Panel|Floor|Hardware|Dash/.test(name))continue;
    const v=[];for(let i=0;i<a.getCount();i++)v.push(mul(M,a.getElement(i,[])));const x=q.getIndices().getArray();for(let i=0;i<x.length;i+=3)T.push([v[x[i]],v[x[i+1]],v[x[i+2]]]);}}
const nx=65,ny=52,r=new Array(nx*ny).fill(null),f=new Array(nx*ny).fill(null);
for(const [a,b,c] of T){const X=[a[0],b[0],c[0]],Y=[a[1],b[1],c[1]],D=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(Math.abs(D)<1e-12)continue;
  const i0=Math.max(0,Math.ceil((Math.min(...X)+1.08)/2.16*(nx-1))),i1=Math.min(nx-1,Math.floor((Math.max(...X)+1.08)/2.16*(nx-1))),j0=Math.max(0,Math.ceil((Math.min(...Y)-.08)/.02)),j1=Math.min(ny-1,Math.floor((Math.max(...Y)-.08)/.02));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=-1.08+i*2.16/(nx-1),y=.08+j*.02,u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/D,w=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/D;if(u<-1e-6||w<-1e-6||u+w>1+1e-6)continue;
    const z=a[2]+u*(b[2]-a[2])+w*(c[2]-a[2]),k=j*nx+i;if(r[k]===null||z<r[k])r[k]=z;if(f[k]===null||z>f[k])f[k]=z;}}
const o=q=>q.map(z=>z===null?0:+z.toFixed(4));fs.writeFileSync('site/skin.json',JSON.stringify({nx,ny,r:o(r),f:o(f)}));
ENDE
cat > build/icon.py <<'ENDE'
# App-Icon: Sonnenaufgang über der Rennstrecke
import numpy as np,cv2
N=1024;y,x=np.mgrid[:N,:N].astype('f4')/N;c=lambda *v:np.array(v[::-1],'f4')
def mix(a,b,t):return a+(b-a)*np.clip(t,0,1)[...,None]
H=.56;d=np.hypot(x-.5,y-H);im=mix(c(38,66,112),c(244,160,84),(y/H)**1.6);im=mix(im,c(255,226,170),np.exp(-(d/.2)**2));im=mix(im,c(255,248,228),(.115-d)*160)
hill=H-.035-.05*np.sin(x*5+.6)-.018*np.sin(x*13);im=mix(im,c(70,52,48),(y-hill)*200);im=mix(im,c(92,92,40)*(1.15-.6*y)[...,None],(y-H)*250)
t=np.clip((y-H)/(1-H),1e-4,1);mid=.5+.16*(1-t)**2*np.sin((1-t)*3.2);w=.012+.44*t;u=(x-mid)/w;on=y>H
road=mix(np.broadcast_to(c(48,48,52),im.shape),c(120,96,80),np.exp(-(t/.18)))
im=np.where((on&(abs(u)<1))[...,None],road,im);z=np.log(t+.04)*7
kerb=on&(abs(u)>=.86)&(abs(u)<1);im=np.where(kerb[...,None],np.where((np.floor(z*1.4)%2==0)[...,None],c(196,18,43),c(245,240,232)),im)
im=np.where((on&(abs(u)<.035)&(np.floor(z*1.1)%2==0))[...,None],c(245,240,232),im)
im=cv2.GaussianBlur(im.astype('f4'),(0,0),1.1).clip(0,255).astype('u1')
for z,f in((180,'icon-180.png'),(192,'icon-192.png'),(512,'icon-512.jpg')):cv2.imwrite('build/'+f,cv2.resize(im,(z,z),interpolation=cv2.INTER_AREA))
ENDE
# --- Bibliotheken und freie Ausgangsmodelle laden
npm init -y >/dev/null
npm i --no-audit --no-fund three@0.187.0 @dgreenheck/ez-tree @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp draco3dgltf @fontsource/saira @fontsource/saira-condensed >/dev/null
mkdir -p dl; R=https://raw.githubusercontent.com
curl -sfL -o dl/CarConcept.glb $R/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb
curl -sfL -o dl/spruit_sunrise_4k.hdr.jpg $R/mrdoob/three.js/dev/examples/textures/equirectangular/spruit_sunrise_4k.hdr.jpg
python3 build/tex.py; node build/trees.mjs; node build/car.mjs; node build/rocks.mjs; node build/skin.mjs; python3 build/icon.py
cp build/trees.json site/trees.json; cp build/trees.bin site/trees.bin
python3 -c "
import base64,json,os
for f in('car.glb','car_lo.glb','trees.bin'):
  open('site/'+f.split('.')[0]+'_data.json','w').write(json.dumps({'b64':base64.b64encode(open('site/'+f,'rb').read()).decode()}));os.remove('site/'+f)"
# --- Natur aus Blender: Baumgeometrie berechnen, fertige Texturen übernehmen
python3 build/blender/baeume.py
cp ../leaf_*.webp ../mauer*.webp ../fels*.webp ../rocks.json site/
python3 build/pwa.py
