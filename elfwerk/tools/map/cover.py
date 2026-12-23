"""Step 4: what the ground is made of: class rasters at 1 m (near), 4 m (mid) and 16 m (far).

0 under a building, 1 water, 2 stone paving, 3 asphalt, 4 gravel, 5 grass, 6 garden, 7 meadow, 8 tilled field, 9 forest,
10 rail, 11 rock, 12 stone steps, 13 concrete.
"""
import collections, pickle
import numpy as np, shapely
from scipy.ndimage import binary_dilation, binary_erosion, gaussian_filter, median_filter, uniform_filter
from geo import E0, FAR, MID, N0, NEAR, RAW, Raster, av, burn, nodes, vt

BUILDING, WATER, PAVING, ASPHALT, GRAVEL, GRASS, GARDEN, MEADOW, FIELD, FOREST, RAIL, ROCK, STEPS, CONCRETE = range(14)
# The walled town, the Vorstadt inside its old ramparts, and the square of St. Ursen: their lanes are paved with stone.
OLD_TOWN = shapely.Polygon([(-345, 200), (-330, 60), (-318, -25), (-240, -95), (-150, -88), (0, -40), (60, 0), (105, 25), (110, 110), (75, 200), (25, 262), (10, 340), (-40, 335), (-130, 290), (-200, 245), (-290, 215)])
VORSTADT = shapely.Polygon([(-238, -170), (-120, -150), (-105, -190), (-150, -250), (-230, -290), (-320, -262)])
SURVEY = {
    "Gebaeude": BUILDING, "Strasse_Weg": ASPHALT, "Trottoir": ASPHALT, "Verkehrsinsel": GRASS, "Parkplatz": ASPHALT, "Bahn": RAIL,
    "Flugplatz": GRASS, "Wasserbecken": WATER, "Gebaeudeerschliessung": GRAVEL, "uebrige_befestigte": GRAVEL, "Lagerplatz": GRAVEL,
    "Sportanlage_befestigt": GRAVEL, "Acker_Wiese": MEADOW, "Weide": MEADOW, "uebrige_Intensivkultur": FIELD, "Reben": FIELD, "Obstkultur": MEADOW,
    "Gartenanlage": GARDEN, "Hoch_Flachmoor": MEADOW, "uebrige_humusierte": GRASS, "Parkanlage_humusiert": GRASS, "Sportanlage_humusiert": GRASS,
    "Friedhof": GRASS, "Hecke": GARDEN, "Parkanlage_bestockt": GARDEN, "stehendes Gewaesser": WATER, "fliessendes Gewaesser": WATER,
    "Schilfguertel": MEADOW, "geschlossener_Wald": FOREST, "uebrige_bestockte": FOREST, "Wytweide_dicht": FOREST, "Wytweide_offen": MEADOW,
    "Fels": ROCK, "Abbau_Deponie": GRAVEL, "Geroell_Sand": GRAVEL, "uebrige_vegetationslose": GRAVEL,
}
ROADS = {"motorway": 22, "primary": 9, "secondary": 7.5, "tertiary": 6, "minor": 4, "service": 4, "track": 2.6}

def box(g, st):
    cx, cy, s, n = g
    h = s * (n - 1) / 2
    return cx - h, cy + h, st, round(2 * h / st), round(2 * h / st)


def federal(b, wide, fed):
    """The class raster from the federal vector map alone; roads at least `wide` metres."""
    s = [(shapely.box(b[0], b[1] - b[2] * b[4], b[0] + b[2] * b[3], b[1]), MEADOW)]
    use = {"residential": GARDEN, "school": GRASS, "pitch": GRASS, "sports": GRASS, "cemetery": GRASS, "quarry": GRAVEL, "landfill": GRAVEL, "parking": ASPHALT, "campsite": GRASS}
    s += [(g, use[p["class"]]) for g, p in fed["landuse"] if p["class"] in use]
    s += [(g, FOREST) for g, p in fed["landcover"] if p["class"] == "wood"]
    s += [(g, WATER) for g, p in fed["water"] if p["class"] != "pool"]
    for g, p in fed["transportation"]:
        if p["class"] in ROADS and max(ROADS[p["class"]], 0) >= wide[0]:
            s.append((g.buffer(max(ROADS[p["class"]], wide[1]) / 2), GRAVEL if p["class"] == "track" else ASPHALT))
        elif p["class"] == "rail":
            s.append((g.buffer(max(5, wide[1]) / 2), RAIL))
    return burn(s, *b)


def surveyed(b, survey):
    """The cadastral classes; 255 where no municipality of the canton lies."""
    s = [(shapely.box(b[0], b[1] - b[2] * b[4], b[0] + b[2] * b[3], b[1]), 255)]
    order = lambda t: (t == "Gebaeude", t in ("Strasse_Weg", "Trottoir"))
    return burn(s + [(g, SURVEY.get(t, GARDEN)) for g, t in sorted(survey, key=lambda q: order(q[1]))], *b)


def look(c, b, photo):
    """Lets the photograph decide between grass, beds, gravel and tilled soil inside the survey's coarse classes."""
    x = b[0] + (np.arange(b[3]) + 0.5) * b[2]
    y = b[1] - (np.arange(b[4]) + 0.5) * b[2]
    X, Y = np.meshgrid(x, y)
    rgb = [gaussian_filter(Raster(photo.a[i].astype(np.float32), photo.x0, photo.y1, photo.st).at(X, Y), 1.0) for i in range(3)]
    r, g, bl = rgb
    lum, green = (r + g + bl) / 3, (2 * g - r - bl) / (r + g + bl + 30)
    green = median_filter(green, 5)
    d = c.copy()
    soft = np.isin(c, (GARDEN, GRASS))
    d[soft & (green > 0.10)] = GRASS
    d[soft & (green > 0.10) & (lum < 78)] = GARDEN
    d[(c == GARDEN) & (green < 0.02) & (lum > 100)] = GRAVEL
    d[(c == GRAVEL) & (green > 0.12)] = GRASS
    d[(c == MEADOW) & (uniform_filter(green, 9) < 0.03)] = FIELD
    return d


def modal(c, k):
    """The commonest class of every k x k block."""
    h, w = c.shape[0] // k, c.shape[1] // k
    q = c[: h * k, : w * k].reshape(h, k, w, k)
    n = np.stack([(q == v).sum((1, 3)) * (1.6 if v in (WATER, RAIL) else 1.25 if v == ASPHALT else 1) for v in range(14)])
    return n.argmax(0).astype(np.uint8)


def main():
    river = pickle.load(open("river.pkl", "rb"))["area"]
    survey = av("bodenbedeckung", ["art_txt"])
    print(collections.Counter(p["art_txt"] for _, p in survey if p["art_txt"] not in SURVEY))
    survey = [(g, p["art_txt"]) for g, p in survey]
    objects = av("einzelobjekt_flaeche", ["art_txt"])
    fed = vt()
    print(len(survey), "survey polygons,", sum(map(len, fed.values())), "map features")

    photo05, photo2 = Raster.load("photo05"), Raster.load("photo2")
    b1 = box(NEAR, 1)
    near = look(surveyed(b1, survey), b1, photo05)
    old = burn([(OLD_TOWN, 1), (VORSTADT, 1)], *b1) > 0
    near[old & np.isin(near, (ASPHALT, GRAVEL))] = PAVING
    near = median_filter(near, 3)
    houses = near == BUILDING  # the slits between houses belong to them, the lanes do not
    shut = binary_erosion(binary_dilation(houses, iterations=1), iterations=1) | houses
    near[shut & (near != WATER)] = BUILDING
    kind = lambda t: [g for g, p in objects if p["art_txt"] == t]
    near[burn([(g, 1) for g in kind("wichtige_Treppe")], *b1) > 0] = STEPS
    near[burn([(g, 1) for g in kind("Mauer") if g.area > 3], *b1) > 0] = CONCRETE
    near[burn([(g.buffer(1), 1) for g, t in survey if t in ("Wasserbecken",) and g.area < 60], *b1) > 0] = CONCRETE
    near[burn([(g, 1) for g, t in survey if t == "Wasserbecken"] + [(g.buffer(-0.4), 1) for g in kind("Brunnen")], *b1) > 0] = WATER
    near[burn([(river, 1)], *b1) > 0] = WATER  # under the bridges, too: they are built separately
    Raster(near, *b1[:3]).save("cover1")

    b2 = box(MID, 2)
    c = look(surveyed(b2, survey), b2, photo2)
    f = federal(b2, (0, 0), fed)
    c = np.where(c == 255, f, c).astype(np.uint8)
    c[(f == RAIL) & (c != BUILDING) & (c != WATER)] = RAIL
    c[burn([(river, 1)], *b2) > 0] = WATER
    mid = modal(c, 2)
    Raster(mid, *box(MID, 4)[:3]).save("cover4")

    dem = np.load(f"{RAW}/regio20.npz")
    b16 = box(FAR, 16)
    far = federal(b16, (7, 14), fed)
    x, y = b16[0] + (np.arange(b16[3]) + 0.5) * 16, b16[1] - (np.arange(b16[4]) + 0.5) * 16
    X, Y = np.meshgrid(x, y)
    h = Raster(dem["a"], float(dem["e0"]) - E0, float(dem["n1"]) - N0, 20.0).at(X, Y)
    gy, gx = np.gradient(h, 16)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    p2 = [gaussian_filter(Raster(photo2.a[i].astype(np.float32), photo2.x0, photo2.y1, 2).at(X, Y), 0.7) for i in range(3)]
    lum, green = sum(p2) / 3, (2 * p2[1] - p2[0] - p2[2]) / (sum(p2) + 30)
    far[(far == MEADOW) & (uniform_filter(green, 5) < 0.03)] = FIELD
    # bare limestone: where a good part of the 2 m pixels in a cell is bright and grey, on steep ground
    r, g, b = (photo2.a[i].astype(np.float32) for i in range(3))
    bare = ((r + g + b) / 3 > 128) & (2 * g - r - b < 14) & (r - b < 40)
    share = Raster(uniform_filter(bare.astype(np.float32), 13), photo2.x0, photo2.y1, 2).at(X, Y)
    far[(slope > 33) & (h > 650) & (share > 0.16)] = ROCK
    Raster(far, *b16[:3]).save("cover16")
    for n, a in (("near", near), ("mid", mid), ("far", far)):
        print(n, a.shape, np.bincount(a.ravel(), minlength=14))


if __name__ == "__main__":
    main()
