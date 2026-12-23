"""Step 10: streets, railway tracks and lamps. Writes lines.pkl.

Streets: polylines with a class (0 paved lane of the old town, 1 street, 2 main road, 3 foot or cycle path, 4 motorway) and, near
the town, their name. Tracks: polylines (0 standard gauge, 1 narrow gauge). Lamps: x, y, kind (0 post, 1 bracket on a house
wall, 2 on a bridge), direction. No survey of the lamps is open, so they are set at the usual distance along quays, bridges and streets.
"""
import pickle
import numpy as np, shapely
from cover import OLD_TOWN, VORSTADT
from geo import av, vt

parts = lambda g: [q for q in (g.geoms if hasattr(g, "geoms") else [g]) if q.length > 0]
LANE, STREET, MAIN, PATH, MOTORWAY = range(5)


def main():
    river = pickle.load(open("river.pkl", "rb"))
    bridges = pickle.load(open("bridges.pkl", "rb"))
    town = pickle.load(open("town.pkl", "rb"))
    fed = vt()["transportation"]
    old = shapely.union(OLD_TOWN, VORSTADT).buffer(6)
    disc = lambda r: shapely.Point(-60, 0).buffer(r)

    # near: the named axes of the survey, their class from the federal map
    kind = {"motorway": MOTORWAY, "primary": MAIN, "secondary": MAIN, "tertiary": STREET, "minor": STREET, "service": STREET, "track": PATH, "footway": PATH, "path": PATH}
    f = [(g, kind[p["class"]]) for g, p in fed if p["class"] in kind and p.get("subclass") != "steps" and g.distance(shapely.Point(-60, 0)) < 7200]
    tree = shapely.STRtree([g for g, _ in f])
    streets, names = [], [""]
    axes = {}
    for g, p in av("strassenachse", ["strassenname"]):
        if g.distance(shapely.Point(-60, 0)) < 1500:
            axes.setdefault(p["strassenname"] or "", []).append(g)
    for name, gs in axes.items():
        m = shapely.intersection(shapely.line_merge(shapely.union_all(gs)), disc(1500))
        for g in parts(shapely.line_merge(m) if m.geom_type == "MultiLineString" else m):
            if g.length < 12:
                continue
            mid = g.interpolate(0.5, normalized=True)
            q = [f[i] for i in tree.query(mid.buffer(14)) if f[i][0].distance(mid) < 14]
            c = min(q, key=lambda q: q[0].distance(mid))[1] if q else STREET
            if old.contains(mid):
                c = LANE
            if name not in names:
                names.append(name)
            streets.append((c, names.index(name), np.array(g.simplify(0.8).coords)))
    # further out: the federal map alone, coarser with the distance, only what carries lights at night
    for c, r, tol in ((STREET, 2600, 3), (MAIN, 7000, 6), (MOTORWAY, 7000, 6)):
        m = shapely.line_merge(shapely.union_all([g.simplify(0.5) for g, k in f if k == c]))
        m = shapely.intersection(m, disc(r)).difference(disc(1500))
        for g in parts(shapely.line_merge(m) if m.geom_type == "MultiLineString" else m):
            if g.length > (60 if c == STREET else 40):
                streets.append((c, 0, np.array(g.simplify(tol).coords)))

    rails = []
    m = shapely.line_merge(shapely.union_all([g for g, p in av("einzelobjekt_linie", ["art_txt"]) if p["art_txt"] == "Bahngeleise" and g.distance(shapely.Point(-60, 0)) < 1800]))
    narrow = shapely.union_all([g for g, p in fed if p["class"] == "rail" and p.get("subclass") == "narrow_gauge"]).buffer(4)
    for g in parts(shapely.intersection(m, disc(1800))):
        if g.length > 15:
            rails.append((int(narrow.intersection(g).length > g.length * 0.5), np.array(g.simplify(0.4).coords)))
    for k in (0, 1):
        m = shapely.line_merge(shapely.union_all([g.simplify(0.5) for g, p in fed if p["class"] == "rail" and (p.get("subclass") == "narrow_gauge") == bool(k)]))
        for g in parts(shapely.intersection(m, disc(7500)).difference(disc(1800))):
            if g.length > 60:
                rails.append((k, np.array(g.simplify(4).coords)))

    walls = [shapely.Polygon(f[:, :2]).buffer(0) for h in town["houses"] if h["level"] == 0 and h["kind"] not in (5, 6) for f in h["facets"]]
    house = shapely.union_all(walls)
    shapely.prepare(house)
    blocked = shapely.union_all([shapely.Polygon(b["ring"][:, :2]).buffer(0.1) for b in bridges])
    lamps = []

    def put(x, y, kind, a, gap=9):
        if all(np.hypot(x - l[0], y - l[1]) > gap for l in lamps[-600:]):
            lamps.append((x, y, kind, a % 360))

    for b in bridges:
        if np.abs(b["ring"][:, :2]).max() > 900:
            continue
        ring = b["ring"][:, :2]
        for i in np.flatnonzero(b["rail"]):
            p, q = ring[i], ring[(i + 1) % len(ring)]
            if np.hypot(*(q - p)) > 9:
                n = np.array([-(q - p)[1], (q - p)[0]]) / np.hypot(*(q - p))
                put(*((p + q) / 2 + n * 0.5), 2, np.degrees(np.arctan2(n[1], n[0])), 18)
    for s in river["shores"]:
        run = 0.0
        for i in range(1, len(s["p"])):
            run += np.hypot(*(s["p"][i] - s["p"][i - 1]))
            p = s["p"][i] + s["n"][i] * 1.1
            if run > 22 and s["wall"][i] and not house.contains(shapely.Point(p)) and not blocked.contains(shapely.Point(p)) and house.distance(shapely.Point(p)) > 0.6:
                put(*p, 0, np.degrees(np.arctan2(*s["n"][i][::-1])))
                run = 0
    for c, _, l in streets:
        if c in (PATH, MOTORWAY) and not old.intersects(shapely.LineString(l)):
            continue
        g, side = shapely.LineString(l), 1
        if g.distance(shapely.Point(-60, 0)) > 900:
            continue
        for d in np.arange(9, g.length, 24 if c == LANE else 32):
            p = np.array(g.interpolate(d).coords[0])
            t = np.array(g.interpolate(min(d + 1, g.length)).coords[0]) - np.array(g.interpolate(max(d - 1, 0)).coords[0])
            n = np.array([-t[1], t[0]]) / (np.hypot(*t) + 1e-9) * side
            side = -side
            if np.hypot(p[0] + 60, p[1]) > 900 or blocked.contains(shapely.Point(p)):
                continue
            hit = next((r for r in np.arange(0.5, 7.5, 0.25) if house.contains(shapely.Point(p + n * r))), None)
            if hit and c == LANE and hit > 1:
                put(*(p + n * (hit - 0.2)), 1, np.degrees(np.arctan2(-n[1], -n[0])))
            elif not house.contains(shapely.Point(p)):
                off = min(hit - 0.8, 5.0) if hit else {LANE: 2.5, STREET: 3.6, MAIN: 5.0}.get(c, 3)
                if off > 0.3:
                    put(*(p + n * off), 0, np.degrees(np.arctan2(-n[1], -n[0])))
    lamps = np.array([l for l in lamps if not shapely.contains_xy(river["area"], l[0], l[1]) or l[2] == 2])
    pickle.dump(dict(streets=streets, names=names, rails=rails, lamps=lamps), open("lines.pkl", "wb"))
    print(len(streets), "streets,", sum(len(s[2]) for s in streets), "points,", len(names), "names; tracks", len(rails), sum(len(r[1]) for r in rails), "; lamps", np.bincount(lamps[:, 2].astype(int)))


if __name__ == "__main__":
    main()
