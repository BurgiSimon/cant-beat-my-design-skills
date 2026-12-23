"""Step 1: fetches the open data into ./raw (about 2.5 GB). Files that are already there are kept."""
import concurrent.futures as cf, gzip, io, json, math, os, urllib.request, zipfile
from geo import RAW, lonlat

UA = {"User-Agent": "map-tools/1.0"}
STAC = "https://data.geo.admin.ch/api/stac/v0.9/collections/"


def read(url):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600).read()
        except Exception as e:
            err = e
    raise RuntimeError(f"{url}: {err}")


def items(coll, e0, n0, e1, n1, pick, newest=True):
    """The newest asset whose name contains pick, for every 1 km tile (km, half open)."""
    a, b = lonlat(e0 * 1000 + 50, n0 * 1000 + 50), lonlat(e1 * 1000 - 50, n1 * 1000 - 50)
    url, best = f"{STAC}{coll}/items?bbox={a[0]:.5f},{a[1]:.5f},{b[0]:.5f},{b[1]:.5f}&limit=100", {}
    while url:
        d = json.loads(read(url))
        for f in d["features"]:
            p = f["id"].split("_")
            for s in f["assets"].values():
                if pick in s["href"]:
                    best[p[-1]] = max(best.get(p[-1], ("", "")), (p[-2], s["href"]))
        url = next((l["href"] for l in d["links"] if l["rel"] == "next"), None)
    ok = lambda t: "-" in t and (len(t) < 9 or (e0 <= int(t[:4]) < e1 and n0 <= int(t[5:]) < n1))
    return {t: v[1] for t, v in best.items() if ok(t)}


jobs = []  # (url, target); a target that ends in / takes what a zip holds
for coll, box, pick, to in [
    ("ch.swisstopo.swisssurface3d-raster", (2604, 1225, 2611, 1232), "_0.5_2056_5728.tif", "dsm"),
    ("ch.swisstopo.swissalti3d", (2604, 1225, 2611, 1232), "_0.5_2056_5728.tif", "dtm"),
    ("ch.swisstopo.swissimage-dop10", (2606, 1227, 2609, 1230), "_0.1_2056.tif", "photo10"),
    ("ch.swisstopo.swissimage-dop10", (2598, 1218, 2618, 1240), "_2_2056.tif", "photo2"),
]:
    jobs += [(u, f"{to}/{t}.tif") for t, u in items(coll, *box, pick).items()]
b = items("ch.swisstopo.swissbuildings3d_3_0", 2603, 1224, 2613, 1234, ".gdb.zip")
jobs += [(u, f"b3/{t}/") for t, u in b.items()]
SO = "https://files.geo.so.ch/ch.so.agi.av.mopublic/aktuell/"
for m in (2513, 2517, 2526, 2527, 2534, 2541, 2542, 2544, 2545, 2547, 2550, 2551, 2553, 2554, 2555, 2556, 2601):
    jobs.append((f"{SO}{m}.ch.so.agi.av.mopublic.gpkg.zip", "av/"))
jobs.append(("https://public.madd.bfs.admin.ch/so.zip", "gwr/"))


def tile(e, n, z=14):
    lon, lat = lonlat(e, n)
    r = math.radians(lat)
    return int((lon + 180) / 360 * 2**z), int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2**z)


c = [tile(e, n) for e in (2599200, 2615900) for n in (1220100, 1236800)]
for x in range(min(a for a, _ in c), max(a for a, _ in c) + 1):
    for y in range(min(b for _, b in c), max(b for _, b in c) + 1):
        u = f"https://vectortiles.geo.admin.ch/tiles/ch.swisstopo.base.vt/v1.0.0/14/{x}/{y}.pbf"
        jobs.append((u, f"vt/14_{x}_{y}.pbf"))


def get(job):
    url, to = job
    p = f"{RAW}/{to}"
    mark = f"{RAW}/.done/{os.path.basename(url)}"
    if os.path.exists(mark if to.endswith("/") else p):
        return 0
    os.makedirs(p if to.endswith("/") else os.path.dirname(p), exist_ok=True)
    d = read(url)
    if to.endswith("/"):
        zipfile.ZipFile(io.BytesIO(d)).extractall(p)
        os.makedirs(f"{RAW}/.done", exist_ok=True)
        open(mark, "w").close()
    else:
        open(p, "wb").write(gzip.decompress(d) if d[:2] == b"\x1f\x8b" else d)
    return len(d)


with cf.ThreadPoolExecutor(10) as ex:
    print(f"{len(jobs)} files, {sum(ex.map(get, jobs)) / 1e6:.0f} MB fetched")

# The land out to 130 km: windows of swissALTIRegio (10 m, one 10 GB file), read over the network at a lower resolution.
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

src = "/vsicurl/https://data.geo.admin.ch/ch.swisstopo.swissaltiregio/swissaltiregio/swissaltiregio_2056_5728.tif"
for name, (e0, n0, e1, n1), st in [("regio20", (2598000, 1219000, 2617000, 1238000), 20), ("regio100", (2470000, 1090000, 2740000, 1360000), 100)]:
    if not os.path.exists(f"{RAW}/{name}.npz"):
        with rasterio.open(src) as d:
            w, h = round((e1 - e0) / st), round((n1 - n0) / st)
            a = d.read(1, window=from_bounds(e0, n0, e1, n1, d.transform), out_shape=(h, w), resampling=Resampling.average, boundless=True, fill_value=-9999)
        np.savez_compressed(f"{RAW}/{name}.npz", a=a.astype(np.float32), e0=e0, n1=n1, st=st)
        print(name, a.shape, a[a > -500].min(), a.max(), (a < -500).mean())
