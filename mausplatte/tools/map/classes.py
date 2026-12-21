"""Step 3 of 4: what lies where (rock, meadow, dry grass, wood, snow, water, road), from the pictures of the ground."""
import numpy as np, json
from PIL import Image
from scipy.ndimage import median_filter, binary_dilation, gaussian_filter
H=np.load("H10.npy")
# far cover 10 m, E 2614..2628, N 1099..1084 (row0 north)
a=np.asarray(Image.open("img/far_aerial.png").convert("RGB")).astype(float)
w=np.asarray(Image.open("img/far_wald.png").convert("RGBA"))[...,3]>40
h=H[(1104000-1099000)//10:(1104000-1084000)//10,(2614000-2606000)//10:(2628000-2606000)//10]
print(a.shape,h.shape)
r,g,b=[gaussian_filter(a[...,i],.8) for i in range(3)]; lum=(r+g+b)/3; sat=a.max(2)-a.min(2)
gy,gx=np.gradient(h,10); slope=np.degrees(np.arctan(np.hypot(gx,gy)))
c=np.zeros(h.shape,np.uint8) # 0 rock
grn=(g-(r+b)/2)
c[(grn>6)&(h<3000)]=2      # dry alpine grass
c[(grn>13)&(h<2250)]=1     # green meadow
c[(lum>205)&(h>2650)]=4    # snow and ice
c[(b-r>14)&(lum>120)&(h>2800)]=4
c=median_filter(c,5)
c[w]=3
np.save("cover10.npy",c); print(np.bincount(c.ravel()))
pal=np.array([[120,112,108],[120,170,80],[160,150,90],[30,80,50],[240,245,255],[60,120,200]],np.uint8)
Image.fromarray(pal[c]).save("cover10.png")
# village cover at 2 m
R=np.asarray(Image.open("img/v_road.png").convert("RGBA").resize((900,1200),Image.BOX))
W=np.asarray(Image.open("img/v_water.png").convert("RGBA").resize((900,1200),Image.BOX))
A=np.asarray(Image.open("img/v_aer.png").convert("RGB").resize((900,1200),Image.BOX)).astype(float)
F=np.asarray(Image.open("img/v_wald.png").convert("RGBA"))[...,3]>40
v=np.zeros((1200,900),np.uint8)
gr=A[...,1]-(A[...,0]+A[...,2])/2; l=A.mean(2)
v[(gr<5)&(l>95)]=5 # paved, gravel, roofs, rock
v=median_filter(v,5)
v[(R[...,3]>60)&(R[...,1]>100)]=1
v[F]=3
v[W[...,3]>90]=2
np.save("vcover.npy",v); print(np.bincount(v.ravel()))
pal=np.array([[130,180,90],[225,220,215],[60,130,190],[30,80,50],[0,0,0],[160,155,150]],np.uint8)
Image.fromarray(pal[v]).save("vcover.png")
