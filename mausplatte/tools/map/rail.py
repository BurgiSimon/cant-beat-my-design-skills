"""Prints the rack railway from the valley station to the Gornergrat as it stands in js/scene/lines.js: metres from 2620000/1090000."""
import heapq, json, math, urllib.parse, urllib.request
box="2616000,1086000,2629000,1099000"
d=json.load(urllib.request.urlopen("https://api3.geo.admin.ch/rest/services/ech/MapServer/identify?"+urllib.parse.urlencode(dict(geometryType="esriGeometryEnvelope",geometry=box,tolerance=0,layers="all:ch.swisstopo.swisstlm3d-eisenbahnnetz",returnGeometry="true",sr=2056,geometryFormat="geojson",limit=200,imageDisplay="500,500,96",mapExtent=box))))["results"]
E={}
def key(p): return (round(p[0]),round(p[1]))
segs=[]
for f in d:
    g=f["geometry"]; L=g["coordinates"] if g["type"]=="MultiLineString" else [g["coordinates"]]
    for l in L: segs.append(([tuple(p[:2]) for p in l],f["properties"]))
nodes=[]
def near(p,t=3):
    for i,q in enumerate(nodes):
        if math.dist(p,q)<t: return i
    nodes.append(p); return len(nodes)-1
G={}
for l,_ in segs:
    # split at every vertex so junctions mid-line work
    ids=[near(p,1.5) for p in l]
    for a,b in zip(ids,ids[1:]):
        w=math.dist(nodes[a],nodes[b]); G.setdefault(a,{})[b]=w; G.setdefault(b,{})[a]=w
s=min(G,key=lambda i:math.dist(nodes[i],(2624022,1096974))); t=min(G,key=lambda i:math.dist(nodes[i],(2626664,1092449)))
D={s:0};P={};q=[(0,s)]
while q:
    c,u=heapq.heappop(q)
    if c>D[u]: continue
    for v,w in G[u].items():
        if c+w<D.get(v,1e18): D[v]=c+w;P[v]=u;heapq.heappush(q,(c+w,v))
print("len",D.get(t), nodes[s],nodes[t])
path=[t]
while path[-1]!=s: path.append(P[path[-1]])
path=[nodes[i] for i in reversed(path)]
# simplify (Douglas Peucker 1.5m)
def dp(p,eps):
    if len(p)<3: return p
    a,b=p[0],p[-1]; L=math.dist(a,b) or 1; m,k=0,0
    for i in range(1,len(p)-1):
        x=abs((b[0]-a[0])*(a[1]-p[i][1])-(a[0]-p[i][0])*(b[1]-a[1]))/L
        if x>m:m,k=x,i
    return dp(p[:k+1],eps)[:-1]+dp(p[k:],eps) if m>eps else [a,b]
r=dp(path,2.0); print(len(path),len(r))
print(json.dumps([[round(x-2620000),round(y-1090000)] for x,y in r],separators=(",",":")))
