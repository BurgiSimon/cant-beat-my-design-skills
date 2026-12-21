"""Step 2 of 4: joins the terrain tiles to one grid of 10 m, and one of 2 m round the village."""
import numpy as np, os, tifffile, gzip
E0,E1,N0,N1=2606000,2636000,1080000,1104000
R=10
H=np.full(((N1-N0)//R,(E1-E0)//R),np.nan,np.float32)
near=np.full((3000,3000),np.nan,np.float32) # E2621-2627,N1093-1099 @2m, row 0 = north
for f in os.listdir("t2"):
    e,n=map(int,f[:-4].split("-")); e*=1000;n*=1000
    a=tifffile.imread("t2/"+f).astype(np.float32); a[a<0]=np.nan
    if a.shape!=(500,500): print(f,a.shape); continue
    b=np.nanmean(a.reshape(100,5,100,5),axis=(1,3))
    r=(N1-n-1000)//R; c=(e-E0)//R
    if r>=0 and r+100<=H.shape[0] and c>=0 and c+100<=H.shape[1]: H[r:r+100,c:c+100]=b
    if 2621000<=e<2627000 and 1093000<=n<1099000:
        r=(1099000-n-1000)//2; c=(e-2621000)//2; near[r:r+500,c:c+500]=a
print("nan share",np.isnan(H).mean(), "near nan",np.isnan(near).mean())
# fallback srtm
def hgt(p): return np.frombuffer(gzip.open(p).read(),">i2").reshape(3601,3601).astype(np.float32)
A=np.vstack([hgt("N46E007.hgt.gz")[:-1],hgt("N45E007.hgt.gz")]) # lat 47..45
ee,nn=np.meshgrid(np.arange(E0+R/2,E1,R),np.arange(N1-R/2,N0,-R))
y=(ee-2600000)/1e6; x=(nn-1200000)/1e6
lon=2.6779094+4.728982*y+0.791484*y*x+0.1306*y*x*x-0.0436*y**3
lat=16.9023892+3.238272*x-0.270978*y*y-0.002528*x*x-0.0447*y*y*x-0.0140*x**3
lon*=100/36; lat*=100/36
fx=(lon-7)*3600; fy=(47-lat)*3600
from scipy.ndimage import map_coordinates
S=map_coordinates(A,[fy,fx],order=1,mode="nearest").astype(np.float32)
m=np.isnan(H); 
print("srtm vs alti median diff",np.median((S-H)[~m]))
H[m]=S[m]
np.save("H10.npy",H); np.save("near2.npy",near)
i=np.unravel_index(np.argmax(H[1000:1400,900:1300]),(400,400)); print("max",H[1000:1400,900:1300].max(), E0+(i[1]+900)*R, N1-(i[0]+1000)*R)
