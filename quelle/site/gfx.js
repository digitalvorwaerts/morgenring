// Himmel, Nebel, Licht und Nachbearbeitung (Bewegungsunschärfe, Bloom, Tonemapping)
import * as THREE from 'three';
// Sonne im Foto: Pixel 613/233 von 1024x512. Etwas höher gesetzt, damit die Schatten nicht endlos werden.
const phi=(613/1024-.5)*2*Math.PI, el=13*Math.PI/180;
export const SUN=new THREE.Vector3(Math.cos(phi)*Math.cos(el),Math.sin(el),Math.sin(phi)*Math.cos(el)).normalize();
const e0=8.1*Math.PI/180,DISC=new THREE.Vector3(Math.cos(phi)*Math.cos(e0),Math.sin(e0),Math.sin(phi)*Math.cos(e0));
export const SUNCOL=new THREE.Color(1,.76,.5);
let FOGC='';
export function setupSky(renderer,envImg,skyTex) {
  const c=document.createElement('canvas');c.width=1024;c.height=1024;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(envImg,0,0);
  const p=g.getImageData(0,0,1024,1024).data,d=new Float32Array(1024*512*4);
  for(let y=0;y<512;y++)for(let x=0;x<1024;x++){const i=(y*1024+x)*4,j=((y+512)*1024+x)*4,o=((511-y)*1024+x)*4,m=p[j]/255;for(let k=0;k<3;k++){const v=p[i+k]/255*m;d[o+k]=v*v*12;}d[o+3]=1;}
  const t=new THREE.DataTexture(d,1024,512,THREE.RGBAFormat,THREE.FloatType);t.mapping=THREE.EquirectangularReflectionMapping;t.magFilter=t.minFilter=THREE.LinearFilter;t.wrapS=THREE.RepeatWrapping;t.needsUpdate=true;
  const pm=new THREE.PMREMGenerator(renderer),env=pm.fromEquirectangular(t).texture;pm.dispose();t.dispose();
  // Horizontfarbe je Himmelsrichtung -> Nebel geht nahtlos in den Himmel über
  const M=24,h=[];for(let a=0;a<M;a++){const s=[0,0,0];let n=0;for(let y=235;y<=246;y++)for(let x=-28;x<=28;x++){const X=(Math.round(a/M*1024)+x+1024)%1024,o=((511-y)*1024+X)*4;for(let k=0;k<3;k++)s[k]+=Math.min(d[o+k],1.6);n++;}h.push(s.map(v=>v/n));}
  FOGC=`const vec3 HZ[${M}]=vec3[${M}](${h.map(v=>`vec3(${v.map(q=>q.toFixed(4)).join(',')})`).join(',')});
vec3 hzCol(vec3 d){float f=(atan(d.z,d.x)*.15915494+.5)*${M}.;int i=int(floor(f));float t=f-floor(f);return mix(HZ[i%${M}],HZ[(i+1)%${M}],t);}
float fogAmt(vec3 w){float d=length(w),h=cameraPosition.y+w.y*.5;float k=1.+1.5*exp(-max(h-6.,0.)/8.);return 1.-exp(-pow(d*.00098*k,1.35));}`;
  const S=THREE.ShaderChunk;
  S.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
  S.fog_vertex='#ifdef USE_FOG\nvFogW=mvPosition.xyz*mat3(viewMatrix);\n#endif';
  S.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vFogW;\n'+FOGC+'\n#endif';
  S.fog_fragment='#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,hzCol(vFogW),fogAmt(vFogW));\n#endif';
  setupCascades();
  skyTex.colorSpace=THREE.NoColorSpace;skyTex.generateMipmaps=false;skyTex.minFilter=THREE.LinearFilter;skyTex.wrapS=THREE.RepeatWrapping;
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{t:{value:skyTex}},
    vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader:FOGC+`uniform sampler2D t;varying vec3 d;void main(){vec3 n=normalize(d);float e=asin(clamp(n.y,-1.,1.));
      float v=(.5-e/3.14159265)*2048./1064.;vec3 c=texture2D(t,vec2(atan(n.z,n.x)*.15915494+.5,1.-min(v,.999))).rgb;c=pow(c,vec3(2.2));c=min(c/max(1.-c,vec3(.02)),vec3(30.));
      gl_FragColor=vec4(mix(hzCol(n),c,smoothstep(.005,.06,e)),1.);}`}));
  dome.frustumCulled=false;dome.renderOrder=5;
  return {env,dome};
}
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
export const fogGLSL=()=>FOGC;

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
    this.ap=mk({c:{value:null},a:{value:null},z:{value:null},px:{value:new THREE.Vector2()},ip:{value:new THREE.Matrix4()}},`varying vec2 u;uniform sampler2D c,a,z;uniform vec2 px;uniform mat4 ip;void main(){vec4 v=ip*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.);float D=-v.z/v.w,s=0.,w=0.;
      if(D<150.)for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 t=texture2D(a,u+(vec2(float(x),float(y))-.5)*px).rg;float k=1./(.25+abs(t.y-D)/D*10.);s+=t.x*k;w+=k;}
      float o=w>0.?s/w:1.;vec3 q=texture2D(c,u).rgb;gl_FragColor=vec4(q*mix(vec3(1.),mix(vec3(.05,.045,.05),vec3(1.),o),.92),1.);}`);
    this.sh=mk({c:{value:null},z:{value:null},s:{value:new THREE.Vector3()},as:{value:1}},`varying vec2 u;uniform sampler2D c,z;uniform vec3 s;uniform float as;${N4}
      void main(){vec3 o=vec3(0.);if(s.z>0.){vec2 d=(s.xy-u)/24.;float j=ign(gl_FragCoord.xy),w=1.;vec2 q=u+d*j;for(int i=0;i<24;i++){if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))){float m=step(.99999,texture2D(z,q).r);vec2 e=(q-s.xy)*vec2(as,1.);o+=min(texture2D(c,q).rgb,vec3(3.))*m*exp(-dot(e,e)*9.)*w;}w*=.948;q+=d;}o*=s.z/24.;}gl_FragColor=vec4(o,1.);}`);
    this.dn=mk({c:{value:null},p:{value:new THREE.Vector2()},f:{value:0}},`varying vec2 u;uniform sampler2D c;uniform vec2 p;uniform float f;vec3 S(float x,float y){vec3 a=texture2D(c,u+vec2(x,y)*p).rgb;return f>.5?a/(1.+max(a.r,max(a.g,a.b))*.25):a;}
      void main(){vec3 a=S(0.,0.)*.125+(S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))*.125+(S(-2.,-2.)+S(2.,-2.)+S(-2.,2.)+S(2.,2.))*.03125+(S(-2.,0.)+S(2.,0.)+S(0.,2.)+S(0.,-2.))*.0625;gl_FragColor=vec4(a,1.);}`);
    this.up=mk({c:{value:null},b:{value:null},p:{value:new THREE.Vector2()}},`varying vec2 u;uniform sampler2D c,b;uniform vec2 p;vec3 S(float x,float y){return texture2D(c,u+vec2(x,y)*p).rgb;}
      void main(){vec3 a=S(0.,0.)*.25+(S(1.,0.)+S(-1.,0.)+S(0.,1.)+S(0.,-1.))*.125+(S(1.,1.)+S(-1.,1.)+S(1.,-1.)+S(-1.,-1.))*.0625;gl_FragColor=vec4(mix(texture2D(b,u).rgb,a,.62),1.);}`);
    this.fin=mk({c:{value:null},b:{value:null},sh:{value:null},shk:{value:0},t:{value:0},ex:{value:1.25},px:{value:new THREE.Vector2()}},`varying vec2 u;uniform sampler2D c,b,sh;uniform float t,ex,shk;uniform vec2 px;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
      void main(){vec2 q=u-.5;vec3 a=texture2D(c,u).rgb;vec3 n=(texture2D(c,u+vec2(px.x,0.)).rgb+texture2D(c,u-vec2(px.x,0.)).rgb+texture2D(c,u+vec2(0.,px.y)).rgb+texture2D(c,u-vec2(0.,px.y)).rgb)*.25;
        a=max(a+clamp((a-n)*.28,-.15,.15),0.);a=mix(a,texture2D(b,u).rgb,.075);{vec3 q=vec3(0.);for(int i=0;i<2;i++)for(int j=0;j<2;j++)q+=texture2D(sh,u+px*6.*(vec2(float(i),float(j))-.5)).rgb;a+=q*.25*shk*vec3(1.,.86,.66);}
        a*=ex*(1.-dot(q,q)*.55);a=aces(a);float l=dot(a,vec3(.2126,.7152,.0722));a=mix(vec3(l),a,1.06);
        a=mix(a*12.92,1.055*pow(max(a,1e-5),vec3(1./2.4))-.055,step(.0031308,a));
        float g=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(a+g*.022,1.);}`);
    this.pv=new THREE.Matrix4();this.pc=new THREE.Vector3();this.pm=Array.from({length:6},()=>new THREE.Matrix4());this.first=true;this.blur=true;this.fx=true;
  }
  size(w,h,samples){ for(const k of ['a','m','m2','at','bt','st'])this[k]?.dispose();this.lv?.forEach(t=>t.dispose());this.uv?.forEach(t=>t.dispose());
    const o={type:THREE.HalfFloatType,depthBuffer:false};this.a=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples});this.a.depthTexture=new THREE.DepthTexture(w,h);
    this.m=new THREE.WebGLRenderTarget(w,h,o);this.m2=new THREE.WebGLRenderTarget(w,h,o);this.at=new THREE.WebGLRenderTarget(w>>1,h>>1,{...o,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});this.bt=new THREE.WebGLRenderTarget(w>>1,h>>1,{...o,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});this.st=new THREE.WebGLRenderTarget(w>>2,h>>2,o);this.lv=[];this.uv=[];for(let i=0;i<6;i++){w=Math.max(2,w>>1);h=Math.max(2,h>>1);this.lv.push(new THREE.WebGLRenderTarget(w,h,o));this.uv.push(new THREE.WebGLRenderTarget(w,h,o));} }
  pass(m,t){this.quad.material=m;this.r.setRenderTarget(t);this.r.render(this.sc,this.cam);}
  render(scene,cam,cars,dt,time){
    const r=this.r;r.setRenderTarget(this.a);r.render(scene,cam);
    const V=cam.matrixWorldInverse.clone().setPosition(0,0,0),VP=new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,V),c=cam.position;
    let src=this.a.texture;
    const F=this.fin.uniforms;F.shk.value=0;
    if(this.fx){const ip=cam.projectionMatrixInverse,z=this.a.depthTexture,w=this.a.width,h=this.a.height;let U=this.ao.uniforms;U.z.value=z;U.ip.value.copy(ip);U.px.value.set(1/w,1/h);U.pr.value=cam.projectionMatrix.elements[5]*.5;this.pass(this.ao,this.at);this.bl.uniforms.a.value=this.at.texture;this.bl.uniforms.px.value.set(1/this.at.width,1/this.at.height);this.pass(this.bl,this.bt);
      U=this.ap.uniforms;U.c.value=src;U.a.value=this.bt.texture;U.z.value=z;U.ip.value.copy(ip);U.px.value.set(2/w,2/h);this.pass(this.ap,this.m2);src=this.m2.texture;
      const v=new THREE.Vector4(DISC.x,DISC.y,DISC.z,0).applyMatrix4(VP);U=this.sh.uniforms;const on=v.w>0?Math.max(0,1-Math.max(Math.abs(v.x/v.w),Math.abs(v.y/v.w))/1.9):0;U.s.value.set(v.x/v.w*.5+.5,v.y/v.w*.5+.5,on);U.as.value=w/h;U.c.value=src;U.z.value=z;this.pass(this.sh,this.st);F.sh.value=this.st.texture;F.shk.value=.42;}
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
