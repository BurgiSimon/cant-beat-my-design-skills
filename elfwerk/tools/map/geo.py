"""Shared by all steps: the local frame, the grids, tile reading and small raster helpers.

Local metres: x east, y north from LV95 E 2607600 / N 1228450; z above the Aare's level (Z0 m above sea).
A raster is an array with row 0 in the north; a "node" grid holds values at its corners' nodes, not at cell centres.
"""
import glob, math, os, pickle
import numpy as np
from scipy.ndimage import map_coordinates

E0, N0, Z0 = 2607600.0, 1228450.0, 426.1
RAW = "raw"
R_EARTH = 6371000 / 0.87  # with the usual refraction

# Node grids of the ground: centre x, centre y, step, nodes per side. Each one lies on the lines of the next.
NEAR, MID, FAR = (-64, 0, 2, 513), (-64, 0, 8, 513), (-64, 0, 32, 513)


def nodes(g):
    cx, cy, st, n = g
    h = st * (n - 1) / 2
    return cx - h + np.arange(n) * st, cy + h - np.arange(n) * st  # x west to east, y north to south


def lonlat(e, n):
    y, x = (e - 2600000) / 1e6, (n - 1200000) / 1e6
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y**3
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.0140 * x**3
    return lon * 100 / 36, lat * 100 / 36


def lv95(lon, lat):
    p, l = (lat * 3600 - 169028.66) / 10000, (lon * 3600 - 26782.5) / 10000
    e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l**3
    n = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p**3
    return e, n


class Raster:
    """An array over the local frame: x0 and y1 are the outer corner in the north-west, st the cell size."""

    def __init__(self, a, x0, y1, st):
        self.a, self.x0, self.y1, self.st = a, x0, y1, st

    def at(self, x, y, order=1):
        x, y = np.asarray(x, float), np.asarray(y, float)
        c = np.array([((self.y1 - y) / self.st - 0.5).ravel(), ((x - self.x0) / self.st - 0.5).ravel()])
        return map_coordinates(self.a, c, order=order, mode="nearest").reshape(x.shape)

    def save(self, name):
        np.save(name + ".npy", self.a)
        np.save(name + ".geo.npy", [self.x0, self.y1, self.st])

    @staticmethod
    def load(name):
        return Raster(np.load(name + ".npy", mmap_mode="r"), *np.load(name + ".geo.npy"))


def tiles(folder, step):
    """All 1 km tiles of a folder as one float raster of the given step (block means)."""
    import rasterio

    f = {tuple(map(int, os.path.basename(p)[:-4].split("-"))): p for p in glob.glob(f"{RAW}/{folder}/*.tif")}
    es, ns = [k[0] for k in f], [k[1] for k in f]
    e0, e1, n0, n1, k = min(es), max(es) + 1, min(ns), max(ns) + 1, round(1000 / step)
    out = None
    for (e, n), p in f.items():
        with rasterio.open(p) as d:
            a = d.read()
        q = a.shape[1] // k
        a = a.astype(np.float32)
        if q > 1:
            a = a[:, : k * q, : k * q].reshape(a.shape[0], k, q, k, q).mean((2, 4))
        if out is None:
            out = np.full((a.shape[0], (n1 - n0) * k, (e1 - e0) * k), np.nan, np.float32)
        r, c = (n1 - 1 - n) * k, (e - e0) * k
        out[:, r : r + k, c : c + k] = a
    return Raster(out[0] if out.shape[0] == 1 else out, e0 * 1000 - E0, n1 * 1000 - N0, step)


def burn(shapes, x0, y1, st, w, h, dtype="uint8", touched=False):
    """Paints (polygon or line, value) pairs in order into a w x h raster."""
    from rasterio.features import rasterize
    from rasterio.transform import from_origin

    shapes = [(g, v) for g, v in shapes if g is not None and not g.is_empty]
    if not shapes:
        return np.zeros((h, w), dtype)
    return rasterize(shapes, (h, w), fill=0, transform=from_origin(x0, y1, st, st), dtype=dtype, all_touched=touched)


def av(layer, cols, where=None):
    """A layer of the official cadastral survey, all municipalities, in the local frame: [(geometry, {col: value})]."""
    import pyogrio, shapely

    out = []
    for p in sorted(glob.glob(f"{RAW}/av/*.gpkg")):
        _, _, g, f = pyogrio.raw.read(p, layer=layer, columns=cols, where=where)
        names = list(pyogrio.read_info(p, layer=layer)["fields"])
        names = [c for c in names if c in cols]
        g = shapely.transform(shapely.force_2d(shapely.from_wkb(g)), lambda c: c - [E0, N0])
        out += [(g[i], {c: f[j][i] for j, c in enumerate(names)}) for i in range(len(g))]
    return out


def vt():
    """The federal vector map (zoom 14), clipped at the tile edges, in the local frame: {layer: [(geometry, properties)]}."""
    import mapbox_vector_tile as M, shapely
    from shapely.geometry import shape

    if os.path.exists("vt.pkl"):
        return pickle.load(open("vt.pkl", "rb"))
    out = {}
    for p in sorted(glob.glob(f"{RAW}/vt/*.pbf")):
        z, tx, ty = map(int, os.path.basename(p)[:-4].split("_"))
        n = 2**z

        def to(c):
            x, y = (tx + c[:, 0] / 4096) / n, (ty + 1 - c[:, 1] / 4096) / n
            lon, lat = x * 360 - 180, np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * y))))
            e, no = lv95(lon, lat)
            return np.column_stack([e - E0, no - N0])

        for l, v in M.decode(open(p, "rb").read()).items():
            s = 4096 / v["extent"]
            for f in v["features"]:
                g = shape(f["geometry"])
                if not g.is_valid:
                    g = g.buffer(0)
                g = shapely.clip_by_rect(g, 0, 0, v["extent"], v["extent"])
                if g.is_empty:
                    continue
                out.setdefault(l, []).append((shapely.transform(g, lambda c: to(c * s)), f["properties"]))
    pickle.dump(out, open("vt.pkl", "wb"))
    return out
