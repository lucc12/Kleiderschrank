# collar, trims, seam maps, ambient occlusion, export
import numpy as np, json, base64, sys, cv2, trimesh, cairocffi as cairo
from scipy.spatial import cKDTree
import matplotlib.tri as mt
from garments import B, setup, build_top, build_pants, ss, res, place_shoe
nrmz=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def vnorm(X,T):
    n=np.cross(X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]); o=np.zeros_like(X)
    for i in range(3):
        for k in range(3): o[:,k]+=np.bincount(T[:,i],n[:,k],len(X))
    return nrmz(o)
class Look:
    """pattern-space lookup: panel uv -> 3D point and normal in any state"""
    def __init__(s,g):
        s.g=g; s.p={}
        for pid in (0,1,2):
            idx=np.where(g.pan==pid)[0]
            if not len(idx): continue
            m=np.full(g.n,-1); m[idx]=np.arange(len(idx)); t=g.tri[g.pan[g.tri[:,0]]==pid]; uv=g.uv[idx]
            s.p[pid]=(idx,uv,m[t],mt.Triangulation(uv[:,0],uv[:,1],m[t]).get_trifinder(),cKDTree(uv[m[t]].mean(1)))
    def __call__(s,pid,q,X,N):
        idx,uv,t,tf,kd=s.p[pid]; q=np.atleast_2d(q).astype(float); f=tf(q[:,0],q[:,1]); bad=f<0
        if bad.any(): f[bad]=kd.query(q[bad])[1]
        a,b,c=[uv[t[f,i]] for i in range(3)]; d=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(c[:,0]-a[:,0])*(b[:,1]-a[:,1])
        u=((q[:,0]-a[:,0])*(c[:,1]-a[:,1])-(c[:,0]-a[:,0])*(q[:,1]-a[:,1]))/d; v=((b[:,0]-a[:,0])*(q[:,1]-a[:,1])-(q[:,0]-a[:,0])*(b[:,1]-a[:,1]))/d; w=np.stack([1-u-v,u,v],1); w=np.clip(w,-.6,1.6); w/=w.sum(1,keepdims=True)
        ii=s.g.inv[idx[t[f]]]; return (X[ii]*w[:,:,None]).sum(1), nrmz((N[ii]*w[:,:,None]).sum(1))
class Out:
    def __init__(s): s.P=[[],[],[]]; s.N=[[],[],[]]; s.uv=[]; s.at=[]; s.m=[]; s.T=[]; s.n=0; s.cl=[]
    def add(s,Ps,Ns,uv,at,mat,T,cl=0):
        for i in range(3): s.P[i].append(Ps[i]); s.N[i].append(Ns[i])
        k=len(Ps[0]); s.uv.append(np.broadcast_to(uv,(k,2))); s.at.append(np.broadcast_to(at,(k,2))); s.m.append(np.full(k,mat) if np.isscalar(mat) else mat); s.T.append(np.asarray(T)+s.n); s.n+=k; s.cl.append(np.full(k,cl))
def panel_of(g,q): return (1 if q[0]<0 else 0) if g.k.get('open') else 0
def frame(P,N,D): t=nrmz(D-N*(D*N).sum(-1,keepdims=True)); return t,np.cross(N,t)
def disc(o,g,L,XS,NS,pid,q,r,h,mat,off=.001,side=1,seg=14):
    Ps=[];Ns=[]
    for X,N in zip(XS,NS):
        p,n=L(pid,q,X,N); px,_=L(pid,np.array(q)+[.006,0],X,N); n=n*side; t,b=frame(p,n,px-p); p=p+n*off
        a=np.linspace(0,2*np.pi,seg,endpoint=False); ring=np.cos(a)[:,None]*t+np.sin(a)[:,None]*b
        Ps.append(np.vstack([p+ring*r,p+n*h+ring*r*.96,p+n*h+ring*r*.80,p+n*h*.72+ring*r*.72,p+n*h*.72])); Ns.append(np.vstack([ring,nrmz(ring+n),n+0*ring,n+0*ring,n]))
    T=[]
    for j in range(3):
        for i in range(seg): k=(i+1)%seg; a_,b_,c_,d_=j*seg+i,j*seg+k,(j+1)*seg+k,(j+1)*seg+i; T+=[[a_,b_,c_],[a_,c_,d_]]
    T+=[[3*seg+i,3*seg+(i+1)%seg,4*seg] for i in range(seg)]; o.add(Ps,Ns,(0,0),(0,0),mat,T)
def tube(o,g,L,XS,NS,pts,r,mat,off,seg=7,tip=0,flat=1.):
    pts=np.array(pts); n=len(pts); Ps=[];Ns=[]
    for X,N in zip(XS,NS):
        p=[];nn=[]
        for q in pts: a,b=L(panel_of(g,q),q,X,N); p.append(a[0]);nn.append(b[0])
        p=np.array(p);nn=nrmz(np.array(nn)); of=np.broadcast_to(off,n)[:,None]; p=p+nn*of; p[1:-1]=(p[:-2]+2*p[1:-1]+p[2:])/4; tg=nrmz(np.gradient(p,axis=0)); b=nrmz(np.cross(tg,nn)); nn=np.cross(b,tg)
        a=np.linspace(0,2*np.pi,seg,endpoint=False); rg=np.cos(a)[None,:,None]*b[:,None]*flat+np.sin(a)[None,:,None]*nn[:,None]; Ps.append((p[:,None]+rg*r).reshape(-1,3)); Ns.append(nrmz(rg/np.array([1])).reshape(-1,3))
    T=[]
    for j in range(n-1):
        for i in range(seg): k=(i+1)%seg; a_,b_,c_,d_=j*seg+i,j*seg+k,(j+1)*seg+k,(j+1)*seg+i; T+=[[a_,c_,b_],[a_,d_,c_]]
    m=np.full(n*seg,mat); 
    if tip: m[-tip*seg:]=2
    o.add(Ps,Ns,(0,0),(0,0),m,T)
def patch(o,g,L,XS,NS,pid,x0,x1,y0,y1,off,mat,side=1,nx=9,ny=5):
    gx,gy=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(y0,y1,ny)); q=np.c_[gx.ravel(),gy.ravel()]; Ps=[];Ns=[]
    for X,N in zip(XS,NS): p,n=L(pid,q,X,N); Ps.append(p+n*off*side); Ns.append(n*side)
    T=[]
    for j in range(ny-1):
        for i in range(nx-1): a=j*nx+i; T+=[[a,a+1,a+nx+1],[a,a+nx+1,a+nx]]
    uv=np.c_[(q[:,0]-x0)/(x1-x0),(q[:,1]-y0)/(y1-y0)]; o.add(Ps,Ns,uv,(0,0),mat,T)
def collar(o,g,L,XS,NS,k,atl):
    st,fa=k['collar']; pt=k.get('point',.02); nk=np.array(g.nk); s=g.nl/g.nl[-1]*2-1; M=len(nk); uvn=g.uv[nk]; pan=g.pan[nk]; cb=np.argmin(abs(s)); hp=[np.argmin(abs(uvn[:,0]+k['nx'])+abs(uvn[:,1])*3),np.argmin(abs(uvn[:,0]-k['nx'])+abs(uvn[:,1])*3)]
    i=np.arange(M); th=np.interp(i,[0,hp[0],cb,hp[1],M-1],[-90,-14,-90,-14,-90]); sg=np.where(i<=cb,-1,1); th=np.radians(th); d2=np.stack([np.cos(th)*sg,np.sin(th)],1)
    pid=np.where((i>=hp[0])&(i<=hp[1]),2,np.where(i<=cb,1 if k.get('open') else 0,0)); rowsS=np.linspace(0,1,4); fend=ss(.74,1,abs(s))**1.5; fa_i=fa+pt*fend; rowsF=np.linspace(0,1,9)[1:]
    Ps=[];
    for si,(X,N) in enumerate(zip(XS,NS)):
        P0=X[g.inv[nk]]; ker=np.array([1,2,3,2,1])/9; sm=lambda A:np.stack([np.convolve(np.pad(A[:,c],2,mode='edge'),ker,'valid') for c in range(3)],1)
        e=np.zeros((M,3));m=np.zeros((M,3))
        for p in np.unique(pid):
            w=pid==p; a,n=L(p,uvn[w]+d2[w]*.022,X,N); e[w]=nrmz(a-P0[w]); m[w]=n
        e=nrmz(sm(sm(e))); m=nrmz(sm(sm(m))); 
        if si==1: up=nrmz(-e*.85+np.array([0,0,1])*np.where(pid==2,.10,.42)[:,None])
        else: up=nrmz(np.array([0,1.,0])-e*.10+m*.05)
        up=nrmz(sm(sm(up))); R=[P0+up*st*t+ -e*.002*np.sin(np.pi*t) for t in rowsS]; top=R[-1]
        for t in rowsF:
            Lf=t*fa_i; low=np.minimum(Lf/st,1); over=np.maximum(Lf-st,0); q=uvn+d2*(over+.003)[:,None]+np.stack([sg*.014*fend*t,0*fend],1); S=np.zeros((M,3));n_=np.zeros((M,3))
            for p in np.unique(pid): w=pid==p; S[w],n_[w]=L(p,q[w],X,N)
            n_=nrmz(n_*.5+m*.5); of=.0075+.003*np.sin(np.pi*t); base=P0+(S-P0)*np.clip(over/.012,0,1)[:,None]
            R.append(np.where((low<1)[:,None],top*(1-low)[:,None]+P0*low[:,None]+m*(.0085*np.sin(np.pi*.5*low))[:,None]+up*(.002*np.sin(np.pi*low))[:,None],base+n_*of))
        R=np.array(R)
        if si==1: R[...,2]=np.maximum(R[...,2],.0015)
        for _ in range(2): R[5:-1]=(R[4:-2]+2*R[5:-1]+R[6:])/4; R[4:,1:-1]=(R[4:,:-2]+2*R[4:,1:-1]+R[4:,2:])/4
        Ps.append(R.reshape(-1,3))
    r=len(rowsS)+len(rowsF); T=[]
    for j in range(r-1):
        for c in range(M-1): a=j*M+c; T+=[[a,a+1,a+M+1],[a,a+M+1,a+M]]
    T=np.array(T); H=np.r_[rowsS*st,st+rowsF*fa]; uv=np.stack([np.tile(g.nl-g.nl[-1]/2,r),np.repeat(H,M)],1)
    edge=np.minimum(np.repeat(st+fa-H,M),np.tile((1-abs(s))*g.nl[-1]/2,r)); at=np.stack([np.clip(edge/.05,0,1)*.9+.05,np.zeros(len(uv))],1)
    Ns=[vnorm(P,T) for P in Ps]; o.add(Ps,Ns,uv,at,np.full(len(uv),5),T,cl=1)
def atlas(g,k,nm):
    """distance maps: R seams, G ribbed bands (signed), B patches (signed)"""
    top='tip' in k; W,H=(1024,1024); uv=g.uv; 
    if top: ex=max(abs(uv[g.pan<3,0]).max()+.01,.4); y1=.03; y0=-k['len']-.03; reg=[(0,0,1,.5),(0,.5,1,1)]; bx=(-ex,ex)
    else: ex=abs(uv[:,0]).max()+.01; y1=.02; y0=-k['len']-.02; reg=[(0,0,.5,1),(.5,0,1,1)]; bx=(-ex,ex)
    img=np.zeros((H,W,3),np.uint8); lines=[[],[]]; bands=[[],[]]; pats=[[],[]]; loose=[[],[]]
    def M(p): p=np.array(p,float); return [p,p*[-1,1]]
    for (pid,nm_),v in g.edges.items():
        if not nm_.startswith('_') and pid<3: lines[1 if pid==2 else 0].append(uv[v])
    if top:
        tip,pit=np.array(k['tip']),np.array(k['pit']); d,pr=g.bone[1],g.bone[2]; L=k['len']; hw=k['hemw']+.02
        for f in(0,1): lines[f]+=M([tip,tip*.45+pit*.55+[-.012,0],pit])
        nk=[uv[g.edges[(0,'_nkR')]],uv[g.edges[(1 if k.get('open') else 0,'_nkL')]]],[uv[g.edges[(2,'_nkR')]],uv[g.edges[(2,'_nkL')]]]
        cu=lambda a:M([tip+d*(k['slen']-a)-pr*.05,tip+d*(k['slen']-a)+pr*(k['cuff']+.09)])
        if 'rib' in k:
            for f in(0,1): 
                bands[f].append(('poly',[[-hw,-L-.1],[hw,-L-.1],[hw,-L+k['rib'][1]],[-hw,-L+k['rib'][1]]]))
                for s in(1,-1): bands[f].append(('poly',[np.array(p)*[s,1] for p in(tip+d*(k['slen']-k['rib'][2])-pr*.1,tip+d*(k['slen']+.1)-pr*.1,tip+d*(k['slen']+.1)+pr*.25,tip+d*(k['slen']-k['rib'][2])+pr*.13)]))
        else:
            for f in(0,1): lines[f]+=[np.array([[-hw,-L+.018],[hw,-L+.018]])]+cu(.06 if nm in('shirt',) else .045 if nm=='jacket' else .018)
        if nm in('tee','knit'):
            for f in(0,1): bands[f].append(('near',np.vstack(nk[f]),.019 if nm=='tee' else .026))
        if nm=='hoodie': 
            pats[0].append([[-.095,-.405],[.095,-.405],[.150,-.52],[.155,-L+.06],[-.155,-L+.06],[-.150,-.52]]); 
        if nm=='shirt':
            lines[0]+=[np.array([[s*.017,-k['fd']],[s*.017,-L]]) for s in(1,-1)]; pats[0].append([[.065,-.215],[.172,-.215],[.172,-.325],[.118,-.345],[.065,-.325]]); lines[1].append(np.array([[-.27,-.105],[0,-.112],[.27,-.105]]))
        if nm=='jacket':
            lines[0]+=[np.array([[s*.036,-k['fd']+.02],[s*.036,-L]]) for s in(1,-1)]
            for s in(1,-1): pats[0]+=[[[s*a,b] for a,b in((.075,-.185),(.192,-.185),(.192,-.315),(.182,-.328),(.085,-.328),(.075,-.315))],[[s*a,b] for a,b in((.070,-.415),(.225,-.415),(.225,-.598),(.212,-.612),(.083,-.612),(.070,-.598))]]
            lines[1].append(np.array([[-.29,-.115],[.29,-.115]]))
    else:
        L=k['len']; W_=k['waist']+.02; cy=-k['rise']
        for f in(0,1): lines[f]+=[np.array([[-W_-.02,-.038],[W_+.02,-.038]]),np.array([[0,-.038],[0,cy]]),np.array([[-.4,-L+.016],[.4,-L+.016]])]
        from garments import bez
        lines[0]+=M(np.vstack([bez([.125,-.038],[.130,-.095],[.18,-.135],[.30,-.140])]))+[np.vstack([[[.034,-.038],[.034,-.13]],bez([.034,-.13],[.034,-.165],[.02,-.182],[0,-.186])[1:]])]
        lines[1]+=M([[0,-.115],[.30,-.075]]); 
        for s in(1,-1): pats[1].append([[s*a,b] for a,b in((.055,-.132),(.198,-.118),(.200,-.255),(.128,-.283),(.057,-.262))])
    for f in(0,1):
        a0,b0,a1,b1=reg[f]; w=int((a1-a0)*W);h=int((b1-b0)*H); xs=bx[0]+(np.arange(w)+.5)/w*(bx[1]-bx[0]); ys=y1+(np.arange(h)+.5)/h*(y0-y1); G_=np.stack(np.meshgrid(xs,ys),-1).reshape(-1,2)
        P=np.vstack([res(l,.0012) for l in lines[f]]); R=np.clip(cKDTree(P).query(G_,distance_upper_bound=.016)[0],0,.015)/.015
        def sd(poly): 
            from matplotlib.path import Path
            q=np.array(poly); q=np.vstack([q,q[:1]]); d=np.clip(cKDTree(res(q,.0012)).query(G_)[0],0,.015); return np.where(Path(q).contains_points(G_),d,-d)
        g_=np.full(len(G_),-.015); b_=g_.copy()
        for b in bands[f]:
            if b[0]=='poly': g_=np.maximum(g_,sd(b[1]))
            else: g_=np.maximum(g_,np.clip(b[2]-cKDTree(res(b[1],.001)).query(G_)[0],-.015,.015))
        for p in pats[f]: b_=np.maximum(b_,sd(p))
        y,x=int(b0*H),int(a0*W); img[y:y+h,x:x+w]=(np.stack([R,.5+g_/.03,.5+b_/.03],1)*255).round().reshape(h,w,3)
    at=np.zeros((g.n,2))
    for pid in(0,1,2):
        m=g.pan==pid; f=1 if pid==2 else 0; a0,b0,a1,b1=reg[f]; at[m]=np.stack([a0+(uv[m,0]-bx[0])/(bx[1]-bx[0])*(a1-a0),b0+(y1-uv[m,1])/(y1-y0)*(b1-b0)],1)
    m=g.pan==3; at[m]=[.5,.002] if top else 0
    img[:3]=[255,0,0]; cv2.imwrite('app/models/%s.png'%nm,img[:,:,::-1],[cv2.IMWRITE_PNG_COMPRESSION,9]); return at
rng=np.random.default_rng(0)
def ao(P,N,T,extra=None,floor=False,n=56,dist=.22):
    f=lambda q:np.maximum(ao1(P,q,T,extra,floor,n,dist),.30)
    return np.stack([smoothv(f(N),T,1),smoothv(f(-N),T,1)],1)
def ao1(P,N,T,extra=None,floor=False,n=56,dist=.22):
    V=P;F=T
    if extra is not None: F=np.vstack([T,extra[1]+len(V)]); V=np.vstack([V,extra[0]])
    if floor: q=np.array([[-3,-3,-.001],[3,-3,-.001],[3,3,-.001],[-3,3,-.001]]); F=np.vstack([F,[[0+len(V),1+len(V),2+len(V)],[0+len(V),2+len(V),3+len(V)]]]); V=np.vstack([V,q])
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    R=RayMeshIntersector(trimesh.Trimesh(V,F,process=False)); acc=np.zeros(len(P)); a=np.where(abs(N[:,:1])<.9,[[1.,0,0]],[[0,1.,0]]); t=nrmz(np.cross(N,a)); b=np.cross(N,t)
    for i in range(n):
        r=np.sqrt((i+.5)/n); ph=i*2.399963+rng.random(len(P))*6.28; d=t*(r*np.cos(ph))[:,None]+b*(r*np.sin(ph))[:,None]+N*np.sqrt(1-r*r); o=P+N*.0025
        loc,ir,_=R.intersects_location(o,d,multiple_hits=False); l=np.linalg.norm(loc-o[ir],axis=1); acc[ir]+=np.clip(1-l/dist,0,1)
    return 1-acc/n
def smoothv(a,T,k=2):
    import scipy.sparse as sp
    e=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(len(a),len(a))).tocsr(); d=np.asarray(A.sum(1)).ravel()+1e-9
    for _ in range(k): a=np.where(d>.5,.5*a+.5*(A@a)/d,a)
    return a
b64=lambda a:base64.b64encode(a.tobytes()).decode()
def octn(N):
    n=N/(np.abs(N).sum(1,keepdims=True)+1e-12); x,y=n[:,0].copy(),n[:,1].copy(); m=n[:,2]<0; x2=(1-abs(n[:,1]))*np.where(n[:,0]>=0,1,-1); y2=(1-abs(n[:,0]))*np.where(n[:,1]>=0,1,-1); return np.stack([np.where(m,x2,x),np.where(m,y2,y)],1)
def export(nm,P,N,A,T,uv,at,mat,meta):
    allp=np.vstack(P); c=(allp.max(0)+allp.min(0))/2; s=float(abs(allp-c).max()); q=lambda p:np.round((p-c)/s*32767).astype('<i2')
    d=dict(kind=nm,n=len(P[0]),c=c.round(5).tolist(),s=round(s,6),pos=[b64(q(p)) for p in P],nrm=[b64(np.round(octn(n)*127).astype(np.int8)) for n in N],ao=[b64(np.round(np.clip(a,0,1)*255).astype(np.uint8)) for a in A],
        uv=b64(np.round(np.clip(uv,-1.6,1.6)/1.6*32767).astype('<i2')),at=b64(np.round(np.clip(at,0,1)*65535).astype('<u2')),mat=b64(mat.astype(np.uint8)),idx=b64(T.astype('<u2')),**meta)
    json.dump(d,open('app/models/%s.json'%nm,'w'),separators=(',',':')); print(nm,len(P[0]),len(T),round(len(json.dumps(d))/1e3),'kB')
body=trimesh.load('out/body.ply'); BV,BF=np.asarray(body.vertices),np.asarray(body.faces)
def do(nm):
    k=B[nm]; g=setup(build_top(k) if k['kind']=='top' else build_pants(k)); D=np.load('out/sim_%s.npz'%nm); XS=[D['H'],D['F'].copy(),D['W']]; 
    if 'collar' in k: XS[1][:,2]+=.007
    NS=[vnorm(X,g.stri) for X in XS]; L=Look(g); o=Out(); at=atlas(g,k,nm)
    mat=np.where(g.pan==3,6,0); o.add([X[g.inv] for X in XS],[n[g.inv] for n in NS],g.uv,at,mat,g.tri)
    if 'collar' in k: collar(o,g,L,XS,NS,k,at)
    if k['kind']=='top': patch(o,g,L,XS,NS,2,-.026,.026,-k['bd']-.034,-k['bd']-.012,.0022,4,side=-1)
    if nm=='shirt':
        for i in range(8): disc(o,g,L,XS,NS,0,[0,-k['fd']-.020-i*.088],.0056,.0024,1)
    if nm=='jacket':
        for i in range(5): disc(o,g,L,XS,NS,0,[.018,-k['fd']-.03-i*.137],.0085,.0032,1)
        for s in(1,-1): disc(o,g,L,XS,NS,panel_of(g,[s,0]),[s*.1335,-.205],.0065,.003,1)
    if nm=='hoodie':
        for s,l in((1,.215),(-1,.20)):
            y=-k['fd']+.012; t=np.linspace(0,1,26); tube(o,g,L,XS,NS,np.c_[s*(.026+.012*np.sin(t*2.2)),y-t*l],.0029,3,.0035+.002*np.sin(t*3),tip=2)
            disc(o,g,L,XS,NS,0,[s*.026,y-.002],.0052,.0012,2)
    if nm in('pants','shorts'):
        disc(o,g,L,XS,NS,0,[0,-.019],.0085,.0035,2)
        for x,p in((.10,0),(-.10,0),(0,2),(.15,2),(-.15,2)): patch(o,g,L,XS,NS,p,x-.0055,x+.0055,-.046,.003,.0035,0,nx=3,ny=7); o.at[-1]=np.tile([[.0,.0]],(21,1)); 
        patch(o,g,L,XS,NS,2,.045,.115,-.036,-.003,.0026,10)
        for x,y in((.126,-.046),(.198,-.137),(-.126,-.046),(-.198,-.137)): disc(o,g,L,XS,NS,0,[x,y],.0036,.0014,2,seg=10)
    P=[np.vstack(p) for p in o.P];N=[np.vstack(p) for p in o.N];T=np.vstack(o.T).astype(int); uv=np.vstack(o.uv);A_=np.vstack(o.at);m=np.concatenate(o.m)
    A=[ao(P[0],N[0],T),ao(P[1],N[1],T,floor=True),ao(P[2],N[2],T,(BV,BF))]; 
    meta=dict(top='tip' in k,len=k['len'])
    if 'tip' in k: meta.update(tip=k['tip'],pit=k['pit'],phi=k['phi'])
    export(nm,P,N,A,T,uv,A_,m,meta); return P,N,A,T,m
def do_shoe(nm):
    q=np.load('out/%s.npz'%nm); v,f,m=q['v'],q['f'],q['m']; n=len(v); T=np.vstack([f,f[:,::-1]+n]); M=np.r_[m,m]
    # hang state: side by side on the shelf (toe to +z, slightly turned); floor: seen from above, toe down (-y), height +z
    def pair(dx,rot): 
        r=[]
        for sg in(1,-1):
            a=np.radians(rot)*sg; w=v.astype(float).copy(); w[:,0]*=sg; w[:,2]-=.146; c,s=np.cos(a),np.sin(a); r.append(np.stack([c*w[:,0]+s*w[:,2]+sg*dx,w[:,1],-s*w[:,0]+c*w[:,2]],1))
        return np.vstack(r)
    H=pair(.062,3); F0=pair(.066,5); F=np.stack([F0[:,0],-F0[:,2],F0[:,1]],1); W=np.vstack([place_shoe(v,1),place_shoe(v,-1)]); P=[H,F,W]; N=[vnorm(p,T) for p in P]
    a=ao(F,N[1],T,floor=True); A=[a,a,a]; uv=np.tile(np.c_[v[:,2],v[:,1]],(2,1)); export(nm,P,N,A,T,uv,np.zeros((2*n,2)),M,dict(top=False,len=.3)); return P,N,A,T,M
def do_beanie():
    rows=34;cols=96; th=np.linspace(0,2*np.pi,cols+1); V=[[],[],[]];uv=[];T=[]; prof=[]
    # profile: inner brim edge -> down -> fold -> up the outside brim -> tuck -> body -> crown
    t=np.linspace(0,1,rows)
    def shape(rx,rz,H,brim,cx=0,cz=0,slouch=0):
        P=[]
        for j in range(rows):
            if j<9: u=j/8; r=1.075+.018*np.sin(np.pi*u); y=brim*(1-u) if False else brim*u; 
            elif j<11: u=(j-8)/3; r=1.075-.055*u; y=brim*(1-.06*u)
            else: u=(j-11)/(rows-12); a=u*np.pi/2; r=1.02*np.cos(a)**.62; y=brim*.92+(H-brim*.92)*np.sin(a)**1.12
            rip=1+.010*np.cos(th*24)*(1 if j>=9 else 1.1)*min(1,r*1.6); P.append(np.stack([cx+rx*r*rip*np.sin(th),y+0*th,cz+rz*r*rip*np.cos(th)],1))
        return np.array(P)
    W=shape(.0855,.1075,.205,.062); W[...,1]+=1.672; tilt=np.radians(-9); y=W[...,1]-1.70; z=W[...,2]; W[...,1]=1.70+np.cos(tilt)*y-np.sin(tilt)*z; W[...,2]=np.sin(tilt)*y+np.cos(tilt)*z+.071
    H=shape(.100,.088,.185,.065); 
    f=shape(.118,.020,.225,.068); F=np.stack([f[...,0],f[...,1]-.11,f[...,2]+.024],-1); F[...,2]+=.006*np.sin(f[...,0]*40)*np.sin(f[...,1]*30)
    for j in range(rows):
        for i in range(cols+1): uv.append([i/cols*.50,j*.0095])
    for j in range(rows-1):
        for i in range(cols): a=j*(cols+1)+i; T+=[[a,a+1,a+cols+2],[a,a+cols+2,a+cols+1]]
    T=np.array(T); P=[q.reshape(-1,3) for q in(H,F,W)]; 
    def nn(p):
        n=vnorm(p,T).reshape(rows,cols+1,3); n[:,0]=n[:,-1]=nrmz(n[:,0]+n[:,-1]); n[-1]=nrmz(n[-2].mean(0)); return n.reshape(-1,3)
    N=[nn(p) for p in P]; A=[ao(P[0],N[0],T,floor=False),ao(P[1],N[1],T,floor=True),ao(P[2],N[2],T,None)]
    export('beanie',P,N,A,T,np.array(uv),np.zeros((len(uv),2)),np.full(len(uv),11),dict(top=False,len=.2)); return P,N,A,T,np.full(len(uv),11)
if __name__=='__main__':
    import os,vm; os.makedirs('app/models',exist_ok=True); names=sys.argv[1:] or ['tee','knit','hoodie','shirt','jacket','pants','shorts','sneaker','boot','beanie','body']; ims=[]
    for nm in names:
        if nm=='body':
            n=vnorm(BV,BF); a=ao(BV,n,BF,dist=.3); export('body',[BV],[n],[a],BF,np.zeros((len(BV),2)),np.zeros((len(BV),2)),np.zeros(len(BV)),{}); continue
        P,N,A,T,m=do(nm) if nm in B else do_beanie() if nm=='beanie' else do_shoe(nm); pal={0:(.55,.6,.66),1:(.9,.85,.7),2:(.6,.45,.2),3:(.95,.95,.95),4:(1,1,1),5:(.6,.65,.7),6:(.5,.55,.62),10:(.6,.35,.2),7:(.9,.9,.9),8:(.2,.4,.3),9:(.2,.2,.2),11:(.8,.4,.2)}
        c=np.array([pal[x] for x in m]); f=nm in('sneaker','boot','beanie'); cy=-.33 if m[0]==0 and nm not in('pants','shorts') else -.5; sp=.95 if cy>-.4 else 1.15; w=(1.15,1.25) if cy>-.4 else (.55,1.3)
        if f: cy=0;sp=.45; w=(1.75,.5) if nm=='beanie' else (.05,.6)
        ims.append(np.hstack([vm.view([(P[0],T,c*A[0][:,:1])],v,size=(400,560),cen=(0,cy,0),span=sp) for v in('front','34')]+[vm.view([(P[1],T,c*A[1][:,:1])],'front',size=(560,560),cen=(0,cy,0),span=sp)]+[vm.view([(BV,BF,(.85,.8,.75)),(P[2],T,c*A[2][:,:1])],v,size=(400,560),cen=(0,w[0],0),span=w[1]) for v in('front','34','b34')]))
    if ims: cv2.imwrite('out/post.jpg',np.vstack(ims))
