"""Step 3: the Aare: its exact outline, a centre line with widths and flow direction, and its banks, with the quay walls.

Writes river.pkl: area (the outline within 8 km), course (stations: x, y, direction x, y, width left, right, level),
shores (runs of points x, y, height of the land behind them, wall or not).
"""
import pickle
import numpy as np, shapely
from scipy.ndimage import distance_transform_edt, gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from geo import E0, N0, RAW, Raster, Z0, av, burn, vt

parts = lambda g: list(g.geoms) if hasattr(g, "geoms") else [g]


def even(P, step):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    q = np.linspace(0, s[-1], int(s[-1] / step) + 1)
    return np.column_stack([np.interp(q, s, P[:, k]) for k in (0, 1)])


def main():
    fed = [g.buffer(0.6) for g, p in vt()["water"] if p["class"] == "river"]
    fed = shapely.union_all(fed).buffer(-0.6)
    emme_box = shapely.union_all([shapely.box(2430, -9000, 3400, 1330), shapely.box(-600, -9000, 3400, -3400)])
    aare = max(parts(fed.difference(emme_box)), key=lambda g: g.area)
    survey = av("bodenbedeckung", ["art_txt"])
    flowing = shapely.union_all([g.buffer(0.05) for g, p in survey if p["art_txt"] in ("fliessendes Gewaesser", "stehendes Gewaesser") and g.intersection(aare.buffer(-8)).area > 200])
    covered = shapely.union_all([g.buffer(0.5) for g, p in av("gemeindegrenze", ["bfs_nr"])])
    bridges = shapely.union_all([g.buffer(4) for g, p in av("einzelobjekt_flaeche", ["art_txt"]) if p["art_txt"] == "Bruecke_Passerelle" and g.intersects(aare)])
    area = shapely.union_all([flowing, aare.intersection(bridges), aare.difference(covered)]).buffer(1.2).buffer(-1.2)
    area = max(parts(area), key=lambda g: g.area)
    box = shapely.box(-8256, -8192, 8128, 8192)
    area = max(parts(area.intersection(box)), key=lambda g: g.area)
    area = shapely.Polygon(area.exterior, [r for r in area.interiors if shapely.Polygon(r).area > 400])
    print("outline", round(area.area), "m2,", len(area.interiors), "islands", [[round(v) for v in r.bounds] for r in area.interiors])

    # The course: the cheapest way through the middle of the water, from the western edge to the eastern one.
    st, x0, y1 = 12, -8256, 8192
    w = burn([(area.buffer(4), 1)], x0, y1, st, 1366, 1366) > 0
    d = distance_transform_edt(w)
    i, j = np.nonzero(w)
    no = np.full(w.shape, -1)
    no[i, j] = np.arange(len(i))
    rows, cols, cost = [], [], []
    for di, dj in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a, b = i + di, j + dj
        ok = (a < w.shape[0]) & (b < w.shape[1]) & (b >= 0)
        ok[ok] &= no[a[ok], b[ok]] >= 0
        p, q = no[i[ok], j[ok]], no[a[ok], b[ok]]
        c = np.hypot(di, dj) * (0.05 + (1 / d[i[ok], j[ok]]) ** 2)
        rows += [p, q]
        cols += [q, p]
        cost += [c, c]
    G = coo_matrix((np.concatenate(cost), (np.concatenate(rows), np.concatenate(cols))), (len(i), len(i))).tocsr()
    s, t = np.argmin(j * 1000 - d[i, j]), np.argmax(j * 1000 + d[i, j])
    _, pre = dijkstra(G, indices=s, return_predecessors=True)
    path = [t]
    while path[-1] != s:
        path.append(pre[path[-1]])
    path = np.array(path[::-1])
    P = np.column_stack([x0 + (j[path] + 0.5) * st, y1 - (i[path] + 0.5) * st]).astype(float)

    def widths(P):
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1)[:, None]
        out = []
        edge = area.boundary
        for p, t in zip(P, T):
            n = np.array([-t[1], t[0]])
            r = []
            for side in (1, -1):
                ray = shapely.LineString([p, p + n * side * 220])
                hit = [shapely.Point(p).distance(g) for g in parts(ray.intersection(edge)) if not g.is_empty]
                r.append(max(hit) if hit and max(hit) < 150 else min(hit) if hit else 45)
            out.append(r)
        return T, np.array(out)

    P = even(gaussian_filter1d(even(P, 12), 5, axis=0, mode="nearest"), 12)
    for k in range(4):
        T, W = widths(P)
        n = np.column_stack([-T[:, 1], T[:, 0]])
        P = P + n * gaussian_filter1d((W[:, :1] - W[:, 1:]) / 2, 2, axis=0)
        P = even(gaussian_filter1d(P, 2.5, axis=0, mode="nearest"), 12)
    T, W = widths(P)
    dtm = np.load(f"{RAW}/regio20.npz")
    land = Raster(dtm["a"], float(dtm["e0"]) - E0, float(dtm["n1"]) - N0, 20.0)
    z = np.where(P[:, 0] > 4870, 417.3 - Z0, 0.0)  # the weir of Flumenthal holds the river level up to here
    keep = [k for k in range(len(P)) if (abs(P[k, 0]) < 2300) or k % 4 == 0 or k == len(P) - 1]
    course = np.column_stack([P, T, W, z])[keep]
    print("course", course.shape, "length", round(12 * len(P)), "m, widths", W.sum(1).min().round(), np.median(W.sum(1)).round(), W.sum(1).max().round())

    # The banks near the town. A wall is where the land stands high right behind the water's edge.
    dt = Raster.load("dtm05")
    town = shapely.box(-740, -740, 740, 740)
    shores, cut = [], []
    for ring in [area.exterior, *area.interiors]:
        for run in parts(shapely.line_merge(ring.intersection(town))):
            L = shapely.LineString(run.coords).simplify(0.25)
            c = np.array(L.segmentize(6.0).coords)
            if len(c) < 3:
                continue
            t = np.gradient(c, axis=0)
            t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
            n = np.column_stack([-t[:, 1], t[:, 0]])
            if area.contains(shapely.Point(c[len(c) // 2] + n[len(c) // 2] * 0.5)):
                n = -n  # towards the land
            h = lambda q: dt.at(c[:, 0] + n[:, 0] * q, c[:, 1] + n[:, 1] * q) - Z0
            near, back = np.maximum.reduce([h(0.8), h(1.3)]), np.maximum(h(2.5), h(3.5))
            wall = (near > 1.1) & (near > 0.62 * back)
            wall = np.convolve(np.pad(wall.astype(float), 2, "edge"), np.ones(5) / 5, "valid") > 0.5
            top = np.median([h(1.3), h(2.0), h(2.8)], axis=0)
            # short overgrown gaps between two walls are wall, too
            at = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
            k = np.flatnonzero(wall)
            for a, b in zip(k[:-1], k[1:]):
                if b - a > 1 and np.hypot(*(c[b] - c[a])) < 34:
                    print("  gap", c[a].round(), c[b].round(), "land behind it", np.quantile(h(5.0)[a : b + 1], [0.25, 0.5, 0.75]).round(1))
                if b - a > 1 and np.hypot(*(c[b] - c[a])) < 34 and np.quantile(h(5.0)[a : b + 1], 0.75) > 1.4:
                    cut.append(shapely.Polygon(c[a : b + 1]).buffer(0) if b - a > 2 else shapely.Polygon())
                    f = (at[a : b + 1] - at[a]) / (at[b] - at[a])
                    top[a : b + 1] = top[a] + (top[b] - top[a]) * f
                    c[a : b + 1] = c[a] + (c[b] - c[a]) * f[:, None]
                    n[a : b + 1] = n[a] + (n[b] - n[a]) * f[:, None]
                    wall[a:b] = True
            shores.append(dict(p=c, n=n, top=top, wall=wall))
            print("shore", len(c), "points", round(L.length), "m, wall", round(100 * wall.mean()), "%")
    # what lies in front of a wall is water
    area = max(parts(shapely.union_all([area, *[g.buffer(0.3) for g in cut]])), key=lambda g: g.area)
    pickle.dump(dict(area=area, course=course, shores=shores, emme=fed.intersection(emme_box)), open("river.pkl", "wb"))


if __name__ == "__main__":
    main()
