import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {flatten,join,weld,simplify,prune,dedup,quantize,textureCompress} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';
import {Matrix4} from 'three';
await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
for(const lo of [false,true]){
 const d=await io.read('dl/CarConcept.glb');const R=d.getRoot();const sc=R.listScenes()[0];
 for(const e of R.listExtensionsUsed())if(/variants|transmission|iridescence/.test(e.extensionName))e.dispose();
 for(const m of R.listMaterials()){m.setEmissiveTexture(m.getName()==='Dashboard'?m.getEmissiveTexture():null);
  if(!/light|Dashboard/i.test(m.getName()))m.setEmissiveFactor([0,0,0]);
  if(m.getName()==='License'||m.getName()==='Tireside'||m.getName()==='Disc'&&false){m.setBaseColorTexture(null);m.setNormalTexture(null);m.setBaseColorFactor(m.getName()==='License'?[.01,.01,.01,1]:[.012,.012,.013,1]);m.setRoughnessFactor(.75)}
  if(lo){m.setNormalTexture(null);m.setMetallicRoughnessTexture(null);m.setOcclusionTexture(null)}
  if(m.getName()==='')m.setName('Black')}
 const drop=lo?/Wiper|^Interior(?!Cage|RearHatch)|Engine|License|Pedal|BrakePad|Axles|HoodUnder/:/Wiper|License|Pedal|Engine/;
 const groups={};const grp=(n,piv)=>{if(!groups[n]){groups[n]=d.createNode(n);const M=new Matrix4().makeTranslation(...piv);groups[n].setMatrix(M.toArray());groups[n]._inv=M.clone().invert();sc.addChild(groups[n])}return groups[n]};
 const nodes=R.listNodes().filter(n=>n.getMesh());
 const jobs=[];
 for(const n of nodes){let p=n,w=null,st=null;while(p){if(/^Wheel(Front|Rear)[LR]$/.test(p.getName()))w=p;if(p.getName()==='InteriorSteeringCylinder')st=p;p=p.getParentNode?.()}
  const nm=n.getName();if(drop.test(nm))continue;
  let g='Body',piv=[0,0,0],rot=null;const W=n.getWorldMatrix();
  if(w){piv=w.getWorldTranslation();g=(/Pad/.test(nm)?'Pad':'')+w.getName()}
  else if(st&&!lo){g='Steer';rot=st.getWorldMatrix();piv=[0,0,0]}
  jobs.push([n.getMesh(),g,piv,W,rot])}
 const old=sc.listChildren();
 for(const [m,g,piv,W,rot] of jobs){const G=grp(g,piv);if(rot&&!G._r){G._r=1;const M=new Matrix4().fromArray(rot);G.setMatrix(M.toArray());G._inv=M.clone().invert()}
  const c=d.createNode('m').setMesh(m);c.setMatrix(G._inv.clone().multiply(new Matrix4().fromArray(W)).toArray());G.addChild(c)}
 for(const o of old)sc.removeChild(o);
 for(const n of R.listNodes()){if(!sc.listChildren().includes(n)&&!Object.values(groups).includes(n.getParentNode()))n.dispose()}
 await d.transform(prune(),dedup(),join({keepNamed:false}),weld(),simplify({simplifier:MeshoptSimplifier,ratio:lo?.1:.5,error:lo?.006:.0006}),
  textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:86}),prune({keepAttributes:false}),quantize({quantizePosition:14,quantizeTexcoord:14}));
 let t=0,p=0;for(const m of R.listMeshes())for(const q of m.listPrimitives()){t+=q.getIndices().getCount()/3;p++}
 console.log(lo,t,p,sc.listChildren().map(n=>n.getName()+' '+n.getWorldTranslation().map(v=>v.toFixed(2))+' m'+(n.getMesh()?1:0)+' c'+n.listChildren().length).join('\n'));
 await io.write(lo?'site/car_lo.glb':'site/car.glb',d);
}
