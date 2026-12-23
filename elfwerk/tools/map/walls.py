"""Step 12: makes the roofs light and finds out where they need walls.

Every edge of a facet that no other facet of the house shares is an outer edge, and gets a code for the wall under it:
0 none (a neighbour's roof covers it), 1 down to the ground, 2 + k down to k half metres below the edge's lower end (onto a
lower neighbour), 255 only a fascia (open roofs). Reads town.pkl; writes built.pkl: houses with facets and codes, the
dormers and chimneys that the surface model shows on the roofs of the old town, and plain boxes for what is further away.
"""
import pickle
from multiprocessing import Pool
import mapbox_earcut as earcut
import numpy as np, shapely
from scipy.ndimage import label, maximum_filter, minimum_filter
from cover import OLD_TOWN, VORSTADT
from dress import normal
from geo import Raster, Z0, av
from hm import heightmap
from relief import coarse


def tidy(rings, weld, line, small):
    """Welds corners closer than `weld`, drops corners on a straight line and facets below `small` square metres."""
    P = np.concatenate(rings)
    U, idx = np.unique(np.round(P, 2), axis=0, return_inverse=True)
    idx = idx.ravel()
    if weld:
        to = np.arange(len(U))
        for i in range(len(U)):
            if to[i] == i:
                d = U[i:] - U[i]
                k = i + np.flatnonzero((np.hypot(d[:, 0], d[:, 1]) < weld) & (abs(d[:, 2]) < weld * 1.5))
                to[k] = np.where(to[k] == k, i, to[k])
        idx = to[idx]
    out, at, keep = [], 0, []
    for k, r in enumerate(rings):
        q = idx[at : at + len(r)]
        at += len(r)
        q = [v for i, v in enumerate(q) if v != q[i - 1]]
        go = True
        while go and len(q) > 3:
            go = False
            for i in range(len(q)):
                a, b, c = U[q[i - 1]], U[q[i]], U[q[(i + 1) % len(q)]]
                t = c - a
                l = np.linalg.norm(t)
                if l < 1e-6 or np.linalg.norm(np.cross(b - a, t)) / l < line:
                    del q[i]
                    go = True
                    break
        if len(q) < 3:
            continue
        f = U[q]
        a = f[:, :2] - f[0, :2]
        if (a[:, 0] * np.roll(a[:, 1], -1) - np.roll(a[:, 0], -1) * a[:, 1]).sum() / 2 > small:
            out.append(f)
            keep.append(k)
    return out, keep


def triangles(ring):
    t = earcut.triangulate_float64(ring[:, :2], np.array([len(ring)], np.uint32)).reshape(-1, 3)
    return ring[t]


def cover_of(houses, x0, y1, st, w, h):
    T = np.concatenate([triangles(f) for q in houses for f in q["facets"]])
    H, I = np.full((h, w), -99.0, np.float32), np.zeros((h, w), np.int32)
    heightmap(T, x0, y1, st, H, I, np.zeros(len(T), np.int32))
    return Raster(H, x0, y1, st)


def codes(h, hm, ground, reach):
    """The wall codes of a house, in the order of its facets and corners; None where a facet of the house continues."""
    key = lambda p: tuple(np.round(p, 2))
    twins = {(key(f[i]), key(f[(i + 1) % len(f)])) for f in h["facets"] for i in range(len(f))}
    A, B, slot, out = [], [], [], []
    for f in h["facets"]:
        c = [None] * len(f)
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            if (key(b), key(a)) not in twins:
                A.append(a)
                B.append(b)
                slot.append((len(out), i))
        out.append(c)
    if not A:
        return out
    A, B = np.array(A), np.array(B)
    if h["kind"] == 6:
        code = np.full(len(A), 255)
    else:
        d = B - A
        l = np.hypot(d[:, 0], d[:, 1]) + 1e-6
        n = np.column_stack([d[:, 1], -d[:, 0]]) / l[:, None]
        t = np.array([0.1, 0.3, 0.5, 0.7, 0.9])
        P = A[:, None] + d[:, None] * t[None, :, None]
        z = np.min([hm.at(P[..., 0] + n[:, None, 0] * r, P[..., 1] + n[:, None, 1] * r, 0) for r in reach], axis=0)
        g = ground.at((A[:, 0] + B[:, 0]) / 2, (A[:, 1] + B[:, 1]) / 2) - Z0
        low = np.minimum(A[:, 2], B[:, 2])
        base = z.min(1) - 0.4
        k = np.ceil((low - base) / 0.5)
        code = np.where((z >= P[..., 2] - 0.25).all(1), 0, np.where((base < g + 1.0) | (k > 250), 1, 2 + np.clip(k, 0, 250)))
    for (f, i), c in zip(slot, code):
        out[f][i] = int(c)
    return out


def roofscape(houses, hm, spare):
    """Dormers and chimneys: what stands out of the modelled roofs in the surface model, near the old town.
    Rows: x, y, foot (height of the roof there), height over it, half width, downhill direction in degrees, 0 chimney / 1 dormer."""
    dsm = Raster.load("dsm05")
    zone = shapely.union(OLD_TOWN, VORSTADT).buffer(25).difference(spare)
    x0, y0, x1, y1 = (np.round(v) for v in zone.bounds)
    X, Y = np.meshgrid(np.arange(x0 + 0.25, x1, 0.5), np.arange(y1 - 0.25, y0, -0.5))
    roof, top = hm.at(X, Y, 1), dsm.at(X, Y, 0) - Z0
    flat = maximum_filter(roof, 5) - minimum_filter(roof, 5) < 3.4  # not at an eave or a party wall
    gy, gx = np.gradient(roof, 0.5)
    slope = np.hypot(gx, gy)
    ok = (roof > -50) & flat & shapely.contains_xy(zone, X, Y)
    lab, _ = label(ok & (top - roof > 0.55))
    out = []
    order = np.argsort(lab.ravel())
    s = lab.ravel()[order]
    for q in np.split(order, np.flatnonzero(np.diff(s)) + 1)[1:]:
        i, j = np.unravel_index(q, lab.shape)
        d = (top - roof)[i, j]
        a, big = len(q) * 0.25, d.max()
        m = d > big * 0.5
        x, y = X[i[m], j[m]].mean(), Y[i[m], j[m]].mean()
        ii, jj = int(round(i.mean())), int(round(j.mean()))
        sl, az = np.median(slope[i, j]), np.degrees(np.arctan2(np.median(gy[i, j]), -np.median(gx[i, j]))) % 360
        z = float(np.median(roof[i[m], j[m]]))
        if 1.2 < a <= 2.6 and sl > 0.35 and 0.7 < big < 1.2:  # a small dormer
            out.append((x, y, z, min(big + 0.3, 2.6), 0.6, az, 1))
        elif a <= 2.6 and big > 0.75:
            out.append((x, y, z, min(big + 0.5, 3.0), np.clip(np.sqrt(a) / 2, 0.35, 0.6), az, 0))
        elif 2.0 < a <= 16 and sl > 0.35 and big > 0.7:
            u = np.radians(az + 90)
            w = np.ptp((X[i, j] - x) * np.cos(u) + (Y[i, j] - y) * np.sin(u)) / 2 + 0.25
            if w < 3:
                out.append((x, y, z, min(big + 0.3, 2.6), np.clip(w, 0.6, 2.2), az, 1))
    return np.array(out)


def box(h):
    """A plain body for a distant house: x, y, half length, half width, direction of the ridge (0-179), eaves and ridge height over the
    ground, type (0 flat, 1 gable, 2 hip), and how much of the box the house fills."""
    F = h["facets"]
    shape = shapely.union_all([shapely.Polygon(f[:, :2]).buffer(0.05) for f in F])
    r = np.array(shape.minimum_rotated_rectangle.exterior.coords)
    d1, d2 = r[1] - r[0], r[2] - r[1]
    l1, l2 = np.hypot(*d1), np.hypot(*d2)
    if l1 < l2:
        d1, d2, l1, l2 = d2, d1, l2, l1
    fill = shape.area / max(l1 * l2, 1)
    if fill < 0.95:  # an L or a T: keep the area right
        l1, l2 = l1 * fill**0.5, l2 * fill**0.5
    ang = np.degrees(np.arctan2(d1[1], d1[0])) % 180
    N = np.array([normal(f) for f in F])
    A = np.array([abs(shapely.Polygon(f[:, :2]).area) for f in F])
    P = np.concatenate(F)
    lo, hi = np.percentile(P[:, 2], 15), P[:, 2].max()
    steep = np.hypot(N[:, 0], N[:, 1]) > 0.12
    if A[steep].sum() < 0.5 * A.sum() or hi - lo < 0.8:
        return *r[:4].mean(0), l1 / 2, l2 / 2, ang, np.average([f[:, 2].mean() for f in F], weights=A), 0.0, 0, fill
    az = (np.degrees(np.arctan2(N[steep, 1], N[steep, 0])) - ang) % 180
    along = np.minimum(az, 180 - az) < 45  # the roof falls along the long side
    wl, wc = A[steep][along].sum(), A[steep][~along].sum()
    if wl > 1.2 * wc:
        ang, l1, l2, wl, wc = (ang + 90) % 180, l2, l1, wc, wl
    kind = 2 if wl > 0.12 * wc else 1
    return *r[:4].mean(0), l1 / 2, l2 / 2, ang, lo, min(hi - lo, l2 * 0.75), kind, fill


def work(a):
    h, level = a
    if level == 1 and len(h["facets"]) < 7 and h["kind"] in (0, 3, 4):
        b = box(h)
        if b[8] > 0.88:
            return b
    if level < 2:
        f, k = tidy(h["facets"], *((0, 0.06, 0.1) if level == 0 else (0.7, 0.25, 2.0))) if h["facets"] else ([], [])
        h["facets"], h["fr"] = f, [h["fr"][i] for i in k]
        return h
    return box(h)


def main():
    town = pickle.load(open("town.pkl", "rb"))
    H = town["houses"]
    dtm05, dtm1 = Raster.load("dtm05"), Raster.load("dtm1")
    far = [h for h in H if h["level"] == 2]
    marked = {i for m in town["landmarks"] for i in m["ids"]}
    was = [i for i, h in enumerate(H) if h["level"] < 2]
    near = [H[i] for i in was]
    with Pool(4) as pool:
        near = pool.map(work, [(H[i], 0 if i in marked else H[i]["level"]) for i in was], 200)
        boxes = pool.map(work, [(h, 2) for h in far], 200)
    plain = [k for k, h in enumerate(near) if isinstance(h, tuple)]  # simple houses in the outer ring are boxes too
    far, boxes = far + [H[was[k]] for k in plain], boxes + [near[k] for k in plain]
    was, near = zip(*[(i, h) for i, h in zip(was, near) if not isinstance(h, tuple)])
    fine = cover_of([h for h in near if h["level"] == 0 and h["facets"]], -920, 860, 0.25, 6880, 6880)
    wide = cover_of([h for h in near if h["facets"]], -2300, 2240, 0.5, 8960, 8960)
    for h in near:
        h["codes"] = codes(h, fine, dtm05, (0.35, 0.8)) if h["level"] == 0 else codes(h, wide, dtm1, (0.6, 1.1))
    order = [i for i, h in enumerate(near) if h["facets"] or was[i] in marked]
    new = {was[o]: i for i, o in enumerate(order)}  # the landmarks' ids follow
    town["houses"] = [near[i] for i in order]
    for m in town["landmarks"]:
        m["ids"] = [new[i] for i in m["ids"]]
    for k in ("lathes", "dials"):
        for q in town[k]:
            q["house"] = new[q["house"]]
    B = np.array(boxes)[:, :8]
    wide_land = coarse("regio20", 20)
    inside = np.maximum(abs(B[:, 0] + 100), abs(B[:, 1])) < 3300
    ground = np.where(inside, dtm1.at(B[:, 0], B[:, 1]), wide_land.at(B[:, 0], B[:, 1])) - Z0
    B[:, 5] -= ground
    town["boxes"] = np.column_stack([B, [h["roof"] for h in far], [h["tone"] for h in far], [h["facade"] for h in far], [h["kind"] for h in far], [h["area"] for h in far], ground])
    own = {i for m in town["landmarks"] if m["id"] in ("st-ursen", "palais-besenval") for i in m["ids"]}  # statues and railings, no chimneys
    spare = shapely.union_all([shapely.Polygon(f[:, :2]).buffer(1.5) for i in own for f in town["houses"][i]["facets"]] + [shapely.Point(l["x"], l["y"]).buffer(6) for l in town["lathes"]])
    town["roofscape"] = roofscape(town["houses"], fine, spare)
    pickle.dump(town, open("built.pkl", "wb"))
    for l in (0, 1):
        q = [h for h in town["houses"] if h["level"] == l]
        c = np.array([k for h in q for f in h["codes"] for k in f if k is not None])
        print("level", l, len(q), "houses", sum(len(h["facets"]) for h in q), "facets", sum(len(f) for h in q for f in h["facets"]), "corners; edges: none", (c == 0).sum(), "ground", (c == 1).sum(), "to a roof", ((c > 1) & (c < 255)).sum(), "fascia", (c == 255).sum())
    r = town["roofscape"]
    print("chimneys", (r[:, 6] == 0).sum(), "dormers", (r[:, 6] == 1).sum(), "boxes", len(B), "types", np.bincount(B[:, 7].astype(int)))


if __name__ == "__main__":
    main()
