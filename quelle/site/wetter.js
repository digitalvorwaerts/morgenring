// Regen und Schneefall: ein Kasten voller Teilchen, der mit der Kamera wandert
import * as THREE from 'three';
export function initWeather(scene){
  const N=9000,B=[26,15,26],s=new Float32Array(N*4);for(let i=0;i<s.length;i++)s[i]=Math.random();
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);g.setAttribute('se',new THREE.InstancedBufferAttribute(s,4));
  const U={off:{value:new THREE.Vector3()},rel:{value:new THREE.Vector3(0,-9,0)},snow:{value:0},t:{value:0},lum:{value:.3}};
  const m=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,vertexShader:`attribute vec4 se;uniform vec3 off,rel;uniform float snow,t;varying vec2 u;varying float a;
    void main(){vec3 B=vec3(${B.map(v=>v.toFixed(1)).join(',')});vec3 p=se.xyz*B+off;if(snow>.5)p.xz+=vec2(sin(t*1.3+se.w*40.),cos(t*1.1+se.w*63.))*.35;p=mod(p-cameraPosition,B)-B*.5+cameraPosition;vec3 v=p-cameraPosition;float d=length(v);
      vec3 ax=snow>.5?normalize(rel*.35+vec3(0.,.001,0.)):normalize(rel);float L=snow>.5?.022+.0011*length(rel):clamp(length(rel)*.021,.22,.85);vec3 si=normalize(cross(v,ax));float w=snow>.5?.013+.013*se.w:.0042+.0009*d;
      p+=si*position.x*w+ax*(position.y-.5)*L*(.6+.8*se.w);u=vec2(position.x,position.y);a=smoothstep(.7,2.6,d)*smoothstep(13.,8.,d);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float snow,lum;varying vec2 u;varying float a;void main(){float k=snow>.5?smoothstep(1.,.25,length(vec2(u.x,u.y*2.-1.))):(1.-abs(u.x))*smoothstep(0.,.3,u.y)*smoothstep(1.,.7,u.y);gl_FragColor=vec4(vec3(snow>.5?1.5:1.15)*lum,k*a*(snow>.5?.85:.20));}`});
  const e=new THREE.Mesh(g,m);e.frustumCulled=false;e.renderOrder=10;e.visible=false;scene.add(e);let on=false;const last=new THREE.Vector3(),v=new THREE.Vector3(),w=new THREE.Vector3();
  return{set(E){on=E.wx==='regen'||E.wx==='schnee';e.visible=on;U.snow.value=E.wx==='schnee'?1:0;U.lum.value=Math.max(.035,E.lum*.42);},show(b){e.visible=b&&on;},
    update(cam,dt,car,drive){if(!on||!dt)return;U.t.value+=dt;w.set(1.6,U.snow.value?-1.7:-10.5,.9);U.off.value.addScaledVector(w,dt);for(const k of['x','y','z']){const b=B['xyz'.indexOf(k)];U.off.value[k]%=b;}
      if(drive)v.set(Math.sin(car.yaw)*car.vx,0,Math.cos(car.yaw)*car.vx);else v.set(0,0,0);U.rel.value.copy(w).sub(v);g.instanceCount=U.snow.value?7000:N;last.copy(cam.position);}};
}
