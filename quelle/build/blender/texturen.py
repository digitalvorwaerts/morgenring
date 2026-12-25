# Macht aus den Blender-Bildern (EXR, Backungen) die Spieltexturen
from vor import *
import json
from PIL import Image
def sp(n,b,q):Image.fromarray(b[...,[2,1,0]+([3] if b.shape[2]==4 else [])]).save(Z+n,'WEBP',quality=q,method=6,alpha_quality=55)
Z='/home/claude/game/site/'
lin=lambda x:(x/255.)**2.2
def fuell(c,a,mn=.35):  # Farbe über den Rand hinausziehen, damit in der Ferne kein dunkler Saum entsteht
  k=(a>mn).astype('f4');P=[(c*k[...,None],k)]
  while min(P[-1][1].shape)>2:
    q,w=P[-1];P.append((cv2.resize(q,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),cv2.resize(w,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)))
  o=P[-1][0]/np.maximum(P[-1][1],1e-5)[...,None]
  for q,w in P[-2::-1]:
    o=cv2.resize(o,(w.shape[1],w.shape[0]),interpolation=cv2.INTER_LINEAR);g=np.clip(w,0,1)[...,None];o=q+o*(1-g)
  return o
def web(n,c,a=None,q=86):
  b=s(c)[...,::-1]
  if a is not None:b=np.dstack([b,np.clip(a,0,1)*255])
  sp(n,b.round().clip(0,255).astype('u1'),q-10)
def mittel(n):
  i=cv2.imread('/home/claude/game/site_v12/'+n,-1);return lin(i[...,2::-1].astype('f4'))[i[...,3]>128].mean(0)
def blatt(n):
  c,ao,_,a,_=lade(n);c=np.clip(c,0,1)*(.20+.80*ao);return fuell(c.astype('f4'),a),a
for k in('oak','ash','aspen'):
  c,a=blatt('laub_'+k);m=mittel(f'leaf_{k}.webp');w=c[a>.5].mean(0);g=(m@[.3,.6,.1])/(w@[.3,.6,.1]);print(k,'alt',m,'neu',w,'Faktor',g,'Deckung',(a>.42).mean());web(f'leaf_{k}.webp',c*g,a,84)
# Fichte: zwei Äste von oben (links), zwei mit hängenden Zweigen von der Seite (rechts)
def zelle(k):
  c,ao,_,a,_=lade(k);c=np.clip(c,0,1)*(.12+.88*ao**1.4);R=lambda x:cv2.resize(x.astype('f4'),(1024,512),interpolation=cv2.INTER_AREA);A=R(a);return fuell(R(c*a[...,None])/np.maximum(A,1e-4)[...,None],A,.2),A
T=[zelle(k) for k in('fa','fb','fc','fd')];c=np.vstack([np.hstack([T[0][0],T[2][0]]),np.hstack([T[1][0],T[3][0]])]);a=np.vstack([np.hstack([T[0][1],T[2][1]]),np.hstack([T[1][1],T[3][1]])]);w=c[a>.5].mean(0);g=.115/(w@[.3,.6,.1]);print('pine',w,g);web('leaf_pine.webp',c*g,a,84)
# Mauer: grau-braun wie Bruchstein von hier, Normalen in Kachelrichtung
c,ao,n,a,z=lade('mauer');print('Mauer Normalen',n.reshape(-1,3).mean(0));l=(c@[.3,.6,.1])[...,None];c=(l+(c-l)*.42)*(.22+.78*ao);print('hell',c.mean((0,1)));web('mauer.webp',c*1.9,None,82)
ax=int(np.argmax(np.abs(n.reshape(-1,3).mean(0))));print('Achse',ax);sg=np.sign(n[...,ax].mean())
t=np.stack([n[...,0]*(1 if ax!=1 else -sg),n[...,2] if ax==1 else n[...,1],np.maximum(sg*n[...,ax],.15)],-1);t/=np.linalg.norm(t,axis=-1,keepdims=True);sp('mauer_n.webp',cv2.resize(((t*.5+.5)*255)[...,::-1].astype('f4'),(1536,384),interpolation=cv2.INTER_AREA).round().astype('u1'),66)
# Felsen: drei Backungen nebeneinander
C=[];N=[];G=[1.75,2.6,1.0]
for k in range(3):
  f=lambda t:cv2.imread(U+f'f_{t}_{k}.png')[...,::-1].astype('f4');d,nn,ao=f('diff'),f('nor'),f('ao');m=(d.sum(-1)>6).astype('f4');m=cv2.erode(m,np.ones((3,3)))
  c=lin(d)*(.25+.75*ao[...,:1]/255.);l=(c@[.3,.6,.1])[...,None];c=(l+(c-l)*.5)*G[k];R=lambda x:cv2.resize(x,(768,768),interpolation=cv2.INTER_AREA)
  C.append(R(fuell(c.astype('f4'),m)));N.append(R(fuell(nn/255.,m)));print('Fels',k,C[-1].mean((0,1)))
web('fels.webp',np.hstack(C),None,84);sp('fels_n.webp',(np.hstack(N)[...,::-1]*255).round().clip(0,255).astype('u1'),66)
F=json.load(open(U+'felsen.json'));o=[]
for k,r in enumerate(F):
  v=np.array(r['v'],'f8').reshape(-1,8);p=v[:,[0,2,1]]*[1,1,-1];p-=[*((p.max(0)+p.min(0))/2)];p/=np.abs(p[:,[0,2]]).max();n=v[:,[3,5,4]]*[1,1,-1];u=v[:,6:]*[1/3,1]+[k/3,0]
  o.append(dict(p=[round(float(x),3) for x in p.ravel()],n=[round(float(x),2) for x in n.ravel()],u=[round(float(x),4) for x in u.ravel()],i=r['i']))
json.dump(o,open(Z+'rocks.json','w'),separators=(',',':'))
for w in('/home/claude/game/site_v12/','/home/claude/game/site/'):
  for r in json.load(open(w+'rocks.json')):p=np.array(r['p']).reshape(-1,3);print(p.min(0),p.max(0),len(r['i'])//3)
