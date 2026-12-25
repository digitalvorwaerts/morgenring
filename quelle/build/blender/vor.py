from exr import lies
import cv2,numpy as np
U='aus/'  # Ordner mit den Blender-Bildern
def lade(n):
  D=lies(U+n+'.exr');D={k.split('.',1)[1]:v for k,v in D.items()};g=lambda p,c:np.stack([D[p+'.'+q] for q in c],-1);a=D['Combined.A'];al=np.maximum(a,1e-4)[...,None]
  return g('Diffuse Color','RGB')/al,np.clip(g('Ambient Occlusion','RGB')[...,:1]/al,0,1),g('Normal','XYZ')/al,a,D['Depth.Z']
s=lambda x:(np.clip(x,0,1)**(1/2.2)*255)
