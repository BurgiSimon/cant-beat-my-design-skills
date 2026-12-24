"""Step 8: the landmarks. The model of the Confederation is right about roofs and crude about everything that is round,
curved or slender, so domes, onions, spires and round towers are set here by hand, measured on the surface model (0.5 m),
the aerial photograph (10 cm) and photographs of the town. St. Ursen is built anew as a whole.

A lathe is a turned or many-sided body: centre, number of sides, turn in degrees, and rings (half width across the flats,
height, material of the band above it). Materials: 0-15 roofs, 32-47 facades (see dress.py).

Writes town.pkl: houses, lathes, flights (of stairs), rails, dials, sinks (ground to be let down), landmarks, fountains.
"""
import pickle
import numpy as np, shapely
from dress import BROWN, CLAY, COPPER, DARK, GREY, METAL, SLATE
from geo import Raster, Z0

GOLD, SLAB = 10, 11  # two more roof materials: gilding, and stone slabs one walks on
LIME, CREAM, OCHRE, ROSE, STONE, SAND, RUBBLE, TIMBER, BRONZE = 32, 33, 34, 35, 36, 37, 45, 41, 46
STONE_RAIL, IRON_RAIL = 0, 1


class Frame:
    """A local frame turned against the map: u along the building, v to its left."""

    def __init__(self, x, y, deg):
        self.x, self.y, self.deg = x, y, deg
        self.c, self.s = np.cos(np.radians(deg)), np.sin(np.radians(deg))

    def __call__(self, u, v):
        return self.x + u * self.c - v * self.s, self.y + u * self.s + v * self.c

    def ring(self, *p):
        """Corners (u, v, z) as a facet, turned so that it is seen from above."""
        q = np.array([(*self(u, v), z) for u, v, z in p])
        a = (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum()
        return q if a > 0 else q[::-1]


def ursen():
    """The cathedral: x runs from the west front to the choir, the dome is the origin."""
    F = Frame(39.4, 147.1, 17.35)
    f, mat = [], []

    def add(m, *p):
        f.append(F.ring(*p))
        mat.append(m)

    flat = lambda m, z, *p: add(m, *((u, v, z) for u, v in p))
    box = lambda m, z, u0, u1, v0, v1: flat(m, z, (u0, v0), (u1, v0), (u1, v1), (u0, v1))
    E, R, C = 39.3, 46.0, -0.5  # eaves, ridge, the ridge's v
    n, s, w, e = 7.6, -8.6, -8.2, 8.0
    # nave, two quads that meet the transept in the valleys
    add(BROWN, (-36.0, n, E), (w, n, E), (0, C, R), (-36.0, C, R))
    add(BROWN, (-36.0, s, E), (w, s, E), (0, C, R), (-36.0, C, R))
    # transepts and choir: a ridge and a three-sided end each
    for k, y, t in ((1, n, 15.0), (-1, s, -16.0)):
        P = [(w, y + 7.9 * k, E), (-6.3, y + 12.6 * k, E), (-3.4, y + 14.9 * k, E), (3.3, y + 14.9 * k, E), (6.2, y + 12.6 * k, E), (e, y + 7.9 * k, E)]
        top = (-0.1, t, R)
        add(BROWN, (w, y, E), P[0], top, (0, C, R))
        for a, b in zip(P[:-1], P[1:]):
            add(BROWN, a, b, top)
        add(BROWN, (e, y, E), P[-1], top, (0, C, R))
    top = (16.5, C, 45.6)
    P = [(16.4, s, E), (20.9, s + 1.9, E), (23.6, s + 5.1, E), (23.6, n - 5.1, E), (20.9, n - 1.9, E), (16.4, n, E)]
    add(BROWN, (e, s, E), P[0], top, (0, C, R))
    for a, b in zip(P[:-1], P[1:]):
        add(BROWN, a, b, top)
    add(BROWN, (e, n, E), P[-1], top, (0, C, R))
    # the west block: a flat top round the end of the nave's roof, and the gable of the front with its copper roof
    flat(GREY, 46.2, (-40.4, -10), (-31.2, -10), (-31.2, -6.4), (-36, -6.4), (-36, 5.4), (-31.2, 5.4), (-31.2, 8.7), (-40.4, 8.7))
    add(COPPER, (-40.9, -7.9, 46.6), (-36.4, -7.9, 46.6), (-36.4, -0.4, 50.7), (-40.9, -0.4, 50.7))
    add(COPPER, (-40.9, 7.1, 46.6), (-36.4, 7.1, 46.6), (-36.4, -0.4, 50.7), (-40.9, -0.4, 50.7))
    # the wide lower storey of the front, with copper roofs behind the balustrade
    box(COPPER, 33.8, -40.4, -31.8, 8.7, 16.4)
    box(COPPER, 33.8, -40.4, -31.8, -17.1, -10)
    # the side chapels: low roofs behind a high parapet, walls across them
    for y0, y1, p0, p1 in ((n, 15.7, 15.7, 16.4), (-16.4, s, -17.1, -16.4)):
        for u0, u1 in ((-31.8, -24.7), (-23.4, -16.0), (-14.7, w)):
            box(GREY, 31.3, u0, u1, y0, y1)
        for u0, u1 in ((-24.7, -23.4), (-16.0, -14.7)):
            box(COPPER, 33.8, u0, u1, y0, y1)
        box(GREY, 34.0, -31.8, w, p0, p1)
    # beside the choir: the sacristy in the south, the gap towards the bell tower in the north
    box(GREY, 31.2, e, 15.4, -16.4, s)
    box(GREY, 34.0, e, 15.4, -17.1, -16.4)
    flat(COPPER, 34.0, (15.4, -17.4), (23.7, -17.4), (23.7, -5.5), (20.9, s + 1.9), (16.4, s), (15.4, s))
    box(GREY, 31.2, e, 13.2, n, 15.7)
    box(GREY, 34.0, e, 13.2, 15.7, 16.4)
    house = dict(uid="st-ursen", art="Sakrales Gebaeude", level=0, egid=191911526, foot=None, facets=f, fr=mat, name="St.-Ursen-Kathedrale", c=np.array(F(-8, 0)), area=1900.0,
                 roof=BROWN, tone=1, year=1773, kind=1, old=True, storeys=0, facade=STONE - 32, ftone=3)
    L = []
    x, y = F(0, 0)
    L.append((x, y, 16, F.deg, [(7.9, 40.0, STONE), (7.9, 47.6, STONE), (8.4, 47.8, STONE), (8.4, 48.3, COPPER), (7.9, 48.9, COPPER), (7.2, 50.4, COPPER), (6.1, 51.9, COPPER), (4.7, 53.2, COPPER), (3.1, 54.1, COPPER), (2.0, 54.5, STONE), (1.9, 55.1, STONE), (1.35, 55.2, STONE), (1.35, 59.0, STONE), (1.8, 59.2, COPPER), (1.6, 60.0, COPPER), (0.8, 61.0, COPPER), (0.6, 61.7, COPPER), (0.95, 62.4, COPPER), (0.75, 63.1, COPPER), (0.2, 64.2, GOLD), (0.45, 64.6, GOLD), (0.12, 65.1, GOLD), (0.1, 66.6, GOLD)]))
    x, y = F(17.8, 12.1)
    L.append((x, y, 4, F.deg, [(5.0, 14.0, STONE), (5.0, 33.4, STONE), (5.4, 33.7, STONE), (5.4, 34.3, STONE), (4.6, 34.6, STONE), (4.6, 45.6, STONE), (4.9, 45.8, STONE), (4.9, 46.4, STONE), (4.45, 46.6, STONE), (4.45, 57.6, STONE), (5.3, 58.4, STONE), (5.3, 59.4, SLAB), (3.0, 59.4, SLAB)]))
    L.append((x, y, 8, F.deg, [(3.75, 59.0, STONE), (3.75, 64.4, STONE), (4.3, 64.7, STONE), (4.3, 65.1, COPPER), (3.9, 66.0, COPPER), (3.6, 67.8, COPPER), (3.0, 69.6, COPPER), (2.1, 71.2, COPPER), (1.35, 72.4, COPPER), (1.15, 73.3, COPPER), (1.5, 74.1, COPPER), (1.35, 75.2, COPPER), (0.7, 76.4, COPPER), (0.3, 77.5, GOLD), (0.65, 78.1, GOLD), (0.3, 78.8, GOLD), (0.14, 79.0, GOLD), (0.12, 82.6, GOLD)]))
    # ten saints and the group with the arms on the balustrade, the urns and the cross of the gable
    for v in (-16.6, -14.6, -12.3, -10.6, 9.4, 11.1, 13.5, 15.9):
        L.append((*F(-40.0, v), 4, F.deg, [(0.42, 34.9, STONE), (0.42, 35.5, STONE), (0.5, 35.6, STONE), (0.34, 37.2, STONE), (0.2, 37.9, STONE), (0.05, 38.1, STONE)]))
    for v in (-16.6, 15.9):
        L.append((*F(-38.0, v), 4, F.deg, [(0.42, 34.9, STONE), (0.42, 35.5, STONE), (0.5, 35.6, STONE), (0.34, 37.2, STONE), (0.2, 37.9, STONE), (0.05, 38.1, STONE)]))
    L.append((*F(-40.6, -0.4), 4, F.deg, [(1.5, 34.2, STONE), (1.4, 35.6, STONE), (0.7, 36.6, STONE), (0.1, 37.3, STONE)]))
    for u, v in ((-40.2, -9.6), (-40.2, 8.3), (-31.6, -9.6), (-31.6, 8.3)):
        L.append((*F(u, v), 6, F.deg, [(0.45, 46.2, STONE), (0.3, 47.0, STONE), (0.5, 47.7, STONE), (0.1, 48.9, STONE)]))
    L.append((*F(-40.3, -0.4), 4, F.deg, [(0.55, 50.4, STONE), (0.45, 52.2, STONE), (0.12, 52.5, GOLD), (0.1, 54.6, GOLD)]))
    # the stairs: three flights of eleven steps, 24 m wide but for the lowest, which leaves room for the two fountains
    tread, z0, z1, z2, z3 = 0.37, 10.2, 11.9, 13.5, 15.1
    flights = [(*F(-62.6, -1.8), F.deg, 9.2, 11, tread, z0, z1), (*F(-55.7, -1.8), F.deg, 24.0, 11, tread, z1, z2), (*F(-49.2, -1.8), F.deg, 24.0, 11, tread, z2, z3)]
    stairs = dict(uid="st-ursen-stairs", art="Treppe", level=0, egid=None, foot=None, name="", c=np.array(F(-54, -1.8)), area=240.0, roof=SLAB, tone=3, year=1773, kind=5, old=True, storeys=0, facade=STONE - 32, ftone=3,
                  facets=[F.ring(*((u, v, z) for u, v in ((a, -13.8), (b, -13.8), (b, 10.2), (a, 10.2)))) for a, b, z in ((-58.53, -55.7, z1), (-51.63, -49.2, z2), (-45.13, -42.5, z3))], fr=[-1] * 3)
    rails = []
    line = lambda k, *p: rails.append((k, np.array([(*F(u, v), z) for u, v, z in p])))
    for v in (-13.8, 10.2):
        line(STONE_RAIL, (-58.5, v, z1), (-55.7, v, z1), (-51.6, v, z2), (-49.2, v, z2), (-45.1, v, z3), (-41.0, v, z3))
    for a, b in ((-13.8, -6.4), (2.8, 10.2)):
        line(STONE_RAIL, (-58.5, a, z1), (-58.5, b, z1))
    for v in (-6.4, 2.8):
        line(STONE_RAIL, (-62.6, v, z0), (-58.5, v, z1))
    line(STONE_RAIL, (-31.8, 16.2, 33.8), (-40.2, 16.2, 33.8), (-40.2, 8.8, 33.8))
    line(STONE_RAIL, (-40.2, -10.1, 33.8), (-40.2, -16.9, 33.8), (-31.8, -16.9, 33.8))
    line(IRON_RAIL, *((17.8 + a * 5.2, 12.1 + b * 5.2, 59.4) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))))
    sink = shapely.Polygon([F(u, v) for u, v in ((-61.5, -6), (-58, -13.4), (-42, -13.4), (-42, 9.8), (-58, 9.8), (-61.5, 2.4))])
    return house, stairs, L, flights, rails, sink


ONION = lambda r, z, h, m=COPPER: [(r * a, z + h * b, m) for a, b in ((0.9, 0), (0.72, 0.07), (0.95, 0.17), (1.0, 0.26), (0.82, 0.38), (0.45, 0.52), (0.2, 0.66), (0.1, 0.8))]
TIP = lambda z, h, r=0.35: [(0.12, z, GOLD), (r, z + r, GOLD), (0.12, z + 2 * r, GOLD), (0.1, z + h, GOLD)]
# landmark, x, y, sides, turn, rings
LATHES = [
    ("jesuitenkirche", -79.3, 100.3, 4, 18, [(1.0, 34.8, LIME), (1.0, 38.0, LIME), (1.3, 38.1, LIME), (1.3, 38.4, LIME), (0.6, 38.9, LIME)]),  # the Immaculata on her gable
    ("jesuitenkirche", -79.3, 100.3, 6, 18, [(0.35, 38.8, STONE), (0.55, 40.0, STONE), (0.3, 40.9, STONE), (0.25, 41.5, STONE), (0.0, 41.7, STONE)]),
    ("jesuitenkirche", -68.5, 66.5, 8, 18, [(1.55, 29.0, COPPER), (1.55, 35.0, TIMBER), (1.55, 39.2, TIMBER)] + ONION(1.9, 39.3, 5.0) + TIP(43.3, 2.6, 0.25)),
    ("st-peterskapelle", 81.4, 67.1, 6, 9, [(0.95, 20.0, TIMBER), (0.95, 23.2, TIMBER), (1.25, 23.3, COPPER), (0.7, 24.6, COPPER), (0.35, 27.0, COPPER)] + TIP(29.6, 1.8, 0.22)),
    ("franziskanerkirche", -76.4, 231.4, 6, 11.5, [(1.15, 39.5, TIMBER), (1.15, 44.0, TIMBER), (1.5, 44.2, SLATE), (1.2, 45.4, SLATE), (0.4, 46.4, SLATE), (0.12, 48.0, GOLD), (0.1, 50.8, GOLD)]),
    ("rathaus", -66.7, 181.0, 4, 4.5, [(3.45, 14.0, STONE), (3.45, 37.2, STONE), (3.8, 37.4, DARK), (3.8, 38.3, GREY), (0.0, 38.5, GREY)]),
    ("rathaus", -66.8, 181.0, 4, 4.5, [(0.1, 38.4, METAL), (0.08, 46.0, METAL)]),
    ("rathaus", -66.5, 187.4, 8, 4.5, [(2.5, 28.8, COPPER), (2.1, 29.9, COPPER)] + ONION(2.4, 30.0, 7.4) + TIP(35.9, 3.4, 0.4)),
    ("rathaus", -66.2, 175.1, 8, 4.5, [(2.5, 28.8, COPPER), (2.1, 29.9, COPPER)] + ONION(2.4, 30.0, 7.4) + TIP(35.9, 3.4, 0.4)),
    ("rathaus", -91.8, 190.5, 8, 17, [(3.2, 14.0, LIME), (3.2, 32.0, LIME), (3.6, 32.1, COPPER), (2.5, 33.6, COPPER), (1.8, 35.6, COPPER), (1.2, 38.6, COPPER), (0.7, 43.0, COPPER)] + TIP(49.0, 3.0, 0.35)),
    ("rathaus", -94.7, 156.2, 12, 0, [(1.9, 13.0, CREAM), (1.9, 25.4, CREAM), (2.1, 25.5, COPPER)] + ONION(1.9, 25.6, 4.2) + TIP(29.0, 1.6, 0.2)),
    ("zeitglockenturm", -152.4, 69.1, 4, 34.5, [(3.4, 6.5, STONE), (3.4, 31.6, STONE), (3.9, 31.8, STONE), (3.9, 32.1, COPPER), (3.0, 33.4, COPPER), (2.4, 36.0, COPPER)]),
    ("zeitglockenturm", -152.4, 69.1, 8, 34.5, [(2.75, 34.4, COPPER), (2.2, 37.4, COPPER), (1.75, 40.4, COPPER), (1.6, 42.6, COPPER), (1.95, 42.8, TIMBER), (1.5, 43.0, TIMBER), (1.5, 45.8, TIMBER), (1.95, 46.0, COPPER), (1.3, 47.0, COPPER), (0.7, 50.4, COPPER), (0.25, 56.6, COPPER)] + TIP(57.3, 2.6, 0.4)),
    ("bieltor", -322.3, 130.8, 4, -2.5, [(4.5, 11.0, SAND), (4.5, 35.2, SAND), (5.2, 35.5, BROWN), (3.6, 37.0, BROWN), (1.2, 39.6, BROWN)]),
    ("bieltor", -322.6, 130.9, 6, -2.5, [(0.95, 38.8, TIMBER), (0.95, 42.0, TIMBER), (1.35, 42.1, DARK), (0.8, 43.4, DARK), (0.2, 44.6, GOLD), (0.1, 47.0, GOLD)]),
    ("riedholzturm", -5.1, 323.4, 24, 0, [(10.6, 22.0, RUBBLE), (10.7, 32.0, RUBBLE), (10.5, 41.0, RUBBLE), (10.0, 46.6, RUBBLE), (10.35, 46.7, BROWN), (7.0, 49.8, BROWN), (0.3, 57.4, GOLD), (0.1, 60.0, GOLD)]),
    ("buristurm", -321.3, 183.5, 24, 0, [(10.6, 9.0, RUBBLE), (10.7, 18.0, RUBBLE), (10.4, 29.4, RUBBLE), (10.8, 29.6, BROWN), (6.6, 32.8, BROWN), (0.3, 40.4, GOLD), (0.1, 43.2, GOLD)]),
    ("baseltor", 55.6, 196.4, 4, 26, [(0.12, 36.4, METAL), (0.1, 40.4, METAL)]),
    ("baseltor", 57.0, 193.2, 4, 26, [(0.12, 36.4, METAL), (0.1, 40.4, METAL)]),
    ("reformierte-kirche", -292.0, 268.3, 4, 26, [(3.7, 13.0, SAND), (3.7, 53.0, SAND), (4.0, 53.2, SAND), (4.0, 54.0, SLAB), (2.0, 54.0, SLAB)]),
    ("reformierte-kirche", -292.0, 268.3, 12, 26, [(2.9, 53.6, SAND), (2.9, 60.8, SAND), (3.4, 61.0, SAND), (3.4, 61.8, COPPER), (2.9, 62.9, COPPER), (1.7, 63.9, COPPER), (0.3, 64.4, COPPER), (0.1, 66.2, GOLD)]),
    ("altes-spital", -229.4, -204.3, 6, 41, [(1.15, 19.0, TIMBER), (1.15, 24.4, TIMBER), (1.6, 24.5, SLATE), (1.45, 25.4, SLATE), (0.6, 26.4, SLATE)] + TIP(27.2, 2.4, 0.25)),
    ("krummturm", -327.0, -308.4, 6, 0, [(0.6, 40.4, COPPER), (0.35, 42.0, COPPER)] + TIP(43.2, 2.6, 0.35)),
    ("konzertsaal", -185.5, 306.0, 8, 30, [(1.7, 41.0, OCHRE), (1.7, 43.6, OCHRE), (2.0, 43.8, SLATE), (1.1, 46.2, SLATE), (0.3, 50.6, SLATE)] + TIP(50.9, 2.0, 0.25)),
    ("kapuzinerkloster", -457.0, 491.5, 6, 30, [(0.95, 32.0, TIMBER), (0.95, 36.2, TIMBER), (1.3, 36.3, SLATE), (0.6, 39.0, SLATE)] + TIP(41.8, 2.0, 0.2)),
]
# Bodies of the source that a lathe above replaces: x, y, radius; everything of a house higher than z inside it goes.
CLEAR = [
    (-68.5, 66.5, 2.6, 34), (81.4, 67.1, 2.0, 21.5), (-76.4, 231.2, 2.6, 42), (-66.6, 187.1, 3.2, 30), (-66.5, 175.1, 3.2, 30), (-66.8, 181.1, 4.6, 37),
    (-91.6, 190.5, 5.2, 31), (-94.7, 156.1, 2.6, 25), (-152.6, 69.1, 7.2, 31), (-322.4, 130.7, 7.2, 33), (-5.1, 323.4, 12.2, 44), (-321.2, 183.5, 12.2, 28),
    (-292.2, 268.3, 6.4, 45), (-229.4, -204.3, 2.2, 24), (-185.5, 306, 2.4, 43), (-457, 491.4, 2.6, 35),
]
# name, points inside the houses that belong to it, height of the foot, its own look: kind, facade, roof
CHURCH, TOWER, PUBLIC = 1, 2, 8
MARKS = [
    ("st-ursen", "St.-Ursen-Kathedrale", [], 15.2, None, None, None),
    ("jesuitenkirche", "Jesuitenkirche", [(-74.3, 83.5), (-68.6, 68)], 7.5, CHURCH, LIME, BROWN),
    ("st-peterskapelle", "St.-Peters-Kapelle", [(76.8, 65.8)], 4.5, CHURCH, CREAM, CLAY),
    ("franziskanerkirche", "Franziskanerkirche", [(-81.9, 235.8), (-95, 230)], 19.8, CHURCH, LIME, BROWN),
    ("zeitglockenturm", "Zeitglockenturm", [(-152.6, 69.1)], 8.1, TOWER, STONE, COPPER),
    ("krummturm", "Krummturm", [(-325.4, -307.5)], 4.4, TOWER, RUBBLE, BROWN),
    ("riedholzturm", "Riedholzturm", [(-5, 323.6)], 26.3, TOWER, RUBBLE, BROWN),
    ("buristurm", "Buristurm", [(-321.2, 183.5)], 13.5, TOWER, RUBBLE, BROWN),
    ("baseltor", "Baseltor", [(57, 194.6), (61.2, 188.2), (55.4, 202.3)], 16.3, TOWER, STONE, BROWN),
    ("bieltor", "Bieltor", [(-322.4, 130.7)], 13.3, TOWER, SAND, BROWN),
    ("rathaus", "Rathaus", [(-66.8, 181.1), (-66.5, 187), (-66.5, 175), (-91.5, 190.5), (-94.7, 156), (-100, 171), (-82, 183), (-120, 166)], 14.3, PUBLIC, STONE, BROWN),
    ("landhaus", "Landhaus", [(-99, -50), (-115, -58), (-84, -43)], 1.2, PUBLIC, CREAM, BROWN),
    ("palais-besenval", "Palais Besenval", [(-14.1, -7.3), (-18, -9.4)], 4.0, PUBLIC, LIME, SLATE),
    ("stadttheater", "Stadttheater", [(-47, 7)], 2.4, PUBLIC, CREAM, BROWN),
    ("altes-spital", "Altes Spital", [(-269.7, -237.3), (-242.5, -198.2)], 3.4, PUBLIC, LIME, BROWN),
    ("spitalkirche", "Spitalkirche zum Heiligen Geist", [(-235.6, -208.4)], 3.4, CHURCH, LIME, BROWN),
    ("reformierte-kirche", "Reformierte Stadtkirche", [(-304.5, 262.6), (-292.3, 268.3)], 15.9, CHURCH, SAND, BROWN),
    ("altes-zeughaus", "Altes Zeughaus", [(-18, 225)], 18.5, PUBLIC, ROSE, BROWN),
    ("ambassadorenhof", "Ambassadorenhof", [(-71, 290), (-40, 285), (-95, 275)], 21.0, PUBLIC, CREAM, BROWN),
    ("kunstmuseum", "Kunstmuseum", [(-109, 377), (-101, 385)], 21.0, PUBLIC, SAND, None),
    ("konzertsaal", "Konzertsaal", [(-200.2, 313.7)], 20.5, PUBLIC, OCHRE, None),
    ("kapuzinerkloster", "Kapuzinerkloster", [(-472, 477), (-457, 491)], 20.0, CHURCH, LIME, BROWN),
    ("hauptbahnhof", "Hauptbahnhof", [(284, -301)], 6.0, PUBLIC, None, None),
]
# The eleven historic fountains of the town's own list: x, y, basin (half length, half width), turn, sides, height of the
# figure's foot and head over the ground, kind (0 painted figure, 1 bronze, 2 stone vase or capital, 3 white figure on shells)
FOUNTAINS = [
    ("fischbrunnen", "Fischbrunnen", -142.3, 90.8, 3.5, 2.0, 18, 3.6, 5.2, 0), ("gerechtigkeitsbrunnen", "Gerechtigkeitsbrunnen", -214.3, 18.9, 2.7, 2.0, 60, 3.6, 5.2, 0),
    ("simsonbrunnen", "Simsonbrunnen", -285.9, 13.5, 2.6, 2.6, 0, 3.6, 5.0, 0), ("mauritiusbrunnen", "St.-Mauritius-Brunnen", 1.3, 180.4, 1.9, 1.7, 0, 3.6, 5.3, 0),
    ("georgsbrunnen", "St.-Georgs-Brunnen", -265.7, -51.2, 2.0, 2.0, 0, 3.4, 5.2, 0), ("dornacherbrunnen", "Dornacherbrunnen", -149.2, -255.8, 2.05, 2.05, 0, 2.6, 5.0, 1),
    ("klosterplatzbrunnen", "Klosterplatzbrunnen", 8.2, 35.4, 3.1, 3.1, 0, 2.4, 3.6, 2), ("gedeonbrunnen", "Gedeonbrunnen", -14.3, 121.0, 1.7, 2.4, 17, 2.6, 4.6, 3),
    ("mosesbrunnen", "Mosesbrunnen", -19.7, 136.1, 1.7, 2.4, 17, 2.6, 4.6, 3), ("st-urbangass-brunnen", "St.-Urbangass-Brunnen", -205.9, 191.9, 2.1, 2.1, 0, 2.6, 3.8, 2),
    ("franziskanertorbrunnen", "Franziskanertor-Brunnen", -128.7, 227.6, 1.5, 1.5, 0, 2.8, 3.8, 2),
]
# Clock faces: landmark, centre x, y, turn of the first face, half width of the shaft, height, radius, which sides, kind
# (0 ordinary dark dial, 1 the astronomical dial, 2 the red dial of the Bieltor)
DIALS = [("zeitglockenturm", -152.4, 69.1, 34.5, 3.4, 29.6, 1.75, (0, 1, 2, 3), 0), ("zeitglockenturm", -152.4, 69.1, 34.5, 3.4, 19.4, 2.8, (0,), 1), ("bieltor", -322.3, 130.8, -2.5, 4.5, 30.6, 1.9, (0, 2), 2)]


def main():
    H = pickle.load(open("dressed.pkl", "rb"))
    dtm = Raster.load("dtm05")
    ground = lambda x, y: float(dtm.at(x, y)) - Z0
    church = shapely.Polygon([Frame(39.4, 147.1, 17.35)(u, v) for u, v in ((-42, -18.5), (25, -18.5), (25, 24), (-42, 24))])
    houses = []
    for h in H:
        if h["level"] == 0:
            c = [shapely.Point(f[:, :2].mean(0)) for f in h["facets"]]
            keep = [not (church.contains(p) and f[:, 2].max() > 28) for p, f in zip(c, h["facets"])]
            for x, y, r, z in CLEAR:
                keep = [k and not (f[:, 2].max() > z and np.hypot(f[:, 0] - x, f[:, 1] - y).max() < r) for k, f in zip(keep, h["facets"])]
            if not all(keep):
                print("cleared", len(keep) - sum(keep), "of", len(keep), "facets of", h["egid"], h["c"].round(1))
            if h["egid"] != 191911526 and all(not k for k in keep):
                h["facets"], h["fr"] = [], []  # the lathes are the whole body
            else:
                h["facets"], h["fr"] = [f for f, k in zip(h["facets"], keep) if k], [m for m, k in zip(h["fr"], keep) if k]
                if not h["facets"]:
                    continue
        houses.append(h)
    ursus, stairs, L, flights, rails, sink = ursen()
    houses = [ursus, stairs] + houses
    near = [(i, h) for i, h in enumerate(houses) if h["level"] == 0]
    foot = {i: shapely.union_all([shapely.Polygon(f[:, :2]).buffer(0.2) for f in h["facets"]]) for i, h in near if h["facets"]}
    marks, of = [], {}
    for key, name, pts, foot_z, kind, facade, roof in MARKS:
        ids = [0] if key == "st-ursen" else []
        for p in pts:
            q = [i for i in foot if foot[i].contains(shapely.Point(p)) and i > 1] or [i for i, h in near if not h["facets"] and np.hypot(*(h["c"] - p)) < 5]
            q = q or [min((i for i in foot if i > 1), key=lambda i: foot[i].distance(shapely.Point(p)))]
            big = max(q, key=lambda i: houses[i]["area"])
            if big not in ids:
                ids.append(big)
        for i in ids:
            h = houses[i]
            if key == "st-ursen":
                break
            if kind is not None:
                h["kind"] = kind
            if facade is not None:
                h["facade"] = facade - 32
            if roof is not None:
                h["roof"] = roof
                h["fr"] = [m if m in (COPPER,) else -1 for m in h["fr"]]
        of[key] = ids[0]
        c = np.array([39.4, 147.1]) if key == "st-ursen" else np.average([houses[i]["c"] for i in ids], 0, [houses[i]["area"] + 1 for i in ids])
        marks.append(dict(id=key, name=name, x=float(c[0]), y=float(c[1]), z=foot_z, ids=ids))
        print(key, "ids", ids, "egid", [houses[i]["egid"] for i in ids], "area", [round(houses[i]["area"]) for i in ids], "kinds", [houses[i]["kind"] for i in ids], "ground", round(ground(*c), 1), foot_z)
    lathes = [dict(house=0, x=x, y=y, n=n, rot=r, rings=q) for x, y, n, r, q in L] + [dict(house=of[k], x=x, y=y, n=n, rot=r, rings=q) for k, x, y, n, r, q in LATHES]
    for m in marks:
        top = [f[:, 2].max() for i in m["ids"] for f in houses[i]["facets"]] + [max(q[1] for q in l["rings"]) for l in lathes if l["house"] in m["ids"]]
        m["h"] = float(max(top) - m["z"])
    fountains = [dict(id=k, name=n, x=x, y=y, z=round(ground(x, y), 1), a=a, b=b, rot=r, foot=f, head=t, kind=q) for k, n, x, y, a, b, r, f, t, q in FOUNTAINS]
    for f in fountains[7:9]:
        f["z"] = 10.2
    dials = []
    for k, x, y, r, w, z, rad, sides, q in DIALS:
        for s in sides:
            a = np.radians(r + 90 * s)
            dials.append(dict(house=of[k], x=x + np.cos(a) * w, y=y + np.sin(a) * w, z=z, dir=(r + 90 * s) % 360, r=rad, kind=q))
    pickle.dump(dict(houses=houses, lathes=lathes, flights=flights, rails=rails, dials=dials, sinks=[sink], landmarks=marks, fountains=fountains), open("town.pkl", "wb"))
    print(len(houses), "houses", len(lathes), "lathes", sum(len(l["rings"]) * l["n"] for l in lathes) * 2, "triangles in lathes")


if __name__ == "__main__":
    main()
