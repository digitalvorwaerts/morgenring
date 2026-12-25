# Baumgeometrie: Laubbäume mit weniger, größeren Büscheln, Fichte neu aus gebogenen Astkarten
import numpy as np,json,base64
A='build/';B=open(A+'trees.bin','rb').read();M=json.load(open(A+'trees.json'));R=np.random.default_rng(5);out=bytearray();J=[]
def put(a):
  global out
  o=len(out);out+=a.tobytes();out+=b'\0'*(-len(out)%4);return[o,int(a.size)]
g=lambda r,t:np.frombuffer(B,t,r[1],r[0])
def geo(p,n,u,i):return dict(p=put(p.astype('<f4')),n=put(np.c_[np.round(n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)*127),np.zeros(len(n))].astype('i1')),u=put(u.astype('<f4')),i=put(np.asarray(i,'<u4')))
def fichte(h):
  P=[];N=[];U=[];I=[];q=0
  def karte(p,n,u,w):  # Gitter w breit
    nonlocal q
    p=np.array(p);r=len(p)//w;P.append(p);N.append(np.array(n));U.append(np.array(u))
    for j in range(r-1):
      for i in range(w-1):a=q+j*w+i;I.extend([a,a+1,a+w+1,a,a+w+1,a+w])
    q+=len(p)
  y=.115*h;an=0
  while y<h*.965:
    t=(y/h-.115)/.885;L0=.25*h*(1-t)**.80+.035*h;m=6 if t<.6 else 5;an+=2.4
    for b in range(m):
      a=an+b*6.2832/m+R.uniform(-.38,.38);L=L0*R.uniform(.62,1.14);yy=y+R.uniform(-.018,.018)*h;c,s=np.cos(a),np.sin(a);d0=np.interp(t,[0,.55,1],[-.34,-.04,.80])+R.uniform(-.13,.13);bg=np.interp(t,[0,.6,1],[.34,.16,-.1]);W_=.37*L*(1.12+.25*t);roll=R.uniform(-.3,.3);fl=R.random()<.5;z0=int(R.integers(2))*.5
      X=np.array([0,.36,.70,1.]);H=(d0*X-.16*np.sin(X*3.1416)*(1-t)+bg*X**3*.6)*L
      p=[];n=[];u=[]
      for x,z in zip(X,H):
        for e in(-1,0,1):
          sd=e*W_;hz=z-abs(e)*W_*.40+e*W_*roll;p.append([c*x*L-s*sd,yy+hz,s*x*L+c*sd]);n.append([c*(.35+.5*x)-s*e*.42,.78,s*(.35+.5*x)+c*e*.42]);u.append([.004+x*.488,z0+.25+(-e if fl else e)*.243])
      karte(p,n,u,3)
      p=[];n=[];u=[];D=L*(1.05-.35*t);z0=int(R.integers(2))*.5
      for x,z in zip(X,H):
        for e,v in((0,.988),(1,.03)):q_=(v-.917)*.72*D;p.append([c*x*L-s*.10*L*e*(1 if fl else -1),yy+z+q_,s*x*L+c*.10*L*e*(1 if fl else -1)]);n.append([c*.8-s*.35*(1 if fl else -1),.34,s*.8+c*.35*(1 if fl else -1)]);u.append([.504+x*.488,z0+v*.5])
      if t<.9:karte(p,n,u,2)
    y+=h*np.interp(t,[0,1],[.043,.027])*R.uniform(.8,1.25)
  for a in(0,1.05,2.1):  # Wipfel
    c,s=np.cos(a),np.sin(a);l=.085*h;w=.026*h;karte([[c*e*w,h-l+x*l,s*e*w] for x in(0,.5,1) for e in(-1,1)],[[c*e*.6,.8,s*e*.6] for x in range(3) for e in(-1,1)],[[.004+.488*x,.25+e*.243] for x in(0,.5,1) for e in(-1,1)],2)
  l=[np.vstack(P),np.vstack(N),np.vstack(U),I]
  S=9;ys=np.array([-.02,.02,.08,.3,.6,.985])*h;rr=np.array([1.55,1.15,1,.74,.42,.05])*.0135*h;p=[];n=[];u=[];i=[]
  for j,(yy,r) in enumerate(zip(ys,rr)):
    for e in range(S+1):a=e/S*6.2832;p.append([np.cos(a)*r,yy,np.sin(a)*r]);n.append([np.cos(a),.05,np.sin(a)]);u.append([e/S*2,yy*.5])
  for j in range(len(ys)-1):
    for e in range(S):a=j*(S+1)+e;i+=[a,a+S+1,a+1,a+1,a+S+1,a+S+2]
  return l,[np.array(p),np.array(n),np.array(u),i]
for t in M:
  r=dict(name=t['name'],h=t['h'])
  if t['name']=='pine':
    l,b=fichte(t['h']);r['b']=geo(*b);r['l']=geo(*l);r['fest']=1;print('pine Holz',len(b[3])//3,'Nadeln',len(l[3])//3,'vorher',t['b']['i'][1]//3,t['l']['i'][1]//3)
  else:
    b=t['b'];r['b']=dict(p=put(g(b['p'],'<f4')),n=put(g(b['n'],'i1')),u=put(g(b['u'],'<f4')),i=put(g(b['i'],'<u4')))
    p=g(t['l']['p'],'<f4').reshape(-1,3).copy();n=g(t['l']['n'],'i1').reshape(-1,4)[:,:3]/127.;u=g(t['l']['u'],'<f4').reshape(-1,2);i=g(t['l']['i'],'<u4').reshape(-1,6);Q=len(i);f,S=(.36,1.95) if t['name']!='bush' else (.5,1.6)
    vq=np.array([np.unique(x) for x in i]);base=[];
    for w in vq:
      e=p[w[u[w][:,1]<.5]].mean(0);p[w]=e+(p[w]-e)*S;base.append(e)
    # zwei gekreuzte Karten je Blattansatz gemeinsam behalten
    G=Q//2 if Q%2==0 and np.allclose(base[0],base[1],atol=1e-3) else Q;w=Q//G;keep=np.sort(R.permutation(G)[:int(G*f)]);kk=(keep[:,None]*w+np.arange(w)).ravel();mp=vq[kk].ravel();inv=-np.ones(len(p),int);inv[mp]=np.arange(len(mp));r['l']=geo(p[mp],n[mp],u[mp],inv[i[kk]].ravel());print(t['name'],'Büschel',Q,'→',len(kk),'je',w)
  J.append(r)
json.dump({'b64':base64.b64encode(bytes(out)).decode()},open('site/trees_data.json','w'));json.dump(J,open('site/trees.json','w'));print(len(out))
