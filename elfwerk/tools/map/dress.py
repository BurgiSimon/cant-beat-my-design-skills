"""Step 6: what every house is and looks like: kind, storeys, year, roof material (from the photograph) and facade colour.

Kinds:   0 house, 1 church, 2 tower, 3 hall, 4 shed, 5 wall, 6 open roof, 7 tank or chimney, 8 public building.
Roofs:   0 clay red, 1 clay brown, 2 dark tile, 3 slate, 4 copper, 5 grey flat, 6 green flat, 7 solar, 8 pale metal, 9 glass.
Facades: 0 white lime, 1 cream, 2 ochre, 3 rose, 4 Solothurn limestone, 5 sand, 6 pale green, 7 terracotta, 8 warm grey,
         9 timber, 10 concrete, 11 metal and glass, 12 brick, 13 rubble stone.
"""
import pickle, zlib
from collections import Counter
import numpy as np, shapely
from PIL import Image, ImageDraw
from geo import Raster, Z0

CLAY, BROWN, DARK, SLATE, COPPER, GREY, GREEN, SOLAR, METAL, GLASS = range(10)
rng = lambda k, n: zlib.crc32(f"{k}/{n}".encode()) / 2**32


def sample(photo, ring, inset):
    """Median colour inside a facet."""
    p = shapely.Polygon(ring[:, :2])
    p = p if p.is_valid else p.buffer(0)
    q = p.buffer(-inset)
    q = q if not q.is_empty else p
    x0, y0, x1, y1 = q.bounds
    st, a = photo.st, photo.a
    c0, c1, r0, r1 = int((x0 - photo.x0) / st), int((x1 - photo.x0) / st) + 1, int((photo.y1 - y1) / st), int((photo.y1 - y0) / st) + 1
    if c0 < 0 or r0 < 0 or c1 >= a.shape[2] or r1 >= a.shape[1]:
        return None
    im = Image.new("L", (c1 - c0 + 1, r1 - r0 + 1))
    for g in shapely.get_parts(q):
        ImageDraw.Draw(im).polygon([((x - photo.x0) / st - c0, (photo.y1 - y) / st - r0) for x, y in g.exterior.coords], fill=1)
    m = np.asarray(im) > 0
    if m.sum() < 3:
        return None
    return np.median(a[:, r0 : r1 + 1, c0 : c1 + 1][:, m], axis=1)


def roof(rgb, slope, old):
    """Material and tone (0 dark .. 3 light) of a colour; None in deep shade."""
    r, g, b = rgb
    l = (r + g + b) / 3
    if l < 26 or (old and l < 48):
        return None
    rg, bg, warm = r / g, b / g, (r - b) / l
    gr = (2 * g - r - b) / (l * 3)
    if bg > 1.13 and r < b * 0.86 and slope > 0.08 or (bg > 1.2 and l < 95):  # blue: panels, or slate in the shade
        k = SOLAR if 55 < l < 105 and (not old or bg > 1.3) else SLATE
    elif rg < 0.93 and g > 78 and gr > 0.035 and slope > 0.12:
        k = COPPER
    elif gr > 0.05 and slope < 0.2:
        k = GREEN
    elif slope < 0.12:
        k = METAL if l > 172 else GREEN if warm > 0.16 and l < 130 and gr > 0.0 else GREY
    elif warm > 0.42 and l > 70:
        k = CLAY
    elif warm > 0.16:
        k = BROWN
    elif l > 165:
        k = METAL
    elif bg > 1.03:
        k = SLATE
    else:
        k = DARK
    if old and slope > 0.3 and k in (METAL, SLATE, DARK):  # tents, wet tiles: the old town is clay
        k = BROWN
    return k, int(np.clip((l - 45) / 32, 0, 3))


def normal(ring):
    a, b = ring, np.roll(ring, -1, 0)
    n = np.array([((a[:, 1] - b[:, 1]) * (a[:, 2] + b[:, 2])).sum(), ((a[:, 2] - b[:, 2]) * (a[:, 0] + b[:, 0])).sum(), ((a[:, 0] - b[:, 0]) * (a[:, 1] + b[:, 1])).sum()])
    return n / (np.linalg.norm(n) + 1e-9)


def facade(h, old, key):
    """No survey knows the plaster, so: the town's own palette for the old houses, plainer colours for the young ones."""
    u, k, y = rng(key, 1), h["kind"], h["year"]

    def pick(w):
        t, s = u * sum(v for _, v in w), 0
        for c, v in w:
            s += v
            if t <= s:
                return c
        return w[-1][0]

    if k in (1,):
        return pick([(0, 6), (4, 3), (1, 2)])
    if k in (2, 5):
        return 13
    if k == 7:
        return 10 if u < 0.6 else 11
    if old:
        return pick([(0, 24), (1, 24), (2, 11), (3, 9), (4, 10), (5, 13), (6, 5), (7, 4), (8, 5)])
    if k == 4:
        return pick([(9, 5), (10, 2), (0, 2), (5, 1), (8, 2)])
    if k in (3, 6):
        return pick([(11, 5), (10, 4), (0, 2), (8, 2), (12, 1)])
    if y and y < 1920:
        return pick([(0, 16), (1, 22), (2, 14), (3, 6), (4, 6), (5, 18), (6, 5), (12, 6), (8, 5), (7, 3)])
    if y and y < 1980:
        return pick([(0, 34), (1, 22), (5, 14), (2, 7), (8, 10), (10, 8), (6, 3), (3, 2), (12, 2)])
    return pick([(0, 40), (1, 10), (5, 8), (8, 14), (10, 10), (2, 4), (9, 6), (7, 3), (11, 3), (12, 1)])


PERIOD = {8011: 1880, 8012: 1932, 8013: 1953, 8014: 1965, 8015: 1975, 8016: 1983, 8017: 1988, 8018: 1993, 8019: 1998, 8020: 2003, 8021: 2008, 8022: 2013, 8023: 2018}


def kind(h, area, height):
    a, k = h["art"], h["GKLAS"]
    if a in ("Sakrales Gebaeude", "Kapelle") or k == 1272:
        return 1
    if a in ("Sakraler Turm", "Turm"):
        return 2
    if a.startswith("Mauer"):
        return 5
    if a == "Flugdach":
        return 6
    if a in ("Lagertank", "Hochkamin"):
        return 7
    if (a == "Offenes Gebaeude" or k in (1274, 1271, 1278, 1242)) and area < 140 and height < 9 or (area < 45 and height < 6):
        return 4
    if k in (1251, 1252, 1230, 1242, 1241, 1271, 1276, 1277) or a == "Treibhaus" or (not k and area > 500):
        return 3
    if k in (1261, 1262, 1263, 1264, 1265, 1220):
        return 8
    return 0


def apart(H):
    """Houses of the old town that share a wall do not share a colour."""
    q = [h for h in H if h["old"] and h["kind"] in (0, 8)]
    g = [shapely.union_all([shapely.Polygon(f[:, :2]).buffer(0.6) for f in h["facets"]]) for h in q]
    a, b = shapely.STRtree(g).query(g, predicate="intersects")
    near = {i: [j for j in b[a == i] if j != i] for i in range(len(q))}
    for i, h in enumerate(q):
        for n in range(1, 9):
            if all(q[j]["facade"] != h["facade"] for j in near[i] if j < i):
                break
            h["facade"] = facade(h, True, f"{h['c'][0]:.0f},{h['c'][1]:.0f},{n}")


def main():
    from cover import OLD_TOWN, VORSTADT  # the polygons only; cover.py keeps its work behind a main guard

    H = pickle.load(open("houses.pkl", "rb"))
    p05, p2 = Raster.load("photo05"), Raster.load("photo2")
    old = shapely.union(OLD_TOWN, VORSTADT).buffer(12)
    H = [h for h in H if h["egid"] or sum(abs(shapely.Polygon(f[:, :2]).area) for f in h["facets"]) > 2]
    for h in H:
        F = h["facets"]
        area = np.array([abs(shapely.Polygon(f[:, :2]).area) for f in F])
        nz = np.array([normal(f)[2] for f in F])
        h["area"] = float(area.sum())
        c = np.average([f[:, :2].mean(0) for f in F], 0, area + 0.01)
        h["c"] = c
        top = max(f[:, 2].max() for f in F)
        eave = min(f[:, 2].min() for f in F)
        near = max(abs(c[0]), abs(c[1])) < 1300 or -1600 < c[0] < 1400 and -1450 < c[1] < 1550
        ph = p05 if near else p2
        h["old"] = bool(old.contains(shapely.Point(c)))
        votes, fc = np.zeros((10, 2)), []
        for f, a, z in zip(F, area, nz):
            s = sample(ph, f, 0.7 if near else 1.0) if a > 3 else None
            r = roof(s, np.sqrt(max(0, 1 - z * z)), h["old"]) if s is not None else None
            fc.append(r)
            if r:
                w = a * (0.35 if s.sum() < 150 else 1)
                votes[r[0]] += [w, w * r[1]]
        best = int(votes[:, 0].argmax()) if votes.sum() else BROWN
        h["roof"], h["tone"] = best, int(round(votes[best, 1] / votes[best, 0])) if votes[best, 0] else 1
        # a facet keeps its own material only where it is large and clearly something else
        h["fr"] = [r[0] if r and a > 9 and r[0] != best and (r[0] in (COPPER, SOLAR, GREEN, METAL) or (r[0] in (GREY,) and z > 0.99)) else -1 for r, a, z in zip(fc, area, nz)]
        h["year"] = h["GBAUJ"] or PERIOD.get(h["GBAUP"], 0)
        h["kind"] = kind(h, h["area"], top - eave + 3)
        h["storeys"] = h["GASTW"]
        key = h["egid"] or f"{c[0]:.0f},{c[1]:.0f}"
        h["facade"] = facade(h, h["old"], key)
        h["ftone"] = int(rng(key, 2) * 4)
    apart(H)
    pickle.dump(H, open("dressed.pkl", "wb"))

    for l in (0, 1, 2):
        q = [h for h in H if h["level"] == l]
        print(l, "kinds", sorted(Counter(h["kind"] for h in q).items()), "roofs", sorted(Counter(h["roof"] for h in q).items()), "year known", np.mean([h["year"] > 0 for h in q]).round(2), "storeys", np.mean([h["storeys"] > 0 for h in q]).round(2))


if __name__ == "__main__":
    main()
