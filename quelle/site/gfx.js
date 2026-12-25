// Himmel, Nebel, Licht und Nachbearbeitung (Bewegungsunschärfe, Bloom, Tonemapping)
import * as THREE from 'three';
// Tageszeit und Wetter
const V3=(x,y,z)=>new THREE.Vector3(x,y,z),PHI=(613/1024-.5)*2*Math.PI,D2=Math.PI/180;
const dirOf=(az,el)=>V3(Math.cos(az)*Math.cos(el*D2),Math.sin(el*D2),Math.sin(az)*Math.cos(el*D2));
// photo: echtes Himmelsfoto; flip: gespiegelt, damit die Sonne abends gegenüber steht; L: Helligkeit einer Wolkendecke
const TIMES={
  morgen:{photo:1,flip:0,grade:[1,1,1],az:PHI,el:13,disc:8.1,sun:[1,.76,.5],I:6.2,env:1.35,ex:1.25,L:[.47,.45,.44],gnd:1,cov:0,sh:.42,night:0},
  mittag:{photo:0,zen:[.055,.17,.54],hor:[.50,.67,.88],az:PHI+.5,el:50,disc:50,sun:[1,.94,.84],I:6.0,env:1.05,ex:.98,L:[.78,.82,.88],gnd:1.25,cov:.42,cl:[1.35,1.33,1.3],cd:[.52,.58,.68],sh:0,night:0},
  abend:{photo:1,flip:1,grade:[1.12,.74,.74],az:-PHI,el:11,disc:8.1,sun:[1,.50,.22],I:5.6,env:1.25,ex:1.3,L:[.36,.31,.29],gnd:.75,cov:0,sh:.5,night:.35},
  nacht:{photo:0,zen:[.0020,.0042,.0125],hor:[.011,.017,.034],az:PHI+.9,el:33,disc:33,sun:[.55,.70,1],I:.62,env:2.6,ex:3.6,L:[.016,.018,.024],gnd:.022,cov:.18,cl:[.030,.036,.05],cd:[.006,.008,.013],stars:1,sh:0,night:1}};
// over: Wolkendecke, sunK: Reststärke der Sonne, fog: Nebeldichte, wet/snow: Bodenzustand, grip: Haftung
const WEATHER={
  klar:{over:0,sunK:1,fog:.00060,wet:0,snow:0,grip:1,k:1,lamp:0},
  wolken:{over:.96,sunK:.10,fog:.00085,wet:0,snow:0,grip:1,k:1,lamp:0},
  nebel:{over:.55,sunK:.16,fog:.0088,wet:.25,snow:0,grip:.94,k:1,haze:.86,lamp:.6},
  regen:{over:1,sunK:.0004,fog:.0026,wet:1,snow:0,grip:.78,k:.62,lamp:.5},
  schnee:{over:1,sunK:.10,fog:.0034,wet:.1,snow:1,grip:.56,k:1.0,lamp:.3}};
export const SUN=dirOf(PHI,13),SUNCOL=new THREE.Color(1,.76,.5),DISC=dirOf(PHI,8.1);
export const ENV={night:0,lamp:0,wet:0,snow:0,grip:1,ex:1.25,sh:.42,I:6.2,envI:1.35,lum:1};
const HZN=24,UU={uHZ:{value:Array.from({length:HZN},()=>V3(0,0,0))},uFog:{value:.0006},uSun:{value:SUN},uSunC:{value:V3(1,.76,.5)},uWet:{value:0},uSnow:{value:0},uHP:{value:Array.from({length:4},()=>new THREE.Vector4(0,-999,0,0))},uHD:{value:Array.from({length:4},()=>V3(0,0,1))},uCar:{value:Array.from({length:5},()=>new THREE.Vector4(0,-999,0,0))},uHL:{value:0},tTr:{value:null},uTR:{value:new THREE.Vector4(0,0,.01,0)}};
export const HEAD=UU;
const FOGC=`uniform vec3 uHZ[${HZN}];uniform float uFog;
vec3 hzCol(vec3 d){float f=(atan(d.z,d.x)*.15915494+.5)*${HZN}.;int i=int(floor(f));float t=f-floor(f);return mix(uHZ[i%${HZN}],uHZ[(i+1)%${HZN}],t);}
float fogAmt(vec3 w){float d=length(w),h=cameraPosition.y+w.y*.5;float k=1.+1.5*exp(-max(h-6.,0.)/8.);return 1.-exp(-pow(d*uFog*k,1.35));}`;
// Gemeinsame Werte in jedes Material einhängen, danach genügt das Ändern der Zahlen
export function share(m){if(!m||m.userData.shared)return m;m.userData.shared=true;if(m.isShaderMaterial){Object.assign(m.uniforms,UU);return m;}
  const o=m.onBeforeCompile,k=m.customProgramCacheKey();m.onBeforeCompile=function(s,r){o.call(m,s,r);Object.assign(s.uniforms,UU);};m.customProgramCacheKey=()=>k+'|u';return m;}
export const shareAll=o=>o.traverse(x=>{if(x.material)(Array.isArray(x.material)?x.material:[x.material]).forEach(share);});
const SKY=`uniform sampler2D ph,gr;uniform float photo,flip,cov,over,haze,stars,snow,gnd;uniform vec3 grade,zen,hor,sd,sc,cl,cd,L;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
vec3 skyC(vec3 n){float y=max(n.y,0.),e=asin(clamp(n.y,-1.,1.)),u=atan(n.z,n.x)*.15915494+.5;if(flip>.5)u=1.-u;vec3 c;float s=max(dot(n,sd),0.);
  if(photo>.5){float v=(.5-e/3.14159265)*2048./1064.;c=pow(texture2D(ph,vec2(u,1.-min(v,.999))).rgb,vec3(2.2));c=min(c/max(1.-c,vec3(.02)),vec3(30.))*grade;}
  else{c=mix(hor,zen,pow(y,.45));c+=sc*(pow(s,5.)*.035+pow(s,90.)*.16+pow(s,1400.)*.9);
    if(stars>.5){vec3 q=n*190.;vec3 f=floor(q);float r=h1(f.xy+f.z*17.3);if(r>.984){vec3 o=vec3(h1(f.yz+3.),h1(f.zx+7.),h1(f.xy+11.))*.6+.2;float d=length(q-f-o);c+=mix(vec3(1.,.82,.66),vec3(.72,.84,1.),h1(f.xz))*smoothstep(.24,.05,d)*(.06+pow((r-.984)/.016,5.)*1.5)*smoothstep(.02,.25,y);}
      float md=acos(clamp(dot(n,sd),-1.,1.));vec3 a=normalize(cross(sd,vec3(0.,1.,0.))),b=cross(a,sd);vec2 mp=vec2(dot(n,a),dot(n,b))*95.;c=mix(c,vec3(1.6,1.62,1.55)*(.55+.65*fb(mp*1.6+4.)),smoothstep(.0165,.0155,md));}
    else c+=sc*smoothstep(.99994,.99998,s)*30.;}
  vec2 p=n.xz/(y+.16);
  if(cov>0.){float d=fb(p*1.15+2.7),d2=fb((p+sd.xz*.10)*1.15+2.7);float a=smoothstep(1.-cov,1.-cov+.16,d+.08);float li=clamp(.62+(d-d2)*5.-(d-(1.-cov))*1.1,0.,1.);vec3 k=mix(cd,cl,li)+sc*pow(s,12.)*.25*(1.-a);c=mix(c,k,a*smoothstep(.015,.16,y));}
  if(over>0.){float d=fb(p*.55+9.),d3=fb(p*1.7+d*1.5);float q=smoothstep(.25,.72,d*.6+d3*.4);float li=mix(.50,1.32,q)+.30*pow(s,3.);li=mix(1.,li,smoothstep(.02,.22,y));c=mix(c,L*li*mix(1.08,.9,y),over);}
  vec3 hz=L*1.05+sc*pow(max(dot(normalize(vec3(n.x,0.,n.z)),normalize(vec3(sd.x,0.,sd.z))),0.),4.)*.10*step(.05,sc.r+sc.b);c=mix(c,hz,haze*smoothstep(.75,.0,y));
  if(n.y<0.){vec3 g=texture2D(gr,vec2(u,clamp((e/1.5707963+1.),0.,1.))).rgb*gnd;g=mix(g,L*.95,snow);c=mix(c,g,smoothstep(0.,-.03,n.y));}
  return c;}`;
let SK=null;
export function setupSky(renderer,envImg,skyTex){
  const cv=document.createElement('canvas');cv.width=1024;cv.height=1024;const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(envImg,0,0);const p=g.getImageData(0,0,1024,1024).data,W=256,H=64,d=new Uint16Array(W*H*4),hf=THREE.DataUtils.toHalfFloat;
  // untere Bildhälfte des Fotos = Bodenlicht für die Umgebung
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const q=[0,0,0];for(let b=0;b<4;b++)for(let a=0;a<4;a++){const X=x*4+a,Y=256+(H-1-y)*4+b,i=(Y*1024+X)*4,j=((Y+512)*1024+X)*4;for(let k=0;k<3;k++){const v=p[i+k]/255*p[j]/255;q[k]+=v*v*12/16;}}const o=(y*W+x)*4;for(let k=0;k<3;k++)d[o+k]=hf(q[k]);d[o+3]=hf(1);}
  const gr=new THREE.DataTexture(d,W,H,THREE.RGBAFormat,THREE.HalfFloatType);gr.magFilter=gr.minFilter=THREE.LinearFilter;gr.wrapS=THREE.RepeatWrapping;gr.needsUpdate=true;
  const S=THREE.ShaderChunk;
  S.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';S.fog_vertex='#ifdef USE_FOG\nvFogW=mvPosition.xyz*mat3(viewMatrix);\n#endif';
  S.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vFogW;\n'+FOGC+'\n#endif';S.fog_fragment='#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,hzCol(vFogW),fogAmt(vFogW));\n#endif';
  // Scheinwerfer aller nahen Autos direkt im Material: Abblendlicht mit Hell-Dunkel-Grenze, Streuung und rotem Rücklichtschein
  S.fog_pars_fragment=S.fog_pars_fragment.replace('\n#endif',`
uniform vec4 uHP[4],uCar[5];uniform vec3 uHD[4];uniform float uHL;
float beam(float ax,float h){float kick=clamp(-ax-.02,0.,.22)*.20;float cut=smoothstep(.010,-.016,h+.012-kick);
  float low=exp(-pow(max(-h-.012,0.)/.055,1.15));return cut*(exp(-ax*ax*48.)*.95*low+exp(-ax*ax*4.2)*.78*(low*.55+.45*exp(-pow(max(-h,0.)/.30,2.))))+.012*exp(-ax*ax*6.)*exp(-h*h*22.);}
vec3 headLight(vec3 w,vec3 N,vec3 alb){vec3 o=vec3(0.);for(int i=0;i<4;i++){vec3 r=w-uHP[i].xyz;float d2=dot(r,r);if(d2>16000.)continue;vec3 f=uHD[i];float z=dot(r,f),x=r.x*f.z-r.z*f.x,y=r.y-f.y*z/max(length(f.xz),.1);
    if(z>.25){float b=beam((x-.70)/z,y/z)+beam((x+.70)/z,y/z);if(b>.0004){float sh=1.;
        for(int j=0;j<5;j++){vec3 c=uCar[j].xyz-uHP[i].xyz;float cz=dot(c,f);if(cz<3.2||cz>z-2.3||abs(c.y)>4.)continue;float cx=c.x*f.z-c.z*f.x,k=(cz-2.)/z;float px=x*k,py=y*k;float e=.10+.02*cz;sh*=1.-smoothstep(1.05+e,1.05-e,abs(px-cx))*smoothstep(.62+e,.62-e,py)*.93;}
        vec3 l=-r/sqrt(d2);float n=dot(N,l);float nl=max(n,0.)*.75+.25*smoothstep(-.02,.10,n);
        o+=alb*vec3(1.,.95,.86)*b*sh*nl/(1.+z*z*.0042)*smoothstep(.25,2.2,z);}}
    else{float q=-z-4.05;if(q>0.){vec3 v=vec3(x-clamp(x,-.8,.8),r.y,q);o+=alb*vec3(1.,.03,.015)*uHP[i].w*(.35+.65*max(N.y,0.))*.011/(.30+dot(v,v)*1.5)*smoothstep(0.,.5,q);}}}
  o*=uHL;return o/(1.+max(o.r,o.g)*3.6);}
#endif`);
  S.lights_fragment_end+=`
#if defined(USE_FOG) && defined(RE_Direct)
  if(uHL>0.)reflectedLight.directDiffuse+=headLight(vFogW+cameraPosition,inverseTransformDirection(geometryNormal,viewMatrix),material.diffuseColor);
#endif`;
  setupCascades();
  skyTex.colorSpace=THREE.NoColorSpace;skyTex.generateMipmaps=false;skyTex.minFilter=THREE.LinearFilter;skyTex.wrapS=THREE.RepeatWrapping;
  const small=matchMedia('(pointer:coarse)').matches,o={type:THREE.HalfFloatType,depthBuffer:false,wrapS:THREE.RepeatWrapping},big=new THREE.WebGLRenderTarget(small?2560:4096,small?665:1064,o),eq=new THREE.WebGLRenderTarget(1024,512,{...o,mapping:THREE.EquirectangularReflectionMapping});eq.texture.mapping=THREE.EquirectangularReflectionMapping;
  const u={ph:{value:skyTex},gr:{value:gr},mx:{value:0}};for(const k of['photo','flip','cov','over','haze','stars','snow','gnd'])u[k]={value:0};for(const k of['grade','zen','hor','sd','sc','cl','cd','L'])u[k]={value:V3(0,0,0)};
  const mk=f=>new THREE.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,vertexShader:'varying vec2 vu;void main(){vu=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vu;'+SKY+'vec3 di(float e){float a=(vu.x-.5)*6.2831853;return vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));}'+f});
  const mB=mk('void main(){vec3 c=skyC(di((.5-(1.-vu.y)*1064./2048.)*3.14159265));gl_FragColor=vec4(c,1.);}'),mE=mk('void main(){vec3 c=skyC(di((vu.y-.5)*3.14159265));gl_FragColor=vec4(min(c,vec3(12.)),1.);}');
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mB);quad.frustumCulled=false;const sc=new THREE.Scene();sc.add(quad);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{t:{value:big.texture},...UU},
    vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader:FOGC+`uniform sampler2D t;varying vec3 d;void main(){vec3 n=normalize(d);float e=asin(clamp(n.y,-1.,1.));float v=(.5-e/3.14159265)*2048./1064.;
      vec3 c=texture2D(t,vec2(atan(n.z,n.x)*.15915494+.5,1.-min(v,.999))).rgb;float f=clamp((uFog-.0015)*90.,0.,1.);gl_FragColor=vec4(mix(hzCol(n),c,smoothstep(.005,.06+f*.5,e)),1.);}`}));
  dome.frustumCulled=false;dome.renderOrder=5;SK={r:renderer,u,mB,mE,quad,sc,big,eq,env:null,cam:new THREE.OrthographicCamera(-1,1,1,-1,0,1)};
  return dome;
}
// Stimmung setzen: Himmel neu zeichnen, daraus Umgebungslicht und Nebelfarben ableiten
export function applySky(time,wx){const t=TIMES[time]??TIMES.morgen,q=WEATHER[wx]??WEATHER.klar,u=SK.u,r=SK.r,set=(k,v)=>u[k].value.fromArray(v||[0,0,0]);
  SUN.copy(dirOf(t.az,t.el));DISC.copy(dirOf(t.az,t.disc));SUNCOL.setRGB(...t.sun);const I=t.I*q.sunK;
  u.photo.value=t.photo;u.flip.value=t.flip||0;u.cov.value=t.cov;u.over.value=q.over;u.haze.value=q.haze||0;u.stars.value=t.stars||0;u.snow.value=q.snow;u.gnd.value=t.gnd*(q.over>.9?.42*q.k:q.over>0?.6:1);
  set('grade',t.grade);set('zen',t.zen);set('hor',t.hor);u.sd.value.copy(DISC);set('sc',t.night===1?t.sun.map(v=>v*.03):t.sun);if(q.haze||q.over>.9)u.sc.value.multiplyScalar(q.over>.9?.12:.6);set('cl',t.cl);set('cd',t.cd);set('L',t.L.map(v=>v*q.k));
  const old=r.getRenderTarget();SK.quad.material=SK.mB;r.setRenderTarget(SK.big);r.render(SK.sc,SK.cam);SK.quad.material=SK.mE;r.setRenderTarget(SK.eq);r.render(SK.sc,SK.cam);
  const px=new Uint16Array(1024*12*4),fh=THREE.DataUtils.fromHalfFloat;r.readRenderTargetPixels(SK.eq,0,265,1024,12,px);r.setRenderTarget(old);
  for(let a=0;a<HZN;a++){const s=[0,0,0];let n=0;for(let y=0;y<12;y++)for(let x=-28;x<=28;x+=2){const o=(y*1024+(Math.round(a/HZN*1024)+x+1024)%1024)*4;for(let k=0;k<3;k++)s[k]+=Math.min(fh(px[o+k]),1.6);n++;}UU.uHZ.value[a].set(s[0]/n,s[1]/n,s[2]/n);}
  const pm=new THREE.PMREMGenerator(r),rt=pm.fromEquirectangular(SK.eq.texture);pm.dispose();SK.env?.dispose();SK.env=rt;
  UU.uFog.value=q.fog;UU.uSunC.value.set(...t.sun).multiplyScalar(I/6.2);UU.uWet.value=q.wet;UU.uSnow.value=q.snow;
  const lum=(t.L[0]+t.L[1]+t.L[2])/3*q.k;Object.assign(ENV,{night:t.night,lamp:Math.max(t.night,q.lamp),wet:q.wet,snow:q.snow,grip:q.grip,ex:t.ex*(q.over>.9&&t.night<1?(wx==='schnee'?.92:1.28):t.night===1&&q.over>.9&&!q.snow?1.9:1),sh:q.over>.9?0:t.sh*(q.haze?.5:1),I,envI:t.env*(q.over>.9?1.15:1),lum:lum/.45,wx});
  return rt.texture;}
export const fogGLSL=()=>FOGC;
// Zwei Schattenkaskaden: Licht 0 beleuchtet und liefert den scharfen Nahschatten, Licht 1 nur den Fernschatten
export function setupCascades(){const S=THREE.ShaderChunk,k=S.lights_fragment_begin,a=k.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  let e=a,d=0;for(const x of k.slice(a).matchAll(/#if|#endif/g)){d+=x[0]==='#if'?1:-1;if(!d){e=a+x.index+6;break;}}
  const old=k.slice(a,e),sh=(i,c)=>`getShadow(directionalShadowMap[${i}],directionalLightShadows[${i}].shadowMapSize,directionalLightShadows[${i}].shadowIntensity,directionalLightShadows[${i}].shadowBias,directionalLightShadows[${i}].shadowRadius,${c})`;
  S.lights_fragment_begin=k.slice(0,a)+`#if NUM_DIR_LIGHTS == 2 && defined( RE_Direct )
  { getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
    if(receiveShadow){ vec4 c0=vDirectionalShadowCoord[0],c1=vDirectionalShadowCoord[1];
      vec2 q=abs(c0.xy/c0.w-.5)*2.;float t=smoothstep(.8,.97,max(q.x,q.y));float s=1.;
      if(t<1.)s=${sh(0,'c0')};
      if(t>0.){vec2 r=abs(c1.xy/c1.w-.5)*2.;float f=smoothstep(.88,.99,max(r.x,r.y));s=mix(s,mix(${sh(1,'c1')},1.,f),t);}
      directLight.color*=s; }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#else
${old}
#endif`+k.slice(e);}
// Tiefenmaterial, das nur in einer der beiden Kaskaden zeichnet (unterscheidbar an der Bildbreite der Schattenkamera)
export const NEARONLY=.012;
export function depthMat(near,src){const m=new THREE.MeshDepthMaterial({side:THREE.DoubleSide,map:src?.alphaTest?src.map:null,alphaTest:src?.alphaTest||0});m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>\nif(projectionMatrix[0][0]${near?'<':'>'}${NEARONLY})gl_Position=vec4(2.,2.,2.,1.);`);};m.customProgramCacheKey=()=>'d'+near;return m;}
const FS='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Pipeline {
  constructor(renderer){
    this.r=renderer;this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.sc=new THREE.Scene();this.sc.add(this.quad);
    const mk=(u,f)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:FS,fragmentShader:f,depthTest:false,depthWrite:false});
    this.boxI=Array.from({length:6},()=>new THREE.Matrix4());this.boxP=Array.from({length:6},()=>new THREE.Matrix4());
    this.mb=mk({c:{value:null},z:{value:null},iv:{value:new THREE.Matrix4()},pv:{value:new THREE.Matrix4()},dc:{value:new THREE.Vector3()},bi:{value:this.boxI},bp:{value:this.boxP},k:{value:1},fr:{value:0}},`
      varying vec2 u;uniform sampler2D c,z;uniform mat4 iv,pv,bi[6],bp[6];uniform vec3 dc;uniform float k,fr;
      void main(){float d=texture2D(z,u).r;vec4 w=iv*vec4(vec3(u,d)*2.-1.,1.);w/=w.w;vec4 q=pv*vec4(w.xyz+dc,1.);
        if(d<.99999)for(int i=0;i<6;i++){vec3 l=(bi[i]*w).xyz;if(abs(l.x)<1.25&&abs(l.z)<2.65&&l.y>.02&&l.y<1.4){q=bp[i]*w;break;}}
        vec2 v=q.w>0.?(u-(q.xy/q.w*.5+.5))*k:vec2(0.);float m=length(v);v*=min(1.,.045/max(m,1e-5));
        vec3 s=texture2D(c,u).rgb;if(m>.0008){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+fr,vec2(.06711056,.00583715))))-.5;float n=1.;
          for(int i=-5;i<=5;i++){if(i==0)continue;s+=min(texture2D(c,u+v*(float(i)+j)/11.).rgb,vec3(20.));n+=1.;}s/=n;}
        gl_FragColor=vec4(min(s,vec3(60.)),1.);}`);
    const N4='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
    this.ao=mk({z:{value:null},ip:{value:new THREE.Matrix4()},px:{value:new THREE.Vector2()},pr:{value:1}},`varying vec2 u;uniform sampler2D z;uniform mat4 ip;uniform vec2 px;uniform float pr;${N4}
      vec3 P(vec2 q){q=(floor(q/px+.25)+.5)*px;vec4 v=ip*vec4(vec3(q,texture2D(z,q).r)*2.-1.,1.);return v.xyz/v.w;}
      void main(){vec2 u0=u;vec3 p=P(u0);float D=-p.z;if(D>150.){gl_FragColor=vec4(1.,D,0.,1.);return;}
        vec3 a=P(u+vec2(px.x,0.))-p,b=p-P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y))-p,d=p-P(u-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
        vec2 g=floor(mod(gl_FragCoord.xy,4.));float r0=(g.x+g.y*4.+.5)/16.;float o=0.;float R=.75+D*.018;vec2 rs=vec2(px.x/px.y,1.)*min(pr*R/D,.16);
        for(int i=0;i<9;i++){float f=(float(i)+fract(r0*7.3))/9.;float t=(r0+float(i)*.618034)*6.2831853;vec3 v=P(u+vec2(cos(t),sin(t))*rs*(f*f+.02))-p;float l=dot(v,v);o+=max(dot(n,v)-.015-D*.0022,0.)/(l+.02*R)*smoothstep(R*R*2.2,0.,l);}
        gl_FragColor=vec4(mix(clamp(1.-o*R*.28,0.,1.),1.,smoothstep(70.,150.,D)),D,0.,1.);}`);
    this.bl=mk({a:{value:null},px:{value:new THREE.Vector2()}},`varying vec2 u;uniform sampler2D a;uniform vec2 px;void main(){float D=texture2D(a,u).g,s=0.,w=0.;if(D<150.){for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec2 t=texture2D(a,u+(vec2(float(x),float(y))-1.5)*px+px*.01).rg;float k=1./(.25+abs(t.y-D)/D*10.);s+=t.x*k;w+=k;}s/=w;}else s=1.;gl_FragColor=vec4(s,D,0.,1.);}`);
    this.ap=mk({c:{value:null},a:{value:null},z:{value:null},px:{value:new THREE.Vector2()},ip:{value:new THREE.Matrix4()},k:{value:.92}},`varying vec2 u;uniform sampler2D c,a,z;uniform float k;uniform vec2 px;uniform mat4 ip;void main(){vec4 v=ip*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.);float D=-v.z/v.w,s=0.,w=0.;
      if(D<150.)for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 t=texture2D(a,u+(vec2(float(x),float(y))-.5)*px).rg;float q=1./(.25+abs(t.y-D)/D*10.);s+=t.x*q;w+=q;}
      float o=w>0.?s/w:1.;vec3 q=texture2D(c,u).rgb;gl_FragColor=vec4(q*mix(vec3(1.),mix(vec3(.05,.045,.05),vec3(1.),o),k),1.);}`);
    this.sh=mk({c:{value:null},z:{value:null},s:{value:new THREE.Vector3()},as:{value:1}},`varying vec2 u;uniform sampler2D c,z;uniform vec3 s;uniform float as;${N4}
      void main(){vec3 o=vec3(0.);if(s.z>0.){vec2 d=(s.xy-u)/24.;float j=ign(gl_FragCoord.xy),w=1.;vec2 q=u+d*j;for(int i=0;i<24;i++){if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))){float m=step(.99999,texture2D(z,q).r);vec2 e=(q-s.xy)*vec2(as,1.);o+=min(texture2D(c,q).rgb,vec3(3.))*m*exp(-dot(e,e)*9.)*w;}w*=.948;q+=d;}o*=s.z/24.;}gl_FragColor=vec4(o,1.);}`);
    this.dn=mk({c:{value:null},p:{value:new THREE.Vector2()},f:{value:0}},`varying vec2 u;uniform sampler2D c;uniform vec2 p;uniform float f;vec3 S(float x,float y){vec3 a=texture2D(c,u+vec2(x,y)*p).rgb;return f>.5?a/(1.+max(a.r,max(a.g,a.b))*.25):a;}
      void main(){vec3 a=S(0.,0.)*.125+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125+(S(-2.,-2.)+S(2.,-2.)+S(-2.,2.)+S(2.,2.))*.03125+(S(-2.,0.)+S(2.,0.)+S(0.,2.)+S(0.,-2.))*.0625;gl_FragColor=vec4(a,1.);}`);
    this.up=mk({c:{value:null},b:{value:null},p:{value:new THREE.Vector2()}},`varying vec2 u;uniform sampler2D c,b;uniform vec2 p;vec3 S(float x,float y){return texture2D(c,u+vec2(x,y)*p).rgb;}
      void main(){vec3 a=S(0.,0.)*.25+(S(1.,0.)+S(-1.,0.)+S(0.,1.)+S(0.,-1.))*.125+(S(1.,1.)+S(-1.,1.)+S(1.,-1.)+S(-1.,-1.))*.0625;gl_FragColor=vec4(mix(texture2D(b,u).rgb,a,.62),1.);}`);
    this.fin=mk({c:{value:null},b:{value:null},sh:{value:null},shk:{value:0},t:{value:0},ex:{value:1.25},px:{value:new THREE.Vector2()}},`varying vec2 u;uniform sampler2D c,b,sh;uniform float t,ex,shk;uniform vec2 px;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
      void main(){vec2 q=u-.5;vec3 a=texture2D(c,u).rgb;vec3 n=(texture2D(c,u+vec2(px.x,0.)).rgb+texture2D(c,u-vec2(px.x,0.)).rgb+texture2D(c,u+vec2(0.,px.y)).rgb+texture2D(c,u-vec2(0.,px.y)).rgb)*.25;
        a=max(a+clamp((a-n)*.28,-.15,.15),0.);a=mix(a,texture2D(b,u).rgb,.075);{if(shk>0.){vec3 q=vec3(0.);for(int i=0;i<2;i++)for(int j=0;j<2;j++)q+=texture2D(sh,u+px*6.*(vec2(float(i),float(j))-.5)).rgb;a+=q*.25*shk*vec3(1.,.86,.66);}}
        a*=ex*(1.-dot(q,q)*.55);a=aces(a);float l=dot(a,vec3(.2126,.7152,.0722));a=mix(vec3(l),a,1.06);
        a=mix(a*12.92,1.055*pow(max(a,1e-5),vec3(1./2.4))-.055,step(.0031308,a));
        float g=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(a+g*.022,1.);}`);
    // Spiegelung auf nasser Straße: Der gespiegelte Blickstrahl wird durch das fertige Bild verfolgt. Wie nass ein Bildpunkt ist, steht im Alphakanal (1 = trocken, 5 = tiefe Pfütze)
    this.ss=mk({c:{value:null},a:{value:null},z:{value:null},iv:{value:new THREE.Matrix4()},vp:{value:new THREE.Matrix4()},pz:{value:new THREE.Vector2()},up:{value:new THREE.Vector3(0,1,0)},cp:{value:new THREE.Vector3()},t:{value:0},rain:{value:0},n:{value:28}},`varying vec2 u;uniform sampler2D c,a,z;uniform mat4 iv,vp;uniform vec2 pz;uniform vec3 up,cp;uniform float t,rain,n;${N4}
      float L(vec2 q){return pz.y/(texture2D(z,q).r*2.-1.+pz.x);}
      vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
      vec2 ring(vec2 p){vec2 g=floor(p),f=fract(p)-.5;vec3 h=h3(g+floor(t*1.3+h3(g).z)*7.);float e=fract(t*1.3+h3(g).z);vec2 q=f-(h.xy-.5)*.5;float r=length(q),R=e*.40;return q/max(r,.02)*sin((r-R)*70.)*smoothstep(.10,0.,abs(r-R))*(1.-e);}
      void main(){float k=clamp((texture2D(a,u).a-1.)*.25,0.,1.);gl_FragColor=vec4(0.);if(k<.02)return;float d=texture2D(z,u).r;if(d>.99999)return;
        vec4 w=iv*vec4(vec3(u,d)*2.-1.,1.);vec3 p=w.xyz/w.w,V=normalize(p);float D=length(p);vec2 g=p.xz+cp.xz;
        vec2 s=vec2(sin(g.x*5.1+t*1.9)+sin(g.y*7.3-t*2.3),sin(g.y*4.7+t*1.6)+sin(g.x*6.7-t*2.1))*.0011;if(rain>0.&&D<32.)s+=(ring(g*2.1)+ring(g*3.4+.37)*.8)*.034*rain*smoothstep(32.,10.,D);
        vec3 N=normalize(up+vec3(s.x,0.,s.y)),R=reflect(V,N);if(R.y<.002)R.y=.002;
        vec3 o=p+N*.02;float T1=R.z*0.+260.;vec4 A=vp*vec4(o,1.),B=vp*vec4(o+R*T1,1.);if(B.w<.2){T1*=(A.w-.2)/(A.w-B.w);B=vp*vec4(o+R*T1,1.);}
        vec2 a0=A.xy/A.w*.5+.5,b0=B.xy/B.w*.5+.5,dv=b0-a0;vec2 m=vec2(dv.x>0.?(1.-a0.x)/max(dv.x,1e-5):a0.x/max(-dv.x,1e-5),dv.y>0.?(1.-a0.y)/max(dv.y,1e-5):a0.y/max(-dv.y,1e-5));float e=min(1.,min(m.x,m.y));
        float j=ign(gl_FragCoord.xy+fract(t)*31.),i0=1./A.w,i1=1./B.w,f0=0.,hit=-1.;
        for(int i=0;i<36;i++){if(float(i)>=n)break;float x=(float(i)+.25+j*.75)/n,f=e*x*(.35+.65*x);vec2 q=a0+dv*f;float r=1./mix(i0,i1,f),S=L(q);
          if(r>S&&S<800.){float lo=f0,hi=f;for(int b=0;b<4;b++){float md=(lo+hi)*.5;vec2 y=a0+dv*md;if(1./mix(i0,i1,md)>L(y))hi=md;else lo=md;}float H=1./mix(i0,i1,hi);if(H-L(a0+dv*hi)<.5+H*.06){hit=hi;break;}}
          f0=f;}
        float cf=1.;if(hit<0.){hit=e*.995;cf=L(a0+dv*hit)>800.||b0.y<1.?.9:.0;}
        vec2 q=a0+dv*hit;vec2 ed=smoothstep(vec2(0.),vec2(.07,.10),q)*smoothstep(vec2(1.),vec2(.93,.86),q);cf*=ed.x*smoothstep(1.,.86,q.y);
        vec3 C=min(texture2D(c,q).rgb,vec3(14.));gl_FragColor=vec4(C*cf,cf);}`);
    this.sa=mk({c:{value:null},a:{value:null},s:{value:null},z:{value:null},iv:{value:new THREE.Matrix4()},up:{value:new THREE.Vector3(0,1,0)},px:{value:new THREE.Vector2()},g:{value:1}},`varying vec2 u;uniform sampler2D c,a,s,z;uniform mat4 iv;uniform vec3 up;uniform vec2 px;uniform float g;
      void main(){vec3 C=texture2D(c,u).rgb;float k=clamp((texture2D(a,u).a-1.)*.25,0.,1.);if(k>.004){vec4 w=iv*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.);float co=clamp(-dot(normalize(w.xyz/w.w),up),0.,1.);
        float R=mix(9.,.9,smoothstep(.1,.85,k));vec4 S=texture2D(s,u)*.24;for(int i=-2;i<=2;i++){if(i!=0)S+=texture2D(s,u+vec2(0.,float(i)*R)*px)*(i*i==1?.16:.09);}S+=(texture2D(s,u+vec2(R*.45+.6,0.)*px)+texture2D(s,u-vec2(R*.45+.6,0.)*px))*.13;
        float F=k*mix(.17,.98,pow(1.-co,2.6))*g;C=C*(1.-F*S.a)+S.rgb*F;}gl_FragColor=vec4(C,1.);}`);
    this.up3=new THREE.Vector3(0,1,0);this.ssN=28;
    this.pv=new THREE.Matrix4();this.pc=new THREE.Vector3();this.pm=Array.from({length:6},()=>new THREE.Matrix4());this.first=true;this.blur=true;this.fx=true;
  }
  size(w,h,samples){ for(const k of ['a','m','m2','m3','rt','at','bt','st'])this[k]?.dispose();this.lv?.forEach(t=>t.dispose());this.uv?.forEach(t=>t.dispose());
    const o={type:THREE.HalfFloatType,depthBuffer:false};this.a=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples});this.a.depthTexture=new THREE.DepthTexture(w,h);
    this.m=new THREE.WebGLRenderTarget(w,h,o);this.m2=new THREE.WebGLRenderTarget(w,h,o);this.m3=new THREE.WebGLRenderTarget(w,h,o);this.rt=new THREE.WebGLRenderTarget(w>>1,h>>1,o);this.at=new THREE.WebGLRenderTarget(w>>1,h>>1,{...o,format:THREE.RGFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});this.bt=new THREE.WebGLRenderTarget(w>>1,h>>1,{...o,format:THREE.RGFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});this.st=new THREE.WebGLRenderTarget(w>>2,h>>2,o);this.lv=[];this.uv=[];for(let i=0;i<6;i++){w=Math.max(2,w>>1);h=Math.max(2,h>>1);this.lv.push(new THREE.WebGLRenderTarget(w,h,o));this.uv.push(new THREE.WebGLRenderTarget(w,h,o));} }
  pass(m,t){this.quad.material=m;this.r.setRenderTarget(t);this.r.render(this.sc,this.cam);}
  render(scene,cam,cars,dt,time){
    const r=this.r;r.setRenderTarget(this.a);r.render(scene,cam);
    const V=cam.matrixWorldInverse.clone().setPosition(0,0,0),VP=new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,V),c=cam.position;
    let src=this.a.texture;
    const F=this.fin.uniforms;F.shk.value=0;F.ex.value=ENV.ex;
    if(this.fx){const ip=cam.projectionMatrixInverse,z=this.a.depthTexture,w=this.a.width,h=this.a.height;let U=this.ao.uniforms;U.z.value=z;U.ip.value.copy(ip);U.px.value.set(1/w,1/h);U.pr.value=cam.projectionMatrix.elements[5]*.5;this.pass(this.ao,this.at);this.bl.uniforms.a.value=this.at.texture;this.bl.uniforms.px.value.set(1/this.at.width,1/this.at.height);this.pass(this.bl,this.bt);
      U=this.ap.uniforms;U.k.value=ENV.aoK??.92;U.c.value=src;U.a.value=this.bt.texture;U.z.value=z;U.ip.value.copy(ip);U.px.value.set(2/w,2/h);this.pass(this.ap,this.m2);src=this.m2.texture;
      if(this.ssN>0&&ENV.snow<.5){const E=cam.projectionMatrix.elements,iv=this.ss.uniforms.iv.value.copy(VP).invert();U=this.ss.uniforms;U.c.value=src;U.a.value=this.a.texture;U.z.value=z;U.vp.value.copy(VP);U.pz.value.set(E[10],E[14]);U.up.value.copy(this.up3);U.cp.value.set(c.x%4096,0,c.z%4096);U.t.value=time%600;U.rain.value=ENV.wx==='regen'?1:0;U.n.value=this.ssN;this.pass(this.ss,this.rt);
        U=this.sa.uniforms;U.c.value=src;U.a.value=this.a.texture;U.s.value=this.rt.texture;U.z.value=z;U.iv.value.copy(iv);U.up.value.copy(this.up3);U.px.value.set(1/this.rt.width,1/this.rt.height);this.pass(this.sa,this.m3);src=this.m3.texture;}
      const v=new THREE.Vector4(DISC.x,DISC.y,DISC.z,0).applyMatrix4(VP);U=this.sh.uniforms;const on=v.w>0?Math.max(0,1-Math.max(Math.abs(v.x/v.w),Math.abs(v.y/v.w))/1.9):0;U.s.value.set(v.x/v.w*.5+.5,v.y/v.w*.5+.5,on);U.as.value=w/h;U.c.value=src;U.z.value=z;if(on>0&&ENV.sh>0){this.pass(this.sh,this.st);F.sh.value=this.st.texture;F.shk.value=ENV.sh;}}
    if(this.blur){const U=this.mb.uniforms;U.c.value=src;U.z.value=this.a.depthTexture;U.iv.value.copy(VP).invert();if(this.first){this.pv.copy(VP);this.pc.copy(c);}
      U.pv.value.copy(this.pv);U.dc.value.copy(c).sub(this.pc);U.k.value=this.first?0:Math.min(1.1,.42*(1/60)/Math.max(dt,.004));U.fr.value=(time*60%8)|0;
      const T=new THREE.Matrix4(),R=new THREE.Matrix4();for(let i=0;i<6;i++){const o=cars[i];if(!o){this.boxI[i].makeScale(0,0,0).setPosition(99,99,99);continue;}
        T.copy(o.matrixWorld);T.elements[12]-=c.x;T.elements[13]-=c.y;T.elements[14]-=c.z;this.boxI[i].copy(T).invert();
        R.copy(this.first?o.matrixWorld:this.pm[i]);R.elements[12]-=this.pc.x;R.elements[13]-=this.pc.y;R.elements[14]-=this.pc.z;this.boxP[i].multiplyMatrices(this.pv,R).multiply(this.boxI[i]);this.pm[i].copy(o.matrixWorld);}
      this.pass(this.mb,this.m);src=this.m.texture;}
    this.pv.copy(VP);this.pc.copy(c);this.first=false;
    let s=src,sw=this.a.width,sh=this.a.height;this.lv.forEach((t,i)=>{const U=this.dn.uniforms;U.c.value=s;U.p.value.set(1/sw,1/sh);U.f.value=i?0:1;this.pass(this.dn,t);s=t.texture;sw=t.width;sh=t.height;});
    for(let i=4;i>=0;i--){const U=this.up.uniforms;U.c.value=s;U.b.value=this.lv[i].texture;U.p.value.set(1/sw,1/sh);this.pass(this.up,this.uv[i]);s=this.uv[i].texture;sw=this.uv[i].width;sh=this.uv[i].height;}
    const U=this.fin.uniforms;U.c.value=src;U.b.value=s;U.t.value=time;U.px.value.set(1/this.a.width,1/this.a.height);this.pass(this.fin,null);
  }
}
