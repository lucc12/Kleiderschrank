import numpy as np, json, igl, time
from skimage import measure
V=[];F=[];g=None
for l in open('mh/base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]
    elif l.startswith('f ') and g=='body':
        q=[int(t.split('/')[0])-1 for t in l.split()[1:]]
        F.append(q[:3]); 
        if len(q)==4: F.append([q[0],q[2],q[3]])
V=np.array(V);F=np.array(F)
def tgt(n,w):
    for l in open('mh/'+n):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); V[int(a[0])]+=w*np.array([float(x) for x in a[1:4]])
tgt('caucasian-male-young.target',1)
tgt('universal-male-young-averagemuscle-averageweight.target',.45)
tgt('universal-male-young-averagemuscle-minweight.target',.4)
tgt('universal-male-young-maxmuscle-minweight.target',.15)
tgt('male-young-averagemuscle-averageweight-idealproportions.target',.8)
r=json.load(open('mh/default.mhskel')); J={k:V[v].mean(0) for k,v in r['joints'].items()}
W=json.load(open('mh/default_weights.mhw'))['weights']; bones=r['bones']
def desc(b): 
    s={b}; ch=True
    while ch:
        ch=False
        for k,v in bones.items():
            if v['parent'] in s and k not in s: s.add(k); ch=True
    return s
def rot(root,ax,ang):
    global V
    c=J[bones[root]['head']].copy(); D=desc(root); w=np.zeros(len(V))
    for b in D:
        for i,x in W.get(b,[]): w[i]+=x
    a=np.radians(ang); C,S=np.cos(a),np.sin(a)
    R={'z':np.array([[C,-S,0],[S,C,0],[0,0,1]]),'x':np.array([[1,0,0],[0,C,-S],[0,S,C]]),'y':np.array([[C,0,S],[0,1,0],[-S,0,C]])}[ax]
    V=V+w[:,None]*((V-c)@R.T+c-V)
    for b in D:
        for e in('head','tail'):
            k=bones[b][e]
            if k!=bones[root]['head']: J[k]=(J[k]-c)@R.T+c
def ang(s): d=J['wrist.%s____head'%s]-J['upperarm01.%s____head'%s]; return np.degrees(np.arctan2(abs(d[0]),-d[1]))
print('arm from vertical',ang('L'),ang('R'))
import sys
T=float(sys.argv[1]) if len(sys.argv)>1 else 17
CO=len(sys.argv)>1
for s in'LR':
    sg=np.sign(J['wrist.%s____head'%s][0]); a=ang(s)-T
    rot('clavicle.'+s,'z',-sg*7); a=ang(s)-T; rot('upperarm01.'+s,'z',-sg*a)
    d=J['wrist.%s____head'%s]-J['lowerarm01.%s____head'%s]; rot('lowerarm01.'+s,'x',np.degrees(np.arctan2(d[2],-d[1]))-13)
    d=J['lowerarm01.%s____head'%s]-J['upperarm01.%s____head'%s]; rot('upperarm01.'+s,'x',np.degrees(np.arctan2(d[2],-d[1]))+1)
    rot('upperleg01.'+s,'z',-sg*4.2); rot('foot.'+s,'z',sg*4.2)
print('->',ang('L'),ang('R'))
used=np.unique(F); lo=V[used].min(0); hi=V[used].max(0); print(lo,hi)
sc=1.82/(hi[1]-lo[1]); off=np.array([(lo[0]+hi[0])/2,lo[1],J['spine03____head'][2] if 'spine03____head' in J else 0])
f=lambda p:(p-off)*sc
V=f(V); J={k:f(v) for k,v in J.items()}
for k in ['head____head','head____tail','neck01____head','upperarm01.L____head','lowerarm01.L____head','wrist.L____head','upperleg01.L____head','upperleg02.L____head','lowerleg01.L____head','foot.L____head','spine03____head']: 
    if k in J: print(k,J[k].round(3))
m=np.full(len(V),-1); m[used]=np.arange(len(used)); Vb=V[used]; Fb=m[F]
h=.01 if CO else .005; lo=Vb.min(0)-.05; hi=Vb.max(0)+.05
if CO: lo=np.array([-.95,-.05,-.22]); hi=np.array([.95,1.9,.42])
n=np.ceil((hi-lo)/h).astype(int)+1; print('grid',n)
ax=[lo[i]+h*np.arange(n[i]) for i in range(3)]
P=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
t=time.time(); S=igl.signed_distance(P,Vb,Fb,sign_type=igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0].reshape(n); print('sdf',time.time()-t)
# abstract head: egg replacing the face
X,Y,Z=np.meshgrid(*ax,indexing='ij')
top=Vb[:,1].max(); zc=.075; cy=top-.122
def smin(a,b,k): q=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-q)+a*q-k*q*(1-q)
t=np.clip((Y-(cy-.12))/.24,0,1); rx=.060+.020*np.sin(np.clip(t,0,1)*np.pi*.62+.35); rz=.080+.022*np.sin(np.clip(t,0,1)*np.pi*.6+.3)
zz=Z-(zc+.012*(1-t)); e=np.sqrt((X/rx)**2+((Y-cy)/.122)**2+(zz/rz)**2); egg=(e-1)*.08
A=np.array([0,1.47,.015]);B=np.array([0,1.66,.058]);ab=B-A
u=np.clip(((X-A[0])*ab[0]+(Y-A[1])*ab[1]+(Z-A[2])*ab[2])/(ab@ab),0,1)
neck=np.sqrt((X-A[0]-u*ab[0])**2+(Y-A[1]-u*ab[1])**2+(Z-A[2]-u*ab[2])**2)-(.060-.006*u)
cut=np.maximum(S,np.maximum((Y-1.542)+.1*(Z-.03),np.minimum(Y-1.505,Z-.075)))
S2=smin(smin(neck,cut,.03),egg,.03)
S=np.where(Y>1.40,S2,S)
from scipy.ndimage import gaussian_filter
S=gaussian_filter(S,.6 if CO else 1.0)
np.savez_compressed('out/body_sdf.npz',S=S.astype(np.float32),lo=lo,h=h,J=np.array(json.dumps({k:v.tolist() for k,v in J.items()})))
if CO: json.dump({k:J[k+'____head'].tolist() for k in ('upperarm01.L','lowerarm01.L','wrist.L','foot.L','lowerleg01.L')},open('out/arm_%d.json'%round(T),'w')); np.save('out/sdf_%d.npy'%round(T),S.astype(np.float32)); np.save('out/sdf_lo.npy',np.append(lo,h).astype(np.float32)); sys.exit()
v,fc,nn,_=measure.marching_cubes(S,0,spacing=(h,h,h)); v+=lo
import trimesh, fast_simplification
tm=trimesh.Trimesh(v,fc[:,::-1]); parts=tm.split(only_watertight=False); tm=max(parts,key=lambda p:len(p.vertices)); print(len(tm.vertices),tm.is_watertight,tm.volume)
trimesh.smoothing.filter_taubin(tm,iterations=12)
vs,fs=fast_simplification.simplify(tm.vertices.astype(np.float32),tm.faces,target_count=22000)
b=trimesh.Trimesh(vs,fs); 
if b.volume<0: b.invert()
print(len(b.vertices),len(b.faces),b.volume,b.bounds); b.export('out/body.ply')
