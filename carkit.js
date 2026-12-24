// Anbauteile, die sich an die vermessene Karosserie (skin.json) anschmiegen
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const cnv=(w,h,f,rep)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;};
export function makeKit(skin){
  const {nx,ny}=skin,at=(A,i,j)=>A[Math.min(ny-1,Math.max(0,j))*nx+Math.min(nx-1,Math.max(0,i))];
  const Z=(A,x,y)=>{const f=(x+1.08)/2.16*(nx-1),g=(y-.08)/.02,i=Math.floor(f),j=Math.floor(g),a=f-i,b=g-j;return(at(A,i,j)*(1-a)+at(A,i+1,j)*a)*(1-b)+(at(A,i,j+1)*(1-a)+at(A,i+1,j+1)*a)*b;};
  // Fläche (u,v)->(x,y), auf die Karosserie projiziert; s=-1 Heck, 1 Front
  const patch=(s,map,nu,nv,off,tile=1)=>{const A=s<0?skin.r:skin.f,p=[],n=[],uv=[],ix=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const[x,y]=map(i/nu,j/nv),e=.03,z=Z(A,x,y);const N=new THREE.Vector3(-(Z(A,x+e,y)-Z(A,x-e,y))/(2*e),-(Z(A,x,y+e)-Z(A,x,y-e))/(2*e),1).multiplyScalar(s).normalize();p.push(x+N.x*off,y+N.y*off,z+N.z*off);n.push(N.x,N.y,N.z);uv.push(tile===1?(s<0?1-i/nu:i/nu):x*tile,tile===1?j/nv:y*tile);}
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+nu+1;s>0?ix.push(a,a+1,b,b,a+1,b+1):ix.push(a,b,a+1,a+1,b,b+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);return g;};
  const L=(a,b,t)=>a+(b-a)*t,rect=(x0,x1,y0,y1)=>(u,v)=>[L(x0,x1,u),L(y0,y1,v)],quad=(a,b,c,d)=>(u,v)=>[L(L(a[0],b[0],u),L(d[0],c[0],u),v),L(L(a[1],b[1],u),L(d[1],c[1],u),v)],mir=f=>(u,v)=>{const q=f(1-u,v);return[-q[0],q[1]];};
  const both=(s,f,...a)=>[patch(s,f,...a),patch(s,mir(f),...a)];
  const solid=(g,x=0,y=0,z=0,rx=0,rz=0)=>{g=g.index?g:g;g.rotateX(rx);g.rotateZ(rz);g.translate(x,y,z);if(!g.index){const n=g.attributes.position.count;g.setIndex([...Array(n).keys()]);}for(const k in g.attributes)if(!/^(position|normal|uv)$/.test(k))g.deleteAttribute(k);const P=g.attributes.position,U=g.attributes.uv;for(let i=0;i<U.count;i++)U.setXY(i,(P.getX(i)+P.getZ(i))*7,(P.getY(i)+P.getZ(i))*7);return g;};
  const G={gloss:[],grille:[],line:[],led:[],drl:[],carbon:[],matte:[],word:[]};
  // Heck
  const taper=u=>1-Math.pow(Math.abs(u*2-1),7)*.6;
  G.gloss.push(patch(-1,(u,v)=>[L(-.95,.95,u),.692+(v-.5)*.112*taper(u)],64,4,.004));
  G.led.push(patch(-1,(u,v)=>[L(-.915,.915,u),.722+(v-.5)*.011],64,1,.009),...both(-1,quad([.895,.655],[.915,.658],[.915,.728],[.895,.728]),2,5,.009),...both(-1,rect(.60,.86,.672,.681),12,1,.009),...both(-1,rect(.60,.86,.692,.701),12,1,.009),patch(-1,rect(-.05,.05,.232,.262),4,2,.008));
  G.word.push(patch(-1,rect(-.30,.30,.655,.703),20,2,.0085));
  G.line.push(patch(-1,rect(-.74,.74,.792,.798),40,1,.0025),...both(-1,quad([.74,.792],[.746,.792],[.80,.90],[.794,.90]),1,6,.0025),patch(-1,rect(-.29,.29,.488,.494),16,1,.003),patch(-1,rect(-.29,.29,.626,.632),16,1,.003),...both(-1,rect(.284,.29,.488,.632),1,6,.003));
  G.grille.push(...both(-1,quad([.66,.455],[.90,.475],[.93,.575],[.74,.53]),12,6,.005,14),patch(-1,quad([-.34,.20],[.34,.20],[.30,.31],[-.30,.31]),20,6,.004,14));
  const fin=new THREE.Shape([[-1.965,.118],[-1.935,.25],[-1.80,.235],[-1.45,.12]].map(a=>new THREE.Vector2(-a[0],a[1])));
  for(const x of[-.78,-.36,-.18,0,.18,.36,.78]){const g=new THREE.ExtrudeGeometry(fin,{depth:.013,bevelEnabled:false});g.rotateY(Math.PI/2);g.translate(x-.0065,0,0);G.matte.push(solid(g));}
  G.matte.push(solid(new THREE.BoxGeometry(1.62,.012,.34),0,.125,-1.72,.0));
  // Heckflügel
  {const pr=[[.13,.004],[.10,.022],[.03,.030],[-.06,.020],[-.13,.012],[-.135,.004],[-.06,.002],[.03,-.006],[.10,-.008]],n=40,p=[],ix=[],uv=[],m=pr.length;for(let i=0;i<=n;i++){const u=i/n*2-1,x=u*.86,ch=1-.18*u*u,y=1.175-.025*u*u,z=-1.70+.10*u*u;pr.forEach(([a,b])=>{const zz=a*ch,yy=b-a*.22;p.push(x,y+yy,z+zz);uv.push(x*7,a*7);});}
   for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*m+j,b=i*m+(j+1)%m;ix.push(a,b,a+m,b,b+m,a+m);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();G.carbon.push(g);
   for(const s of[-1,1]){const e=new THREE.Shape([[1.44,1.20],[1.42,1.09],[1.66,1.07],[1.76,1.20],[1.73,1.235]].map(a=>new THREE.Vector2(a[0],a[1])));let q=new THREE.ExtrudeGeometry(e,{depth:.01,bevelEnabled:false});q.rotateY(Math.PI/2);q.translate(s*.86-.005,0,0);G.carbon.push(solid(q));
     const st=new THREE.Shape([[1.52,.93],[1.70,.90],[1.76,1.155],[1.66,1.175]].map(a=>new THREE.Vector2(a[0],a[1])));q=new THREE.ExtrudeGeometry(st,{depth:.014,bevelEnabled:false});q.rotateY(Math.PI/2);q.translate(s*.44-.007,0,0);G.carbon.push(solid(q));}}
  // Front
  G.grille.push(patch(1,quad([-.60,.165],[.60,.165],[.50,.285],[-.50,.285]),40,6,.005,14),...both(1,quad([.72,.215],[.95,.235],[.97,.43],[.80,.36]),12,8,.006,14));
  G.drl.push(...both(1,quad([.700,.205],[.712,.205],[.792,.365],[.780,.365]),1,8,.009));
  G.line.push(patch(1,(u,v)=>[L(-.62,.62,u),.293+(v-.5)*.012],30,1,.007));
  {const n=36,p=[],ix=[],uv=[];for(let i=0;i<=n;i++){const x=(i/n*2-1)*1.0,z=Z(skin.f,x,.2);for(const[a,b]of[[-.35,.112],[.055,.112],[.06,.120],[.05,.127],[-.35,.127]]){p.push(x,b,z+a);uv.push(x*7,a*7);}}for(let i=0;i<n;i++)for(let j=0;j<4;j++){const a=i*5+j,b=a+1;ix.push(a,a+5,b,b,a+5,b+5);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();G.matte.push(g);}
  const geo=Object.fromEntries(Object.entries(G).map(([k,v])=>[k,mergeGeometries(v)]));
  const carbon=cnv(64,64,g=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++){const a=(x+y)%4<2,l=g.createLinearGradient(a?x*8:0,a?0:y*8,a?x*8+8:0,a?0:y*8+8);l.addColorStop(0,a?'#1d1e20':'#0b0b0c');l.addColorStop(.5,a?'#303236':'#151617');l.addColorStop(1,a?'#1a1b1d':'#09090a');g.fillStyle=l;g.fillRect(x*8,y*8,8,8);}},true);
  const hex=cnv(96,166,g=>{g.fillStyle='#010101';g.fillRect(0,0,96,166);const H=(cx,cy)=>{g.beginPath();for(let i=0;i<6;i++){const a=i*Math.PI/3+Math.PI/6;g[i?'lineTo':'moveTo'](cx+Math.cos(a)*48,cy+Math.sin(a)*48);}g.closePath();g.lineWidth=11;g.strokeStyle='#26282b';g.stroke();g.lineWidth=4;g.strokeStyle='#4a4d52';g.stroke();};for(const y of[0,166])for(const x of[0,96])H(x,y);H(48,83);},true);hex.repeat.set(3.4,2);
  const word=cnv(1024,84,g=>{g.fillStyle='#fff';g.font='600 70px "Saira Condensed","Arial Narrow",sans-serif';g.textAlign='center';g.textBaseline='middle';[...'MORGENRING'].forEach((c,i)=>g.fillText(c,512+(i-4.5)*88,46));});
  const M={gloss:new THREE.MeshPhysicalMaterial({name:'KitGloss',color:0x040405,roughness:.25,clearcoat:1,clearcoatRoughness:.03}),grille:new THREE.MeshStandardMaterial({map:hex,roughness:.45,metalness:.5}),line:new THREE.MeshStandardMaterial({color:0x030303,roughness:.7}),
    carbon:new THREE.MeshPhysicalMaterial({name:'KitCarbon',map:carbon,color:0xffffff,roughness:.42,metalness:.3,clearcoat:.8,clearcoatRoughness:.06,side:THREE.DoubleSide}),matte:new THREE.MeshStandardMaterial({map:carbon,color:0xbbbbbb,roughness:.7,envMapIntensity:.3,side:THREE.DoubleSide}),word:new THREE.MeshStandardMaterial({color:0xd8dadd,metalness:1,roughness:.22,alphaMap:word,alphaTest:.4}),drl:new THREE.MeshStandardMaterial({color:0x111111,emissive:0xdfeeff,emissiveIntensity:5,roughness:.4})};
  M.word.alphaMap.colorSpace=THREE.NoColorSpace;
  return{mats:M,build(){const g=new THREE.Group(),led=new THREE.MeshStandardMaterial({color:0x180202,emissive:new THREE.Color(1,.0,.004),emissiveIntensity:1.6,roughness:.35});for(const k in geo){const m=new THREE.Mesh(geo[k],k==='led'?led:M[k]);m.receiveShadow=true;m.castShadow=k==='carbon'||k==='matte';g.add(m);}g.userData.led=led;return g;}};
}
