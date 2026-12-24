// Strecke: Mittellinie, Höhenprofil, Gelände, Ideallinie
export const HALF = 6.5, RAIL = 12.5;
const P = [[-300,-262],[-150,-272],[20,-275],[230,-262],[385,-190],[425,-60],[345,45],[215,55],[120,130],[185,235],[330,262],[395,350],[290,445],[90,420],[-55,315],[-45,165],[-130,60],[-255,95],[-320,215],[-440,235],[-520,120],[-505,-60],[-430,-205]];
const cr = (a,b,c,d,t) => .5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
let raw = [];
for (let i=0;i<P.length;i++) for (let k=0;k<60;k++) {
  const g=j=>P[(i+j+P.length)%P.length], t=k/60;
  raw.push([cr(g(-1)[0],g(0)[0],g(1)[0],g(2)[0],t), cr(g(-1)[1],g(0)[1],g(1)[1],g(2)[1],t)]);
}
function resample(pts, n) {
  const d=[0]; for (let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length]; d.push(d[i]+Math.hypot(b[0]-a[0],b[1]-a[1]));}
  const L=d[pts.length], out=[]; let j=0;
  for (let i=0;i<n;i++){const s=i*L/n; while(d[j+1]<s) j++; const t=(s-d[j])/(d[j+1]-d[j]),a=pts[j],b=pts[(j+1)%pts.length]; out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  return [out,L];
}
let [pts] = resample(raw, 1600);
for (let it=0; it<160; it++) pts = pts.map((p,i)=>{const a=pts[(i+1599)%1600],b=pts[(i+1)%1600];return [(a[0]+b[0]+2*p[0])/4,(a[1]+b[1]+2*p[1])/4];});
let L; [pts,L] = resample(pts,1600);
export const N = 1600, LEN = Math.round(L/4)*4, DS = LEN/N;
{ const k=LEN/L; pts = pts.map(p=>[p[0]*k,p[1]*k]); }
const F = () => new Float32Array(N);
export const X=F(),Y=F(),Z=F(),TX=F(),TZ=F(),YAW=F(),K=F(),LINE=F(),VT=F(),PITCH=F();
const T=2*Math.PI;
for (let i=0;i<N;i++){ const u=i/N*T; X[i]=pts[i][0]; Z[i]=pts[i][1]; Y[i]=9*Math.sin(u+2.6)+5*Math.sin(2*u+.4)+2.2*Math.sin(4*u+1)+16; }
for (let i=0;i<N;i++){ const a=(i+N-1)%N,b=(i+1)%N; let x=X[b]-X[a],z=Z[b]-Z[a]; const l=Math.hypot(x,z); TX[i]=x/l;TZ[i]=z/l;YAW[i]=Math.atan2(x,z); PITCH[i]=(Y[b]-Y[a])/(2*DS); }
export const wrapA = a => a-T*Math.round(a/T);
{ const k=F(); for (let i=0;i<N;i++) k[i]=wrapA(YAW[(i+3)%N]-YAW[(i+N-3)%N])/(6*DS);
  for (let i=0;i<N;i++){let s=0;for(let j=-4;j<=4;j++)s+=k[(i+j+N)%N];K[i]=s/9;} }
export const mod = (a,n) => ((a%n)+n)%n;
export const wrapS = d => d-LEN*Math.round(d/LEN);
export function at(arr, s) { const f=mod(s,LEN)/DS, i=Math.floor(f)%N, t=f-Math.floor(f); return arr[i]+(arr[(i+1)%N]-arr[i])*t; }
export function yawAt(s) { const f=mod(s,LEN)/DS, i=Math.floor(f)%N, t=f-Math.floor(f); return YAW[i]+wrapA(YAW[(i+1)%N]-YAW[i])*t; }
export function pos(s, lat, o={}) { const y=yawAt(s); o.x=at(X,s)+Math.cos(y)*lat; o.z=at(Z,s)-Math.sin(y)*lat; o.y=at(Y,s); o.yaw=y; return o; }
// Projektion eines Punkts auf die Strecke, Suche rund um s0
export function project(x,z,s0,span=14) {
  let i0=Math.round(mod(s0,LEN)/DS),bi=0,bd=1e9;
  for(let j=-span;j<=span;j++){const i=mod(i0+j,N),d=(X[i]-x)**2+(Z[i]-z)**2;if(d<bd){bd=d;bi=i;}}
  const dx=x-X[bi],dz=z-Z[bi]; const along=dx*TX[bi]+dz*TZ[bi];
  const s=mod(bi*DS+along,LEN), y=yawAt(s), cx=at(X,s), cz=at(Z,s);
  return {s, lat:(x-cx)*Math.cos(y)-(z-cz)*Math.sin(y)};
}
const near=[0,0];
export function nearest(x,z) { let b=1e9,k=0; for(let i=0;i<N;i+=4){const d=(X[i]-x)**2+(Z[i]-z)**2;if(d<b){b=d;k=i;}}
  if(b<14400){const c=k;for(let j=c-4;j<=c+4;j++){const i=mod(j,N),d=(X[i]-x)**2+(Z[i]-z)**2;if(d<b){b=d;k=i;}}}
  near[0]=Math.sqrt(b);near[1]=k;return near; }
// Rauschen für die Hügel
const h2=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);};
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return (h2(i,j)*(1-f)+h2(i+1,j)*f)*(1-g)+(h2(i,j+1)*(1-f)+h2(i+1,j+1)*f)*g;};
export const fbm=(x,y)=>vn(x,y)*.55+vn(x*2.1+7,y*2.1)*.28+vn(x*4.3,y*4.3+3)*.17;
export const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
// See im Inneren des Kurses und Bergkette ringsum
export const LAKE={x:120,z:-138,rx:190,rz:98,y:7};
export function lakeE(x,z){const a=(x-LAKE.x)/LAKE.rx,b=(z-LAKE.z)/LAKE.rz;return Math.hypot(a,b)*(1+(fbm(x*.017+31,z*.017)-.5)*.75);}
const ridge=(x,y)=>{let s=0,a=.55,f=1;for(let i=0;i<5;i++){const v=1-Math.abs(2*vn(x*f+i*7.3,y*f+i*3.1)-1);s+=a*v*v;a*=.48;f*=2.07;}return s;};
export function height(x,z,n=nearest(x,z)) {
  const d=n[0], r=Math.hypot(x+40,z-80), a=Math.atan2(z-80,x+40);
  let base=2+fbm(x*.0052+3,z*.0052)*40+ridge(x*.0045+9,z*.0045)*10;
  const far=smooth(560,1300,r); base+=far*(30+ridge(x*.00165+2,z*.00165+5)*330*(.72+.28*Math.sin(a*3+1)));
  const w=smooth(14,95,d); let h=Y[n[1]]*(1-w)+base*w+ (d>14? (fbm(x*.05,z*.05)-.5)*1.4*smooth(14,30,d):0);
  if(r<520){const e=lakeE(x,z);if(e<2.1){const k=(1-smooth(1.02,2.05,e))*smooth(14.5,33,d);h=h*(1-k)+(LAKE.y+(e-1)*(e<1?15:26))*k;}}
  return h;
}
// Ideallinie: Krümmung durch wiederholtes Glätten minimieren
{ const M=400,q=new Float32Array(M),LIM=4.7; const st=N/M;
  for(let it=0;it<2600;it++) for(let a=0;a<M;a++){ const i=a*st,g=(j)=>{const b=(a+j+M)%M,k=b*st;return[X[k]+TZ[k]*q[b],Z[k]-TX[k]*q[b]];};
    const A=g(-1),B=g(1),mx=(A[0]+B[0])/2-X[i],mz=(A[1]+B[1])/2-Z[i]; const t=mx*TZ[i]-mz*TX[i]; q[a]=Math.max(-LIM,Math.min(LIM,q[a]+(t-q[a])*.9)); }
  for(let i=0;i<N;i++){const f=i/st,a=Math.floor(f),t=f-a;LINE[i]=q[a]*(1-t)+q[(a+1)%M]*t;}
  const kx=F(); for(let i=0;i<N;i++){const p=j=>{const k=mod(i+j,N);return[X[k]+TZ[k]*LINE[k],Z[k]-TX[k]*LINE[k]];};const a=p(-7),b=p(0),c=p(7);kx[i]=Math.abs(wrapA(Math.atan2(c[0]-b[0],c[1]-b[1])-Math.atan2(b[0]-a[0],b[1]-a[1])))/(7*DS);}
  for(let i=0;i<N;i++)VT[i]=Math.min(80,Math.sqrt(14.6/Math.max(kx[i],1e-4)));
  for(let r=0;r<2;r++){for(let i=N-1;i>=0;i--){const n=VT[(i+1)%N];VT[i]=Math.min(VT[i],Math.sqrt(n*n+2*10.5*DS));}
    for(let i=0;i<N;i++){const p=VT[(i+N-1)%N];VT[i]=Math.min(VT[i],Math.sqrt(p*p+2*Math.min(8,330/Math.max(p,5))*DS));}} }
