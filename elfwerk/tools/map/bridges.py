"""Step 9: the bridges over the Aare: the deck's outline from the cadastral survey, its height from the surface model, the
piers where the survey draws them. Writes bridges.pkl: [{id, name, ring (n, 3), rail (per edge), thick, deck, kind, piers}].
"""
import pickle
import numpy as np, shapely
from geo import Raster, Z0, av

ASPHALT, PAVING, RAILWAY = 3, 2, 10  # ground classes for the deck
IRON, STONE = 1, 0
# centre, id, name, deck, thickness of the edge beam
KNOWN = [
    (-241.5, -150.6, "wengibruecke", "Wengibrücke", ASPHALT, 1.1), (27.9, -66.3, "kreuzackerbruecke", "Kreuzackerbrücke", PAVING, 0.8), (235.4, -14.6, "roetibruecke", "Rötibrücke", ASPHALT, 1.5),
    (224.8, -20.9, "roetibruecke-weg", "Rötibrücke, Fussweg", PAVING, 1.2), (-342, -215.3, "bahnbruecke", "Eisenbahnbrücke", RAILWAY, 1.6), (-602.3, -727.6, "dreibeinskreuzbruecke", "Dreibeinskreuzbrücke", PAVING, 0.8),
    (-752.3, -731.4, "weststadtbruecke", "Weststadtbrücke", ASPHALT, 1.8),
]


def heights(poly, pts, dsm):
    """Height of the deck at each point: the usual height of the deck around it, away from its edges."""
    x0, y0, x1, y1 = poly.bounds
    X, Y = np.meshgrid(np.arange(x0, x1, 1.0), np.arange(y0, y1, 1.0))
    core = poly.buffer(-1.4)
    core = core if core.area > 0.25 * poly.area else poly.buffer(-0.7)
    k = shapely.contains_xy(core, X, Y)
    c, z = np.column_stack([X[k], Y[k]]), dsm.at(X[k], Y[k], 0) - Z0
    out = []
    for p in pts:
        d = np.hypot(*(c - p).T)
        q = np.argsort(d)[:60]
        q = q[d[q] < max(9, d[q[0]] + 5)]
        v = z[q][z[q] > 1.5]
        out.append(np.percentile(v, 55) if len(v) > 4 else np.nan)
    out = np.array(out)
    bad = np.isnan(out)
    if bad.any() and not bad.all():
        out[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), out[~bad])
    return out


def main():
    river = pickle.load(open("river.pkl", "rb"))["area"]
    near, wide = Raster.load("dsm05"), Raster.load("dsm1")
    survey = av("einzelobjekt_flaeche", ["art_txt"])
    pillars = [g for g, p in survey if p["art_txt"] == "Pfeiler" and g.distance(river) < 30]
    out = []
    for g, p in survey:
        if p["art_txt"] != "Bruecke_Passerelle" or g.intersection(river.buffer(6)).area < 60:
            continue
        c = np.array(g.centroid.coords[0])
        r = g.minimum_rotated_rectangle
        e = np.array(r.exterior.coords)
        mid, size = e[:4].mean(0), g.area
        if np.abs(mid).max() > 2700 or size < 110:
            continue
        k = [q for q in KNOWN if np.hypot(q[0] - mid[0], q[1] - mid[1]) < 4]
        dsm = near if np.abs(mid).max() < 690 else wide
        poly = shapely.Polygon(g.exterior).simplify(0.2)
        pts = np.array(shapely.geometry.polygon.orient(poly).exterior.segmentize(14.0).coords)[:-1]
        z = heights(poly, pts, dsm)
        if np.isnan(z).any() or np.median(z) < 1.5:
            continue
        z = np.minimum(z, np.percentile(z, 30) + 3.5)  # crowns of trees over a path
        # smooth along the outline, weighted by distance, so that cars and lamps do not dent the deck
        w = np.exp(-((np.hypot(*(pts[:, None] - pts[None]).transpose(2, 0, 1)) / 7) ** 2))
        z = (w @ z) / w.sum(1)
        a, b = pts, np.roll(pts, -1, 0)
        n = np.column_stack([(b - a)[:, 1], -(b - a)[:, 0]]) / np.linalg.norm(b - a, axis=1)[:, None]
        m = (a + b) / 2 + n * 1.6
        rail = (dsm.at(m[:, 0], m[:, 1], 0) - Z0 < (z + np.roll(z, -1)) / 2 - 0.9) | (shapely.contains_xy(river, m[:, 0], m[:, 1]))
        piers = []
        for q in pillars:
            if q.distance(poly) < 0.5:
                s = np.array(q.minimum_rotated_rectangle.exterior.coords)
                d1, d2 = s[1] - s[0], s[2] - s[1]
                if np.hypot(*d1) < np.hypot(*d2):
                    d1, d2 = d2, d1
                o = s[:4].mean(0)
                top = float(z[np.hypot(*(pts - o).T).argmin()])
                piers.append([*o, np.hypot(*d1) / 2, np.hypot(*d2) / 2, float(np.degrees(np.arctan2(d1[1], d1[0])) % 180), top])
        name = k[0] if k else (0, 0, f"bruecke-{len(out)}", "", ASPHALT if size > 300 else PAVING, 1.0)
        out.append(dict(id=name[2], name=name[3], ring=np.column_stack([pts, z]), rail=rail, thick=name[5], deck=name[4], kind=IRON, piers=piers))
        print(name[2], mid.round(1), "corners", len(pts), "z", z.min().round(1), z.max().round(1), "rail edges", int(rail.sum()), "piers", len(piers))
    pickle.dump(out, open("bridges.pkl", "wb"))


if __name__ == "__main__":
    main()
