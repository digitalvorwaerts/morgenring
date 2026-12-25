// Motor, Reifen und Wind werden vollständig synthetisiert
let C,out,E=null,on=true;
// V8 mit Kreuzkurbelwelle, Zündfolge 1-8-4-3-6-5-7-2: je Zylinderbank ungleiche Abstände (90/180/270/180 Grad), daraus entsteht das Blubbern
const FIRE=[[0,0,1],[90,1,.86],[180,1,1.07],[270,0,.90],[360,1,.97],[450,0,1.1],[540,0,.84],[630,1,1.02]];
function loop(rpm,cyc,rough){const sr=C.sampleRate,T=120/rpm,n=Math.round(T*cyc*sr),b=C.createBuffer(1,n,sr),d=b.getChannelData(0),deg=720/(T*sr);
  for(let c=0;c<cyc;c++)for(const[a,bank,k]of FIRE){const amp=k*(1+(Math.random()-.5)*rough)*(bank?.80:1),o=((c*720+a+(bank?7:0)+(Math.random()-.5)*rough*9)/deg)|0,L=Math.min(n,(300/deg)|0);let z=0;
    for(let i=0;i<L;i++){const p=i*deg,ms=i/sr*1000,e=Math.exp(-p/58);z+=(Math.random()*2-1-z)*.45;const x=(1-Math.exp(-ms/.22))*e-.42*Math.exp(-(((p-135)/46)**2))+z*.42*e*(1-Math.exp(-p/10));d[(o+i)%n]+=amp*x;}}
  let s=0,m=0;for(const x of d)s+=x;s/=n;for(let i=0;i<n;i++){d[i]-=s;m=Math.max(m,Math.abs(d[i]));}for(let i=0;i<n;i++)d[i]/=m;return b;}
// Auspuffanlage als feste Resonanzen: bleibt bei jeder Drehzahl gleich, der Motor klingt dadurch groß statt piepsig
function auspuff(){const sr=C.sampleRate,n=sr*.16|0,b=C.createBuffer(1,n,sr),d=b.getChannelData(0);for(const[f,a,q]of[[58,.42,34],[92,.62,38],[148,.72,46],[231,.86,60],[355,.84,80],[540,.74,115],[830,.55,160],[1350,.36,230],[2300,.20,340]])for(let i=0;i<n;i++){const t=i/sr;d[i]+=a*Math.exp(-t*q)*Math.sin(6.28318*f*t+f);}
  for(const[t,a]of[[.0061,-.5],[.0113,.38],[.0187,-.3],[.0274,.2]]){const o=t*sr|0;for(let i=n-1;i>=o;i--)d[i]+=a*d[i-o]*.6;}d[0]+=2.2;let e=0;for(const x of d)e+=x*x;e=Math.sqrt(e);for(let i=0;i<n;i++)d[i]/=e;return b;}
const src=(b,to)=>{const s=C.createBufferSource();s.buffer=b;s.loop=true;s.connect(to);s.start();return s;};
const gain=(v,to)=>{const g=C.createGain();g.gain.value=v;g.connect(to);return g;},filt=(t,f,q,to)=>{const g=C.createBiquadFilter();g.type=t;g.frequency.value=f;g.Q.value=q;g.connect(to);return g;};
export function start(){if(C){C.resume();return;}try{C=new AudioContext();}catch{return;}
  const cp=C.createDynamicsCompressor();cp.threshold.value=-16;cp.connect(C.destination);out=gain(on?.8:0,cp);
  const nb=C.createBuffer(1,C.sampleRate*2,C.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const LA=loop(1700,14,.30),LB=loop(4600,30,.20),IR=auspuff(),cv=new Float32Array(2049);for(let i=0;i<2049;i++){const x=i/1024-1;cv[i]=Math.tanh(x*2.2+.18)-Math.tanh(.18);}
  const mk=(vol)=>{const g=gain(0,out),lo=filt('lowshelf',130,.7,g),lp=filt('lowpass',900,.5,lo),hp=filt('highpass',34,.6,lp),cn=C.createConvolver(),ws=C.createWaveShaper();lo.gain.value=3;cn.normalize=false;cn.buffer=IR;const rau=C.createWaveShaper(),c2=new Float32Array(2049);for(let i=0;i<2049;i++){const x=(i/1024-1)*3;c2[i]=(Math.tanh(x*1.5)+.18*Math.tanh(x*x*1.2))*.5;}rau.curve=c2;rau.oversample='2x';const vor=gain(.16,rau),mix=gain(.42,hp);cn.connect(vor);rau.connect(mix);ws.curve=cv;ws.oversample='2x';ws.connect(cn);const dry=gain(.06,hp);ws.connect(dry);const dr=gain(1,ws),a=gain(.8,dr),b=gain(.2,dr);return{g,lp,dr,dry,vor,a,b,ws,A:src(LA,a),B:src(LB,b),vol,thr:0,gear:1,cut:0};};
  E={p:mk(1.25),o:mk(.68)};E.pan=C.createStereoPanner();E.o.g.disconnect();E.o.g.connect(E.pan);E.pan.connect(out);
  const n=(t,f,q)=>{const g=gain(0,out),fl=filt(t,f,q,g);src(nb,fl).playbackRate.value=.7+Math.random()*.4;return{g,fl};};E.wind=n('bandpass',500,.4);E.sq=n('bandpass',1150,7);E.sq2=n('bandpass',1720,9);E.roll=n('lowpass',260,.5);E.dirt=n('bandpass',700,.6);E.scr=n('bandpass',2600,2);E.rain=n('highpass',1800,.3);E.spl=n('bandpass',1150,.45);E.spk=0;E.rainK=0;E.nb=nb;}
const set=(p,v,t=.04)=>p.setTargetAtTime(v,C.currentTime,t);
const KL=.74; // Klangdrehzahl unter der Anzeige: großvolumig statt hochdrehend
function knall(e,when,v){const s=C.createBufferSource();s.buffer=E.nb;s.playbackRate.value=.5+Math.random()*.35;const g=C.createGain();g.connect(e.ws);g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(v,when+.0015);g.gain.setTargetAtTime(0,when+.004,.011+Math.random()*.012);s.connect(g);s.start(when,Math.random()*1.5);s.stop(when+.14);}
function eng(e,c,vol){const rpm=c.rpm*KL,now=C.currentTime,thr=c.thr,w=Math.min(1,Math.max(0,(rpm-2100)/1900)),x=c.rpm/8400;
  if(c.gear>e.gear&&vol>.1){e.cut=now+.075;knall(e,now+.07,1.5);}else if(c.gear<e.gear&&vol>.1&&x>.4)knall(e,now+.03,.8);e.gear=c.gear; // Zündaussetzer und Schlag beim Schalten
  if(e.thr>.55&&thr<.3&&x>.5&&vol>.1&&now>(e.kn||0)){e.kn=now+.9;const n=2+Math.random()*5|0;let q=now+.07;for(let i=0;i<n;i++){knall(e,q,.6+Math.random()*1.0);q+=.045+Math.random()*.13;}}e.thr+=(thr-e.thr)*.25;
  const wob=1+Math.sin(now*7.3)*.006*(1-x)+Math.sin(now*2.9)*.005*(1-x),cut=now<e.cut?.25:1;
  set(e.A.playbackRate,rpm/1700*wob,.018);set(e.B.playbackRate,rpm/4600*wob,.018);set(e.a.gain,Math.cos(w*1.5708));set(e.b.gain,Math.sin(w*1.5708));set(e.dr.gain,(.75+1.9*thr+.7*x)*cut,.012);set(e.dry.gain,.03+.07*thr);set(e.vor.gain,.11+.17*thr);set(e.lp.frequency,520+rpm*.16+thr*(1500+rpm*.55));set(e.g.gain,vol*e.vol*(.58+.42*thr)*(.80+.20*x));}
export function update(c,op,cam,run){if(!E)return;const v=Math.abs(c.vx),k=run?1:0;eng(E.p,c,k);set(E.wind.g.gain,k*Math.min(.32,v*v*.00006));set(E.wind.fl.frequency,300+v*11);const s=Math.min(1,c.slip*5)*(c.off?0:1)*Math.min(1,v/8);set(E.sq.g.gain,k*s*.42);set(E.sq2.g.gain,k*s*.2);set(E.sq.fl.frequency,980+v*4+c.slip*400);set(E.roll.g.gain,k*Math.min(.28,v*.006)*(c.kerb?1.9:1));set(E.dirt.g.gain,k*(c.off?Math.min(.4,v*.02):0));set(E.rain.g.gain,E.rainK*(.05+Math.min(.1,v*.0012))*k,.2);set(E.scr.g.gain,k*c.scrape*Math.min(.5,v*.02));
  let b=null,bd=60;for(const o of op){const d=Math.hypot(o.x-c.x,o.z-c.z);if(o!==c&&d<bd){bd=d;b=o;}}if(b){eng(E.o,b,k*(1-bd/60)**1.6);const e=cam.matrixWorld.elements;set(E.pan.pan,Math.max(-1,Math.min(1,((b.x-c.x)*e[0]+(b.z-c.z)*e[2])/10)));}else set(E.o.g.gain,0);}
export function hit(v){if(!E)return;const s=C.createBufferSource();s.buffer=E.nb;s.playbackRate.value=.35;const g=gain(Math.min(.9,.12+v*.07),out),f=filt('lowpass',700+v*70,.6,g);s.connect(f);g.gain.setTargetAtTime(0,C.currentTime+.02,.07);s.start(0,Math.random());s.stop(C.currentTime+.6);}
export function beep(f,d=.16){if(!E)return;const o=C.createOscillator(),g=gain(.16,out);o.frequency.value=f;o.type='triangle';o.connect(g);g.gain.setTargetAtTime(0,C.currentTime+d,.03);o.start();o.stop(C.currentTime+d+.2);}
export function mute(){on=!on;if(E)set(out.gain,on?.8:0);return on;}
export function pause(p){if(C)p?C.suspend():C.resume();}
// Wasser am Radkasten: schnell da, langsamer Ausklang
export function splash(k){if(!E)return;const auf=k>E.spk;E.spk=k;set(E.spl.g.gain,Math.min(.55,k*.75),auf?.012:.11);set(E.spl.fl.frequency,700+900*Math.min(1,k),.05);}
export function rain(k){if(E)E.rainK=k;}
