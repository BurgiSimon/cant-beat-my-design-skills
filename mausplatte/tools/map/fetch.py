"""Step 1 of 4: fetches what the map data is made from, all of it open federal data, into the current folder.

Run the four steps in one empty working folder outside the repository (they leave about 1.2 GB there):

    python3 .../tools/map/fetch.py && python3 .../tools/map/mosaic.py && python3 .../tools/map/classes.py && python3 .../tools/map/pack.py

rail.py stands alone: it prints the line of the rack railway for js/scene/lines.js.

They need numpy, scipy, numba, shapely, pillow and tifffile. pack.py writes ../../assets/zermatt.bin.gz.
Sources: swisstopo (swissALTI3D, SWISSIMAGE, swissTLM3D, VECTOR25) and the Federal Statistical Office (GWR, the
Register of Buildings and Dwellings) through api3.geo.admin.ch, data.geo.admin.ch and wms.geo.admin.ch; NASA SRTM
beyond the border (N46E007.hgt.gz and N45E007.hgt.gz, to be put into the folder by hand).
"""
import json,os,urllib.parse,urllib.request,concurrent.futures as cf
os.makedirs("t2",exist_ok=True)
# bbox in wgs84 covering E 2612..2632, N 1086..1101
items={}
url="https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=7.59,45.90,7.86,46.07&limit=100"
while url:
    d=json.load(urllib.request.urlopen(url))
    for f in d["features"]:
        _,y,t=f["id"].split("_")
        for k,a in f["assets"].items():
            if "_2_2056" in k and k.endswith(".tif"):
                if t not in items or items[t][0]<y: items[t]=(y,a["href"])
    url=next((l["href"] for l in d.get("links",[]) if l["rel"]=="next"),None)
print(len(items))
def get(t):
    p=f"t2/{t}.tif"
    if not os.path.exists(p):
        for i in range(3):
            try: urllib.request.urlretrieve(items[t][1],p); break
            except Exception as e: print(t,e)
    return t
with cf.ThreadPoolExecutor(16) as ex: list(ex.map(get,items))
print("done",len(os.listdir("t2")))

# --- the houses: footprints (VECTOR25) and what the register knows about each (GWR)
def q(layer,ext):
    out=[];off=0
    while True:
        p=dict(geometryType="esriGeometryEnvelope",geometry=",".join(map(str,ext)),tolerance=0,layers="all:"+layer,returnGeometry="true",sr=2056,geometryFormat="geojson",limit=200,offset=off,imageDisplay="500,500,96",mapExtent=",".join(map(str,ext)))
        for i in range(4):
            try: r=json.load(urllib.request.urlopen("https://api3.geo.admin.ch/rest/services/ech/MapServer/identify?"+urllib.parse.urlencode(p),timeout=30))["results"]; break
            except Exception as e: err=e
        else: print("fail",layer,ext,err); return out
        out+=r
        if len(r)<200: return out
        off+=200
tiles=[(e,n,e+200,n+200) for e in range(2622800,2625600,200) for n in range(1095000,1098200,200)]
for layer,name in [("ch.swisstopo.vec25-gebaeude","vec"),("ch.bfs.gebaeude_wohnungs_register","gwr")]:
    with cf.ThreadPoolExecutor(12) as ex: rs=list(ex.map(lambda t:q(layer,t),tiles))
    d={str(f["id"]):f for r in rs for f in r}
    json.dump(list(d.values()),open(name+".json","w")); print(name,len(d))

# --- pictures of the ground: the aerial photograph, the woods, the roads and the water, for classes.py
os.makedirs("img",exist_ok=True)
FAR,VIL=("2614000,1084000,2628000,1099000",1400,1500),("2623200,1095200,2625000,1097600",1800,2400)
for name,layer,(box,w,h) in [("far_aerial","swissimage",FAR),("far_wald","swisstlm3d-wald",FAR),("v_aer","swissimage",VIL),("v_road","swisstlm3d-strassen",VIL),("v_water","swisstlm3d-gewaessernetz",VIL),("v_wald","swisstlm3d-wald",(VIL[0],900,1200))]:
    urllib.request.urlretrieve(f"https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ch.swisstopo.{layer}&STYLES=&CRS=EPSG:2056&BBOX={box}&WIDTH={w}&HEIGHT={h}&FORMAT=image/png",f"img/{name}.png"); print(name)
