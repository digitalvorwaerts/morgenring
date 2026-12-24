import numpy as np,cv2,re
b=open('dl/spruit_sunrise_4k.hdr.jpg','rb').read()
mx=[float(x) for x in re.findall(rb'GainMapMax[="> \w:]*?"?([\d.]+)',b)];print('max',mx)
# in Streifen rechnen, damit auch kleine Maschinen mit dem 4K-Bild zurechtkommen
off=[m.start() for m in re.finditer(b'\xff\xd8\xff',b)][1]
B=cv2.imdecode(np.frombuffer(b,'u1'),1);GM=cv2.imdecode(np.frombuffer(b[off:],'u1'),1)
sky=np.zeros((1064,4096,3),'u1');env=np.zeros((512,1024,3),'f4')
for y in range(0,2048,64):
  c=B[y:y+64].astype('f4')/255;lin=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
  hdr=np.maximum((lin+1/64)*np.exp2(GM[y:y+64].astype('f4')/255*(mx[0] if mx else 15.9993))-1/64,0).astype('f4')
  if 384<=y<1024: # Strommasten, Leitungen und Fotobäume entfernen: Himmel zwischen freien Spalten überblenden
    for u0,u1 in(*(((.618,.690),) if y>=640 else ()),(.650,.978),(.440,.584),(.235,.436),(.085,.205)):
      a,b=int(u0*4096),int(u1*4096);u=np.linspace(0,1,b-a,dtype='f4')[None,:,None];u=u*u*(3-2*u)
      L=cv2.blur(hdr[:,a-24:a].mean(1,keepdims=True),(1,9));Q=cv2.blur(hdr[:,b:b+24].mean(1,keepdims=True),(1,9));f=np.minimum(1,np.minimum(np.arange(b-a),np.arange(b-a)[::-1])/(170 if y<640 else 45)).astype('f4')[None,:,None]
      f=f*np.clip((np.arange(y,y+64,dtype='f4')-384)/256,0,1)[:,None,None];hdr[:,a:b]=hdr[:,a:b]*(1-f)+(L.reshape(-1,1,3)*(1-u)+Q.reshape(-1,1,3)*u)*f
  if 384<=y<896: # Naht über der weggeblendeten Baumgruppe weich ziehen
    a,b=int(.36*4096),int(.56*4096);g=cv2.blur(cv2.blur(hdr[:,a-320:b+320],(301,1)),(301,1))[:,320:-320];f=np.minimum(1,np.minimum(np.arange(b-a),np.arange(b-a)[::-1])/260).astype('f4')[None,:,None]*np.clip((np.arange(y,y+64,dtype='f4')-384)/256,0,1)[:,None,None]*np.clip((890-np.arange(y,y+64,dtype='f4'))/60,0,1)[:,None,None]
    hdr[:,a:b]=hdr[:,a:b]*(1-f)+g*f
  if y==832: ref=cv2.blur(np.concatenate([hdr[52:].mean(0,keepdims=True)]*3,1),(161,1))[:,4096:8192]
  if 896<=y<1088: # Horizont der Fotolandschaft durch Himmel ersetzen, Sonne (Spalte .60) aussparen
    r=np.arange(y,y+64,dtype='f4')[:,None,None];c=np.abs(np.linspace(0,1,4096,dtype='f4')-.6)[None,:,None];f=np.clip((r-896)/24,0,1)*np.clip((1088-r)/40,0,1)*np.clip((c-.03)/.04,0,1);hdr=hdr*(1-f)+ref*f
  env[y//4:y//4+16]=cv2.resize(hdr,(1024,16),interpolation=cv2.INTER_AREA)
  if y<1064:
    e=(hdr/(1+hdr))**(1/2.2);n=min(64,1064-y);sky[y:y+n]=(e*255+np.random.rand(*e.shape).astype('f4')).clip(0,255).astype('u1')[:n]
cv2.imwrite('site/sky.jpg',sky,[1,93]);del B,GM,sky
env=np.minimum(env,12) # die Sonnenscheibe übernimmt das gerichtete Licht
r=(env/12)**(1/2);m=np.ceil(np.maximum(r.max(2,keepdims=True),1/255)*255)/255
cv2.imwrite('site/env.png',np.vstack([np.rint(r/m*255),np.repeat(m*255,3,2)]).astype('u1'))
# --- asphalt 1024 = 4 m
N=1024;rng=np.random.default_rng(4)
yy,xx=np.mgrid[:N,:N].astype('f4')
def vor(cell,seed):
  r=np.random.default_rng(seed);n=N//cell;P=r.random((n,n,2));V=r.random((n,n))
  cx=(xx//cell).astype(int);cy=(yy//cell).astype(int);d1=np.full((N,N),1e9,'f4');d2=d1.copy();v=np.zeros((N,N),'f4')
  for i in(-1,0,1):
    for j in(-1,0,1):
      a=(cx+i);c=(cy+j);p=P[c%n,a%n];d=np.hypot((a+p[...,0])*cell-xx,(c+p[...,1])*cell-yy)
      k=d<d1;d2=np.where(k,d1,np.minimum(d2,d));v=np.where(k,V[c%n,a%n],v);d1=np.where(k,d,d1)
  return d1/cell,(d2-d1)/cell,v
def fbm(seed,b0=4,o=5):
  r=np.random.default_rng(seed);z=np.zeros((N,N),'f4');a=1
  for k in range(o):
    n=b0*2**k;q=r.random((n,n)).astype('f4');q=np.pad(q,2,mode='wrap');s=N//n
    z+=a*cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)[2*s:2*s+N,2*s:2*s+N];a*=.5
  return (z-z.mean())/z.std()
d,e,v=vor(8,1);d2,e2,v2=vor(16,2)
stone=np.clip(e*3,0,1);big=np.clip(e2*4,0,1)*(v2>.62)
H=stone*(.4+.6*v)*.6+big*(.5+.5*v2)*.8+rng.random((N,N))*.12
H=cv2.GaussianBlur(np.pad(H,8,mode='wrap'),(0,0),.8)[8:-8,8:-8]
al=.34+.12*(v-.5)*stone+.17*(v2-.6)*big-.10*(1-np.maximum(stone,big))+.012*fbm(3)
al+=(v>.965)*stone*.16
col=np.dstack([al*1.0,al*.985,al*.965]) # bgr, slightly cool
cv2.imwrite('site/asphalt.jpg',(col*255).clip(0,255).astype('u1'),[1,88])
def normal(H,k):
  gx=(np.roll(H,-1,1)-np.roll(H,1,1))*k;gy=(np.roll(H,-1,0)-np.roll(H,1,0))*k
  n=np.dstack([-gx,gy,np.ones_like(H)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
  return ((n*.5+.5)*255)[...,::-1].astype('u1')
cv2.imwrite('site/asphalt_n.jpg',normal(H,1.6),[1,90])
n=lambda s,b,o:(np.clip(fbm(s,b,o)*.17+.5,0,1)*255).astype('u1')
cv2.imwrite('site/noise.png',cv2.resize(np.dstack([n(11,4,6),n(12,8,5),n(13,2,7)]),(512,512),interpolation=cv2.INTER_AREA))
P='node_modules/@dgreenheck/ez-tree/src/'
for a,o in(('grass.jpg','grass'),('dirt_color.jpg','dirt')):cv2.imwrite(f'site/{o}.jpg',cv2.resize(cv2.imread(P+'app/public/'+a),(1024,1024),interpolation=cv2.INTER_AREA),[1,86])
for l in('ash','aspen','oak','pine'):
  i=cv2.imread(P+f'lib/assets/leaves/{l}_color.png',-1);i=cv2.resize(i,(512,512),interpolation=cv2.INTER_AREA).astype('f4');a=i[...,3:]/255
  # bleed colour into transparent area
  c=i[...,:3]*a;w=a.copy();o=i[...,:3].copy();
  for s in(2,8,30):
    q=cv2.GaussianBlur(c,(0,0),s);z=cv2.GaussianBlur(w,(0,0),s)[...,None] if w.ndim==2 else cv2.GaussianBlur(w,(0,0),s).reshape(512,512,1)
    if s==2:f=np.zeros_like(o);fw=np.zeros((512,512,1))
    t=(fw==0)&(z>.02);f=np.where(t,q/np.maximum(z,1e-4),f);fw=np.where(t,1,fw)
  o=np.where(a>.9,o,f);cv2.imwrite(f'site/leaf_{l}.webp',np.dstack([o,a*255]).clip(0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,88])
cv2.imwrite('site/bark.jpg',cv2.resize(cv2.imread(P+'lib/assets/bark/oak_color_1k.jpg'),(512,512)),[1,84])
# car textures without logos
