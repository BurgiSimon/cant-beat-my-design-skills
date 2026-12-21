"""The lens of the picture, for pack.py: a view in which the scale changes with the distance, so that the village lies
wide in front and the Matterhorn stands as large as it feels. The same tables stand in js/scene/camera.js."""
import numpy as np, numba as nb
E0,N1,R=2606000.,1104000.,10.
H=np.load("H10.npy"); near=np.load("near2.npy")
@nb.njit(fastmath=True)
def samp(H,near,e,n):
    if 2621002<e<2626996 and 1093004<n<1098996:
        x=(e-2621000)/2-.5; y=(1099000-n)/2-.5; A=near
    else:
        x=(e-E0)/R-.5; y=(N1-n)/R-.5; A=H
    i=int(x); j=int(y)
    if i<0 or j<0 or i>=A.shape[1]-1 or j>=A.shape[0]-1: return 0.
    u=x-i; v=y-j
    return (A[j,i]*(1-u)+A[j,i+1]*u)*(1-v)+(A[j+1,i]*(1-u)+A[j+1,i+1]*u)*v
def tab(kn,vals):
    from scipy.interpolate import PchipInterpolator
    d=np.arange(0,26001,20.); k=np.log(np.array(kn)); return PchipInterpolator(k,vals,extrapolate=True)(np.log(np.clip(d,kn[0],kn[-1])))
@nb.njit
def T(A,d):
    u=d/20.; i=int(u); 
    if i>=len(A)-1: return A[-1]
    return A[i]+(A[i+1]-A[i])*(u-i)
@nb.njit(parallel=True,fastmath=True)
def render(H,near,ce,cn,ch,az,W,Hh,xc,FH,FV,YH):
    D=np.full((Hh,W),-1.,np.float32); PE=np.zeros((Hh,W)); PN=np.zeros((Hh,W)); Z=np.zeros((Hh,W),np.float32)
    for x in nb.prange(W):
        yb=Hh; d=30.
        while d<25900 and yb>0:
            fh=T(FH,d); a=az+np.arctan((x-xc)/fh); e=ce+np.sin(a)*d; n=cn+np.cos(a)*d
            z=samp(H,near,e,n); y=T(YH,d)-(z-d*d*6.8e-8-ch)/(d*np.cos(a-az))*T(FV,d)
            yi=int(np.ceil(y))
            if yi<yb:
                for q in range(max(yi,0),min(yb,Hh)): D[q,x]=d;PE[q,x]=e;PN[q,x]=n;Z[q,x]=z
                yb=max(yi,0)
            d+=max(1.5,d*.001)
    return D,PE,PN,Z
kn=[200,600,1100,1700,3000,4200,5600,8000,9400,20000]
