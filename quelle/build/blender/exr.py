import OpenEXR,numpy as np
def lies(p):
  f=OpenEXR.File(p,separate_channels=True);out={}
  for q in f.parts:
    for k,c in q.channels.items():out[k]=np.asarray(c.pixels).astype('f4')
  return out
