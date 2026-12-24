"""Step 7: single trees: the tops of what stands above the terrain and is no building, bridge or mast.

Writes trees.npy: x, y, height, crown radius, kind (0 round, 1 tall and narrow, 2 pollarded plane, 3 conifer), tint
(0 fresh green, 1 dark green, 2 copper red, 3 pale). Forests stay a ground class: data.js can scatter trees in them.
"""
import pickle
import numpy as np, numba as nb, shapely
from scipy.ndimage import binary_dilation, binary_opening, gaussian_filter, maximum_filter
from cover import FOREST, OLD_TOWN
from geo import Raster, av, burn


@nb.njit(cache=True)
def crowns(C, S, top, hmin, st, k0, k1):
    """Peaks of S, highest first, each taking the cells around it that still look like its crown."""
    h, w = C.shape
    taken = np.zeros((h, w), np.uint8)
    out = []
    order = np.argsort(-S.ravel()[top])
    for o in order:
        i, j = top[o] // w, top[o] % w
        z = S[i, j]
        if z < hmin or taken[i, j]:
            continue
        rmax = min(9.0, k0 + k1 * z)
        # radius: how far, in eight directions, the crown goes before it falls below 45 % or climbs again
        s = 0.0
        for a in range(12):
            dy, dx = np.sin(a * np.pi / 6), np.cos(a * np.pi / 6)
            r, last = 0.0, z
            while r < rmax:
                r += st
                y, x = int(i + 0.5 + dy * r / st), int(j + 0.5 + dx * r / st)
                if y < 0 or x < 0 or y >= h or x >= w or C[y, x] < 0.42 * z or S[y, x] > last + 0.5 or taken[y, x]:
                    break
                last = min(last, S[y, x])
            s += r
        r = s / 12
        if r < 0.8:
            continue
        m = int(r * 0.85 / st) + 1
        for y in range(max(0, i - m), min(h, i + m + 1)):
            for x in range(max(0, j - m), min(w, j + m + 1)):
                if (y - i) ** 2 + (x - j) ** 2 <= m * m:
                    taken[y, x] = 1
        out.append((i, j, z, r))
    return out


def find(dsm, dtm, solid, hmin):
    st = dsm.st
    C = np.asarray(dsm.a) - np.asarray(dtm.a)
    C = np.where(solid | (C < 0) | (C > 45), 0, C).astype(np.float64)
    C = np.where(binary_opening(C > 1.8, iterations=1 if st > 0.7 else 2), C, 0)  # no masts, wires, walls
    S = gaussian_filter(C, 1.1 / st)
    top = np.flatnonzero((S == maximum_filter(S, size=int(2.5 / st) | 1)) & (S > hmin * 0.8))
    T = crowns(C, S, top, hmin * 0.8, st, 1.5, 0.28)
    out = [(dsm.x0 + (j + 0.5) * st, dsm.y1 - (i + 0.5) * st, C[max(0, i - 1) : i + 2, max(0, j - 1) : j + 2].max(), r) for i, j, z, r in T]
    return np.array(out)


def main():
    houses = pickle.load(open("houses.pkl", "rb"))
    aare = pickle.load(open("river.pkl", "rb"))
    river = aare["area"]
    solids = [shapely.Polygon(f[:, :2]).buffer(0.9) for h in houses if h["level"] < 2 or max(abs(h["facets"][0][0][:2])) < 3000 for f in h["facets"]]
    solids += [g.buffer(1) for g, p in av("bodenbedeckung", ["art_txt"]) if p["art_txt"] == "Gebaeude"]
    solids += [g.buffer(1.5) for g, p in av("einzelobjekt_flaeche", ["art_txt"]) if p["art_txt"] in ("Bruecke_Passerelle", "Unterstand", "Silo_Turm_Gasometer", "Hochkamin")]
    out = []
    for a, b, lim, hmin in (("dsm05", "dtm05", 640, 3.0), ("dsm1", "dtm1", 2060, 5.0)):
        s, t = Raster.load(a), Raster.load(b)
        if a == "dsm1":  # only the middle of the 7 km raster
            c0, r0 = int(-2160 - s.x0), int(s.y1 - 2160)
            s, t = (Raster(np.array(q.a[r0 : r0 + 4320, c0 : c0 + 4320]), -2160, 2160, 1.0) for q in (s, t))
        solid = burn([(g, 1) for g in solids], s.x0, s.y1, s.st, s.a.shape[1], s.a.shape[0]) > 0
        T = find(s, t, solid, hmin)
        inside = np.maximum(abs(T[:, 0] + 64), abs(T[:, 1])) < lim
        if out:
            inside &= np.maximum(abs(T[:, 0] + 64), abs(T[:, 1])) >= 640
        out.append(T[inside])
        print(a, len(T), "trees,", inside.sum(), "kept")
    T = np.concatenate(out)
    cover = Raster.load("cover4")
    wood = binary_dilation(cover.a == FOREST, iterations=1)
    j, i = ((T[:, 0] - cover.x0) / 4).astype(int).clip(0, 1023), ((cover.y1 - T[:, 1]) / 4).astype(int).clip(0, 1023)
    far = np.maximum(abs(T[:, 0] + 64), abs(T[:, 1])) >= 512
    T = T[~(wood[i, j] & far)]
    wet = np.array([river.contains(shapely.Point(p)) and river.boundary.distance(shapely.Point(p)) > 1 for p in T[:, :2]])
    T = T[~wet]
    T = T[np.hypot(T[:, 0] + 164, T[:, 1] - 76) > 1]  # stands in the corner of a house at the market
    for run in aare["shores"]:  # crowns lean over the quays; the trunks stand 2.2 m behind the wall
        p, n, wall = run["p"], run["n"], run["wall"]
        for k in np.flatnonzero(wall[:-1]):
            d = p[k + 1] - p[k]
            f = np.clip(((T[:, :2] - p[k]) @ d) / (d @ d), 0, 1)
            foot = p[k] + f[:, None] * d
            off = np.hypot(*(T[:, :2] - foot).T) * np.sign((T[:, :2] - foot) @ n[k])
            m = (abs(off) < 4) & (off < 2.2)
            T[m, :2] = foot[m] + n[k] / np.hypot(*n[k]) * 2.2
    ph = Raster.load("photo05")
    rgb = np.stack([Raster(gaussian_filter(ph.a[k].astype(np.float32), 1.5), ph.x0, ph.y1, ph.st).at(T[:, 0], T[:, 1]) for k in range(3)])
    out2 = np.abs(T[:, :2]).max(1) > 1400
    if out2.any():
        p2 = Raster.load("photo2")
        rgb[:, out2] = np.stack([Raster(p2.a[k, 3000:8000, 2500:7500].astype(np.float32), p2.x0 + 5000, p2.y1 - 6000, 2).at(T[out2, 0], T[out2, 1]) for k in range(3)])
    r, g, b = rgb
    l = (r + g + b) / 3
    bank = np.array([river.exterior.distance(shapely.Point(p)) for p in T[:, :2]])
    town = np.array([OLD_TOWN.buffer(30).contains(shapely.Point(p)) for p in T[:, :2]])
    slim = T[:, 2] / T[:, 3]
    kind = np.where(slim > 5.6, 1, 0)
    kind[(slim > 4.2) & (l < 62) & (g < b * 1.35) & (T[:, 2] > 9)] = 3
    kind[(T[:, 2] < 9.5) & (T[:, 2] > 3.2) & (bank < 34) & (T[:, 0] > -330) & (T[:, 0] < 240)] = 2
    tint = np.where(l < 62, 1, 0)
    tint[(r > g * 1.06) & (r > b * 1.08) & (l < 95)] = 2
    tint[(r > g * 0.97) & (l > 95)] = 3
    T = np.column_stack([T, kind, tint])
    np.save("trees.npy", T)
    print(len(T), "kinds", np.bincount(kind), "tints", np.bincount(tint), "height", np.percentile(T[:, 2], [5, 50, 95]).round(1), "radius", np.percentile(T[:, 3], [5, 50, 95]).round(1))


if __name__ == "__main__":
    main()
