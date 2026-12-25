import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as T from './track.js';
import {setupSky,applySky,shareAll,ENV,HEAD,Pipeline,SUN,SUNCOL,depthMat} from './gfx.js';
import {buildWorld,buildTrees,DETAIL} from './world.js';
import {initWeather} from './wetter.js';
import * as gischt from './gischt.js';
import {setGrip,newCar,place,drive,aiStep,rails,bump,loc} from './car.js';
import {makeKit} from './carkit.js';
import * as tilt from './tilt.js';
import {initTracks,clearTracks,track,tickTracks,drawTracks,warmTracks,trackStats} from './spuren.js';
import * as snd from './audio.js';
const $=i=>document.getElementById(i),clamp=THREE.MathUtils.clamp,lerp=THREE.MathUtils.lerp;
const store={get(k,d){try{return JSON.parse(localStorage.getItem('mr_'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('mr_'+k,JSON.stringify(v));}catch{}}};
const opt={col:0,laps:3,lvl:1,qual:'auto',tod:'morgen',wx:'klar',ctl:'neigen',...store.get('opt',{})};
const PAINT=[['Karminrot',[.50,.008,.016]],['Tiefblau',[.012,.07,.34]],['Silber',[.62,.63,.65]],['Orange',[.85,.17,.008]],['Schwarz',[.012,.012,.014]]];
const RIVAL=[[.62,.62,.60],[.9,.5,.015],[.02,.13,.42],[.03,.2,.09],[.05,.052,.058]],NAMES=['Du','Lindner','Moreau','Okafor','Sato','Brandt'];
function seg(id,list,key,fn){const e=$(id);list.forEach(([v,l,css])=>{const b=document.createElement('button');b.type='button';if(css)b.style.background=css,b.setAttribute('aria-label',l),b.title=l;else b.textContent=l;const mark=()=>[...e.children].forEach(x=>x.setAttribute('aria-pressed',x.v===opt[key]));b.v=v;b.onclick=()=>{opt[key]=v;store.set('opt',opt);mark();fn?.();};e.append(b);mark();});}
seg('col',PAINT.map((p,i)=>[i,p[0],['#b01226','#1a3f9c','#c9cbce','#e4640f','#18181b'][i]]),'col',()=>paint&&setPaint());seg('laps',[[1,'1'],[3,'3'],[5,'5']],'laps');seg('lvl',[[0,'Leicht'],[1,'Mittel'],[2,'Schwer']],'lvl');seg('qual',[['auto','Auto'],['hoch','Hoch'],['mittel','Mittel'],['niedrig','Niedrig']],'qual',()=>quality());
const TOUCH=matchMedia('(pointer:coarse)').matches;let tiltOn=false;
if(tilt.supported()){$('ctlf').hidden=false;seg('ctl',[['neigen','Handy neigen'],['tasten','Daumen']],'ctl',()=>hint(''));}
function hint(t){$('hint').textContent=t||(tilt.supported()&&opt.ctl==='neigen'?'Halte das Handy quer wie ein Lenkrad. Rechts Gas, links Bremse.':tilt.supported()?'Links den Daumen aufsetzen und seitlich ziehen. Rechts Gas und Bremse.':'');}hint('');
seg('tod',[['morgen','Morgen'],['mittag','Mittag'],['abend','Abend'],['nacht','Nacht']],'tod',()=>mood());seg('wx',[['klar','Klar'],['wolken','Wolken'],['nebel','Nebel'],['regen','Regen'],['schnee','Schnee']],'wx',()=>mood());
let paint=null;
let renderer;try{renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:false,powerPreference:'high-performance',stencil:false});}catch(e){boot.fail('Das Spiel braucht WebGL 2. Schalte in den Chrome-Einstellungen unter „System“ die Grafikbeschleunigung ein und lade die Seite neu.');throw e;}
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.NoToneMapping;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(60,1,.12,3200);scene.fog=new THREE.FogExp2(0xffffff,.001);scene.add(cam);
const pipe=new Pipeline(renderer);
// ---------- Laden
const boot=window.boot,KB={'env.png':1042,'sky.jpg':170,'car_data.json':3825,'car_lo_data.json':358,'trees_data.json':964,'skin.json':46,'asphalt.jpg':239,'asphalt_n.jpg':445,'noise.png':260,'grass.jpg':416,'dirt.jpg':317,'bark.jpg':85,'leaf_oak.webp':129,'leaf_ash.webp':155,'leaf_aspen.webp':115,'leaf_pine.webp':259,'mauer.webp':196,'mauer_n.webp':141,'fels.webp':159,'fels_n.webp':222},KBS=Object.values(KB).reduce((a,b)=>a+b),got={}; // Dateigrößen gewichten den Balken
const tick=(u,k=1)=>{if(!KB[u])return;got[u]=Math.max(got[u]||0,Math.min(1,k));let s=0;for(const f in got)s+=got[f]*KB[f];boot.set(.04+.56*s/KBS,'Strecke und Fahrzeuge werden geladen');};
// Zwischen den Aufbauschritten kurz abgeben, damit Balken und Text sichtbar nachziehen
const step=(p,t)=>{boot.set(p,t);return new Promise(r=>{let o=0;const f=()=>{if(!o){o=1;setTimeout(r,0);}};requestAnimationFrame(()=>requestAnimationFrame(f));setTimeout(f,150);});};
const img=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{tick(u);ok(i);};i.onerror=()=>no(new Error(u));i.src=u;});
const tex=async(u,srgb=true)=>{const t=new THREE.Texture(await img(u));t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.needsUpdate=true;return t;};
const bin=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u);let j;if(r.body?.getReader){const d=r.body.getReader(),c=[];let n=0;for(;;){const{done,value}=await d.read();if(done)break;c.push(value);n+=value.length;tick(u,n/1024/KB[u]*.98);}j=JSON.parse(await new Blob(c).text());}else j=await r.json();const s=atob(j.b64),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);tick(u);return b.buffer;};
window.createImageBitmap=undefined; // Texturen im GLB über <img> laden, das erlaubt die Seite überall
const glb=async u=>{const b=await bin(u);return(await new GLTFLoader().parseAsync(b,'')).scene;};
const mainCars=[],vis=[],P=Array.from({length:6},(_,i)=>newCar(i,i>0));const me=P[0];
let world,trees,sun,sunF,lastF=null,smoke,skid,ready=false;
async function load(){
  const fonts=(async()=>{try{const late=new Promise(r=>setTimeout(r,2500));await Promise.race([late,(async()=>{while(!document.fonts.size)await new Promise(r=>setTimeout(r,60));await Promise.all(['700 88px "Saira Condensed"','600 20px "Saira Condensed"','400 16px Saira','500 16px Saira'].map(f=>document.fonts.load(f)));})()]);}catch{}})();
  const names=['asphalt','asphaltN','noise','grass','dirt','bark','leaf_oak','leaf_ash','leaf_aspen','leaf_pine','mauer','mauerN','fels','felsN'];
  const files=['asphalt.jpg','asphalt_n.jpg','noise.png','grass.jpg','dirt.jpg','bark.jpg','leaf_oak.webp','leaf_ash.webp','leaf_aspen.webp','leaf_pine.webp','mauer.webp','mauer_n.webp','fels.webp','fels_n.webp'];
  const [envI,sky,car,lo,tb,meta,rocks,skin,...tt]=await Promise.all([img('env.png'),tex('sky.jpg',false),glb('car_data.json'),glb('car_lo_data.json'),bin('trees_data.json'),fetch('trees.json').then(r=>r.json()),fetch('rocks.json').then(r=>r.json()),fetch('skin.json').then(r=>r.json()).then(s=>(tick('skin.json'),s)),...files.map((f,i)=>tex(f,i!==1&&i!==2&&i!==11&&i!==13))]);
  await step(.61,'Landschaft entsteht');await fonts;
  const tx=Object.fromEntries(names.map((n,i)=>[n,tt[i]]));tx.leaf_oak.wrapS=tx.leaf_oak.wrapT=THREE.ClampToEdgeWrapping;
  scene.add(setupSky(renderer,envI,sky));scene.environment=applySky(opt.tod,opt.wx);scene.environmentIntensity=ENV.envI;
  sun=new THREE.DirectionalLight(SUNCOL,ENV.I);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);const S=36;Object.assign(sun.shadow.camera,{left:-S,right:S,top:S*.72,bottom:-S*.72,near:10,far:380});sun.shadow.bias=-.0002;sun.shadow.normalBias=.03;sun.shadow.radius=1.8;scene.add(sun,sun.target);
  sunF=new THREE.DirectionalLight(0,1);sunF.castShadow=true;const R=310;Object.assign(sunF.shadow.camera,{left:-R,right:R,top:R*.45,bottom:-R*.45,near:10,far:1500});sunF.shadow.bias=-.0006;sunF.shadow.normalBias=.5;sunF.shadow.radius=1.4;sunF.shadow.autoUpdate=false;scene.add(sunF,sunF.target);scene.userData.sun=sun;
  await step(.64);tx.rocks=rocks;world=buildWorld(scene,tx);await step(.76,'Bäume werden gepflanzt');world.order=tx.order;tx.bakeFar(renderer);world.bakeCol=()=>tx.bakeCol(renderer);birdT=tx.birdT;trees=buildTrees(renderer,scene,tx,tb,meta,null,rocks);await step(.86,'Autos rollen an den Start');waterSetup(tx);const nd=depthMat(true);
  buildCars(car,lo,skin);mainCars.forEach(r=>r.traverse(o=>{if(o.isMesh&&o.castShadow)o.customDepthMaterial=nd;}));particles();skids();initTracks(scene);gischt.initGischt(scene,tx.noise);wetter=initWeather(scene);shareAll(scene);await step(.91,'Licht und Wetter');quality();grid();mood(true);
  // Probelauf hinter dem Ladebildschirm: übersetzt alle Shader, auch die von gerade unsichtbaren Teilen
  await step(.94,'Gleich geht es los');ready=true;const px=new Uint8Array(4),gl=renderer.getContext(),wait_=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);frame(.016,0);wait_();
  await step(.97);{const off=[],cul=[];scene.traverse(o=>{if(!o.visible){off.push(o);o.visible=true;}if(o.frustumCulled&&o.isMesh){cul.push(o);o.frustumCulled=false;}});warmTracks(renderer);pipe.render(scene,cam,mainCars,.016,0);wait_();off.forEach(o=>o.visible=false);cul.forEach(o=>o.frustumCulled=true);pipe.first=true;}
  frame(.016,.016);wait_();await step(1);$('go').disabled=false;$('menu').hidden=false;boot.done();
}
// ---------- Fahrzeuge
function matsOf(root,color,hi){const map=new Map();root.traverse(o=>{if(!o.isMesh)return;let m=map.get(o.material);if(!m){const s=o.material,n=s.name;
    if(/^Paint 1/.test(n)){m=new THREE.MeshPhysicalMaterial({name:n,color,metalness:.6,roughness:.3,clearcoat:1,clearcoatRoughness:.03,normalMap:s.normalMap,normalScale:new THREE.Vector2(.18,.18),aoMap:s.aoMap,side:s.side,envMapIntensity:1.6});}
    else{m=s.clone();if(/^Paint 2/.test(n)){m=new THREE.MeshPhysicalMaterial({name:n,color:0x0b0b0c,metalness:.2,roughness:.4,clearcoat:.7,clearcoatRoughness:.08,aoMap:s.aoMap,side:s.side});}
      if(n==='Glass'){m=new THREE.MeshPhysicalMaterial({name:n,color:0x05080a,metalness:0,roughness:.02,transparent:true,opacity:hi?.38:1,envMapIntensity:1.3,side:hi?THREE.DoubleSide:THREE.FrontSide,depthWrite:!hi});}
      if(/Interior 3/.test(n))m.color.setRGB(.25,.02,.02);if(/^Rim1/.test(n)){m.color.setRGB(.40,.41,.43);m.metalness=1;m.roughness=.24;m.envMapIntensity=1.5;}if(/^Rim2/.test(n))m.color.setRGB(.5,.5,.5);if(/^Tire/.test(n)){m.color.setRGB(.016,.016,.017);m.roughness=.82;}
      if(n==='Black'){m.envMapIntensity=.55;}if(/^(Interior|Panel|Dashboard|Floormat|Hardware)/.test(n)){m.envMapIntensity=2.6;m.color.multiplyScalar(1.6);m.aoMapIntensity=.6;}if(n==='Brakelight'){m.emissive.setRGB(1,.012,.008);m.emissiveIntensity=1;}if(n==='Headlight'){m.emissive.setRGB(.8,.92,1);m.emissiveIntensity=7;}if(n==='Mirror'){m.color.setRGB(.5,.55,.62);m.metalness=1;m.roughness=.03;}}
    if(/^Paint/.test(n))live(m,'coat');if(n==='Glass'||n==='Mirror')live(m,'direct');
    map.set(o.material,m);}o.material=m;o.castShadow=false;o.receiveShadow=true;if(m.name==='Glass')o.renderOrder=8;});return[...map.values()];}
function rig(src,color,hi,shadow){const g=src.clone(true),mats=matsOf(g,color,hi),body=new THREE.Group(),r={mats,body,wheels:[],pads:[],steer:null,root:new THREE.Group()};r.root.add(body);
  // Das Ausgangsmodell steht mit eingeschlagenen Vorderrädern: Radachsen genau quer stellen, sonst eiern die Räder beim Rollen
  for(const n of g.children)if(/Wheel/.test(n.name)&&n.children.length){const a=new THREE.Vector3(1,0,0).applyQuaternion(n.children[0].quaternion),Q=new THREE.Quaternion().setFromUnitVectors(a,new THREE.Vector3(Math.sign(a.x)||1,0,0));for(const c of n.children){c.position.applyQuaternion(Q);c.quaternion.premultiply(Q);}}
  for(const n of[...g.children]){if(/^Wheel/.test(n.name)){n.rotation.order='YXZ';r.wheels.push(n);r.root.add(n);}else if(/^PadWheel/.test(n.name)){r.pads.push(n);r.root.add(n);}else{if(n.name==='Steer'){r.steer=n;r.sq=n.quaternion.clone();}body.add(n);}}
  if(shadow)g.traverse(()=>0),r.root.traverse(o=>{if(o.isMesh)o.castShadow=true;});r.brake=mats.find(m=>m.name==='Brakelight');return r;}
// Live-Spiegelung: Würfelkarte am Auto, pro Bild wird eine Seite neu gerendert
const LIVE={value:null},liveRT=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}),liveCam=new THREE.CubeCamera(.4,2500,liveRT);let liveF=0,liveT=0;LIVE.value=liveRT.texture;
function live(m,kind){m.onBeforeCompile=s=>{s.uniforms.liveMap=LIVE;let c=THREE.ShaderChunk.lights_fragment_maps;const smp=n=>`min(textureCube(liveMap,inverseTransformDirection(reflect(-geometryViewDir,${n}),viewMatrix)).rgb,vec3(6.))`;
  if(kind==='coat')c=c.replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',`clearcoatRadiance += ${smp('geometryClearcoatNormal')}*1.75;`);else c=c.replace('radiance += iblRadiance;',`radiance += ${smp('geometryNormal')}*envMapIntensity;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform samplerCube liveMap;').replace('#include <lights_fragment_maps>',c);};m.customProgramCacheKey=()=>'live'+kind;return m;}
function liveStep(n){const vs=vis.map(v=>v.root.visible),g=world.grass,sa=renderer.shadowMap.autoUpdate;vis.forEach(v=>v.root.visible=false);smoke.pts.visible=false;gischt.show(false);wetter.show(false);world.water.visible=false;g.hide();trees.cube(true);renderer.shadowMap.autoUpdate=false;
  liveCam.position.set(me.x,me.y+.95,me.z);liveCam.updateMatrixWorld(true);if(liveCam.coordinateSystem===null){liveCam.update(renderer,scene);}else for(let i=0;i<n;i++){const k=liveF++%6;renderer.setRenderTarget(liveRT,k);renderer.render(scene,liveCam.children[k]);}
  renderer.setRenderTarget(null);vis.forEach((v,i)=>v.root.visible=vs[i]);smoke.pts.visible=true;gischt.show(true);wetter.show(true);world.water.visible=true;trees.cube(false);renderer.shadowMap.autoUpdate=sa;}
// Autoteile ohne eigene Textur zu einem Netz verschmelzen: Farbe, Rauheit und Metallanteil wandern in die Eckpunkte. Spart je Gegner Dutzende Zeichenaufrufe
const teilMat=side=>{const m=new THREE.MeshStandardMaterial({name:'Autoteile',vertexColors:true,side});m.onBeforeCompile=s=>{s.vertexShader='attribute vec2 rm;varying vec2 vRM;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRM=rm;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vRM;').replace('#include <roughnessmap_fragment>','float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>','float metalnessFactor=vRM.y;');};m.customProgramCacheKey=()=>'autoteile';return m;},teilM=[teilMat(THREE.FrontSide),teilMat(THREE.DoubleSide)],teilG=new Map();
function verschmelzen(G,key,alle){G.updateMatrixWorld(true);const inv=G.matrixWorld.clone().invert(),L=[[],[]];G.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(alle?!o.castShadow:!m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.map||m.normalMap||m.aoMap||m.roughnessMap||m.transparent||/^Kit|Mirror/.test(m.name)||m.emissive.r+m.emissive.g+m.emissive.b>0&&m.emissiveIntensity>0)return;L[!alle&&m.side===THREE.DoubleSide?1:0].push(o);});
  L.forEach((l,j)=>{if(l.length<2)return;const k=key+j;let g=teilG.get(k);if(!g){let n=0,q=0;for(const o of l){const a=o.geometry;n+=a.attributes.position.count;q+=a.index?a.index.count:a.attributes.position.count;}const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3),R=new Float32Array(n*2),I=new Uint32Array(q),v=new THREE.Vector3(),M=new THREE.Matrix4(),K=new THREE.Matrix3();let b=0,c=0;
      for(const o of l){const a=o.geometry,p=a.attributes.position,w=a.attributes.normal,m=o.material;M.multiplyMatrices(inv,o.matrixWorld);K.getNormalMatrix(M);const fl=M.determinant()<0;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(M).toArray(P,(b+i)*3);v.fromBufferAttribute(w,i).applyMatrix3(K).normalize().toArray(N,(b+i)*3);m.color.toArray(C,(b+i)*3);R[(b+i)*2]=m.roughness??1;R[(b+i)*2+1]=m.metalness??0;}const x=a.index,t=x?x.count:p.count;for(let i=0;i<t;i+=3)for(let e=0;e<3;e++){const z=i+(fl?2-e:e);I[c++]=b+(x?x.getX(z):z);}b+=p.count;}
      g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));g.setAttribute('rm',new THREE.BufferAttribute(R,2));g.setIndex(new THREE.BufferAttribute(I,1));teilG.set(k,g);}
    const e=new THREE.Mesh(g,alle?l[0].material:teilM[j]);e.castShadow=l.some(o=>o.castShadow);e.receiveShadow=!alle;l.forEach(o=>o.removeFromParent());G.add(e);});}
function buildCars(hi,lo,skin){const kit=makeKit(skin);live(kit.mats.gloss,'coat');live(kit.mats.carbon,'coat');const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d'),im=g.createImageData(64,128);
  // Weicher Verlauf direkt gerechnet: der Canvas-Weichzeichner fehlt in Safari, dort blieb ein hartes Rechteck
  const ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*x*(x*(x*6-15)+10);};
  for(let y=0;y<128;y++)for(let x=0;x<64;x++){const X=Math.abs((x+.5)/64-.5)*3.2,Y=Math.abs((y+.5)/128-.5)*6.4,k=.9,q=Math.hypot(Math.max(X-.35,0),Math.max(Y-1.55,0));im.data[(y*64+x)*4+3]=255*ss(1.22,.05,q)*k;}g.putImageData(im,0,0);const at=new THREE.CanvasTexture(c);
  const am=new THREE.MeshBasicMaterial({map:at,transparent:true,depthWrite:false,opacity:.88,fog:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),ag=new THREE.PlaneGeometry(3.2,6.4);ag.rotateX(-Math.PI/2);
  const chrome=new THREE.MeshStandardMaterial({color:0x8d8f92,metalness:1,roughness:.22}),inner=new THREE.MeshBasicMaterial({color:0x020202});
  hi.updateMatrixWorld(true);const ray=(x,y)=>{const h=new THREE.Raycaster(new THREE.Vector3(x,y,-6),new THREE.Vector3(0,0,1)).intersectObject(hi,true)[0];return h?h.point.z:-2.3;};
  const zp=ray(0,.56),ze=ray(.55,.3);
  const extras=i=>{const g=new THREE.Group(),k=document.createElement('canvas');k.width=512;k.height=112;const q=k.getContext('2d');q.fillStyle='#e9e8e3';q.fillRect(0,0,512,112);q.strokeStyle='#111';q.lineWidth=6;q.strokeRect(5,5,502,102);q.fillStyle='#111';q.font='700 84px "Saira Condensed","Arial Narrow",sans-serif';q.textAlign='center';q.textBaseline='middle';q.fillText('MR  '+[606,114,227,331,448,555][i],256,60);const t=new THREE.CanvasTexture(k);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
    const p=new THREE.Mesh(new THREE.BoxGeometry(.52,.114,.02),new THREE.MeshStandardMaterial({map:t,roughness:.45}));p.position.set(0,.56,zp-.012);g.add(p);
    for(const s of[-.55,.55]){const e=new THREE.Mesh(new THREE.CylinderGeometry(.062,.056,.2,24,1,true),chrome);e.material.side=THREE.DoubleSide;e.rotation.x=Math.PI/2;e.position.set(s,.3,ze+.03);const f=new THREE.Mesh(new THREE.CircleGeometry(.056,24),inner);f.rotation.y=Math.PI;f.position.set(s,.3,ze-.0);g.add(e,f);}return g;};
  for(let i=0;i<6;i++){const col=new THREE.Color(...(i?RIVAL[i-1]:PAINT[opt.col][1])),root=new THREE.Group(),H=rig(hi,col,true),L=rig(lo,col,false,true);root.add(H.root,L.root);const ao=new THREE.Mesh(ag,am);ao.position.y=.075;ao.position.z=-.2;ao.renderOrder=1;root.add(ao);scene.add(root);
    if(!i){paint=H.mats.find(m=>/^Paint 1/.test(m.name));L.root.traverse(o=>{if(o.isMesh){o.material=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false});o.receiveShadow=false;}});}
    {const x=extras(i);x.add(kit.build());H.led=x.children.at(-1).userData.led;H.body.add(x);if(i)L.body.add(x.clone());}root.updateMatrixWorld(true);verschmelzen(L.body,'k'+(i?1:0),!i);for(const w of[...L.wheels,...L.pads])verschmelzen(w,w.name+(i?1:0),!i);vis.push({root,H,L,ao});mainCars.push(root);}}
function setPaint(){paint.color.setRGB(...PAINT[opt.col][1]);}
const qa=new THREE.Quaternion(),UPZ=new THREE.Vector3(0,1,0);
function pose(c,v,dt){const g=T.at(T.PITCH,c.s)*Math.cos(c.yaw-T.yawAt(c.s));
  // Aufbaufederung: Nicken und Wanken als gedämpfte Feder
  const tp=clamp(-c.ax*.0028,-.03,.034),tr=clamp(c.ay*.0030,-.045,.045);c.pv+=((tp-c.pitch)*190-c.pv*17)*dt;c.pitch+=c.pv*dt;c.rv+=((tr-c.roll)*170-c.rv*15)*dt;c.roll+=c.rv*dt;
  const sp=Math.min(1,Math.abs(c.vx)/30),j=(c.kerb&&!c.ai?.012:c.off?.02:.0022)*sp;const crown=.05*(1-Math.min(1,Math.abs(c.lat)/6.5));
  v.root.position.set(c.x,c.y+crown,c.z);v.root.rotation.set(0,c.yaw,0,'YXZ');v.root.rotation.x=-Math.atan(g);v.root.updateMatrixWorld();
  const hiOn=!c.ai||v.root.position.distanceTo(cam.position)<(DETAIL.value>70?15:8);v.H.root.visible=hiOn;v.L.root.visible=!hiOn||!c.ai;
  for(const r of[v.H,v.L]){if(!r.root.visible)continue;r.body.rotation.set(c.pitch+(Math.random()-.5)*j*.4,0,c.roll+(Math.random()-.5)*j*.4);r.body.position.y=(Math.random()-.5)*j-.008;
    for(const w of r.wheels){w.rotation.y=/Front/.test(w.name)?c.steer:0;w.rotation.x=c.spin%6.28318;}for(const p of r.pads)p.rotation.y=/Front/.test(p.name)?c.steer:0;
    if(r.steer){qa.setFromAxisAngle(UPZ,-c.steer*4);r.steer.quaternion.copy(r.sq).multiply(qa);}if(r.brake)r.brake.emissiveIntensity=c.brk>.1?14:1.1;if(r.led)r.led.emissiveIntensity=c.brk>.1?7:1.0;}}
// ---------- Stimmung und Scheinwerfer
let wetter,birdT;const WT={value:0};
function waterSetup(tx){const a=live(world.water.material,'direct'),o=a.onBeforeCompile;a.envMapIntensity=1.15;a.onBeforeCompile=s=>{o(s);s.uniforms.tN={value:tx.noise};s.uniforms.wt=WT;s.vertexShader='varying vec3 vWp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;uniform sampler2D tN;uniform float wt;').replace('#include <normal_fragment_maps>',`{vec2 p=vWp.xz;vec4 a=texture2D(tN,p*.021+vec2(wt*.0045,wt*.003)),b=texture2D(tN,p*.057-vec2(wt*.006,-wt*.0075)),c=texture2D(tN,p*.21+vec2(wt*.02,wt*.013));float k=smoothstep(420.,30.,length(vViewPosition));vec2 g=(vec2(a.r-a.g,a.g-a.b)*.035+vec2(b.g-b.r,b.b-b.g)*.04+vec2(c.r-c.b,c.g-c.r)*.035*k);normal=normalize((viewMatrix*vec4(-g.x,1.,-g.y,0.)).xyz);}`);};a.customProgramCacheKey=()=>'wasser';}
function mood(first){if(!world&&!first)return;if(!first){scene.environment=applySky(opt.tod,opt.wx);scene.environmentIntensity=ENV.envI;}
  sun.color.copy(SUNCOL);sun.intensity=ENV.I;sun.shadow.intensity=1;world.bakeCol();if(!first)trees.relight();lastF=null;setGrip(ENV.grip);wetter.set(ENV);snd.rain(ENV.wx==='regen'?1:0);
  // Kontaktschatten: bei Sonne nur knapp unter dem Wagen, bei bedecktem Himmel weich und breit
  {const s=Math.min(1,ENV.I/(ENV.night===1?.62:3));vis.forEach(v=>{v.ao.scale.set(1-.27*s,1,1-.20*s);v.ao.position.z=-.2+.04*s;v.ao.material.opacity=.74-.42*s;});ENV.aoK=.92-.42*s;}
  HEAD.uHL.value=ENV.lamp*(ENV.night===1?(ENV.snow?2.2:9):ENV.snow?.7:3.2);if(smoke)smoke.m.uniforms.lum.value=Math.min(1,.05+ENV.lum*.95);
  bestKey='best'+(ENV.grip<.9?'_'+ENV.wx:'');bestAll=store.get(bestKey,0);liveT=0;pipe.first=true;if(liveCam.coordinateSystem!==null)liveStep(6);}
const hv=new THREE.Vector3();
function headlights(){if(!HEAD.uHL.value)return;const L=[...P].sort((a,b)=>Math.hypot(a.x-cam.position.x,a.z-cam.position.z)-Math.hypot(b.x-cam.position.x,b.z-cam.position.z)).filter(c=>c!==me).slice(0,3);
  [me,...L].forEach((c,i)=>{const o=mainCars[c.i];hv.set(0,.66,2.12).applyMatrix4(o.matrixWorld);HEAD.uHP.value[i].set(hv.x,hv.y,hv.z,c.brk>.1?3.2:1);hv.set(0,-.004-c.pitch,1).transformDirection(o.matrixWorld);HEAD.uHD.value[i].copy(hv);});
  for(let i=1;i<6;i++)HEAD.uCar.value[i-1].set(P[i].x,P[i].y+.6,P[i].z,0);}
// ---------- Partikel und Reifenspuren
function particles(){const n=420,g=new THREE.BufferGeometry(),f=(k)=>new THREE.BufferAttribute(new Float32Array(n*k),k).setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',f(3));g.setAttribute('d',f(3));g.setAttribute('col',f(3));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:800},lum:{value:1}},vertexShader:'attribute vec3 d,col;varying vec3 c;varying vec2 k;uniform float h;void main(){c=col;k=d.yz;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;{vec4 n=projectionMatrix*vec4(p.xy,min(p.z+d.x*1.1,-.2),1.);gl_Position.z=n.z/n.w*gl_Position.w;}gl_PointSize=min(d.x*h/max(-p.z,.5),h*.7);}',
    fragmentShader:'uniform float lum;varying vec3 c;varying vec2 k;float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}void main(){vec2 u=gl_PointCoord-.5;float r=length(u)*2.;if(r>1.||k.x<=0.)discard;float n=ns(gl_PointCoord*3.+k.y*37.)*.6+ns(gl_PointCoord*7.+k.y*11.)*.4;float a=k.y<0.?smoothstep(1.,.2,r):smoothstep(1.,.15,r+(n-.5)*.9);gl_FragColor=vec4(c*(.75+.5*n)*lum,a*k.x);}'});
  const e=new THREE.Points(g,m);e.frustumCulled=false;e.renderOrder=9;scene.add(e);smoke={pts:e,g,m,n,k:0,L:Array.from({length:n},()=>({t:9,T:1}))};}
function puff(x,y,z,vx,vy,vz,sz,life,al,col,spark){const p=smoke.L[smoke.k=(smoke.k+1)%smoke.n];Object.assign(p,{x,y,z,vx,vy,vz,sz,T:life,t:0,al,col,spark,q:Math.random()});}
const SPRAY=[.60,.62,.65];function spray(dt){if(ENV.wet<.9&&ENV.snow<.5)return;for(const c of P){const v=c.vx;if(v<14||(c.ai&&Math.hypot(c.x-me.x,c.z-me.z)>55))continue;const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw);for(const a of[-.95,.95])if(Math.random()<dt*Math.min(30,v*.55))puff(c.x+cs*a-sn*1.7,c.y+.25,c.z-sn*a-cs*1.7,sn*v*.55+(Math.random()-.5)*1.6,.9+Math.random()*1.2,cs*v*.55+(Math.random()-.5)*1.6,.62,.75,Math.min(.20,v*.0034),SPRAY);}}
const WHITE=[.62,.58,.54],DUST=[.42,.31,.2],MUD=[.13,.085,.05],SPARK=[.30,.22,.14];
function stepParts(dt){gischt.tick(dt,cam,smoke.m.uniforms.lum.value);const A=smoke.g.attributes;smoke.L.forEach((p,i)=>{p.t+=dt;const k=p.t/p.T;if(k<1){if(p.spark){p.vy-=9*dt;}else{p.vx*=1-dt*1.6;p.vz*=1-dt*1.6;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;A.position.setXYZ(i,p.x,p.y,p.z);A.d.setXYZ(i,p.spark?p.sz:p.sz*(1+k*3.2),p.al*(p.spark?1-k:(1-k)*(1-k)*Math.min(1,k*14)),p.spark?-1:p.q);A.col.setXYZ(i,...p.col);}else if(A.d.array[i*3+1]){A.d.setXYZ(i,0,0,0);}});for(const k in A)A[k].needsUpdate=true;}
function skids(){const n=1400,g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*12),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('al',new THREE.BufferAttribute(new Float32Array(n*4),1).setUsage(THREE.DynamicDrawUsage));const ix=[];for(let i=0;i<n;i++)ix.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3);g.setIndex(ix);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,vertexShader:'attribute float al;varying float a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(vec3(.012),a);}'}));m.frustumCulled=false;scene.add(m);skid={g,n,k:0,last:[null,null,null,null]};}
function mark(w,x,y,z,yaw,a){const dx=Math.cos(yaw)*.13,dz=-Math.sin(yaw)*.13,l=skid.last[w];if(!a){skid.last[w]=null;return;}if(!l){skid.last[w]=[x,y,z,dx,dz,0];return;}if(Math.hypot(x-l[0],z-l[2])<.3)return;const P_=skid.g.attributes.position,A=skid.g.attributes.al,i=skid.k*4;P_.setXYZ(i,l[0]-l[3],l[1],l[2]-l[4]);P_.setXYZ(i+1,l[0]+l[3],l[1],l[2]+l[4]);P_.setXYZ(i+2,x-dx,y,z-dz);P_.setXYZ(i+3,x+dx,y,z+dz);A.setX(i,l[5]);A.setX(i+1,l[5]);A.setX(i+2,a);A.setX(i+3,a);P_.needsUpdate=A.needsUpdate=true;skid.k=(skid.k+1)%skid.n;skid.last[w]=[x,y,z,dx,dz,a];}
// Spuren aller Autos. Schnee: fährt ein Auto später in seiner alten Spur, entsteht keine neue.
// Regen: verdrängtes Wasser. Neben der Straße: Furchen, deren Erde danach auf dem Asphalt landet und sich abfährt.
let trL=[],mud=[];const WH=[[.90,1.49],[-.90,1.49],[.92,-1.31],[-.92,-1.31]];
function carTracks(dt){tickTracks(dt);const snow=ENV.snow>.5,rain=ENV.wet>.9;P.forEach((c,i)=>{const v=Math.abs(c.vx);if(v<.15)return;const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),me_=c===me;let same=false;
  if(snow){const M=trL[i]??=new Map(),B=c.s>>2,o=M.get(B);same=o&&o[1]!==c.lap&&Math.abs(o[0]-c.lat)<(me_?.10:.28)&&c.slip<.03;if(!same&&(!o||o[1]!==c.lap))M.set(B,[c.lat,c.lap]);}
  const rel=c.yaw-T.yawAt(c.s),R=mud[i]??=[0,0,0,0];
  for(let w=me_?0:2;w<4;w++){const[a,b]=WH[w],x=c.x+cs*a+sn*b,z=c.z-sn*a+cs*b,l=Math.abs(c.lat+a*Math.cos(rel)+b*Math.sin(rel)),y=c.y+.03+.05*(1-Math.min(1,l/6.5)),id=i*4+w,st=me_?1.5:2.2,f=w<2?.8:1;
    if(snow){track(id,x,y,z,c.yaw,same?0:f,st);continue;}
    if(rain)track(id,x,y,z,c.yaw,l<6.5?Math.min(1,.45+v/28)*f:0,st,1);
    const e=clamp((l-6.0)/.6,0,1);R[w]=clamp(R[w]+(e>.05?e*v*dt*.10:-v*dt/(rain?55:85)),0,1);
    if(l>6.5)track(id,x,y,z,c.yaw,f,me_?.9:1.8,2);else track(id,x,y,z,c.yaw,R[w]>.06?Math.min(1,R[w]*1.05):0,me_?1.2:2.2,3);}});}
function effects(c,dt){const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw),v=Math.abs(c.vx),wvx=sn*c.vx+cs*c.vy,wvz=cs*c.vx-sn*c.vy;const burn=!c.off&&c.gear===1&&c.thr>.8&&v<11&&v>.4?.09:0,sl=Math.max(c.slip,burn);
  [[.98,1.49],[-.98,1.49],[.98,-1.31],[-.98,-1.31]].forEach(([a,b],w)=>{const x=c.x+cs*a+sn*b,z=c.z-sn*a+cs*b,k=w>1?sl:c.slip*.7,lt=Math.abs(c.lat+a);mark(w,x,c.y+.012+.05*(1-Math.min(1,Math.abs(c.lat)/6.5)),z,c.yaw,!c.off&&lt<6.4&&k>.015&&v>.5&&ENV.snow<.5?Math.min(.62,.15+k*3):0);
    if(c.off&&v>5&&ENV.snow<.5&&Math.random()<dt*Math.min(46,v*1.6))puff(x-sn*.3,c.y+.12,z-cs*.3,wvx*.45+(Math.random()-.5)*3.2,1.6+Math.random()*2.8,wvz*.45+(Math.random()-.5)*3.2,.05+Math.random()*.07,.55+Math.random()*.4,1,MUD,true);
    if(c.off&&v>5&&ENV.wet<.9&&Math.random()<dt*38)puff(x,c.y+.15,z,wvx*.35+(Math.random()-.5)*2,.7+Math.random(),wvz*.35+(Math.random()-.5)*2,.6,1.3,.34,DUST);
    else if(k>.05&&w>1&&Math.random()<dt*50)puff(x,c.y+.2,z,wvx*.25+(Math.random()-.5),.5+Math.random()*.6,wvz*.25+(Math.random()-.5),.55,1.5,Math.min(.4,k*2.4),WHITE);});
  if(c.scrape>.25&&v>6)for(let i=0;i<3;i++)if(Math.random()<dt*60){const q=T.pos(c.s+(Math.random()-.4)*3,(T.RAIL-.1)*c.side);sparks(q.x,c.y+.5+Math.random()*.2,q.z,wvx,wvz,1);}}
function sparks(x,y,z,vx,vz,n){for(let i=0;i<n;i++)puff(x,y,z,vx*.6+(Math.random()-.5)*5,1+Math.random()*3,vz*.6+(Math.random()-.5)*5,.05,.3+Math.random()*.4,1,SPARK,true);}
// ---------- Qualität
// Stufenleiter: [Megapixel, MSAA, Schatten, Gras, Sichtweite, nahe Bäume, Effekte, Spiegelung alle n Bilder]
const STEP=[[2.3,4,4096,1,95,84,1,2],[1.7,4,3072,.85,88,78,1,2],[1.3,2,2048,.65,76,72,1,3],[1.0,2,2048,.5,64,64,1,4],[.78,2,1536,.35,52,54,0,6],[.58,0,1024,.25,42,44,0,0],[.4,0,1024,.15,36,36,0,0]];
const START={hoch:0,auto:matchMedia('(pointer:coarse)').matches?3:1,mittel:2,niedrig:4};let W0=0,H0=0,sI=1,liveN=2,GQ=1;
// Was das Gerät schafft, gilt für alle Einstellungen gemeinsam. Damit ist „Hoch“ nie schlechter als „Mittel“ und „Mittel“ nie schlechter als „Niedrig“
const start0=()=>START[opt.qual]??1;let kann=clamp(store.get('kann',0)|0,0,6);
function quality(){sI=Math.max(start0(),kann);fr.length=0;good=bad=0;vor=null;wait=1;applyStep();qinfo();}
function qinfo(){const e=$('qinfo');if(e)e.textContent=sI>start0()?'Auf diesem Gerät etwas reduziert, damit das Bild flüssig bleibt.':'';}
function shadowSize(l,x,y){if(l.shadow.mapSize.x===x)return;l.shadow.mapSize.set(x,y);l.shadow.map?.dispose();l.shadow.map=null;lastF=null;}
function applyStep(){const q=STEP[sI];if(!sun)return;shadowSize(sun,q[2],q[2]);shadowSize(sunF,Math.min(3072,q[2]),Math.min(3072,q[2])/2);sunF.shadow.normalBias=.55*Math.pow(3072/Math.min(3072,q[2]),1.4);sunF.shadow.bias=-.0006*3072/Math.min(3072,q[2]);GQ=q[3];gischt.setDichte([1,1,.8,.65,.5,.35,.25][sI]);DETAIL.value=q[4];trees.setNear(q[5],q[1]);pipe.fx=!!q[6];pipe.ssN=[34,28,24,18,14,0,0][sI];liveN=q[7];resize();}
function resize(){W0=innerWidth;H0=innerHeight;const q=STEP[sI],pr=Math.min(devicePixelRatio||1,1.5,Math.sqrt(q[0]*1e6/Math.max(1,W0*H0)));renderer.setPixelRatio(1);renderer.setSize(Math.max(2,W0*pr|0),Math.max(2,H0*pr|0),false);pipe.size(renderer.domElement.width,renderer.domElement.height,q[1]);cam.aspect=W0/H0;if(smoke)smoke.m.uniforms.h.value=renderer.domElement.height;pipe.first=true;}
addEventListener('resize',resize);
// Hält mindestens 30 Bilder/s: misst die typische Bildzeit und wechselt bei Bedarf die Stufe, in jeder Einstellung
const fr=[];let wait=0,good=0,bad=0,vor=null,takt30=false;const fehl=[0,0,0,0,0,0,0]; // fehl: wie oft eine Stufe schon zu schwer war
const stufe=(n,merken)=>{sI=n;good=bad=0;wait=.6;if(merken){kann=n;store.set('kann',kann);}applyStep();qinfo();};
function adapt(dt){if(document.hidden||paused||dt>1){fr.length=0;return;}if(wait>0){wait-=dt;return;}fr.push(dt);let s=0;for(const x of fr)s+=x;if(s<.9||fr.length<8)return;const a=[...fr].sort((x,y)=>x-y),med=a[a.length>>1],p80=a[a.length*.8|0];fr.length=0;
  const slow=Math.max(med,p80*.85);
  // Stromsparmodus: Der Bildschirm liefert nur 30 Bilder/s. Dann hilft Reduzieren nichts, also zurück zur vorigen Stufe
  if(vor&&!takt30&&Math.abs(med-1/30)<.0025&&med>vor.med*.95&&p80<med*1.15){takt30=true;const n=vor.von;vor=null;fehl[n]=0;stufe(n,true);return;}
  if(slow>(takt30?1/27:1/39)){good=0;if(++bad>=2||slow>1/20){if(sI<6){vor=vor||{von:sI,med};fehl[sI]++;stufe(Math.min(6,sI+(slow>1/18?2:1)),true);}else bad=0;}return;} // ein einzelner Hänger zählt nicht
  bad=0;vor=null;if(state==='race'&&sI>start0()&&slow<(takt30?1/29:1/56)){if(++good>10*2**Math.min(4,fehl[sI-1]))stufe(sI-1,true);}else good=0;}
// ---------- Eingaben
const key={},tch={};addEventListener('keydown',e=>{if(/^(Arrow|Space)/.test(e.code)&&state!=='menu')e.preventDefault();if(e.repeat)return;key[e.code]=1;
  if(e.code==='KeyC')nextCam();if(e.code==='KeyR'&&state==='race')reset();if((e.code==='KeyP'||e.code==='Escape')&&(state==='race'||state==='grid'))setPause(!paused);if(e.code==='KeyM')say(snd.mute()?'Ton an':'Ton aus',1);});
addEventListener('keyup',e=>{key[e.code]=0;});$('pz').onclick=()=>{if(state==='race'||state==='grid')setPause(true);};addEventListener('blur',()=>{for(const k in key)key[k]=0;if(state==='race')setPause(true);});
document.querySelectorAll('#touch button').forEach(b=>{const s=v=>e=>{e.preventDefault();tch[b.dataset.k]=v;b.classList.toggle('on',!!v);};b.onpointerdown=s(1);b.onpointerup=b.onpointercancel=b.onpointerleave=s(0);b.oncontextmenu=e=>e.preventDefault();});
let padC=0,sk=0;function input(dt){const k=(a,b)=>key[a]||key[b]?1:0;let st=k('ArrowLeft','KeyA')-k('ArrowRight','KeyD')+0,th=k('ArrowUp','KeyW')||tch.g||0,br=k('ArrowDown','KeyS')||tch.b||0,hb=key.Space||0;
  sk+=clamp(st-sk,-dt*(st?12:14),dt*(st?12:14));st=sk;if(!tiltOn&&!st)st=pad;if(tiltOn){const t=tilt.steer(dt);if(!st)st=t;$('needle').style.transform=`translateX(${-t*50}px)`;if(!tilt.alive()&&state==='race')say('Kein Neigungssignal',.4);}const g=[...(navigator.getGamepads?.()||[])].find(Boolean);if(g){const a=g.axes[0]||0;if(Math.abs(a)>.09)st=-Math.sign(a)*((Math.abs(a)-.09)/.91)**1.4;th=Math.max(th,g.buttons[7]?.value||0);br=Math.max(br,g.buttons[6]?.value||0);hb=hb||g.buttons[0]?.pressed;const y=g.buttons[3]?.pressed;if(y&&!padC)nextCam();padC=y;}
  return{steer:clamp(st,-1,1),thr:th,brk:br,hb:!!hb};}
// ---------- Kamera
const CAMS=['hinten','nah','haube','cockpit'];let cm=0,cy=0,cp=new THREE.Vector3(),ct=new THREE.Vector3(),fov=60,shake=0;
function nextCam(){cm=(cm+1)%CAMS.length;pipe.first=true;say(['Verfolger','Verfolger nah','Motorhaube','Cockpit'][cm],1);}
const v3=new THREE.Vector3(),lk=new THREE.Vector3();
function camera(dt,time){const c=me,v=vis[0].root,sp=Math.abs(c.vx);v.updateMatrixWorld();cam.up.set(0,1,0);
  const V=window.__view;if(state==='menu'){const a=c.yaw+(V?V[0]:.62+Math.sin(time*.07)*.38),r=V?V[1]:innerWidth<700?7.6:5.9;cp.set(c.x+Math.sin(a)*r,c.y+(V?V[2]:1.02),c.z+Math.cos(a)*r);cam.position.copy(cp);lk.set(c.x,c.y+.35,c.z);cam.lookAt(lk);fov=innerWidth<innerHeight?66:42;}
  else if(cm<2){const rear=key.KeyB;const d=[5.9,4.5][cm]+sp*.008,h=[1.72,1.32][cm];cy+=T.wrapA(c.yaw+(c.vx>6?Math.atan2(c.vy,c.vx)*.55:0)-cy)*(1-Math.exp(-dt*7.5));const a=rear?cy+Math.PI:cy;const p=T.at(T.PITCH,c.s);cp.set(c.x-Math.sin(a)*d,c.y+h-p*d*.75,c.z-Math.cos(a)*d);cam.position.copy(cp);lk.set(c.x+Math.sin(a)*5,c.y+.92+p*5,c.z+Math.cos(a)*5);cam.lookAt(lk);fov=lerp(fov,56+Math.min(16,sp*.2),Math.min(1,dt*4));cam.rotateZ(-c.roll*.35);}
  else{const L=cm===2?[0,1.02,1.5]:[0,.96,.42];v3.set(...L).applyMatrix4(vis[0].H.body.matrixWorld);cam.position.copy(v3);lk.set(L[0]*(cm===2?1:.85)-c.steer*-2.2,L[1]-(cm===2?.35:.42),12).applyMatrix4(v.matrixWorld);v3.set(0,1,0).transformDirection(vis[0].H.body.matrixWorld);cam.up.copy(v3);cam.lookAt(lk);fov=cm===2?66:68;}
  shake=Math.max(0,shake-dt*2.6);const s=shake*.05+Math.max(0,sp-45)*.00006+(c.off?sp*.0003:0);if(state!=='menu'){cam.rotateX((Math.random()-.5)*s);cam.rotateY((Math.random()-.5)*s);}
  cam.fov=fov*(state!=='menu'&&innerWidth<innerHeight?1.25:1);if(state==='menu'){const n=innerWidth<innerHeight;if(V)cam.clearViewOffset();else cam.setViewOffset(W0,H0,n?0:-W0*.1,H0*(n?.27:.2),W0,H0);}else cam.clearViewOffset();cam.near=cm===3&&state!=='menu'?.06:.15;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  vis[0].ao.visible=true;}
function light(){{const a=T.at(T.PITCH,me.s+10),y=T.yawAt(me.s+10),g=Math.sin(a);pipe.up3.set(-Math.sin(y)*g,Math.cos(a),-Math.cos(y)*g);}const f=v3.set(0,0,-1).applyQuaternion(cam.quaternion);f.y=0;f.normalize();const k=state==='menu'?0:23,x=cam.position.x+f.x*k,z=cam.position.z+f.z*k;const t=(window.innerWidth,sun.shadow.camera.right*2/sun.shadow.mapSize.x)*8;sun.target.position.set(Math.round(x/t)*t,Math.round(me.y/2)*2,Math.round(z/t)*t);sun.position.copy(sun.target.position).addScaledVector(SUN,200);
  const u=state==='menu'?0:190,X=cam.position.x+f.x*u,Z=cam.position.z+f.z*u;if(!lastF||Math.hypot(lastF[0]-X,lastF[1]-Z)>22){lastF=[X,Z];const q=2;sunF.target.position.set(Math.round(X/q)*q,16,Math.round(Z/q)*q);sunF.position.copy(sunF.target.position).addScaledVector(SUN,700);sunF.target.updateMatrixWorld();sunF.shadow.needsUpdate=true;}}
// ---------- Rennablauf
let state='menu',paused=false,clock=0,cd=0,rt=0,msgT=0,bestKey='best',bestAll=store.get('best',0);
const fmt=t=>{const m=Math.floor(t/60);return m+':'+(t-m*60).toFixed(3).padStart(6,'0').replace('.',',');};
function say(t,d=1.6){$('msg').textContent=t;msgT=d;}
function grid(){clearTracks();trL=[];mud=[];P.forEach((c,i)=>{const g=i===0?5:i-1;c.lap=-1;c.laps=[];c.best=0;c.done=0;place(c,T.LEN-11.6-g*9,g%2?-2.6:2.6);c.prog=c.s-T.LEN;c.t0=0;});cy=me.yaw;scene.userData.lamps.forEach(l=>l.emissiveIntensity=0);}
function go(){snd.start();if(tilt.supported()&&opt.ctl==='neigen'){if(tilt.alive()){tiltOn=true;tilt.center();startRace();}else openTilt();}else{tiltOn=false;startRace();}}
// Geführte Einrichtung: jeder Tipp erledigt den nächsten Schritt, die Anzeige zeigt echte Sensordaten
const TXT={start:['Tippe auf den Knopf und erlaube den Zugriff auf die Bewegungssensoren.','Neigen aktivieren'],again:['Freigabe erteilt. Ein Tipp noch, dann fragt der Browser nach.','Weiter'],ok:['Neigen funktioniert. Halte das Handy so, wie du fahren willst, und starte.','Losfahren'],
  app:['Die Claude-App sperrt die Bewegungssensoren. Öffne diese Seite in Chrome oder Safari auf dem Handy, oder lenke hier mit dem Daumen.','Nochmal prüfen'],denied:['Der Zugriff wurde abgelehnt. Erlaube ihn im Berechtigungsmenü der Seite und tippe dann erneut.','Nochmal prüfen'],
  silent:['Es kommen keine Sensordaten an. Prüfe in den Browser-Einstellungen, ob diese Seite Bewegungssensoren nutzen darf (auf dem iPhone: Seite schließen, neu öffnen und „Erlauben“ wählen).','Nochmal versuchen']};
let tst='start';function tiltUI(s){tst=s;$('tt').textContent=TXT[s][0];$('tgo').textContent=TXT[s][1];}
function openTilt(s='start'){$('tilt').hidden=false;tiltUI(s);}
$('tgo').onclick=async()=>{if(tst==='ok'&&tilt.alive()){tiltOn=true;tilt.center();$('tilt').hidden=true;startRace();return;}$('tgo').disabled=true;const p=tilt.step();$('tgo').textContent='Bitte warten …';let r='silent';try{r=await p;}catch{}$('tgo').disabled=false;tiltUI(r);if(r==='ok')tilt.center();};
$('tth').onclick=()=>{opt.ctl='tasten';store.set('opt',opt);markCtl();$('tilt').hidden=true;tiltOn=false;startRace();};$('tx').onclick=()=>{$('tilt').hidden=true;};
function markCtl(){[...$('ctl').children].forEach(x=>x.setAttribute('aria-pressed',x.v===opt.ctl));hint('');}
setInterval(()=>{if($('tilt').hidden)return;const i=tilt.info,v=tilt.alive();$('tn').style.transform=`translateX(${v?-clamp(tilt.degrees()/18,-1,1)*110:0}px)`;$('tg').style.opacity=v?1:.35;$('ts').textContent=`Freigabe: ${i.frei} · Browser: ${i.browser} · Messwerte: ${i.n}${v?` (${i.quelle}, ${Math.round(tilt.degrees())}°)`:''}`;},60);
try{if(sessionStorage.getItem('mr_tilt')){sessionStorage.removeItem('mr_tilt');if(tilt.supported())openTilt('again');}}catch{}
// Daumenlenkung: links aufsetzen und seitlich ziehen
let pad=0;{const e=$('pad'),k=$('knob');let id=null,x0=0;e.onpointerdown=v=>{v.preventDefault();id=v.pointerId;x0=v.clientX;try{e.setPointerCapture(id);}catch{}};e.onpointermove=v=>{if(v.pointerId!==id)return;const d=clamp((v.clientX-x0)/56,-1,1);pad=-Math.sign(d)*Math.abs(d)**1.1;k.style.transform=`translateX(${d*52}px)`;};e.onpointerup=e.onpointercancel=v=>{if(v.pointerId!==id)return;id=null;pad=0;k.style.transform='';};e.oncontextmenu=v=>v.preventDefault();}
let wl=null;const awake=async()=>{try{wl=await navigator.wakeLock?.request('screen');}catch{}};document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state!=='menu')awake();});
function startRace(){awake();document.body.classList.toggle('tilt',tiltOn);$('ctr').hidden=!tiltOn;snd.start();snd.pause(false);grid();state='grid';cd=0;rt=0;paused=false;cm=Math.min(cm,3);pipe.first=true;$('menu').hidden=$('res').hidden=$('pause').hidden=true;$('hud').hidden=false;const t=matchMedia('(pointer:coarse)').matches;$('touch').hidden=!t;document.body.classList.toggle('t',t);document.body.classList.add('run');$('last').textContent=bestAll?'Bestzeit '+fmt(bestAll):'';say('',0);document.activeElement?.blur();}
function toMenu(){document.body.classList.remove('run');state='menu';paused=false;grid();$('menu').hidden=false;$('hud').hidden=$('res').hidden=$('pause').hidden=$('touch').hidden=true;pipe.first=true;$('go').focus();}
function setPause(p){paused=p;$('pause').hidden=!p;snd.pause(p);if(p)$('resume').focus();}
function reset(){const l=me.lap;place(me,me.s,clamp(me.lat,-3,3));me.lap=l;cy=me.yaw;pipe.first=true;}
$('go').onclick=$('again').onclick=go;$('ctr').onclick=()=>{tilt.center();setPause(false);};$('resume').onclick=()=>setPause(false);$('cam2').onclick=nextCam;$('quit').onclick=$('back').onclick=toMenu;
const rank=()=>[...P].sort((a,b)=>(a.done&&b.done)?a.done-b.done:a.done?-1:b.done?1:b.prog-a.prog);
function finish(){document.body.classList.remove('run');state='end';const pos=rank().indexOf(me)+1;$('rh').textContent=pos===1?'Sieg!':`Platz ${pos}`;$('rb').textContent=me.best?`Deine schnellste Runde: ${fmt(me.best)}`:'';table();$('touch').hidden=true;setTimeout(()=>{if(state==='end'){$('res').hidden=false;$('again').focus();}},1800);}
function table(){$('rl').replaceChildren(...rank().map((c,i)=>{const li=document.createElement('li');if(c===me)li.className='me';[i+1+'.',NAMES[c.i],c.done?(i?'+'+(c.done-rank()[0].done).toFixed(1).replace('.',',')+' s':fmt(c.done)):'unterwegs'].forEach(t=>{const s=document.createElement('span');s.textContent=t;li.append(s);});return li;}));}
function lapCheck(c){while(c.laps.length<c.lap){const t=rt-c.t0;c.t0=rt;c.laps.push(t);if(!c.best||t<c.best)c.best=t;if(c===me){const rec=!bestAll||t<bestAll;if(rec){bestAll=t;store.set(bestKey,t);}$('last').textContent=`Letzte ${fmt(t)} · Bestzeit ${fmt(bestAll)}`;if(c.lap<opt.laps)say(rec?'Neue Bestzeit '+fmt(t):c.lap===opt.laps-1?'Letzte Runde':fmt(t),2.4);}
    if(c.lap>=opt.laps&&!c.done){c.done=rt;if(c===me){say(rank().indexOf(me)===0?'Sieg!':'Ziel',3);finish();}else if(state==='end')table();}}}
function sim(dt){
  if(state==='menu')return;const hold=state==='grid';
  if(hold){const o=cd;cd+=dt;for(let i=0;i<5;i++)if(o<1+i*.8&&cd>=1+i*.8){scene.userData.lamps[i].emissiveIntensity=16;snd.beep(420);}if(cd>5.3+GO){state='race';if(tiltOn)tilt.center();scene.userData.lamps.forEach(l=>l.emissiveIntensity=0);snd.beep(840,.5);say('Los!',1.1);}}else rt+=dt;
  const inp=state==='end'?{steer:0,thr:0,brk:.4,hb:false}:input(dt),n=Math.max(1,Math.ceil(dt*120)),h=dt/n;
  for(let i=0;i<n;i++){if(state==='end')aiStepMe(h);else drive(me,inp,h,hold);for(let j=1;j<6;j++)aiStep(P[j],P,h,opt.lvl,hold);if(!hold){const a=rails(me);if(a>1.2){snd.hit(a);shake=Math.min(1,a*.09);const q=T.pos(me.s+1,T.RAIL*me.side);sparks(q.x,me.y+.6,q.z,Math.sin(me.yaw)*me.vx,Math.cos(me.yaw)*me.vx,Math.min(20,a*3|0));}const b=bump(me,P);if(b>.8){snd.hit(b);shake=Math.min(1,b*.1);sparks(me.hx,me.y+.5,me.hz,Math.sin(me.yaw)*me.vx,Math.cos(me.yaw)*me.vx,Math.min(14,b*2|0));}}}
  if(!hold){P.forEach(lapCheck);const w=Math.cos(me.yaw-T.yawAt(me.s));me.wrong=w<-.4&&me.vx>5?me.wrong+dt:0;if(me.wrong>1.2)say('Falsche Richtung',.3);effects(me,dt);spray(dt);{let k=0;P.forEach((c,i)=>{const d=c===me?0:Math.hypot(c.x-cam.position.x,c.z-cam.position.z);if(d<60){const q=gischt.spritzen(c,i,dt,c===me?1:d<25?.8:.45);if(c===me)k=q;}});snd.splash(k);}carTracks(dt);}
}
const GO=.4+Math.random()*.9;
function aiStepMe(h){if(me.tl===null||me.auto!==1){me.tl=me.lat;me.auto=1;}aiStep(me,P,h,0,false);}
// ---------- Anzeige
let mapBase;const mc=$('map');function drawMap(){const w=mc.clientWidth,h=mc.clientHeight,d=Math.min(2,devicePixelRatio||1);if(!w)return;if(mc.width!==(w*d|0)){mc.width=w*d|0;mc.height=h*d|0;}const g=mc.getContext('2d');let a=1e9,b=-1e9,e=1e9,f=-1e9;for(let i=0;i<T.N;i+=8){a=Math.min(a,T.X[i]);b=Math.max(b,T.X[i]);e=Math.min(e,T.Z[i]);f=Math.max(f,T.Z[i]);}const k=Math.min((mc.width-16*d)/(b-a),(mc.height-16*d)/(f-e)),X=x=>mc.width-8*d-(x-a)*k,Z=z=>mc.height-8*d-(z-e)*k;
  g.clearRect(0,0,mc.width,mc.height);g.beginPath();for(let i=0;i<T.N;i+=6)g[i?'lineTo':'moveTo'](X(T.X[i]),Z(T.Z[i]));g.closePath();g.lineJoin='round';g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=7*d;g.stroke();g.strokeStyle='#fff';g.lineWidth=3*d;g.stroke();for(let i=5;i>=0;i--){const c=P[i];g.beginPath();g.arc(X(c.x),Z(c.z),(i?4:5.5)*d,0,7);g.fillStyle=i?'#1b1612':'#ff2f45';g.fill();g.strokeStyle='#fff';g.lineWidth=1.5*d;g.stroke();}}
let hudT=0;function hud(dt){if(state==='menu')return;if(msgT>0){msgT-=dt;if(msgT<=0)$('msg').textContent='';}$('rpm').firstElementChild.style.transform=`scaleX(${clamp(me.rpm/8600,0,1)})`;hudT-=dt;if(hudT>0)return;hudT=.05;const p=rank().indexOf(me)+1;$('pos').innerHTML=p+'<small>/6</small>';$('lapn').textContent=`Runde ${clamp(me.lap+1,1,opt.laps)}/${opt.laps}`;$('now').textContent=fmt(Math.max(0,(me.done||rt)-(me.done?0:me.t0)));$('kmh').textContent=Math.round(Math.abs(me.vx)*3.6);$('gear').textContent=me.vx<-.5?'R':state==='grid'?'N':me.gear;drawMap();}
// ---------- Schleife
let last=0;
const vdir=new THREE.Vector3();
function frame(dt,time){if(!paused)sim(dt);if(!paused||state==='menu')P.forEach((c,i)=>pose(c,vis[i],Math.min(dt,.03)));if(!paused){camera(dt,time);stepParts(dt);}light();headlights();wetter.update(cam,paused?0:dt,me,state!=='menu');if(liveCam.coordinateSystem===null||liveN&&(++liveT%liveN===0))liveStep(1);world.grass.time.value=time;WT.value=time;if(birdT)birdT.value=time;world.grass.update(cam.position,GQ);world.order(cam.position);drawTracks(renderer,cam);{const e=cam.matrixWorld.elements,h=Math.hypot(e[8],e[10])||1;vdir.set(-e[8]/h,0,-e[10]/h);}trees.update(cam.position,vdir);hud(dt);snd.update(me,P,cam,state!=='menu'&&!paused);pipe.render(scene,cam,mainCars,dt,time);}
function loopF(t){requestAnimationFrame(loopF);if(!ready||window.__stop)return;const d=Math.min(.1,(t-last)/1000||.016);adapt((t-last)/1000);last=t;clock+=d;if(paused&&!$('pause').hidden&&clock%1>.05)return;frame(d,clock);}
window.__game={gischt,zurueck(){kann=0;takt30=false;fehl.fill(0);store.set("kann",0);},get tr(){return trackStats();},get trees(){return trees;},mood:(a,b)=>{opt.tod=a;opt.wx=b;mood();},ENV,step:i=>{sI=i;applyStep();},get sI(){return sI;},adapt,P,me,frame,T,pipe,opt,start:startRace,key,setCam:i=>cm=i,snap:()=>{cy=me.yaw;},get state(){return state;},set state(v){state=v;},sim,renderer,scene,cam,sun,resize};
load().then(()=>requestAnimationFrame(loopF)).catch(e=>{console.error(e);boot.fail('Ein Teil der Strecke konnte nicht geladen werden. Prüfe die Internetverbindung.');});
