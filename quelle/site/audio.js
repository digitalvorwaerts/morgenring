// Motor, Reifen und Wind werden vollständig synthetisiert
let C,out,E=null,on=true;
function loop(rpm,rough){const sr=C.sampleRate,rev=60/rpm,cyc=rev*2,n=Math.round(cyc*6*sr),b=C.createBuffer(1,n,sr),d=b.getChannelData(0),order=[0,1,2,3,4,5,6,7].map(i=>i/8+(i%2?.012:0));
  for(let c=0;c<6;c++)order.forEach((o,k)=>{const t0=(c+o)*cyc*sr,amp=.75+.25*Math.sin(k*2.4)+(Math.random()-.5)*rough;for(let i=0;i<sr*.03;i++){const t=i/sr,x=amp*(Math.exp(-t*210)*Math.sin(2*Math.PI*118*t)+.55*Math.exp(-t*330)*Math.sin(2*Math.PI*310*t+k)+.3*Math.exp(-t*480)*Math.sin(2*Math.PI*820*t)+(Math.random()-.5)*rough*Math.exp(-t*260));d[Math.floor(t0+i)%n]+=x;}});
  let m=0;for(const x of d)m=Math.max(m,Math.abs(x));for(let i=0;i<n;i++)d[i]/=m;return b;}
const src=(b,to)=>{const s=C.createBufferSource();s.buffer=b;s.loop=true;s.connect(to);s.start();return s;};
const gain=(v,to)=>{const g=C.createGain();g.gain.value=v;g.connect(to);return g;},filt=(t,f,q,to)=>{const g=C.createBiquadFilter();g.type=t;g.frequency.value=f;g.Q.value=q;g.connect(to);return g;};
export function start(){if(C){C.resume();return;}try{C=new AudioContext();}catch{return;}
  const cp=C.createDynamicsCompressor();cp.threshold.value=-16;cp.connect(C.destination);out=gain(on?.8:0,cp);
  const nb=C.createBuffer(1,C.sampleRate*2,C.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const mk=(vol)=>{const g=gain(0,out),lp=filt('lowpass',900,.7,g),ws=C.createWaveShaper();const cv=new Float32Array(1025);for(let i=0;i<1025;i++){const x=i/512-1;cv[i]=Math.tanh(x*2.6);}ws.curve=cv;ws.connect(lp);const a=gain(.6,ws),b=gain(.5,ws);return{g,lp,a,b,A:src(loop(2600,.35),a),B:src(loop(6200,.2),b),vol};};
  E={p:mk(.5),o:mk(.32)};E.pan=C.createStereoPanner();E.o.g.disconnect();E.o.g.connect(E.pan);E.pan.connect(out);
  const n=(t,f,q)=>{const g=gain(0,out),fl=filt(t,f,q,g);src(nb,fl).playbackRate.value=.7+Math.random()*.4;return{g,fl};};E.wind=n('bandpass',500,.4);E.sq=n('bandpass',1150,7);E.sq2=n('bandpass',1720,9);E.roll=n('lowpass',260,.5);E.dirt=n('bandpass',700,.6);E.scr=n('bandpass',2600,2);E.rain=n('highpass',1800,.3);E.rainK=0;E.nb=nb;}
const set=(p,v,t=.04)=>p.setTargetAtTime(v,C.currentTime,t);
function eng(e,rpm,thr,vol){const w=Math.min(1,Math.max(0,(rpm-3000)/3600));set(e.A.playbackRate,rpm/2600,.02);set(e.B.playbackRate,rpm/6200,.02);set(e.a.gain,(1-w)*.75+.1);set(e.b.gain,w*.7+.02);set(e.lp.frequency,380+rpm*.22+thr*rpm*.62);set(e.g.gain,vol*e.vol*(.42+.58*thr)*(.55+.45*rpm/8400));}
export function update(c,op,cam,run){if(!E)return;const v=Math.abs(c.vx),k=run?1:0;eng(E.p,c.rpm,c.thr,k);set(E.wind.g.gain,k*Math.min(.32,v*v*.00006));set(E.wind.fl.frequency,300+v*11);const s=Math.min(1,c.slip*5)*(c.off?0:1)*Math.min(1,v/8);set(E.sq.g.gain,k*s*.42);set(E.sq2.g.gain,k*s*.2);set(E.sq.fl.frequency,980+v*4+c.slip*400);set(E.roll.g.gain,k*Math.min(.28,v*.006)*(c.kerb?1.9:1));set(E.dirt.g.gain,k*(c.off?Math.min(.4,v*.02):0));set(E.rain.g.gain,E.rainK*(.05+Math.min(.1,v*.0012))*k,.2);set(E.scr.g.gain,k*c.scrape*Math.min(.5,v*.02));
  let b=null,bd=60;for(const o of op){const d=Math.hypot(o.x-c.x,o.z-c.z);if(o!==c&&d<bd){bd=d;b=o;}}if(b){eng(E.o,b.rpm,b.thr,k*(1-bd/60)**1.6);const e=cam.matrixWorld.elements;set(E.pan.pan,Math.max(-1,Math.min(1,((b.x-c.x)*e[0]+(b.z-c.z)*e[2])/10)));}else set(E.o.g.gain,0);}
export function hit(v){if(!E)return;const s=C.createBufferSource();s.buffer=E.nb;s.playbackRate.value=.35;const g=gain(Math.min(.9,.12+v*.07),out),f=filt('lowpass',700+v*70,.6,g);s.connect(f);g.gain.setTargetAtTime(0,C.currentTime+.02,.07);s.start(0,Math.random());s.stop(C.currentTime+.6);}
export function beep(f,d=.16){if(!E)return;const o=C.createOscillator(),g=gain(.16,out);o.frequency.value=f;o.type='triangle';o.connect(g);g.gain.setTargetAtTime(0,C.currentTime+d,.03);o.start();o.stop(C.currentTime+d+.2);}
export function mute(){on=!on;if(E)set(out.gain,on?.8:0);return on;}
export function pause(p){if(C)p?C.suspend():C.resume();}
export function rain(k){if(E)E.rainK=k;}
