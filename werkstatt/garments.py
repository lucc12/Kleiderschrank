import numpy as np, ctypes, sys, json, time
from scipy.spatial import Delaunay, cKDTree
from matplotlib.path import Path
C=ctypes.CDLL('cloth.so')
fl=lambda a:np.ascontiguousarray(a,np.float32); it=lambda a:np.ascontiguousarray(a,np.int32)
PF=ctypes.POINTER(ctypes.c_float); PI=ctypes.POINTER(ctypes.c_int)
f_=lambda a:None if a is None else a.ctypes.data_as(PF); i_=lambda a:a.ctypes.data_as(PI)
SA=[17,21,25,29,33,37,41,45,49,53,57]; _S={}
def sdf(t):
    if t not in _S: _S[t]=fl(np.load('out/sdf_%d.npy'%t))
    return _S[t]
LO=fl(np.load('out/sdf_lo.npy'))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def bez(*P,n=24):
    P=np.array(P,float); t=np.linspace(0,1,n)[:,None]
    if len(P)==3: return (1-t)**2*P[0]+2*t*(1-t)*P[1]+t*t*P[2]
    return (1-t)**3*P[0]+3*t*(1-t)**2*P[1]+3*t*t*(1-t)*P[2]+t**3*P[3]
def res(p,h=None,n=None):
    p=np.asarray(p,float); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    if n is None: n=max(1,int(round(d[-1]/h)))
    s=np.linspace(0,d[-1],n+1); return np.stack([np.interp(s,d,p[:,k]) for k in range(2)],1)
mir=lambda p:np.asarray(p)[::-1]*[-1,1]
class G:
    def __init__(s,h): s.h=h; s.uv=[];s.pan=[];s.tri=[];s.n=0;s.weld={};s.edges={}; s.sides=[]
    def panel(s,segs,pid,side,extra=None):
        """segs: list of (name, polyline); names starting with '_' are open; others are welded with same-named segment of other panel"""
        pts=[];idx={}
        for nm,p in segs:
            q=res(p,s.h); idx[nm]=(len(pts),len(q)-1); pts+=list(q[:-1])
        pts=np.array(pts); nb=len(pts); 
        x0,y0=pts.min(0); x1,y1=pts.max(0); h=s.h; gy=np.arange(y0,y1,h*.866)
        g=np.array([(x+(k%2)*h/2,y) for k,y in enumerate(gy) for x in np.arange(-np.ceil(-x0/h)*h-h,x1+h,h)])
        path=Path(np.vstack([pts,pts[:1]])); g=g[path.contains_points(g)]
        d,_=cKDTree(res(np.vstack([pts,pts[:1]]),h/4)).query(g); g=g[d>h*.55]
        if extra is not None: g=np.vstack([g,extra])
        A=np.vstack([pts,g]); T=Delaunay(A).simplices; c=A[T].mean(1); T=T[path.contains_points(c)]
        a=A[T]; p_=a[:,1]-a[:,0];q_=a[:,2]-a[:,0];ar=p_[:,0]*q_[:,1]-p_[:,1]*q_[:,0]; T=T[np.abs(ar)>1e-3*h*h]; ar=ar[np.abs(ar)>1e-3*h*h]
        T=np.where((ar*side>0)[:,None],T,T[:,::-1]); b=s.n
        s.uv.append(A); s.pan.append(np.full(len(A),pid)); s.tri.append(T+b); s.n+=len(A)
        for nm,(i,k) in idx.items():
            v=[b+(i+j)%nb for j in range(k+1)]; s.edges[(pid,nm)]=v
        return b
    def grid(s,cols,rows,uvf,pid,close=False):
        b=s.n; A=np.array([[uvf(i,j) for i in range(cols)] for j in range(rows)],float).reshape(-1,2); T=[]
        for j in range(rows-1):
            for i in range(cols-1):
                a=j*cols+i; q=[a,a+1,a+cols+1,a+cols]
                T+=[[q[0],q[2],q[1]],[q[0],q[3],q[2]]] if (i+j)%2 else [[q[0],q[3],q[1]],[q[1],q[3],q[2]]]
        s.uv.append(A); s.pan.append(np.full(len(A),pid)); s.tri.append(np.array(T)+b); s.n+=len(A); return b
    def done(s): s.uv=np.vstack(s.uv); s.pan=np.concatenate(s.pan); s.tri=np.vstack(s.tri); s.rep=np.arange(s.n)
    def join(s,a,b):
        for i,j in zip(a,b):
            ri,rj=s.rep[i],s.rep[j]
            if ri!=rj: m=min(ri,rj); s.rep[s.rep==max(ri,rj)]=m
def build_top(k):
    """k: dict of pattern measures"""
    g=G(k['h']); nx=k['nx']; tip=np.array(k['tip']); ph=np.radians(k['phi']); sl=k['slen']; cw=k['cuff']; pit=np.array(k['pit']); L=k['len']; hw=k['hemw']
    d=np.array([np.sin(ph),-np.cos(ph)]); pr=np.array([-np.cos(ph),-np.sin(ph)])
    co=tip+d*sl; ci=co+pr*cw
    sh=np.vstack([[nx,0],bez([nx,0],[(nx+tip[0])/2,tip[1]*.42],tip)[1:]])
    out=bez(tip,tip+d*sl*.12+[.012,.004],tip+d*sl*.5,co)
    inn=bez(ci,ci+(pit-ci)*.6,pit+np.array([.012,-.03]))
    side=np.vstack([inn[-1:],bez(pit+np.array([.012,-.03]),pit+np.array([-.002,-.055]),[hw,-L])[1:]])
    fd,bd=k['fd'],k['bd']
    def neck(dp): return bez([-nx,0],[-nx*.92,-dp*1.02],[-nx*.45,-dp],[0,-dp]), bez([0,-dp],[nx*.45,-dp],[nx*.92,-dp*1.02],[nx,0])
    R=[('shR',sh),('ouR',out),('_cuR',[co,ci]),('inR',inn),('sdR',side)]
    Lf=[('sdL',mir(side)),('inL',mir(inn)),('_cuL',mir([co,ci])),('ouL',mir(out)),('shL',mir(sh))]
    nl,nr=neck(fd); hemd=k.get('hemdrop',0)
    hem=lambda a,b:bez([a,-L],[(a+b)/2,-L-hemd],[b,-L])
    if k.get('open'):
        g.panel(R+[('_heR',hem(hw,0)[:13] if 0 else res(np.array([[hw,-L],[0.0,-L]]),.02)),('_cfR',[[0.0,-L],[0.0,-fd]]),('_nkR',nr)],0,1)
        g.panel([('_heL',[[-0.0,-L],[-hw,-L]])]+Lf+[('_nkL',nl),('_cfL',[[0.0,-fd],[0.0,-L]])],1,1)
    else: g.panel(R+[('_heR',hem(hw,-hw))]+Lf+[('_nkL',nl),('_nkR',nr)],0,1)
    bl,br=neck(bd); g.panel(R+[('_heR',[[hw,-L],[-hw,-L]])]+Lf+[('_nkL',bl),('_nkR',br)],2,-1)
    fl_=1 if k.get('open') else 0
    loop=g.edges[(fl_,'_nkL')][::-1]+[-1]  # CF-left -> HPS left
    a=g.edges[(fl_,'_nkL')][::-1]; b=g.edges[(2,'_nkL')]; c=g.edges[(2,'_nkR')]; e=g.edges[(0,'_nkR')][::-1]
    nk=a+b[1:]+c[1:]+e[1:]     # CF -> left HPS -> CB -> right HPS -> CF
    g.k=k; g.nk=nk; g.bone=(tip,d,pr)
    A=np.vstack(g.uv); nl_=np.r_[0,np.cumsum([np.linalg.norm(A[nk[i+1]]-A[nk[i]])*(0 if False else 1) for i in range(len(nk)-1)])]
    g.nl=nl_; Lk=nl_[-1]
    if k.get('collar_sim'):
        st,fa=k['collar']; H=st+fa; rows=max(6,int(round(H/(k['h']*.85))))+1; T=np.linspace(0,H,rows); ff=np.argmin(abs(T-st)); T[ff]=st
        pt=k.get('point',.014)
        b0=g.grid(len(nk),rows,lambda i,j:(nl_[i]-Lk/2+(np.sign(nl_[i]-Lk/2))*pt*max(0,(T[j]-st)/fa)*ss(.72,1,abs(nl_[i]*2/Lk-1)),T[j]),3); g.col=(b0,len(nk),rows,T,ff)
    if k.get('hood'):
        Hh=k['hood']; rows=int(round(Hh/k['h']))+1; q=lambda i:1-abs(nl_[i]*2/Lk-1)   # 0 at front, 1 at centre back
        hs=lambda i:Hh*(1-.30*ss(.25,1,q(i))); 
        b0=g.grid(len(nk),rows,lambda i,j:(nl_[i]-Lk/2,hs(i)*j/(rows-1)),3); g.hd=(b0,len(nk),rows)
    g.done()
    for nm in ['shR','ouR','inR','sdR','shL','ouL','inL','sdL']:
        fp_=0 if nm.endswith('R') or not k.get('open') else 1
        g.join(g.edges[(fp_,nm)],g.edges[(2,nm)])
    if k.get('collar_sim'): g.join(nk,[g.col[0]+i for i in range(len(nk))])
    if k.get('hood'):
        b0,c_,r_=g.hd; g.join(nk,[b0+i for i in range(c_)]); top=[b0+(r_-1)*c_+i for i in range(c_)]
        g.join(top,top[::-1])
    return finish(g)
def build_pants(k):
    g=G(k['h']); W=k['waist'];hp=k['hip'];cy=-k['rise'];L=k['len'];ox=k['outx'];ix=k['inx']
    out=bez([W,0],[W+.01,-.09],[hp,-.13],[hp+.004,-.24]); out=np.vstack([out,bez([hp+.004,-.24],[hp+.004,-.45],[ox,-L*.7],[ox,-L])[1:]])
    inn=bez([ix,-L],[ix-.01,-L*.6],[.022,cy-.10],[.006,cy])
    cr=np.array([[.006,cy],[0,cy+.004],[-.006,cy]])
    S=[('ouR',out),('_heR',[[ox,-L],[ix,-L]]),('inR',inn),('cr',cr),('inL',mir(inn)),('_heL',mir([[ox,-L],[ix,-L]])),('ouL',mir(out)),('_wa',[[-W,0],[W,0]])]
    g.panel(S,0,1); g.panel(S,2,-1); g.k=k; g.nk=[]; g.done()
    for nm in ['ouR','inR','cr','inL','ouL']: g.join(g.edges[(0,nm)],g.edges[(2,nm)])
    return finish(g)
def finish(g):
    u,inv=np.unique(g.rep,return_inverse=True); g.inv=inv; g.u=u; g.N=len(u)
    # sim particle first representative
    T=g.tri; e=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); 
    es=np.sort(e,1); _,ii=np.unique(es,axis=0,return_index=True); es=es[ii]
    g.e_raw=es; g.stri=inv[T]
    # seam distance per raw vertex -> per particle
    B=set()
    cnt={}
    for (pid,nm),v in g.edges.items():
        if not nm.startswith('_'): B|=set(v)
    B=np.array(sorted(B)); sd=np.full(g.n,1.)
    for p in np.unique(g.pan):
        m=np.where(g.pan==p)[0]; b=B[g.pan[B]==p] if len(B) else []
        if len(b): sd[m]=cKDTree(g.uv[b]).query(g.uv[m])[0]
    g.sd=sd
    return g
def setup(g):
    k=g.k; uv=g.uv; inv=g.inv; N=g.N; first=np.zeros(N,int); first[inv[::-1]]=np.arange(g.n)[::-1]
    d=uv[g.e_raw[:,0]]-uv[g.e_raw[:,1]]; r2=(d**2).sum(1)
    if 'rib' in k:
        s,ch,cc=k['rib']; mid=(uv[g.e_raw[:,0]]+uv[g.e_raw[:,1]])/2; p=g.pan[g.e_raw[:,0]]
        hem=(mid[:,1]<-k['len']+ch)&(p<3)&(abs(mid[:,0])<k['hemw']+.02); r2=np.where(hem,r2-(1-s*s)*d[:,0]**2,r2)
        tip,dv,pr=g.bone; m2=np.stack([abs(mid[:,0]),mid[:,1]],1); al=(m2-tip)@dv; cu=(al>k['slen']-cc)&(p<3); prs=np.stack([np.sign(mid[:,0])*pr[0],np.full(len(mid),pr[1])],1)
        r2=np.where(cu,r2-(1-(s*.94)**2)*((d*prs).sum(1))**2,r2)
    if 'waistin' in k:
        mid=(uv[g.e_raw[:,0]]+uv[g.e_raw[:,1]])/2; b=mid[:,1]>-.035; r2=np.where(b,r2-(1-k['waistin']**2)*d[:,0]**2,r2)
    e=inv[g.e_raw]; ok=e[:,0]!=e[:,1]; E=e[ok]; rest=np.sqrt(r2[ok]); _,ii=np.unique(np.sort(E,1),axis=0,return_index=True); E=E[ii];rest=rest[ii]
    sc=np.full(len(E),k.get('cs',2e-8)); 
    # bend pairs within the same panel
    ed={}
    for t in g.tri:
        for a,b,c in ((0,1,2),(1,2,0),(2,0,1)): ed.setdefault((min(t[a],t[b]),max(t[a],t[b])),[]).append(t[c])
    bp=[];br=[];bc=[]
    foldv=None
    if hasattr(g,'col'): b0,c_,r_,TT,ff=g.col; foldv=set(range(b0+ff*c_,b0+(ff+1)*c_))
    for (a,b),o in ed.items():
        if len(o)==2:
            if foldv and a in foldv and b in foldv: continue
            i,j=inv[o[0]],inv[o[1]]
            if i==j: continue
            l=np.linalg.norm(uv[o[0]]-uv[o[1]]); bp.append((i,j));br.append(l*.995); bc.append(k['cb']*(k.get('colstiff',.3) if g.pan[a]==3 else 1))
    # keep open edges smooth: skip-one links along every hem, cuff and neckline
    for (pid,nm),vv in g.edges.items():
        if not nm.startswith('_'): continue
        rs=k['rib'][0] if 'rib' in k and nm[:3] in('_he','_cu') else 1
        for st_ in (2,4):
            for i in range(len(vv)-st_):
                a,b=vv[i],vv[i+st_]
                if inv[a]!=inv[b]: bp.append((inv[a],inv[b])); br.append(np.linalg.norm(uv[a]-uv[b])*rs); bc.append(k.get('edge',1.2e-7)*st_)
    if k.get('open'):
        a=g.edges[(0,'_cfR')]; b=g.edges[(1,'_cfL')][::-1]; n=len(a)
        for i in range(0,n,2): bp.append((inv[a[i]],inv[b[i]])); br.append(k.get('gap',.05)+.07*(1-i/n)); bc.append(6e-6)
    ci=np.vstack([E,bp]); cr=np.r_[rest,br]; ca=np.r_[sc,bc]
    rng=np.random.default_rng(1); o=np.r_[rng.permutation(len(E)),len(E)+rng.permutation(len(bp))]
    g.con=(it(ci[o]),fl(cr[o]),fl(ca[o])); g.first=first; g.puv=fl(uv[first]); g.ppan=it(g.pan[first]); g.psd=np.minimum.reduceat(g.sd[np.argsort(inv,kind='stable')],np.r_[0,np.cumsum(np.bincount(inv))[:-1]])
    return g
def sleeve_rot(g,xy,phi):
    """rotate sleeves in plane so that their axis is phi degrees from vertical"""
    k=g.k
    if 'tip' not in k: return xy.copy()
    tip=np.array(k['tip']); pit=np.array(k['pit']); piv=np.array([tip[0]-.035,tip[1]-.055]); x=np.stack([abs(xy[:,0]),xy[:,1]],1); s=np.where(xy[:,0]<0,-1,1)
    nrm=np.array([-(pit-tip)[1],(pit-tip)[0]]); nrm/=np.linalg.norm(nrm); nrm=nrm if nrm[0]>0 else -nrm
    w=ss(-.035,.06,(x-tip)@nrm)*(x[:,1]>-10); w=np.where((x[:,1]<pit[1]-.02)&(x[:,0]<pit[0]+.004),0,w)
    a=-np.radians(k['phi']-phi)*w; q=x-piv; r=np.stack([np.cos(a)*q[:,0]-np.sin(a)*q[:,1],np.sin(a)*q[:,0]+np.cos(a)*q[:,1]],1)+piv
    r[:,0]*=s; return r
def init(g,D,phi=None,neckD=None,rad=.13):
    """3D start positions in pattern frame (x,y,z front positive)"""
    k=g.k; uv=g.uv; X=np.zeros((g.n,3)); body=g.pan<3; xy=uv.copy(); 
    if phi is not None: xy[body]=sleeve_rot(g,uv[body],phi)
    t=np.clip(g.sd/rad,0,1); b=D*np.sqrt(1-(1-t)**2); X[:,:2]=xy; X[:,2]=np.where(g.pan==2,-b,b)
    P=np.zeros((g.N,3)); cnt=np.zeros(g.N)
    m=np.where(body)[0]; np.add.at(P,g.inv[m],X[m]); np.add.at(cnt,g.inv[m],1); P/=np.maximum(cnt,1)[:,None]
    nk=np.array([g.inv[i] for i in g.nk],int)
    if hasattr(g,'col'):
        b0,c,r,T,ff=g.col; st=T[ff]; pn=P[nk]; cen=pn.mean(0); o=pn-cen; o[:,1]=0; o/=np.linalg.norm(o,axis=1,keepdims=True)+1e-6
        for j in range(1,r):
            q=pn.copy()
            if j<=ff: q[:,1]+=T[j]; q+=o*.003*j/ff
            else: q[:,1]+=st-(T[j]-st)*.93; q+=o*(.013+.30*(T[j]-st))[None] if False else o*(.013+.30*(T[j]-st))
            sh=(uv[b0+j*c:b0+(j+1)*c,0]-uv[b0:b0+c,0]); q[:,0]+=0*sh
            P[g.inv[b0+j*c:b0+(j+1)*c]]=q
    if hasattr(g,'hd'):
        b0,c,r=g.hd; pn=P[nk]; hang=getattr(g,'hoodback',True)
        zb=pn[:,2].min()-.01; yb=pn[c//2,1]
        acc=np.zeros((g.N,3)); ac=np.zeros(g.N)
        for j in range(r):
            tt=j/(r-1); q=pn.copy(); h=uv[b0+j*c:b0+(j+1)*c,1]; wd=(1+(.45 if hang else .75)*np.sin(np.pi*min(1,tt*1.15)))*(1 if tt<.6 else np.sqrt(max(0,1-((tt-.6)/.4)**2)))
            q[:,0]=pn[:,0]*wd
            if hang:
                th=np.radians(118)*ss(0,.55,tt); dy=h; ry=np.zeros(c); rz=np.zeros(c)
                # curl backwards about the back of the neck
                y=pn[:,1]-yb+h; z=pn[:,2]-zb; a=th; q[:,1]=yb+np.cos(a)*y+np.sin(a)*(-z)*-1*0+np.sin(a)*(z*.55); q[:,2]=zb-np.sin(a)*y+np.cos(a)*z*1.0-.02*ss(0,.3,tt)
            else: q[:,1]=pn[:,1]+h
            if j>0:
                ids=g.inv[b0+j*c:b0+(j+1)*c]; np.add.at(acc,ids,q); np.add.at(ac,ids,1)
        m=ac>0; P[m]=acc[m]/ac[m][:,None]
    return P
def run(g,x,v,fr,grav=(0,-9.81,0),damp=1.5,mu=.35,floor=None,self=True,sdft=None,caps=None,off=.004,w=None,maxv=3.,ns=12,fext=None):
    k=g.k; ci,cr,ca=g.con; N=g.N; P=fl([fr,ns,*grav,damp,mu,floor is not None,floor or 0,k['th'],self,sdft is not None,0,1,maxv])
    w=fl(np.ones(N) if w is None else w); off=fl(np.broadcast_to(off,N).copy()); cap=fl(np.zeros((1,8)) if caps is None else caps); nx=it(sdf(17).shape)
    a=b=sdf(17)
    if sdft: a,b=sdf(sdft[0]),sdf(sdft[1])
    fe=None if fext is None else fl(fext); sdv=fl(g.psd)
    np_=C.sim(N,f_(x),f_(v),f_(w),f_(g.puv),i_(g.ppan),f_(sdv),f_(off),len(ci),i_(ci),f_(cr),f_(ca),f_(P),i_(nx),f_(LO),f_(a),f_(b),0 if caps is None else len(cap),f_(cap),f_(fe))
    if not np.isfinite(x).all(): raise SystemExit('exploded')
    return np_
def smooth(g,x,it_=2,w=None):
    import scipy.sparse as sp
    T=g.stri; e=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(g.N,g.N)).tocsr(); A=((A+A.T)>0).astype(float)
    # border vertices only average along the border
    es=np.sort(e,1); u,c=np.unique(es,axis=0,return_counts=True); b=u[c==1]; bd=np.zeros(g.N,bool); bd[b.ravel()]=1
    Bm=sp.coo_matrix((np.ones(len(b)),(b[:,0],b[:,1])),(g.N,g.N)).tocsr(); Bm=((Bm+Bm.T)>0).astype(float); D=sp.diags(bd.astype(float)); A=sp.diags((~bd).astype(float))@A+D@Bm
    d=np.asarray(A.sum(1)).ravel(); y=x.astype(float).copy(); fx=np.zeros(g.N,bool) if w is None else w==0
    for _ in range(it_):
        for l in(.55,-.42): q=(A@y)/d[:,None]-y; q[fx]=0; q[d==0]=0; y=y+l*q
    return y
def arm_tube(g,P,a0,y0,zc):
    """wrap sleeve vertices around the posed arm"""
    k=g.k; J=json.load(open('out/arm_%d.json'%a0)); S,E,Wr=[np.array(J[n]) for n in('upperarm01.L','lowerarm01.L','wrist.L')]
    tip,d,pr=g.bone; uv=g.puv.astype(float); x=np.stack([abs(uv[:,0]),uv[:,1]],1); s=np.where(uv[:,0]<0,-1,1)
    al=(x-tip)@d; ac=(x-tip)@pr; pit=np.array(k['pit']); lp=(pit-tip)@d; cp=(pit-tip)@pr; cin=np.interp(al,[lp,k['slen']],[cp,k['cuff']])
    th=np.clip(ac/np.maximum(cin,.02),0,1)*np.pi; per=np.maximum(cin,.05)*2; front=np.where(g.ppan==2,-1,1)
    # arm centre line, smoothed at the elbow; arc length starts at the shoulder joint
    l1=np.linalg.norm(E-S); ts=np.linspace(-.06,.75,164); u1=(E-S)/l1; u2=(Wr-E)/np.linalg.norm(Wr-E)
    cl=np.where((ts<l1)[:,None],S+ts[:,None]*u1,E+(ts-l1)[:,None]*u2); ker=np.hanning(17);ker/=ker.sum(); cl=np.stack([np.convolve(np.pad(cl[:,i],8,mode='reflect',reflect_type='odd'),ker,'valid') for i in range(3)],1)
    off=max(0,np.dot(np.array([tip[0],y0+tip[1],zc])-S,u1)); l=np.clip(al+off*.6,-.045,.735); C_=np.stack([np.interp(l,ts,cl[:,i]) for i in range(3)],1); T_=np.stack([np.interp(l+.01,ts,cl[:,i])-np.interp(l-.01,ts,cl[:,i]) for i in range(3)],1); T_/=np.linalg.norm(T_,axis=1,keepdims=True)
    e2=np.array([0,0,1.])-T_*T_[:,2:3]; e2/=np.linalg.norm(e2,axis=1,keepdims=True); e1=np.cross(e2,T_); e1*=np.where((e1[:,0]>0),1,-1)[:,None]
    r=np.maximum(per/np.pi/2,np.interp(l,[0,.15,.3,.52,.6],[.078,.07,.06,.05,.05])); Q=C_+r[:,None]*(np.cos(th)[:,None]*e1+np.sin(th)[:,None]*e2*front[:,None])
    Q[:,0]*=s; w=(ss(.0,.13,al)*(g.ppan<3)*(x[:,1]<tip[1]+.02)*np.where((x[:,1]<pit[1]-.03)&(x[:,0]<pit[0]+.004),0,1)*np.where(x[:,0]>tip[0]-.06,1,0))[:,None]
    return P*(1-w)+Q*w
def place_shoe(v,sg,y=-.028):
    a=np.radians(5)*sg; v=np.asarray(v,float).copy(); v[:,0]*=sg; v[:,2]-=.052; q=v.copy(); q[:,0]=np.cos(a)*v[:,0]+np.sin(a)*v[:,2]; q[:,2]=-np.sin(a)*v[:,0]+np.cos(a)*v[:,2]
    return q+[sg*.137,y,.036]
def sim_worn(g):
    k=g.k
    if 'waist' in k:
        g.hoodback=True; P=init(g,.15,rad=.11); y0=k['wy']; P+= [0,y0,.04]; x=fl(P);v=fl(np.zeros_like(P)); off=k['off']
        if 'shoe' not in _S:
            import igl; q=np.load('out/sneaker.npz'); hh=LO[3]; S=np.load('out/sdf_17.npy'); ny=30
            G_=np.stack(np.meshgrid(*[LO[i]+hh*np.arange(S.shape[i] if i!=1 else ny) for i in range(3)],indexing='ij'),-1).reshape(-1,3)
            for sg in(1,-1):
                vv=place_shoe(q['v'],sg); d=igl.signed_distance(G_,vv,q['f'].astype(np.int64),sign_type=igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0].reshape(S.shape[0],ny,S.shape[2]); S[:,:ny]=np.minimum(S[:,:ny],abs(d)*np.where(d<0,-1,1))
            _S['shoe']=1; _S[17]=fl(S)
        run(g,x,v,60,grav=(0,0,0),damp=12,sdft=(17,17),off=off,maxv=1.2,mu=.1)
        w=np.where(g.puv[:,1]>-.012,0,1.); run(g,x,v,240,damp=2,sdft=(17,17),off=off,mu=.4,w=w); run(g,x,v,100,damp=8,sdft=(17,17),off=off,mu=.6,w=w)
        return smooth(g,x,2)
    a0=max(s for s in SA if s<=k['phi']+1); g.hoodback=True; P=init(g,k.get('D',.185),phi=a0); y0=k.get('y0',1.51); P+=[0,y0,.04]; P=arm_tube(g,P,a0,y0,.04); x=fl(P); v=fl(np.zeros_like(P))
    off=k['off']+k.get('hipoff',0)*ss(1.10,.98,g.puv[:,1]+1.5)
    run(g,x,v,50,grav=(0,0,0),damp=14,sdft=(a0,a0),off=off*.4,maxv=1.0,mu=.05,self=False)
    w=np.ones(g.N)
    if k.get('open'): w[g.inv[g.edges[(2,'_nkR')]]]=0; w[g.inv[g.edges[(2,'_nkL')]]]=0
    run(g,x,v,40,grav=(0,-4,0),damp=8,sdft=(a0,a0),off=off,maxv=1.5,mu=.1,w=w)
    seq=[s for s in SA if s<=a0][::-1]
    for a,b in zip(seq,seq[1:]): run(g,x,v,14,damp=3,sdft=(a,b),off=off,mu=.2,w=w)
    run(g,x,v,220,damp=1.5,sdft=(17,17),off=off,mu=.3,w=w); run(g,x,v,120,damp=8,sdft=(17,17),off=off,mu=.6,w=w)
    return smooth(g,x,2)
def hanger_caps(k=None):
    c=[]
    pts=[(0,-.004,0),(.045,-.010,0),(.10,-.026,.002),(.155,-.046,.006),(.205,-.070,.012)]; r=[.010,.011,.012,.014,.017]
    for s in(1,-1):
        for i in range(4): c.append([s*pts[i][0],pts[i][1],pts[i][2],s*pts[i+1][0],pts[i+1][1],pts[i+1][2],r[i],r[i+1]])
    return np.array(c)
def sim_hang(g):
    k=g.k
    if 'waist' in k:
        P=init(g,.012,rad=.05); x=fl(P); v=fl(np.zeros_like(P)); w=np.ones(g.N); m=(g.puv[:,1]>-.004); x[m,2]=np.clip(x[m,2],-.006,.006); w[m]=0
        run(g,x,v,240,damp=1.5,w=w); run(g,x,v,80,damp=8,w=w); return x
    g.hoodback=True; P=init(g,.045,rad=.05,phi=min(k['phi'],50)); P[:,1]+=.012; x=fl(P); v=fl(np.zeros_like(P)); cp=hanger_caps()
    fe=None
    if k.get('open'):   # keep fronts gently together
        fe=np.zeros((g.N,3)); 
    run(g,x,v,30,grav=(0,-3,0),damp=8,caps=cp,off=.003,mu=.3)
    w=np.ones(g.N); d=np.full(g.N,9.)
    for K in cp:
        a,b=K[:3],K[3:6]; u=np.clip(((x-a)@(b-a))/((b-a)@(b-a)),0,1); q=a+u[:,None]*(b-a); d=np.where(x[:,1]>q[:,1]+.004,np.minimum(d,np.linalg.norm(x-q,axis=1)-(K[6]+(K[7]-K[6])*u)),d)
    w[(d<.0045)&(g.ppan<3)]=0; print('pins',int((w==0).sum()),end=' ')
    run(g,x,v,240,damp=1.2,caps=cp,off=.003,mu=.45,w=w,ns=24); run(g,x,v,90,damp=8,caps=cp,off=.003,mu=.7,w=w,ns=24); return smooth(g,x,2,w)
def sim_floor(g):
    k=g.k; rng=np.random.default_rng(k.get('seed',3)); g.hoodback=False
    P=init(g,.03,rad=.05,phi=k.get('phif')); 
    a=rng.normal(size=(6,4)); n=sum(np.sin(P[:,0]*q[0]*14+P[:,1]*q[1]*11+q[2]*9)*.005 for q in a); front=(g.ppan!=2); P[:,2]+=(n+.02)*front;
    lay=np.where(front,.004+.010*ss(0,.03,g.psd),.003) 
    P[:,2]-=P[:,2].min()-.01
    if 'tip' in k:  # sleeves slightly above the torso
        tip,_,_=g.bone; P[:,2]+=.05*ss(tip[0]-.01,tip[0]+.05,abs(g.puv[:,0]))*(g.ppan<3)
    q=k.get('squash',.965); P[:,0]*=q; P[:,1]*=q
    for j in range(5):
        a,b,c,d=rng.normal(size=4); ph=P[:,0]*a*9+P[:,1]*b*7+c*9; A_=k.get('crk',1); P[:,0]+=A_*.0055*np.sin(ph)*np.sign(d); P[:,1]+=A_*.0045*np.cos(ph*1.13+d)
    x=fl(P); v=fl(np.zeros_like(P))
    run(g,x,v,160,grav=(0,0,-9.81),damp=2,floor=0.,mu=.45,off=lay); run(g,x,v,60,grav=(0,0,-9.81),damp=9,floor=0.,mu=.8,off=lay); return smooth(g,x,2)
B={}
B['tee']=dict(kind='top',h=.0125,nx=.088,tip=(.240,-.058),phi=57,slen=.215,cuff=.185,pit=(.268,-.268),len=.70,hemw=.268,fd=.092,bd=.022,cb=1.4e-6,th=.0105,off=.004,hipoff=.012,phif=50,squash=.978,crk=.55)
B['knit']=dict(kind='top',h=.0125,nx=.090,tip=(.252,-.062),phi=45,slen=.525,cuff=.092,pit=(.282,-.285),len=.68,hemw=.255,fd=.085,bd=.02,cb=1.6e-6,th=.011,off=.010,hipoff=.010,rib=(.86,.06,.07),phif=15)
B['hoodie']=dict(kind='top',h=.0130,nx=.092,tip=(.262,-.066),phi=45,slen=.520,cuff=.096,pit=(.292,-.295),len=.70,hemw=.262,fd=.082,bd=.02,cb=1.3e-6,th=.011,off=.011,hipoff=.010,rib=(.84,.06,.07),phif=14,hood=.36)
B['shirt']=dict(kind='top',h=.0125,nx=.080,tip=(.238,-.058),phi=45,slen=.530,cuff=.105,pit=(.272,-.275),len=.74,hemw=.268,fd=.068,bd=.015,cb=2.5e-6,th=.0105,off=.007,hipoff=.012,phif=13,collar=(.030,.054),point=.026)
B['jacket']=dict(kind='top',h=.0130,nx=.086,tip=(.262,-.066),phi=45,slen=.520,cuff=.122,pit=(.300,-.300),len=.70,hemw=.300,fd=.075,bd=.016,cb=4e-7,th=.011,off=.020,hipoff=.006,phif=16,collar=(.030,.062),open=True,D=.21,point=.020)
B['pants']=dict(kind='pants',h=.0130,waist=.213,hip=.282,rise=.285,len=1.03,outx=.262,inx=.052,cb=6e-7,th=.0105,off=.006,wy=1.045,squash=.985,crk=.5)
B['shorts']=dict(kind='pants',h=.0125,waist=.213,hip=.288,rise=.285,len=.50,outx=.318,inx=.030,cb=1.2e-6,th=.0105,off=.006,wy=1.045,squash=.98,crk=.6)
if __name__=='__main__':
    import vm, trimesh
    body=trimesh.load('out/body.ply'); names=sys.argv[1:] or list(B)
    for nm in names:
        t=time.time(); k=B[nm]; g=setup(build_top(k) if k['kind']=='top' else build_pants(k)); print(nm,'verts',g.N,'tri',len(g.stri),end=' ')
        H=sim_hang(g); F=sim_floor(g); W=sim_worn(g); print('%.1fs'%(time.time()-t), 'hang z',H[:,2].min().round(3),H[:,2].max().round(3))
        np.savez('out/sim_%s.npz'%nm,H=H,F=F,W=W); c=(.55,.6,.66)
        cy=-.36 if k['kind']=='top' else -.5; sp=1.0 if k['kind']=='top' else 1.2
        ims=[vm.view([(H,g.stri,c)],v_,size=(420,600),cen=(0,cy,0),span=sp) for v_ in('front','34','side')]
        ims+=[vm.view([(F,g.stri,c)],'front',size=(520,600),cen=(0,cy+.05,0),span=sp)]
        wc=1.15 if k['kind']=='top' else .6
        ims+=[vm.view([(body.vertices,body.faces,(.85,.8,.75)),(W,g.stri,c)],v_,size=(420,600),cen=(0,wc,0),span=1.25) for v_ in('front','34','b34')]
        import cv2; cv2.imwrite('out/s_%s.png'%nm,np.hstack(ims))
