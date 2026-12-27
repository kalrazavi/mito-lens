# inner parts from simple distance shapes, meshed once; x = his left, y = height in cm, z = front
import numpy as np
from skimage.measure import marching_cubes
def ell(c,r): return lambda P:(np.sqrt((((P-c)/np.array(r))**2).sum(-1))-1)*min(r)
def cap(a,b,r,r2=None):
    a,b=np.array(a,float),np.array(b,float); r2=r if r2 is None else r2
    def f(P):
        t=np.clip(((P-a)@(b-a))/((b-a)@(b-a)),0,1); return np.linalg.norm(P-a-t[...,None]*(b-a),axis=-1)-(r+(r2-r)*t)
    return f
def path(pts,r): return [cap(a,b,r) for a,b in zip(pts,pts[1:])]
def join(fs,k=.8):
    def f(P):
        d=fs[0](P)
        for g in fs[1:]:
            e=g(P); h=np.clip(.5+.5*(e-d)/k,0,1); d=e*(1-h)+d*h-k*h*(1-h)
        return d
    return f
def cut(f,g): return lambda P:np.maximum(f(P),-g(P))
def mesh(f,lo,hi,st):
    ax=[np.arange(a,b+st,st) for a,b in zip(lo,hi)]; P=np.stack(np.meshgrid(*ax,indexing='ij'),-1); v,q,_,_=marching_cubes(f(P),0,spacing=(st,)*3); return v+np.array(lo),q[:,::-1]
M={}
br=join([ell((s*2.9,170.3,.6),(3.7,4.6,6.6)) for s in(1,-1)]+[ell((0,165.6,-3.2),(4,2.4,3))],.5)
wr=lambda P:br(P)+.28*np.sin(P[...,0]*2.1+np.sin(P[...,1]*1.3)*1.5)*np.sin(P[...,1]*2.3+P[...,2])*np.sin(P[...,2]*1.9)
M['brain']=mesh(wr,(-7.5,162,-7.5),(7.5,176,8.5),.6)
lung=lambda s:cut(join([ell((s*7.2,131,0),(5.2,12,6.6)),ell((s*5.6,140,-.6),(3.6,6,4.4))],2),lambda P:ell((s*6.5,115,-1),(8,8.5,8))(P))
M['lungs']=[mesh(cut(lung(s),ell((2,128.5,3.6),(5.6,6.2,5.4))),(min(s*1,s*13.5),116,-8),(max(s*1,s*13.5),148,8),.7) for s in(1,-1)]
M['heart']=mesh(join([ell((2.4,128,3.8),(4,5,3.6)),ell((.2,130.5,3),(3,3.4,3)),cap((.6,132,2.6),(.8,137,1.6),1.2),cap((.8,137,1.6),(2.6,138,-.6),1.1),cap((-1.6,131,2.2),(-1.8,137.5,1.6),.9)],1),(-5,121,-3),(8,141,9),.5)
M['liver']=mesh(cut(join([ell((-6.5,117,1.5),(6.6,5.6,6)),ell((1,117.8,4.2),(6.4,2.9,3.4))],2),ell((-4,109,-2),(9,5.5,7))),(-14,109,-6),(8.5,124,9),.6)
M['stomach']=mesh(join([ell((6,116,2),(3.4,4.4,3)),cap((6.6,113,3),(1.5,108.5,4.5),2.4,1.5)],1.5),(-1,105,-2),(10.5,122,8),.6)
M['kidneys']=[mesh(cut(ell((s*6.2,111.5+s*.6,-5.4),(2.7,5.4,2)),ell((s*3.2,111.5+s*.6,-5),(1.5,1.7,3))),(min(s*2,s*10),105,-8.5),(max(s*2,s*10),119,-2),.4) for s in(1,-1)]
col=path([(-7.5,94,3),(-8.2,105,3),(-6,107,4.5),(6,107.5,4.5),(8.4,106,3),(7.8,95,2.6),(3.5,92,2),(0,90,-1)],1.75)
sm=path([(4.5,103.5,4.4),(-4.5,102.6,5),(-5,100.4,4.6),(4.8,100.2,5),(5,97.8,4.4),(-4.6,97.6,5),(-4.4,95,4.2),(3.6,95,4.6)],1.25)
M['gut']=[mesh(join(col,.5),(-11,87,-3.5),(11,110.5,7),.6),mesh(join(sm,.2),(-7,93,2),(7,105.5,7),.5)]
M['thyroid']=mesh(join([ell((1.5,152.6,3.6),(1,2.1,1)),ell((-1.5,152.6,3.6),(1,2.1,1)),cap((-1,151.6,4.1),(1,151.6,4.1),.55)],.4),(-3.2,149.5,1.8),(3.2,155.5,5.4),.3)
# skeleton
sp=[(0,162,-2.4),(0,155,-2.6),(0,149,-4),(0,140,-6),(0,130,-6.6),(0,120,-5.6),(0,110,-4),(0,102,-3.8),(0,96,-6)]
def spine(P):
    d=np.min([f(P) for f in path(sp,1.35)],0); return np.maximum(d,.35*np.cos(P[...,1]*2.35)+d-.1)
B=[mesh(spine,(-2.5,94,-9),(2.5,163.5,0),.45)]
for s in(1,-1):
    rib=[]
    for i in range(10):
        y=143.5-i*3.35; w=[6.5,9,10.6,11.6,12.2,12.5,12.5,12.2,11.6,10.6][i]; w*=1.13; dep=[5,6.4,7.4,8,8.4,8.6,8.4,8,7.4,6.6][i]*1.1
        th=np.linspace(-1.35,1.2 if i<7 else .75,11); rib.append(path([(s*w*np.cos(t),y-3.2*(t+1.35)/2.55-(1.5 if i>6 else 0)*(t+1.35)/2.55,dep*np.sin(t)*1.02-.4) for t in th],.42))
    f=lambda P,r=sum(rib,[]):np.min([g(P) for g in r],0)
    B.append(mesh(f,(min(0,s*13.5),105,-10),(max(0,s*13.5),146,9.5),.55))
    B.append(mesh(join(path([(s*1.2,146,4.6),(s*8,147.2,3.4),(s*17,147.4,-1.8)],.55),.3),(min(0,s*18.5),144.5,-4),(max(0,s*18.5),149,6),.4))
    pel=cut(ell((s*7,97.5,-1.6),(6.2,6.8,5.8)),lambda P:ell((s*6,99.2,.2),(6,7.2,5.8))(P)); B.append(mesh(join([pel,cap((s*3,90.5,2.6),(s*8,91.5,1),1.1),cap((s*8,92,0),(s*5,86,-3),1.1)],1),(min(0,s*14.5),84,-9),(max(0,s*14.5),105.5,6),.6))
    leg=join([cap((s*10,90.5,-.2),(s*13.4,88.5,-.6),1.3),ell((s*8.9,91,-.2),(2.1,2.1,2.1)),cap((s*13.4,88,-.6),(s*12.2,51.5,-1.2),1.25),ell((s*12.2,50,-1),(3.2,2.2,2.6))],1.2); B.append(mesh(leg,(min(s*6,s*17),47,-4.5),(max(s*6,s*17),94,3),.6))
    B.append(mesh(join([ell((s*12.4,46.6,-1),(3.1,1.6,2.4)),cap((s*12.6,46,-1),(s*13,9,-3.4),1.15,.9),ell((s*13,7,-3),(1.9,1.6,2.2))],1),(min(s*8.5,s*16.5),4.5,-6.5),(max(s*8.5,s*16.5),49,2.5),.6))
    B.append(mesh(cap((s*14.8,45,-2.4),(s*15.2,10,-4),.5),(min(s*14,s*16.4),9,-5.5),(max(s*14,s*16.4),46.5,-1.5),.4))
B.append(mesh(join([cap((0,146,5.2),(0,128,9.2),1.15,.8)],1),(-2.5,125,2.5),(2.5,148.5,11.5),.5))
bb=np.load('/tmp/mh/b.npz')['V']
for s in(1,-1):
    def cen(y,lo): q=bb[(np.abs(bb[:,1]-y)<2)&(bb[:,0]*s>lo)]; return (q.min(0)+q.max(0))/2
    a=np.array([s*18.2,145.5,cen(143,16)[2]]); e=cen(118,20); h=cen(101,24)
    lo=np.minimum(np.minimum(a,e),h)-3.5; hi=np.maximum(np.maximum(a,e),h)+3.5; side=np.array([.0,.4,1.1])
    B.append(mesh(join([ell(a,(2.1,2.1,2.1)),cap(a,e+(a-e)*.04,1.05),ell(e,(1.7,1.5,1.5)),cap(e+(h-e)*.08-side,h-side,.62),cap(e+(h-e)*.08+side,h+side,.68)],.8),lo,hi,.5))
M['bones']=B
out={}
for k,m in M.items():
    m=m if isinstance(m,list) else [m]; o=0; v=[];f=[]
    for a,b in m: v.append(a);f.append(b+o);o+=len(a)
    out[k]=(np.vstack(v),np.vstack(f))
b=np.load('/tmp/mh/b.npz'); out={'body':(b['V'],b['F']),**out}
head=[];blob=b''
import json
for k,(v,f) in out.items():
    q=np.round(v*100).astype('<i2').tobytes(); i=f.astype('<u4').tobytes(); q+=b'\0'*(-len(q)%4); head.append([k,len(v),len(f)]); blob+=q+i; print(k,len(v),len(f))
h=json.dumps(head).encode(); h+=b' '*(-len(h)%4)
open('/mnt/user-data/outputs/ML/data/body.bin','wb').write(len(h).to_bytes(4,'little')+h+blob); print('bytes',len(blob))
