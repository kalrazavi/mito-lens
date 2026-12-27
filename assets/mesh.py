import numpy as np, struct, json
from scipy.spatial import cKDTree
V=[];F=[];g=None
for l in open('/tmp/mh/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]
    elif l.startswith('f ') and g in('body','helper-l-eye','helper-r-eye'):
        q=[int(x.split('/')[0])-1 for x in l.split()[1:]]; F+= [[q[0],q[1],q[2]],[q[0],q[2],q[3]]] if len(q)==4 and q[3]!=q[2] else [q[:3]]
V=np.array(V)
def tgt(n,w):
    for l in open('/tmp/mh/'+n):
        p=l.split()
        if len(p)==4 and p[0].isdigit(): V[int(p[0])]+=w*np.array([float(x) for x in p[1:]])
tgt('caucasian-male-young.target',1); tgt('universal-male-young-averagemuscle-averageweight.target',1); tgt('universal-male-young-maxmuscle-averageweight.target',.55)
F=np.array(F); used=np.unique(F); m=-np.ones(len(V),int); m[used]=np.arange(len(used)); V=V[used]; F=m[F]
V[:,1]-=V[:,1].min(); V*=178/V[:,1].max(); V[:,0]-=0; 
torso=(np.abs(V[:,0])<12)&(V[:,1]>95)&(V[:,1]<140); V[:,2]-=(V[torso,2].min()+V[torso,2].max())/2
# lower the arms: rotate around the shoulder, blended in over the armpit
if True:
    for s in(1,-1):
        x=V[:,0]*s; sh=np.array([17.0,0,0]); 
        hy=V[(np.abs(x-20)<1.5)&(V[:,1]>120)][:,1].max()-6 if ((np.abs(x-20)<1.5)&(V[:,1]>120)).any() else 143
        ax=np.array([np.cos(np.radians(47)),-np.sin(np.radians(47))]); px=x-17; py=V[:,1]-hy; tt=px*ax[0]+py*ax[1]; d=np.abs(-px*ax[1]+py*ax[0])
        w=np.clip((tt+1)/11,0,1); w=w*w*(3-2*w)*((d<13)&(V[:,1]>75))*np.clip((x-12)/5,0,1)
        E=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); E=np.vstack([E,E[:,::-1]]); deg=np.bincount(E[:,0],minlength=len(V))
        for _ in range(30): w=.5*w+.5*np.bincount(E[:,0],w[E[:,1]],len(V))/np.maximum(deg,1)
        a=-np.radians(18)*w*s; dx=V[:,0]-s*17; dy=V[:,1]-hy
        V[:,0]=s*17+dx*np.cos(a)-dy*np.sin(a); V[:,1]=hy+dx*np.sin(a)+dy*np.cos(a)
k=np.clip((90-V[:,1])/20,0,1); k=k*k*(3-2*k); V[:,0]-=np.sign(V[:,0])*np.minimum(np.abs(V[:,0]),.085*(90-V[:,1])*k)*(V[:,1]<90)*(np.abs(V[:,0])<27)
np.savez('/tmp/mh/b.npz',V=V,F=F); print(V.shape,F.shape,V.min(0).round(1),V.max(0).round(1))
for y in (10,25,46,50,60,80,85,90,105,120,135,145,152,158):
    s=V[np.abs(V[:,1]-y)<1.5]; c=s[(s[:,0]>0)&(s[:,0]<30)]; len(c) and print(y,'x',c[:,0].min().round(1),c[:,0].max().round(1),'z',s[:,2].min().round(1),s[:,2].max().round(1),'mean',c[:,0].mean().round(1))
