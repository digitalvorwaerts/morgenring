// Fahrphysik des Spielers (Einspurmodell mit Reifenkennlinie) und Gegner-KI
import * as T from './track.js';
const G=9.81,M=1320,IZ=1900,A=1.49,B=1.31,LB=A+B,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const TOP=[72,112,152,194,240,286,335];
export function newCar(i,ai){return{i,ai,x:0,y:0,z:0,yaw:0,vx:0,vy:0,r:0,s:0,lat:0,lap:0,prog:0,steer:0,spin:0,gear:1,rpm:1000,thr:0,brk:0,pitch:0,roll:0,pv:0,rv:0,ax:0,ay:0,slip:0,off:0,shift:0,best:0,laps:[],t0:0,done:0,bias:0,bv:0,tl:null,hit:0,scrape:0,wrong:0};}
export function place(c,s,lat){const q=T.pos(s,lat);Object.assign(c,{x:q.x,y:q.y,z:q.z,yaw:q.yaw,vx:0,vy:0,r:0,s:T.mod(s,T.LEN),lat,steer:0,bias:0,bv:0,tl:lat,gear:1,rpm:1000,pitch:0,roll:0,ax:0,ay:0,slip:0});}
const KL=1.6; // Seitenführung über der reinen Haftung: das Auto folgt der Lenkung auch bei Tempo
let GRIP=1;export const setGrip=g=>{GRIP=g;};
const mu=c=>{const l=Math.abs(c.lat);return GRIP*(l<6.6?1.86:l<7.7?1.5:.86);};
function gears(c,dt){const v=Math.abs(c.vx)*3.6;c.shift=Math.max(0,c.shift-dt);if(c.shift<=0){const r=v/TOP[c.gear-1];if(r>.965&&c.gear<7){c.gear++;c.shift=.11;c.up=1;}else if(c.gear>1&&v/TOP[c.gear-2]<.70){c.gear--;c.shift=.09;c.dn=1;}}
  const tgt=c.vx<-.5?1500+v*60:Math.max(1050+c.thr*(c.gear===1?3200*Math.max(0,1-v/40):0),v/TOP[c.gear-1]*8400);c.rpm+=(tgt-c.rpm)*Math.min(1,dt*16);}
export function drive(c,inp,h,hold){
  const v=c.vx,av=Math.abs(v),m=mu(c),down=1+Math.min(.55,av*av*.000085);
  c.thr+=(inp.thr-c.thr)*Math.min(1,h*14);c.brk+=(inp.brk-c.brk)*Math.min(1,h*16);
  // Lenkung: Einschlag auf das begrenzt, was die Vorderreifen bei dem Tempo umsetzen können
  const lim=Math.min(.62,Math.atan(LB*m*KL*G*down/Math.max(16,v*v))+.085+.05*Math.exp(-((av/48)**4))),beta=av>4?Math.atan2(c.vy-B*c.r,av):0;
  const want=clamp(inp.steer*lim-Math.sign(beta)*Math.max(0,Math.min(.5,Math.abs(beta))-.07)*-.6*Math.min(1,av/12),-.66,.66),rate=(Math.abs(inp.steer)<.05?7:6.5)*h/(1+av*.004);c.steer+=clamp(want-c.steer,-rate*1.0,rate*1.0);
  const rev=inp.brk>.1&&inp.thr<.1&&v<1.2;let Fx=0,Fb=0;
  if(hold){c.vx=c.vy=c.r=0;c.thr=inp.thr;gears(c,h);if(inp.thr>.1)c.rpm=3800+Math.sin(performance.now()/60)*350;return;}
  if(rev)Fx=v>-9?-c.brk*5200:0;else{Fx=c.shift>0?0:c.thr*Math.min(12800,500e3/Math.max(av,8));Fb=c.brk*M*G*1.32*Math.min(1,m*down)*(1-.42*Math.abs(inp.steer)*Math.min(1,av/12));if(v<-.3&&c.thr>.1)Fb=9000;}
  if(c.thr<.05&&!rev)Fb+=520+av*9;
  const dF=c.ax*M*.5/LB,W=M*G*down,Ff=clamp(W*B/LB-dF,1500,2e4),Fr=clamp(W*A/LB+dF,1500,2e4);
  const slipK=x=>Math.sin(1.45*Math.atan(9.5*x));
  let ay,al=0;const sg=Math.sign(v)||1,brakeF=Math.min(Fb,av*M/h)*sg;
  // Traktionskontrolle: Antriebskraft nur bis zur Haftgrenze
  const use=Math.min(1,Math.abs(c.ay)/(m*KL*G*down)),tc=(GRIP>.9?(Math.abs(c.steer)>.12?.82:.95):.80*Math.sqrt(Math.max(.10,1-use*use))*(c.slip>.03?.55:1));let drv=clamp(Fx,-m*Fr*.93,m*Fr*tc);if(inp.hb&&av>3)drv=0;
  const fxR=drv-brakeF*.4-(inp.hb?Math.min(4200,av*M/h)*sg:0),fxF=-brakeF*.6;
  if(av>3){const aF=Math.atan2(c.vy+A*c.r,av)-c.steer*sg,aR=Math.atan2(c.vy-B*c.r,av);
    const cf=Math.sqrt(Math.max(.5,1-(fxF/(m*Ff))**2)),cr=Math.sqrt(Math.max(.12,1-(fxR/(m*Fr))**2))*(inp.hb?.48:1);
    const yF=-m*KL*Ff*slipK(aF)*cf,yR=-m*KL*1.12*Fr*slipK(aR)*cr;ay=(yF*Math.cos(c.steer)+yR)/M;al=(A*yF*Math.cos(c.steer)-B*yR)/IZ;c.slip=Math.max(Math.abs(aR)-.115,(Math.abs(aF)-.19)*.6,0);
    // ESP: dämpft Gierrate über dem Soll
    const rT=v*Math.tan(c.steer)/(LB+.0005*v*v);if(!inp.hb&&Math.abs(c.r)>Math.abs(rT)&&av>10)al-=(c.r-rT)*2.6;
    if(!inp.hb&&av>8){const e=Math.abs(aR)-.12;if(e>0)al+=Math.sign(aR)*Math.min(e,.35)*70-c.r*Math.min(1,e*8)*2.5;} // fängt das ausbrechende Heck
  }else{const rT=v*Math.tan(c.steer)/LB;ay=0;c.r+=(rT-c.r)*Math.min(1,h*18);c.vy*=Math.exp(-h*14);c.slip=0;}
  if(inp.hb&&av>5)c.slip=Math.max(c.slip,.12);
  const grade=Math.sin(T.at(T.PITCH,c.s))*G*Math.cos(c.yaw-T.yawAt(c.s)),off=Math.abs(c.lat)>7.6;
  let ax=(drv-brakeF-(inp.hb?Math.min(4200,av*M/h)*sg:0)-.46*v*av-(off?Math.min(3400,av*400)*sg:0))/M-grade*(av>.6||c.thr>.05?1:0);
  if(Math.abs(brakeF)>4000&&c.brk>.7&&av>8)c.slip=Math.max(c.slip,.02);
  c.ax+=(ax-c.ax)*Math.min(1,h*20);c.ay+=(ay-c.ay)*Math.min(1,h*20);
  c.vx+=(ax+c.vy*c.r)*h;if(av>3){c.vy+=(ay-v*c.r)*h;c.r+=al*h;}if(!rev&&c.thr<.05&&Math.abs(c.vx)<.12)c.vx=0;
  c.yaw+=c.r*h;const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw);c.x+=(sn*c.vx+cs*c.vy)*h;c.z+=(cs*c.vx-sn*c.vy)*h;
  gears(c,h);c.spin+=c.vx/.38*h;loc(c);
}
export function loc(c){const p=T.project(c.x,c.z,c.s);const d=T.wrapS(p.s-c.s);if(c.s+d>=T.LEN)c.lap++;else if(c.s+d<0)c.lap--;c.s=p.s;c.lat=p.lat;c.prog=c.lap*T.LEN+c.s;c.y=T.at(T.Y,c.s);
  c.off=Math.abs(c.lat)>7.65?1:0;c.kerb=Math.abs(Math.abs(c.lat)-6.95)<.75?1:0;}
export function rails(c){ // Leitplanken
  const y=T.yawAt(c.s),rel=T.wrapA(c.yaw-y),ext=Math.abs(Math.cos(rel))*1.08+Math.abs(Math.sin(rel))*2.25,lim=T.RAIL-ext;c.scrape=Math.max(0,c.scrape-.05);
  if(Math.abs(c.lat)<=lim)return 0;const sd=Math.sign(c.lat),ov=Math.abs(c.lat)-lim;c.x-=Math.cos(y)*sd*ov;c.z+=Math.sin(y)*sd*ov;c.lat-=sd*ov;
  let vl=c.vx*Math.sin(rel)+c.vy*Math.cos(rel),vs=c.vx*Math.cos(rel)-c.vy*Math.sin(rel);const imp=vl*sd;if(imp<=0)return 0;
  vl=-vl*.22;vs*=1-Math.min(.35,imp*.018+.002);c.vx=vs*Math.cos(rel)+vl*Math.sin(rel);c.vy=-vs*Math.sin(rel)+vl*Math.cos(rel);
  const al=Math.abs(rel)>Math.PI/2?T.wrapA(rel-Math.PI):rel;c.r=c.r*.4-al*Math.min(2.4,imp*.35);c.scrape=Math.min(1,.3+imp*.12);c.side=sd;return imp;}
export function aiStep(c,cars,h,level,hold){
  const skill=[.86,.93,.985][level]*(1-c.i*.007);if(hold){c.rpm=3600+Math.sin(performance.now()/70+c.i)*500;return;}
  let v=T.at(T.VT,c.s+c.vx*.12)*Math.sqrt(GRIP)*Math.sqrt(skill)*skill**.5,tg=T.at(T.LINE,c.s+c.vx*.55);
  if(c.vx<14)tg=c.lat+(tg-c.lat)*.25;
  let best=1e9;for(const o of cars){if(o===c)continue;const d=T.wrapS(o.s-c.s);const ov=o.lat-c.lat;
    if(d>-3.5&&d<9+Math.max(0,c.vx-o.vx)*2.2+c.vx*.2&&Math.abs(o.lat)<9){ // Hindernis voraus
      const side=o.lat>0?-1:1,room=2.65;if(Math.abs(tg-o.lat)<room&&d<best){best=d;tg=o.lat+(Math.abs(ov)>1.6?-Math.sign(ov):side)*room;if(Math.abs(tg)>5.4)tg=o.lat-Math.sign(tg)*room;}
      if(Math.abs(ov)<2.05&&d>0)v=Math.min(v,Math.max(o.vx,0)+Math.max(-4,(d-6.2)*1.5));}}
  tg=clamp(tg,-5.4,5.4);const me=cars[0],gap=c.prog-me.prog;v*=1-clamp((gap-60)/2600,-.045,.06); // leichte Gummiband-Anpassung
  const a=clamp((v-c.vx)*3,-12.5,Math.min(8.4*(level*.06+.92),330/Math.max(c.vx,5)));c.vx=Math.max(0,c.vx+a*h);c.ax+=(a-c.ax)*Math.min(1,h*8);c.thr=a>0?1:0;c.brk=a<-2.5?1:0;
  c.tl+=(tg-c.tl)*Math.min(1,h*1.6);const vl=clamp((c.tl-c.lat)*2.2,-1,1)*Math.min(3.2,c.vx*.16);c.bv+=(vl-c.bv)*Math.min(1,h*5);c.lat=clamp(c.lat+(c.bv+c.bias)*h,-11,11);c.bias*=Math.exp(-h*3);
  const k=T.at(T.K,c.s),ds=c.vx*h/(1-c.lat*k);c.s+=ds;if(c.s>=T.LEN){c.s-=T.LEN;c.lap++;}c.prog=c.lap*T.LEN+c.s;
  const q=T.pos(c.s,c.lat);c.x=q.x;c.y=q.y;c.z=q.z;const dy=Math.atan2(c.bv+c.bias*.3,Math.max(c.vx,6));const yo=c.yaw;c.yaw=q.yaw+dy;c.r=T.wrapA(c.yaw-yo)/h;c.ay+=(c.vx*c.vx*k-c.ay)*Math.min(1,h*8);c.steer=clamp(k*LB*1.3+dy*.5,-.5,.5);c.spin+=c.vx/.38*h;c.slip=0;c.off=0;gears(c,h);}
export function bump(p,cars){let I=0; // Spieler gegen Gegner, je drei Kreise pro Wagen
  for(const o of cars){if(o===p)continue;const dx=o.x-p.x,dz=o.z-p.z;if(dx*dx+dz*dz>30)continue;
    for(const a of[-1.35,0,1.35])for(const b of[-1.35,0,1.35]){const ax=p.x+Math.sin(p.yaw)*a,az=p.z+Math.cos(p.yaw)*a,bx=o.x+Math.sin(o.yaw)*b,bz=o.z+Math.cos(o.yaw)*b;let nx=bx-ax,nz=bz-az;const d=Math.hypot(nx,nz);if(d>=2.06||d<.01)continue;nx/=d;nz/=d;const ov=2.06-d;
      p.x-=nx*ov*.6;p.z-=nz*ov*.6;const y=T.yawAt(o.s),nl=nx*Math.cos(y)-nz*Math.sin(y),ns=nx*Math.sin(y)+nz*Math.cos(y);o.lat+=nl*ov*.4;o.s=Math.max(0,o.s+ns*ov*.4);
      const pvx=Math.sin(p.yaw)*p.vx+Math.cos(p.yaw)*p.vy,pvz=Math.cos(p.yaw)*p.vx-Math.sin(p.yaw)*p.vy,ovx=Math.sin(o.yaw)*o.vx,ovz=Math.cos(o.yaw)*o.vx;const rel=(pvx-ovx)*nx+(pvz-ovz)*nz;if(rel<=0)continue;const J=rel*.6;I=Math.max(I,rel);
      const X=pvx-nx*J,Z=pvz-nz*J;p.vx=X*Math.sin(p.yaw)+Z*Math.cos(p.yaw);p.vy=X*Math.cos(p.yaw)-Z*Math.sin(p.yaw);p.r+=clamp((a*(-(nx*Math.cos(p.yaw)-nz*Math.sin(p.yaw)))*J)*.12,-.7,.7);o.vx=Math.max(0,o.vx+ns*J*.8);o.bias=clamp(o.bias+nl*J*.8,-5,5);p.hx=(ax+bx)/2;p.hz=(az+bz)/2;}}
  if(I)loc(p);return I;}
