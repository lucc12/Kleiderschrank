import numpy as np, ctypes, cv2
L=ctypes.CDLL('ras.so')
def fp(a): return a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
def rotm(view):
    if view=='top': return np.array([[1,0,0],[0,0,-1],[0,1,0]],float)
    if isinstance(view,tuple): yaw,pit=view
    else: yaw,pit={'front':(0,0),'side':(90,0),'34':(35,8),'back':(180,0),'b34':(215,8)}[view],0
    if isinstance(yaw,tuple): yaw,pit=yaw
    a,b=np.radians(yaw),np.radians(pit)
    R=np.array([[np.cos(a),0,-np.sin(a)],[0,1,0],[np.sin(a),0,np.cos(a)]])
    return np.array([[1,0,0],[0,np.cos(b),-np.sin(b)],[0,np.sin(b),np.cos(b)]])@R
def view(meshes,vw='front',size=(420,900),cen=(0,.92,0),span=2.0):
    w,h=size; zb=np.full(w*h,-1e9,np.float32); o=np.full(w*h*3,225,np.uint8); R=rotm(vw)
    for v,f,c in meshes:
        v=np.asarray(v,float); f=np.ascontiguousarray(f,np.int32); p=(v-np.array(cen))@R.T; s=h/span
        q=np.ascontiguousarray(np.stack([p[:,0]*s+w/2,h/2-p[:,1]*s,p[:,2]],1),np.float32)
        n=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]); vn=np.zeros_like(p)
        for i in range(3):
            for k in range(3): vn[:,k]+=np.bincount(f[:,i],n[:,k],len(p))
        vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-12
        c=np.asarray(c,np.float32); c=np.ascontiguousarray(np.broadcast_to(c,(len(v),3)),np.float32)
        L.ras(len(f),f.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),fp(q),fp(np.ascontiguousarray(vn,np.float32)),fp(c),w,h,fp(zb),o.ctypes.data_as(ctypes.POINTER(ctypes.c_ubyte)))
    return o.reshape(h,w,3)
def sheet(meshes,views,fn,**k): cv2.imwrite(fn,np.hstack([view(meshes,v,**k) for v in views]))
