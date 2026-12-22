import numpy as np, trimesh, fast_simplification
from skimage import measure
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from scipy.interpolate import PchipInterpolator as PI
from matplotlib.path import Path
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
h=.0018
X=np.arange(-.062,.066,h);Y=np.arange(-.012,.20,h);Z=np.arange(-.014,.306,h)
x,y,z=np.meshgrid(X,Y,Z,indexing='ij')
def outline(rows):
    r=np.array(rows); zz=r[:,0]; t=np.linspace(0,1,len(zz)); T=np.linspace(0,1,400)
    zf,m,l=[PI(t,r[:,i])(T) for i in range(3)]
    return np.vstack([np.c_[l,zf],np.c_[-m,zf][::-1]])
def d2(P):
    g=np.stack(np.meshgrid(X,Z,indexing='ij'),-1).reshape(-1,2); q=np.vstack([P,P[:1]]); dens=np.vstack([np.linspace(q[i],q[i+1],4,endpoint=False) for i in range(len(q)-1)])
    d,_=cKDTree(dens).query(g); s=Path(P).contains_points(g); return np.where(s,-d,d).reshape(len(X),len(Z))[:,None,:]
def mc(S,n,sm=.8,it=6):
    S=gaussian_filter(S,sm); v,f,_,_=measure.marching_cubes(S,0,spacing=(h,)*3); v+=[X[0],Y[0],Z[0]]
    m=trimesh.Trimesh(v,f[:,::-1]); m.update_faces(m.area_faces>1e-12); trimesh.smoothing.filter_taubin(m,iterations=it)
    vs,fs=fast_simplification.simplify(m.vertices.astype(np.float32),m.faces,target_count=n); m=trimesh.Trimesh(vs,fs)
    if m.volume<0: m.invert()
    return m
smin=lambda a,b,k:(lambda q:b*(1-q)+a*q-k*q*(1-q))(np.clip(.5+.5*(b-a)/k,0,1))
smax=lambda a,b,k:-smin(-a,-b,k)
OUT=[(0,0,0),(.004,.018,.018),(.016,.029,.030),(.045,.034,.037),(.10,.031,.041),(.155,.036,.047),(.195,.045,.050),(.235,.045,.047),(.265,.036,.036),(.283,.021,.020),(.292,0,0)]
def dome(d,H,R): 
    w=np.clip(-d/R,0,1); return H*np.sqrt(np.clip(1-(1-w)**2.4,0,1))
def sneaker():
    P=outline(OUT); d=d2(P); sp=.010*ss(.20,.295,z)**1.5; yy=y-sp
    solet=.026+.004*ss(.10,.0,z)
    sole=smax(d-.0035-.0015*np.cos(yy/solet*np.pi),np.abs(yy-solet/2)-solet/2,.005)
    H=PI([-.02,0,.03,.07,.10,.125,.16,.20,.235,.265,.30],[.066,.068,.066,.057,.066,.074,.063,.041,.031,.026,.020])(Z)[None,None,:]
    u=yy-.024; inset=d+.0005+.10*np.clip(u-.03,0,1)*.9
    up=smax(smax(u-dome(d,H,.040),inset,.006)*.75,-(u+.012),.004)
    cz=.052; cav=(np.sqrt((x/ .0235)**2+((z-cz)/.040)**2)-1)*.024; cav=smax(cav-.10*np.clip(u-.04,0,1),-(u-.018),.01)
    throat=smax(np.abs(x)-.0135+.02*ss(.10,.19,z),smax(-(z-.075),z-.180,.004),.006); throat=smax(throat,-(u-(dome(d,H,.040)-.006)),.003)
    up2=smax(up,-cav,.006); up2=smax(up2,-throat,.004)
    # tongue
    a=np.array([.182,.036]);b=np.array([.078,.084]); dz=b-a; L=np.hypot(*dz); t=np.clip(((z-a[0])*dz[0]+(u-a[1])*dz[1])/L/L,0,1.0); bow=.012*np.sin(t*np.pi); nx=np.array([-dz[1],dz[0]])/L; nx=-nx if nx[1]<0 else nx
    s=(z-a[0]-t*dz[0])*nx[0]+(u-a[1]-t*dz[1])*nx[1]+6*x*x-bow*.6; end=np.hypot(np.maximum(0,((z-a[0])*dz[0]+(u-a[1])*dz[1])/L-L),0)
    ton=smax(smax(np.abs(s)-.0036,np.abs(x)-(.021+.006*t),.004),end+np.maximum(0,-((z-a[0])*dz[0]+(u-a[1])*dz[1])/L)-.002,.004)
    def surf(xx,zz): i=np.argmin(abs(X-xx));k=np.argmin(abs(Z-zz)); c=np.where(up[i,:,k]<0)[0]; return Y[c.max()] if len(c) else .05
    lc=np.full(x.shape,1.)
    def cap(A,B,r):
        nonlocal lc
        A=np.array(A);B=np.array(B);ab=B-A;t=np.clip(((x-A[0])*ab[0]+(y-A[1])*ab[1]+(z-A[2])*ab[2])/(ab@ab),0,1); q=np.sqrt((x-A[0]-t*ab[0])**2+((y-A[1]-t*ab[1])*1.35)**2+(z-A[2]-t*ab[2])**2)-r; lc=np.minimum(lc,q)
    zs=np.linspace(.168,.098,6)
    for i,zz in enumerate(zs):
        w=.0165+.0045*i/5; yc=surf(.0165+.004*i/5,zz)+.0025
        pts=[(-w-.003,yc-.003,zz-.002),(-w*.5,yc+.0045,zz-.003),(0,yc+.0062,zz-.0035),(w*.5,yc+.0045,zz-.003),(w+.003,yc-.003,zz-.002)]
        for A,B in zip(pts,pts[1:]): cap(A,B,.0027)
    # bow
    zz=.092; yc=surf(.019,.100)+.0085
    for sg in(1,-1):
        pts=[(0,yc+.002,zz),(sg*.014,yc+.006,zz+.006),(sg*.030,yc-.004,zz+.014),(sg*.026,yc-.007,zz+.022),(sg*.010,yc-.0005,zz+.010),(0,yc+.002,zz)]
        for A,B in zip(pts,pts[1:]): cap(A,B,.0021)
        pts=[(0,yc+.002,zz),(sg*.018,yc-.001,zz-.004),(sg*.036,yc-.018,zz+.004),(sg*.042,yc-.034,zz+.010)]
        for A,B in zip(pts,pts[1:]): cap(A,B,.0021)
    heel=smax(np.abs(smax(up,-cav,.006))-.0021,smax(z-.020-.05*(u-.05),smax(-(u-.034),u-.075,.003),.003),.002)
    parts=[(mc(sole,2400,1.2,10),7),(mc(up2,5200),0),(mc(ton,900),0),(mc(lc,3000,.5,3),3),(mc(heel,700,.5,3),8)]
    lin=(np.sqrt((x/ .0235)**2+((z-cz)/.040)**2)<1.12)
    return parts,(cz,.0265,.043,.024+.016)
def boot():
    P=outline([(a,b*.93,c*.93) for a,b,c in OUT]); d=d2(P); sp=.012*ss(.19,.295,z)**1.5+.0*z; yy=y-sp
    arch=.012*ss(.075,.090,z)*(1-ss(.15,.19,z)); 
    sole=smax(d-.0045,smax(-(yy-arch*1.4),yy-.028+.006*ss(.05,.2,z),.0),.003)
    H=PI([-.02,0,.05,.10,.13,.17,.21,.25,.30],[.13,.135,.135,.125,.085,.060,.047,.038,.026])(Z)[None,None,:]
    u=yy-.024+.006*ss(.05,.2,z); base=smax(u-dome(d,H,.040),d+.0005+.0055*ss(.10,.03,z),.006)
    cz=.058-.006*(u/.12); sh=(np.sqrt((x/.0365)**2+((z-cz)/.052)**2)-1)*.036; shaft=smax(sh,smax(u-.128,-(u-.0),.004),.004)
    low=smax(base,u-.075-.0*z,.01); up=smax(smin(low*.8,shaft,.030),-(u+.006),.003)
    cav=smax((np.sqrt((x/.0318)**2+((z-cz)/.047)**2)-1)*.032,-(u-.03),.01); up2=smax(up,-cav,.003)
    el=smax(np.abs(up)-.0014,smax(np.abs(z-cz-.002)-.019-.0+.10*np.clip(.125-u,0,1)*1.05,smax(-(u-.040),u-.1245,.002),.003),.002)
    tab=smax(smax(np.abs(np.hypot(z-(.001),(u-.128)*.9)-.012)-.0016,np.abs(x)-.0085,.002),-(u-.118),.002)
    parts=[(mc(sole,2400,1.2,10),7),(mc(up2,5200),0),(mc(el,1400,.5,3),9),(mc(tab,600,.5,3),9)]
    return parts,None
def pack(parts):
    V=[];F=[];M=[];n=0
    for m,k in parts: V.append(m.vertices);F.append(m.faces+n);M.append(np.full(len(m.vertices),k));n+=len(m.vertices)
    return np.vstack(V),np.vstack(F),np.concatenate(M)
if __name__=='__main__':
    import vm,cv2
    C={0:(.85,.85,.83),7:(.95,.95,.93),3:(.95,.95,.95),8:(.2,.35,.3),9:(.15,.13,.12)}
    ims=[]
    for nm,fn in(('sneaker',sneaker),('boot',boot)):
        parts,_=fn(); v,f,m=pack(parts); np.savez('out/%s.npz'%nm,v=v,f=f,m=m); print(nm,len(v),len(f))
        c=np.array([C[k] if nm=='sneaker' or k!=0 else (.32,.2,.12) for k in m]); c=np.where((m==7)[:,None]&(nm=='boot'),.12,c)
        ims.append(np.hstack([vm.view([(v,f,c)],q,size=(620,420),cen=(0,.07,.145),span=.24) for q in((70,14),(30,30),'top',(200,25))]))
    cv2.imwrite('out/p.png',np.vstack(ims))
