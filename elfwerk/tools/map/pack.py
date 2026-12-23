"""Step 13: writes assets/solothurn.bin.gz. The other end of every section is in js/town/data.js.

The file, unzipped: "SOLO", the length of a JSON header (uint32), the header, then the sections one after another. The header
lists them as [name, kind, count, escapes]. Kinds: b plain bytes; u numbers from 0; z signed numbers as zigzag (0, -1, 1, -2 ...).
u and z are one byte each, 255 standing for the next value of a list of uint16 behind the bytes.
"""
import gzip, json, os, pickle, struct, sys
import numba as nb, numpy as np, shapely
from scipy.ndimage import distance_transform_edt, uniform_filter
from geo import FAR, MID, NEAR, R_EARTH, Raster, Z0, burn
from relief import AZIMUTHS, RIM_EYE

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/solothurn.bin.gz")


class File:
    def __init__(self):
        self.head, self.body, self.sections = {}, [], []

    def add(self, name, a, kind="z"):
        a = np.asarray(a).ravel()
        if kind == "b":
            assert a.min(initial=0) >= 0 and a.max(initial=0) < 256, name
            self.body.append(a.astype(np.uint8).tobytes())
            self.sections.append([name, kind, len(a), 0])
            return
        a = np.round(a).astype(np.int64)
        if kind == "z":
            a = np.where(a >= 0, 2 * a, -2 * a - 1)
        assert a.min(initial=0) >= 0 and a.max(initial=0) < 65536, (name, a.min(), a.max())
        big = a >= 255
        self.body.append(np.minimum(a, 255).astype(np.uint8).tobytes() + a[big].astype("<u2").tobytes())
        self.sections.append([name, kind, len(a), int(big.sum())])

    def write(self, path):
        h = json.dumps(dict(self.head, sections=self.sections), ensure_ascii=False, separators=(",", ":")).encode()
        raw = b"SOLO" + struct.pack("<I", len(h)) + h + b"".join(self.body)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(gzip.compress(raw, 9, mtime=0))
        size = lambda b: len(gzip.compress(b, 9, mtime=0))
        groups = {}
        for (n, *_), b in zip(self.sections, self.body):
            groups.setdefault(n.split(".")[0], []).append((n, size(b)))
        print("header", size(h))
        for g, q in groups.items():
            print(f"{g:10s} {sum(s for _, s in q):8d}  ", " ".join(f"{n.split('.')[1]} {s}" for n, s in q))
        print("file", os.path.getsize(path), "bytes, unzipped", len(raw))


def along_curve(x, y, step=64.0):
    """An order in which neighbours in the file are neighbours in the town (a Hilbert curve)."""
    a, b = ((np.asarray(x) + 16384) / step * 8).astype(np.int64), ((np.asarray(y) + 16384) / step * 8).astype(np.int64)
    d, s = np.zeros(len(a), np.int64), 1 << 12
    while s:
        rx, ry = (a & s) > 0, (b & s) > 0
        d += s * s * ((3 * rx) ^ ry)
        flip = ~ry
        a2, b2 = np.where(flip & rx, s - 1 - (a & (s - 1)), a & (s - 1)), np.where(flip & rx, s - 1 - (b & (s - 1)), b & (s - 1))
        a, b = np.where(flip, b2, a2), np.where(flip, a2, b2)
        s >>= 1
    return np.argsort(d, kind="stable")


def steps(a):
    return np.diff(np.asarray(a, np.int64), prepend=0)


@nb.njit(cache=True)
def relief(G, q, tol, top):
    """Coarse nodes first, then the ones between them as differences from the mean of their neighbours; differences within the
    tolerance become 0. Works on what the reader will have, so errors do not add up."""
    n = G.shape[0]
    rec, out, k, s = np.zeros((n, n)), np.zeros(n * n, np.int64), 0, top
    for i in range(0, n, s):
        for j in range(0, n, s):
            p = rec[i, j - s] if j else (rec[i - s, j] if i else 0.0)
            r = np.round((G[i, j] - p) / q)
            out[k], rec[i, j], k = int(r), p + r * q, k + 1
    while s > 1:
        h = s // 2
        for i in range(h, n, s):
            for j in range(h, n, s):
                p = (rec[i - h, j - h] + rec[i - h, j + h] + rec[i + h, j - h] + rec[i + h, j + h]) / 4
                r = 0.0 if abs(G[i, j] - p) < tol[i, j] else np.round((G[i, j] - p) / q)
                out[k], rec[i, j], k = int(r), p + r * q, k + 1
        for i in range(0, n, h):
            for j in range(h if (i // h) % 2 == 0 else 0, n, s):
                a, c = 0.0, 0
                for di, dj in ((-h, 0), (h, 0), (0, -h), (0, h)):
                    if 0 <= i + di < n and 0 <= j + dj < n:
                        a, c = a + rec[i + di, j + dj], c + 1
                p = a / c
                r = 0.0 if abs(G[i, j] - p) < tol[i, j] else np.round((G[i, j] - p) / q)
                out[k], rec[i, j], k = int(r), p + r * q, k + 1
        s = h
    return out, rec


def calm(a, size, times, strong=()):
    """Takes the class that is most common around each cell; the strong ones (roads, water) hold out longer."""
    for _ in range(times):
        best, out = np.full(a.shape, -1.0, np.float32), a.copy()
        for c in np.unique(a):
            s = (uniform_filter((a == c).astype(np.float32), size) + (a == c) * 0.01) * (1.7 if c in strong else 1)
            m = s > best
            best[m], out[m] = s[m], c
        a = out
    return a


def ground_classes(f, name, a):
    """Each cell is guessed from its neighbours; the file keeps the lengths of the runs of right guesses and the classes between."""
    p = np.pad(a, ((1, 0), (1, 0)), "edge").astype(np.int16)
    up, left, both = p[:-1, 1:], p[1:, :-1], p[:-1, :-1]
    wrong = np.flatnonzero(a != np.where(left == both, up, left))
    f.add(name + ".runs", np.diff(wrong, prepend=-1) - 1, "u")
    f.add(name + ".class", a.ravel()[wrong], "b")


def buildings(f, H):
    """Roof facets as corner lists. A corner is new (its difference from the corner before) or one of the house already."""
    head = {k: [] for k in ("x", "y", "z", "turn", "facets", "kind", "roof", "facade", "storeys", "year")}
    col = {k: [] for k in ("corners", "material", "ref", "dx", "dy", "dz", "wall")}
    for h in H:
        F, scale = h["facets"], 0.1 if h["level"] == 0 else 0.2
        if F:
            e = np.concatenate([np.roll(r, -1, 0) - r for r in F])[:, :2]
            i = np.hypot(*e.T).argmax()
            turn = int(np.round(np.degrees(np.arctan2(e[i, 1], e[i, 0])) % 90 * 4)) % 360
            o, z0 = np.round(F[0][0][:2] * 10).astype(int), int(np.round(min(r[:, 2].min() for r in F) * 10))
        else:
            turn, o, z0 = 0, np.round(np.array(h["c"]) * 10).astype(int), 0
        for k, v in zip(head, (o[0], o[1], z0, turn, len(F), h["kind"], h["roof"] | h["tone"] << 4, h["facade"] | h["ftone"] << 4, min(h["storeys"], 40), h["year"] - 1900 if h["year"] else 255)):
            head[k].append(v)
        c, s = np.cos(np.radians(turn / 4)), np.sin(np.radians(turn / 4))
        known, last = {}, (0, 0, 0)
        for r, m, w in zip(F, h["fr"], h["codes"]):
            d = r[:, :2] - o / 10
            q = np.column_stack([np.round((d[:, 0] * c + d[:, 1] * s) / scale), np.round((d[:, 1] * c - d[:, 0] * s) / scale), np.round(r[:, 2] * 10) - z0]).astype(int)
            col["corners"].append(len(q))
            col["material"].append(m + 1)
            q = [tuple(p) for p in q]
            for i, (p, k) in enumerate(zip(q, w)):
                if i == 3 and len(q) == 4:  # guess the last corner of a quad as that of a parallelogram
                    last = tuple(a - b + c for a, b, c in zip(q[0], q[1], q[2]))
                if p in known:
                    col["ref"].append(len(known) - known[p])
                else:
                    known[p] = len(known)
                    col["ref"].append(0)
                    for a, b, n in zip(p, last, ("dx", "dy", "dz")):
                        col[n].append(a - b)
                last = p
                if k is not None:
                    col["wall"].append(k)
                else:
                    col["wall"].append(0)  # a facet goes on here; data.js finds that out again, this only keeps the count simple
    for k in ("x", "y", "z", "year"):
        f.add("houses." + k, steps(head[k]) if k != "year" else np.where(np.array(head[k]) == 255, 255, head[k]))
    f.add("houses.turn", head["turn"], "u")
    f.add("houses.facets", head["facets"], "u")
    for k in ("kind", "roof", "facade", "storeys"):
        f.add("houses." + k, head[k], "b")
    f.add("facets.corners", col["corners"], "u")
    f.add("facets.material", col["material"], "b")
    f.add("corners.ref", col["ref"], "u")
    f.add("corners.wall", col["wall"], "b")
    for k in ("dx", "dy", "dz"):
        f.add("corners." + k, col[k])


def lines(f, name, L, unit=0.5):
    """Polylines: number of points each, then the points as steps."""
    f.add(name + ".points", [len(l) for l in L], "u")
    q = [np.round(np.asarray(l) / unit).astype(int) for l in L]
    a = np.concatenate(q)
    f.add(name + ".x", steps(a[:, 0]))
    f.add(name + ".y", steps(a[:, 1]))


def main():
    town, land = pickle.load(open("built.pkl", "rb")), pickle.load(open("relief.pkl", "rb"))
    river, way, bridges = (pickle.load(open(n + ".pkl", "rb")) for n in ("river", "lines", "bridges"))
    f = File()

    # the ground
    near, mid, far = land["near"], land["mid"].copy(), land["far"].copy()
    for big, small, a in ((MID, NEAR, mid), (FAR, MID, far)):  # under the finer grid the coarser one is let down out of sight
        k, m = round(small[2] * (small[3] - 1) / big[2] / 2), big[3] // 2
        a[m - k + 1 : m + k, m - k + 1 : m + k] = -40
    tol = np.where(land["vis"], np.clip(1.2 + (far - 60) / 120, 1.2, 3.5), 60.0)
    grids = []
    for name, g, a, q, t in (("near", NEAR, near, 0.2, np.full(near.shape, 0.2)), ("mid", MID, mid, 0.5, np.full(mid.shape, 0.5)), ("far", FAR, far, 1.0, tol)):
        r, rec = relief(a.astype(float), q, t, 64)
        f.add("relief." + name, r)
        grids.append(dict(name=name, x=g[0], y=g[1], step=g[2], n=g[3], unit=q))
        print(name, "error", np.abs(rec - a)[t < 50].max().round(2) if (t < 50).any() else "")
    f.head["grids"] = grids
    f.add("rim.angle", np.diff(np.round(land["rim"] / 0.02).astype(int), axis=1, prepend=0))
    f.head["rim"] = dict(eye=RIM_EYE, azimuths=AZIMUTHS, unit=0.02, dist=[round(d) for d in land["dist"]], earth=round(R_EARTH), sea=Z0)
    # what it is made of; under the houses goes what lies around them
    for name, src, size, times in (("near", "cover1", 3, 1), ("mid", "cover4", 5, 2), ("far", "cover16", 5, 1)):
        r = Raster.load(src)
        a = np.array(r.a)
        if name != "far":
            edge = burn([(river["area"].boundary.buffer(3.5 if name == "near" else 5), 1)], r.x0, r.y1, r.st, *a.shape[::-1]) > 0
            a[edge & (a == 1)] = 0  # the bank's class goes on under the water, or the quays would be wet
            i = distance_transform_edt((a == 0) | (a == 1), return_distances=False, return_indices=True)
            a = np.where(a == 0, a[i[0], i[1]], a)
        a = calm(a, size, times, (1, 3, 10, 11))
        if name != "near":
            n = a.shape[0]
            a[n * 3 // 8 + 2 : n * 5 // 8 - 2, n * 3 // 8 + 2 : n * 5 // 8 - 2] = 5
        if name == "near":  # paving under the fountains and stairs that are built as bodies
            made = [shapely.Point(q["x"], q["y"]).buffer(max(q["a"], q["b"]) + 2) for q in town["fountains"]] + [g.buffer(5) for g in town["sinks"]]
            a[(burn([(g, 1) for g in made], r.x0, r.y1, r.st, *a.shape[::-1]) > 0) & np.isin(a, (1, 12, 13))] = 2
        ground_classes(f, "cover_" + name, a)

    # houses, along a curve through the town, the detailed ones first
    H = town["houses"]
    c = np.array([h["c"] for h in H])
    level = np.array([h["level"] for h in H])
    curve = np.empty(len(H), int)
    curve[along_curve(*c.T)] = np.arange(len(H))
    order = np.lexsort((curve, level))
    new = np.empty(len(H), int)
    new[order] = np.arange(len(H))
    buildings(f, [H[i] for i in order])
    f.head["houses"] = dict(n=len(H), fine=int((level == 0).sum()))
    B = town["boxes"].copy()
    r = np.hypot(B[:, 0] + 60, B[:, 1])
    B = B[(B[:, 12] > np.interp(r, [2100, 3200, 4600, 6500], [35, 60, 95, 170])) & (np.abs(B[:, 5]) < 90)]
    B = B[along_curve(B[:, 0], B[:, 1])]
    f.add("boxes.x", steps(np.round(B[:, 0] * 2)))
    f.add("boxes.y", steps(np.round(B[:, 1] * 2)))
    f.add("boxes.long", np.round(B[:, 2] * 2).clip(2), "u")
    f.add("boxes.wide", np.round(B[:, 3] * 2).clip(2), "u")
    f.add("boxes.turn", np.round(B[:, 4] / 4) % 45, "b")
    f.add("boxes.eaves", np.round(B[:, 5] * 2).clip(4, 250), "b")
    f.add("boxes.rise", np.round(B[:, 6] * 2).clip(0, 120), "b")
    f.add("boxes.roof", B[:, 7].astype(int) << 6 | B[:, 9].astype(int).clip(0, 3) << 4 | B[:, 8].astype(int), "b")
    f.add("boxes.facade", B[:, 10].astype(int) | B[:, 11].astype(int) << 4, "b")
    R = town["roofscape"]
    R = R[along_curve(R[:, 0], R[:, 1])]
    f.add("roofs.x", steps(np.round(R[:, 0] * 4)))
    f.add("roofs.y", steps(np.round(R[:, 1] * 4)))
    f.add("roofs.z", steps(np.round(R[:, 2] * 4)))
    f.add("roofs.high", np.round(R[:, 3] * 10), "b")
    f.add("roofs.wide", np.round(R[:, 4] * 10), "b")
    f.add("roofs.turn", np.round(R[:, 5] / 360 * 64).astype(int) % 64 | R[:, 6].astype(int) << 6, "b")

    # trees
    T = np.load("trees.npy")
    r = np.hypot(T[:, 0] + 60, T[:, 1])
    T = T[(T[:, 2] > np.interp(r, [500, 900, 2100], [3, 5, 8.5]))]
    T = T[along_curve(T[:, 0], T[:, 1])]
    f.add("trees.x", steps(np.round(T[:, 0] * 2)))
    f.add("trees.y", steps(np.round(T[:, 1] * 2)))
    f.add("trees.high", np.round(T[:, 2]), "b")
    f.add("trees.wide", np.round(T[:, 3] * 2).clip(1), "b")
    f.add("trees.kind", T[:, 4].astype(int) | T[:, 5].astype(int) << 2, "b")

    # the river, its walls, streets, tracks, lamps
    C = river["course"]
    f.add("course.x", steps(np.round(C[:, 0])))
    f.add("course.y", steps(np.round(C[:, 1])))
    f.add("course.turn", steps(np.round(np.degrees(np.arctan2(C[:, 3], C[:, 2])))))
    f.add("course.left", np.round(C[:, 4]), "u")
    f.add("course.right", np.round(C[:, 5]), "u")
    f.head["weir"] = [4870, round(417.3 - Z0, 1)]
    dtm = Raster.load("dtm05")
    runs = []
    for s in river["shores"]:
        k = 0
        w = np.r_[s["wall"], False]
        while k < len(w) - 1:
            if w[k]:
                e = k
                while w[e]:
                    e += 1
                if e - k > 1:
                    i = slice(k, min(e + 1, len(s["p"])))
                    p, n = s["p"][i], s["n"][i]
                    runs.append(np.column_stack([p, np.round(np.degrees(np.arctan2(n[:, 1], n[:, 0]))), s["top"][i], dtm.at(*(p + n * 5.8).T) - Z0]))
                k = e
            else:
                k += 1
    Q = np.concatenate(runs)
    lines(f, "quay", [r[:, :2] for r in runs], 0.1)
    f.add("quay.turn", steps(Q[:, 2]))
    f.add("quay.top", steps(np.round(Q[:, 3] * 10)))
    f.add("quay.back", np.round((Q[:, 4] - Q[:, 3]) * 10))
    S = sorted(way["streets"], key=lambda s: (s[0], s[1]))
    lines(f, "streets", [s[2] for s in S])
    f.add("streets.class", [s[0] for s in S], "b")
    f.add("streets.name", [s[1] for s in S], "u")
    f.head["streetNames"] = way["names"]
    lines(f, "tracks", [r[1] for r in way["rails"]])
    f.add("tracks.narrow", [r[0] for r in way["rails"]], "b")
    L = way["lamps"][along_curve(way["lamps"][:, 0], way["lamps"][:, 1])]
    f.add("lamps.x", steps(np.round(L[:, 0] * 4)))
    f.add("lamps.y", steps(np.round(L[:, 1] * 4)))
    f.add("lamps.kind", np.round(L[:, 3] / 360 * 64).astype(int) % 64 | L[:, 2].astype(int) << 6, "b")

    # the small number of things made by hand
    r1, r2 = (lambda v: round(float(v), 1)), (lambda v: round(float(v), 2))
    f.head["bridges"] = [dict(id=b["id"], name=b["name"], deck=b["deck"], thick=b["thick"], ring=[r1(v) for p in b["ring"] for v in p], rail=[int(v) for v in b["rail"]], piers=[[r1(v) for v in p] for p in b["piers"]]) for b in bridges]
    f.head["landmarks"] = [dict(id=m["id"], name=m["name"], x=r1(m["x"]), y=r1(m["y"]), z=r1(m["z"]), h=r1(m["h"]), houses=[int(new[i]) for i in m["ids"]]) for m in town["landmarks"]]
    f.head["lathes"] = [[int(new[l["house"]]), r2(l["x"]), r2(l["y"]), l["n"], r1(l["rot"]), [r2(v) if i != 2 else int(v) for q in l["rings"] for i, v in enumerate(q)]] for l in town["lathes"]]
    f.head["flights"] = [[r2(v) for v in s] for s in town["flights"]]
    # the garden terrace of the Palais Besenval: a stone balustrade, in front of the palace an iron railing
    edge = [(*(p + n * 0.25), t) for s in river["shores"] for p, n, t, w in zip(s["p"], s["n"], s["top"], s["wall"]) if w and -68.7 < p[0] < 1 and -48 < p[1] < -15]
    edge.sort()
    stone, iron = [p for p in edge if p[0] < -28], [p for p in edge if p[0] > -30]
    f.head["rails"] = [[k, *(r1(v) for p in l for v in p)] for k, l in [*town["rails"], (0, stone), (1, iron)]]
    f.head["dials"] = [[int(new[d["house"]]), r2(d["x"]), r2(d["y"]), d["z"], r1(d["dir"]), d["r"], d["kind"]] for d in town["dials"]]
    f.head["fountains"] = town["fountains"]
    f.head["source"] = "Bundesamt für Landestopografie swisstopo; Bundesamt für Statistik (GWR); Amtliche Vermessung, Kanton Solothurn"
    print(len(H), "houses,", len(B), "boxes,", len(R), "dormers and chimneys,", len(T), "trees,", len(L), "lamps")
    f.write(sys.argv[1] if len(sys.argv) > 1 else OUT)


if __name__ == "__main__":
    main()
