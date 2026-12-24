// Lenken durch Neigen des Handys, wie ein Lenkrad gehalten
const D=Math.PI/180,IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let perms,raw=0,zero=0,val=0,last=-1e9,lastO=-1e9,on=false;
export const info={frei:'?',browser:'-',n:0,quelle:'-'};
export const supported=()=>matchMedia('(pointer:coarse)').matches;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const refresh=async()=>{try{info.frei=perms?.state?String(await perms.state('motion')):'unbekannt';}catch{info.frei='unbekannt';}};
const boot=(async()=>{try{perms=await window.claude?.use?.('permissions')??null;}catch{perms=null;}await refresh();})();
const scr=()=>screen.orientation?.angle??window.orientation??0;
const fromUp=(ux,uy,t)=>Math.asin(Math.max(-1,Math.min(1,ux*Math.cos(t*D)-uy*Math.sin(t*D))))/D;
export function angle(beta,gamma,screenDeg){return fromUp(-Math.cos(beta*D)*Math.sin(gamma*D),Math.sin(beta*D),screenDeg);} // Grad, links positiv
function got(a,q){raw=a;last=performance.now();info.n++;info.quelle=q;}
function onO(e){if(e.beta==null||e.gamma==null)return;lastO=performance.now();got(angle(e.beta,e.gamma,scr()),'Lage');}
let gx=0,gy=0;
function onM(e){const a=e.accelerationIncludingGravity;if(a?.x==null||performance.now()-lastO<500)return; // Ersatz für Geräte ohne Gyroskop
  const s=IOS?-1:1,l=Math.hypot(a.x,a.y,a.z)||1;gx+=(s*a.x/l-gx)*.35;gy+=(s*a.y/l-gy)*.35;got(fromUp(gx,gy,scr()),'Beschleunigung');}
function listen(){if(on)return;on=true;addEventListener('deviceorientation',onO);addEventListener('devicemotion',onM);}
export const alive=()=>performance.now()-last<1000;
// Ein Schritt je Fingertipp. Ergebnis: ok | app | denied | again | silent
export async function step(){
  if(alive())return'ok';
  if(info.frei==='?'){await Promise.race([boot,wait(6000)]);if(info.frei==='?')info.frei='unbekannt';if(IOS&&info.frei==='granted')return'again';}
  if(info.frei==='unavailable')return'app';
  if(info.frei==='denied'){await refresh();if(info.frei==='denied')return'denied';}
  if(perms&&info.frei!=='granted'){try{sessionStorage.setItem('mr_tilt','1');}catch{}
    try{await perms.request(['motion']);}catch{}await refresh();if(info.frei==='denied')return'denied';if(info.frei==='unavailable')return'app';return'again';}
  // ab hier ohne vorheriges await, damit iOS den Tipp als Auslöser anerkennt
  const q=[window.DeviceMotionEvent,window.DeviceOrientationEvent].filter(x=>typeof x?.requestPermission==='function').map(x=>x.requestPermission());
  if(q.length){const r=await Promise.race([Promise.allSettled(q),wait(20000)]);info.browser=r?r.map(x=>x.value??'abgelehnt').join('/'):'keine Antwort';}else info.browser='ohne Abfrage';
  listen();for(let i=0;i<20;i++){if(alive())return'ok';await wait(100);}
  return'silent';
}
export function center(){zero=Math.max(-25,Math.min(25,raw));}
export const degrees=()=>raw-zero;
export function steer(dt){if(!alive()){val*=Math.exp(-dt*6);return val;}
  const a=raw-zero,m=Math.max(0,Math.abs(a)-1.2)/26,t=Math.sign(a)*Math.min(1,m)**1.15;val+=(t-val)*(1-Math.exp(-dt*18));return val;}
