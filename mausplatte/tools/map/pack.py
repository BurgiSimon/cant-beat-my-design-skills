"""Step 4 of 4: cuts it down to what the two cameras can see and packs it into assets/zermatt.bin.gz (read by js/scene/data.js)."""
import numpy as np, json, gzip, zlib, struct, os
from lens import render,tab,samp,H,near,kn
from scipy.ndimage import binary_dilation, gaussian_filter
from shapely.geometry import Polygon, Point, LineString, box
from shapely.affinity import rotate
from shapely.strtree import STRtree
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"../../assets/")
E0,N1=2606000,1104000
def crop(e0,n0,e1,n1,step):
    a=H[(N1-n1)//10:(N1-n0)//10,(e0-E0)//10:(e1-E0)//10]; k=step//10
    return a.reshape(a.shape[0]//k,k,a.shape[1]//k,k).mean((1,3)) if k>1 else a.copy()
# --- what the two cameras can see (with generous neighbours of the lens)
vis=np.zeros(H.shape,bool)
def see(*a):
    D,PE,PN,Z=render(H,near,*a); m=D>0
    i=((N1-PN[m])/10).astype(int); j=((PE[m]-E0)/10).astype(int); ok=(i>=0)&(j>=0)&(i<H.shape[0])&(j<H.shape[1]); vis[i[ok],j[ok]]=True
fh=[900,900,900,950,1020,1180,1330,1470,1500,1500];fv=[690,690,690,660,570,520,560,1400,1600,1600];yh=[166,168,176,188,228,286,318,444,468,468]
for ch in (1940.,1985.,2050.):
    for xc in (620.,):
        see(2624900.,1096900.,ch,np.radians(236.4),1240,900,xc+80,tab(kn,fh),tab(kn,fv),tab(kn,yh)+80)
for ch in (2539.,2546.,2570.):
    see(2628120.,1095852.,ch,np.radians(249.4),1300,520,700.,tab(kn,[1700]*10),tab(kn,[1800]*10),tab(kn,[400]*10))
vis=binary_dilation(vis,iterations=5)
def enc(a,q,mask=None):
    v=np.round(a/q).astype(np.int32); h,w=v.shape; res=np.zeros_like(v); 
    if mask is None: mask=np.ones_like(v,bool)
    rec=v.copy()
    # plane predictor on reconstructed values; unseen cells take the prediction itself
    for i in range(h):
        up=rec[i-1] if i else np.zeros(w,np.int32); r=rec[i]; l=0; ul=0
        for j in range(w):
            u=int(up[j]); p= u+l-ul if i and j else (l if j else u)
            if mask[i,j]: res[i,j]=v[i,j]-p; r[j]=v[i,j]
            else:
                # keep it from drifting: average of the neighbours
                r[j]=p
            l=int(r[j]); ul=u
    z=np.where(res>=0,res*2,-res*2-1).astype(np.uint16)
    return (z&255).astype(np.uint8).tobytes()+(z>>8).astype(np.uint8).tobytes(), rec*q
parts=[];meta={}
def add(name,data,**kw): meta[name]=dict(off=sum(map(len,parts)),len=len(data),**kw); parts.append(data); print(name,len(data),"->",len(zlib.compress(data,9)),kw)
def grid(name,e0,n0,e1,n1,step,q,masked=True):
    a=crop(e0,n0,e1,n1,step); m=None
    if masked:
        k=step//10; mm=vis[(N1-n1)//10:(N1-n0)//10,(e0-E0)//10:(e1-E0)//10]; m=mm.reshape(a.shape[0],k,a.shape[1],k).any((1,3)); print(name,"visible",m.mean())
        # smooth fill of unseen cells so nothing drifts
        a=np.where(m,a,gaussian_filter(a,4))
        sm=np.round(gaussian_filter(crop(e0,n0,e1,n1,step),6)/(q*8))*(q*8)
    if not masked: d,rec=enc(a,q)
    else:
        assert True
    if masked: # cheaper: unseen cells coarse
        d,rec=enc(a,q,m); d+=np.packbits(m).tobytes()
    add(name,d,m=1 if masked else 0,e0=e0,n1=n1,w=a.shape[1],h=a.shape[0],step=step,q=q)
grid("far",2608000,1084000,2636000,1102000,50,3,False)
grid("mid",2613000,1084400,2629000,1097400,20,1)
grid("horn",2615400,1089600,2620400,1094600,10,1)
grid("near",2622000,1093000,2625400,1097400,10,.5)
c=np.load("cover10.npy") # 2614..2628, 1099..1084
cv=vis[(N1-1099000)//10:(N1-1084000)//10,(2614000-E0)//10:(2628000-E0)//10]
c2=c[:1500,:1400].reshape(750,2,700,2); cc=c2[:,0,:,0].copy(); vv=cv.reshape(750,2,700,2).any((1,3)); 
# most common would be nicer; the median filter already cleaned it
last=0
for i in range(750):
    for j in range(700):
        if vv[i,j]: last=cc[i,j]
        else: cc[i,j]=last
add("cover",cc.tobytes(),e0=2614000,n1=1099000,w=700,h=750,step=20)
v=np.load("vcover.npy"); from scipy.ndimage import median_filter as mf; q5=mf((v==5).astype(np.uint8),11)>0; v=np.where((v==5)|(v==0),np.where(q5,5,0),v).astype(np.uint8); add("village",v.tobytes(),e0=2623200,n1=1097600,w=900,h=1200,step=2)
# --- houses
gwr=[(Point(f["geometry"]["coordinates"]),f["properties"]) for f in json.load(open("gwr.json"))]
tree=STRtree([p for p,_ in gwr]); out=[]
LAND=[("church",2623825,1096490),("ggb",2623986,1096978)]
def split(p,depth=0):
    r=p.minimum_rotated_rectangle
    if r.area==0: return []
    if p.area/r.area<.76 and p.area>160 and depth<3:
        x=list(r.exterior.coords); a,b=np.array(x[0]),np.array(x[1]); d=np.array(x[2])
        if np.hypot(*(a-b))<np.hypot(*(b-d)): a,b=b,d; 
        best=None
        for t in (.35,.5,.65):
            m=a+(b-a)*t; u=(b-a)/np.hypot(*(b-a)); n=np.array([-u[1],u[0]])*500; u=u*500
            h1=Polygon([m+n,m-n,m-n-u,m+n-u]); q=[p.intersection(h1),p.difference(h1)]
            q=[g for x in q for g in (x.geoms if hasattr(x,"geoms") else [x]) if g.area>12 and g.geom_type=="Polygon"]
            s=sum(g.area for g in q)/max(1,sum(g.minimum_rotated_rectangle.area for g in q))
            if best is None or s>best[0]: best=(s,q)
        return [z for g in best[1] for z in split(g,depth+1)]
    return [(p,r)]
n=0
for f in json.load(open("vec.json")):
    for poly in f["geometry"]["coordinates"]:
        P=Polygon([q[:2] for q in poly[0]]); 
        if P.area<14: continue
        hits=[gwr[i][1] for i in tree.query(P.buffer(1.5)) if P.buffer(1.5).contains(gwr[i][0])]
        pr=max(hits,key=lambda p:p.get("garea") or 0) if hits else {}
        kl=pr.get("gklas"); per=pr.get("gbaup") or 0; st=pr.get("gastw"); name=pr.get("gbez") or ""
        if "Mauritius" in name: k=9
        elif kl==1211 or (kl==1212): k=2
        elif kl in(1242,1241): k=4
        elif kl in(1251,1230,1220): k=5
        elif kl in(1271,1274,1252) or P.area<48: k=3
        elif per and per<=8012: k=0
        else: k=1
        if "Englische" in name: k=8
        if not st: st={3:2,4:1,5:2}.get(k, 2 if P.area<120 else 3 if P.area<260 else 4)
        for p,r in split(P):
            x=np.array(r.exterior.coords)[:4]; e1,e2=x[1]-x[0],x[2]-x[1]; l1,l2=np.hypot(*e1),np.hypot(*e2); c0=x.mean(0)
            if l1<l2: e1,l1,l2=e2,l2,l1
            ang=np.degrees(np.arctan2(e1[1],e1[0]))%180
            out+=[round((c0[0]-2622000)*2),round((c0[1]-1094000)*2),round(l1*2),round(l2*2),round(ang),int(st),k,min(99,max(0,per-8000))]; n+=1
print("houses",n)
a=np.array(out,np.int16).reshape(-1,8); a=a[np.lexsort((a[:,0],a[:,1]))]; add("houses",a.T.astype("<i2").tobytes(),n=n)
head=json.dumps(meta,separators=(",",":")).encode(); blob=struct.pack("<I",len(head))+head+b"".join(parts)
gz=gzip.compress(blob,9,mtime=0); open(OUT+"zermatt.bin.gz","wb").write(gz); print("total",len(blob),len(gz))
