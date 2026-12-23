"""Step 5: every building as houses of roof facets.

swissBUILDINGS3D 3.0 holds closed solids, often one for a whole block. From each solid come the faces that can be seen
from above, merged into flat facets; they are cut along the party walls of the cadastral survey into houses, which take
storeys, year and use from the register of buildings (GWR). Walls are not kept: pack.py works out where each outer edge
of a roof has to have one. Writes houses.pkl: [{uid, egid, facets: [ring (n, 3) with holes bridged], ...}].
"""
import csv, glob, pickle
from collections import defaultdict
from multiprocessing import Pool
import numpy as np, shapely
from geo import E0, N0, RAW, Z0, av

O = np.array([E0, N0, Z0])
CORE, WIDE = 820, 2100  # metres from (-60, 0): full detail, then simplified


def solids(path):
    import fiona

    out = []
    with fiona.open(path, layer="Building_solid") as c:
        for f in c:
            if f["geometry"] is None:
                continue
            t = [(r[0], r[i], r[i + 1]) for (r, *_) in f["geometry"]["coordinates"] for i in range(1, len(r) - 2)]
            p = f["properties"]
            out.append((p["UUID"], p["OBJEKTART"], np.array(t, float) - O))
    return out


def top_facets(T, weld, merge):
    """The faces of a solid that are seen from above, merged where they lie in one plane: [(rings, area)]."""
    zmin = T[:, :, 2].min()
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    a = np.linalg.norm(n, axis=1)
    T, n, a = T[a > 1e-4], n[a > 1e-4], a[a > 1e-4]
    n = n / a[:, None]
    keep = (np.abs(n[:, 2]) > 0.06) & (T[:, :, 2].min(1) > zmin + 0.4)
    T, n = T[keep], n[keep]
    if not len(T):
        return []
    flip = n[:, 2] < 0
    T[flip] = T[flip][:, ::-1]
    n[flip] *= -1
    V, idx = np.unique(np.round(T.reshape(-1, 3) / weld).astype(np.int64), axis=0, return_inverse=True)
    idx = idx.reshape(-1, 3)
    V = V * weld
    ok = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
    idx, n = idx[ok], n[ok]
    e = defaultdict(list)
    for k, t in enumerate(idx):
        for i in range(3):
            e[(t[i], t[(i + 1) % 3])].append(k)
    group = np.full(len(idx), -1)
    groups = []
    order = np.argsort(-np.abs(np.cross(V[idx[:, 1]] - V[idx[:, 0]], V[idx[:, 2]] - V[idx[:, 0]])[:, 2]))
    for s in order:
        if group[s] >= 0:
            continue
        g, n0, p0 = len(groups), n[s], V[idx[s, 0]]
        group[s] = g
        todo, mine = [s], [s]
        while todo:
            t = idx[todo.pop()]
            for i in range(3):
                for k in e.get((t[(i + 1) % 3], t[i]), ()):
                    if group[k] < 0 and n[k] @ n0 > merge[0] and np.abs((V[idx[k]] - p0) @ n0).max() < merge[1]:
                        group[k] = g
                        todo.append(k)
                        mine.append(k)
        groups.append(mine)
    out = []
    for mine in groups:
        poly = shapely.union_all([shapely.Polygon(V[idx[k]][:, :2]) for k in mine])
        t = idx[mine]
        out.append((mine, poly.area, V[t]))
    return out


def plane(P):
    c = P.reshape(-1, 3)
    m = c.mean(0)
    _, _, v = np.linalg.svd(c - m, full_matrices=False)
    n = v[2] if v[2, 2] > 0 else -v[2]
    return m, n


def rings(tris):
    """The outline of a set of triangles with shared vertices, holes bridged in: a list of closed rings (without repeat)."""
    seen = {}
    for t in tris:
        q = [tuple(np.round(p, 3)) for p in t]
        for i in range(3):
            a, b = q[i], q[(i + 1) % 3]
            if (b, a) in seen:
                del seen[(b, a)]
            else:
                seen[(a, b)] = 1
    nxt = defaultdict(list)
    for a, b in seen:
        nxt[a].append(b)
    loops = []
    while nxt:
        a = next(iter(nxt))
        loop = [a]
        while True:
            c = nxt[loop[-1]]
            if len(c) > 1 and len(loop) > 1:  # at a pinch point keep to the left-most way
                d0 = np.array(loop[-1][:2]) - loop[-2][:2]
                ang = [np.arctan2(d0[0] * (q[1] - loop[-1][1]) - d0[1] * (q[0] - loop[-1][0]), d0 @ (np.array(q[:2]) - loop[-1][:2])) for q in c]
                b = c.pop(int(np.argmin(ang)))
            else:
                b = c.pop()
            if not c:
                del nxt[loop[-1]]
            if b == a:
                break
            loop.append(b)
            if b not in nxt:
                break
        if len(loop) > 2:
            loops.append(np.array(loop))
    return loops


def area2(r):
    x, y = r[:, 0], r[:, 1]
    return (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2


def bridged(loops):
    outer = [r for r in loops if area2(r) > 0]
    holes = [r for r in loops if area2(r) < 0]
    out = []
    for o in sorted(outer, key=area2):
        po = shapely.Polygon(o[:, :2]).buffer(0.01)
        mine = [h for h in holes if po.contains(shapely.Point(h[0][:2]))]
        holes = [h for h in holes if not any(h is m for m in mine)]
        for h in sorted(mine, key=lambda h: -h[:, 0].max()):
            d = np.linalg.norm(o[:, None, :2] - h[None, :, :2], axis=2)
            for f in np.argsort(d, axis=None)[:40]:
                i, j = np.unravel_index(f, d.shape)
                l = shapely.LineString([o[i][:2], h[j][:2]])
                if d[i, j] < 1e-6 or not (l.crosses(shapely.LinearRing(o[:, :2])) or l.crosses(shapely.LinearRing(h[:, :2]))):
                    break
            o = np.concatenate([o[: i + 1], np.roll(h, -j, 0), h[j : j + 1], o[i:]])
        out.append(o)
    return out


def visible(F):
    """How much of each facet nothing else covers (share of its cells, 0.3 m)."""
    from hm import heightmap

    lo, hi = np.min([f[2].min((0, 1)) for f in F], 0), np.max([f[2].max((0, 1)) for f in F], 0)
    st = max(0.25, (hi - lo)[:2].max() / 900)
    w, h = int((hi[0] - lo[0]) / st) + 2, int((hi[1] - lo[1]) / st) + 2
    H, I = np.full((h, w), -1e9), np.full((h, w), -1)
    T = np.concatenate([f[2] for f in F])
    k = np.concatenate([np.full(len(f[2]), i) for i, f in enumerate(F)])
    heightmap(T, lo[0], hi[1], st, H, I, k)
    return np.bincount(I[I >= 0], minlength=len(F)) * st * st


def work(args):
    path, survey = args
    tree = shapely.STRtree([g for g, _ in survey])
    out = []
    for uid, art, T in solids(path):
        c = T.reshape(-1, 3).mean(0)
        r = np.hypot(c[0] + 60, c[1])
        level = 0 if r < CORE else 1 if r < WIDE else 2
        F = top_facets(T, 0.1 if level == 0 else 0.2, (0.996, 0.25) if level == 0 else (0.994, 0.3))
        if not F:
            continue
        seen = visible(F)
        F = [f for f, s in zip(F, seen) if s > (0.12 if level == 0 else 1.0) and s > 0.06 * f[1]]
        if not F:
            continue
        # bodies: facets that share an edge
        par = list(range(len(F)))

        def find(i):
            while par[i] != i:
                par[i] = par[par[i]]
                i = par[i]
            return i

        own = {}
        for i, f in enumerate(F):
            for t in f[2]:
                q = [tuple(np.round(p, 2)) for p in t]
                for a in range(3):
                    k = frozenset((q[a], q[(a + 1) % 3]))
                    if k in own:
                        par[find(i)] = find(own[k])
                    else:
                        own[k] = i
        bodies = defaultdict(list)
        for i in range(len(F)):
            bodies[find(i)].append(i)
        parts = defaultdict(list)  # survey polygon -> facets as triangle sets
        for b in bodies.values():
            shape = shapely.union_all([shapely.Polygon(t[:, :2]).buffer(0.02) for i in b for t in F[i][2]])
            hit = [(survey[k][0].intersection(shape).area, k) for k in tree.query(shape)]
            hit = sorted([h for h in hit if h[0] > 1], reverse=True)
            big = [k for a, k in hit if a > 14 and a > 0.25 * survey[k][0].area]
            if len(big) < 2 or level == 2:
                parts[hit[0][1] if hit else -1] += [("t", F[i][2]) for i in b]
                continue
            left = shape.buffer(0.5)
            cells = []
            for k in big:
                others = shapely.union_all([survey[q][0] for q in big if q != k])
                cell = survey[k][0].buffer(1.6, join_style="mitre").difference(others).intersection(left)
                left = left.difference(cell.buffer(1e-6))
                cells.append(cell)
            for g in shapely.get_parts(left):  # what no house claims goes to the nearest one
                q = int(np.argmin([g.distance(survey[k][0]) + (0 if g.distance(c) < 0.05 else 9) for k, c in zip(big, cells)]))
                cells[q] = cells[q].union(g.buffer(0.001))
            for k, cell in zip(big, cells):
                for i in b:
                    m, n = plane(F[i][2])
                    poly = shapely.union_all([shapely.Polygon(t[:, :2]) for t in F[i][2]]).intersection(cell)
                    for g in shapely.get_parts(poly):
                        if g.geom_type == "Polygon" and g.area > 0.4:
                            parts[k].append(("p", g.simplify(0.05), m, n))
        out.append((uid, art, level, [(survey[k][1] if k >= 0 else None, survey[k][0] if k >= 0 else None, v) for k, v in parts.items()]))
    return path, out


def main():
    num = lambda v: int(v) if v and v == v else None
    survey = [(g, num(p["egid"])) for g, p in av("bodenbedeckung", ["art_txt", "egid"]) if p["art_txt"] == "Gebaeude"]
    extra = [(g, num(p["egid"])) for g, p in av("einzelobjekt_flaeche", ["art_txt", "egid"]) if p["art_txt"] == "Unterstand"]
    survey = [s for s in survey + extra if s[0].area > 4]
    jobs = []
    for p in sorted(glob.glob(f"{RAW}/b3/*/*.gdb")):
        import fiona

        with fiona.open(p, layer="Building_solid") as c:
            b = np.array(c.bounds)
        b = shapely.box(*(b - np.array([E0, N0, E0, N0])))
        if b.distance(shapely.Point(-60, 0)) < 6500:
            jobs.append((p, [s for s in survey if s[0].intersects(b)]))
    gwr = {}
    for r in csv.DictReader(open(f"{RAW}/gwr/gebaeude_batiment_edificio.csv", encoding="utf-8"), delimiter="\t"):
        g = {k: int(r[k]) if r[k] else 0 for k in ("GASTW", "GBAUJ", "GBAUP", "GKLAS", "GKAT", "GAREA")}
        gwr[int(r["EGID"])] = (g, r["GBEZ"])
    houses, known = [], set()
    with Pool(4) as pool:
        for path, out in pool.imap_unordered(work, jobs, 1):
            for uid, art, level, parts in out:
                if uid in known:
                    continue
                known.add(uid)
                for egid, foot, fs in parts:
                    facets = []
                    for f in fs:
                        if f[0] == "t":
                            facets += bridged(rings(f[1]))
                        else:
                            _, g, m, n = f
                            z = lambda c: np.column_stack([np.round(c, 1), np.round(m[2] - ((np.round(c, 1) - m[:2]) @ n[:2]) / n[2], 1)])
                            o = shapely.geometry.polygon.orient(g)
                            loops = [z(np.array(o.exterior.coords)[:-1])] + [z(np.array(r.coords)[:-1]) for r in o.interiors]
                            facets += bridged(loops)
                    facets = [f for f in facets if len(f) > 2]
                    if facets:
                        g = gwr.get(egid, ({}, ""))
                        houses.append(dict(uid=uid, art=art, level=level, egid=egid, foot=foot, facets=facets, name=g[1], **{k: g[0].get(k, 0) for k in ("GASTW", "GBAUJ", "GBAUP", "GKLAS", "GKAT")}))
            print(path.split("/")[-2], len(out), "solids", len(houses), "houses so far", flush=True)
    pickle.dump(houses, open("houses.pkl", "wb"))
    for l in range(3):
        q = [h for h in houses if h["level"] == l]
        print("level", l, len(q), "houses", sum(len(h["facets"]) for h in q), "facets", sum(len(f) for h in q for f in h["facets"]), "corners")


if __name__ == "__main__":
    main()
