"""Step 11: the relief: three nested node grids (2, 8 and 32 m) and, beyond them, a rim of ridges out to 130 km.

Writes relief.pkl: near, mid, far (heights above the Aare, row 0 in the north), vis (what of the far grid can be seen from over
the town), rim (bands x azimuths: elevation angle in degrees of the highest land in each band of distance, seen from RIM_EYE,
with the earth's curve taken off) and dist (one distance per band).
"""
import pickle
import numba as nb, numpy as np, shapely
from scipy.ndimage import binary_dilation, gaussian_filter
from geo import E0, FAR, MID, N0, NEAR, R_EARTH, RAW, Raster, Z0, burn, nodes

RIM_EYE = (-60.0, 60.0, 60.0)
AZIMUTHS = 1440
EDGES = [8200, 10500, 13500, 17500, 23000, 31000, 43000, 60000, 85000, 130000]


def coarse(name, st):
    d = np.load(f"{RAW}/{name}.npz")
    return Raster(d["a"], float(d["e0"]) - E0, float(d["n1"]) - N0, float(st))


def wet(g, shapes):
    x, y = nodes(g)
    return burn([(s, 1) for s in shapes], x[0] - g[2] / 2, y[0] + g[2] / 2, g[2], g[3], g[3]) > 0


@nb.njit(parallel=True, cache=True)
def seen(H, cx, cy, cz, vis):
    """Marks the nodes of H (steps of 32 m) that an eye at column cx, row cy, height cz can see."""
    h, w = H.shape
    for i in nb.prange(h):
        for j in range(w):
            if vis[i, j]:
                continue
            n = int(max(abs(i - cy), abs(j - cx)))
            ok = True
            for k in range(2, n - 1):
                f = k / n
                a, b = cy + (i - cy) * f, cx + (j - cx) * f
                ii, jj = int(a), int(b)
                u, v = a - ii, b - jj
                z = (H[ii, jj] * (1 - v) + H[ii, jj + 1] * v) * (1 - u) + (H[ii + 1, jj] * (1 - v) + H[ii + 1, jj + 1] * v) * u
                if z - cz > (H[i, j] + 6 - cz) * f:
                    ok = False
                    break
            if ok:
                vis[i, j] = 1


def rim(r20, r100, far, x, y):
    ex, ey, ez = RIM_EYE
    a = np.radians(np.arange(AZIMUTHS) * 360 / AZIMUTHS)
    out, dist, top = [], [], None
    for lo, hi in zip(EDGES[:-1], EDGES[1:]):
        d = np.linspace(lo, hi, 140)
        if not out:  # the first band begins at the square edge of the far grid
            m = np.maximum(abs(np.sin(a)), abs(np.cos(a)))
            D = np.maximum(d[None], (8000 / m)[:, None])
        else:
            D = np.repeat(d[None], AZIMUTHS, 0)
        z = r100.at(ex + D * np.sin(a)[:, None], ey + D * np.cos(a)[:, None])
        z = np.where(z < -500, 0, z) - D * D / (2 * R_EARTH) - Z0
        ang = np.degrees(np.arctan2(z - ez, D)).max(1)
        if top is not None:  # what nearer land hides, even for a camera 200 m up, needs no detail
            hidden = ang < top - 0.9
            ang = np.where(hidden, top - 0.9, ang)
        top = ang if top is None else np.maximum(top, ang)
        out.append(ang)
        dist.append(float(np.sqrt(lo * hi)))
    dist[0] = 11900.0  # beyond the corners of the far grid
    dist[1] = 13400.0
    dist[2] = 15800.0
    return np.array(out), np.array(dist)


def main():
    river = pickle.load(open("river.pkl", "rb"))
    town = pickle.load(open("town.pkl", "rb"))
    sinks = town["sinks"]
    dtm05, dtm1 = Raster.load("dtm05"), Raster.load("dtm1")
    r20, r100 = coarse("regio20", 20), coarse("regio100", 100)

    # near: behind a quay wall the last 3 m are let down below the water; the quay strip of the file lies on top of the gap
    X, Y = np.meshgrid(*nodes(NEAR))
    near = Raster(gaussian_filter(dtm05.a, 1.0), dtm05.x0, dtm05.y1, 0.5).at(X, Y) - Z0
    strips = []
    for s in river["shores"]:
        p, n = s["p"], s["n"]
        strips += [shapely.Polygon([p[k], p[k + 1], p[k + 1] + n[k + 1] * 2.9, p[k] + n[k] * 2.9]).buffer(0) for k in range(len(p) - 1) if s["wall"][k]]
    near[wet(NEAR, [shapely.union_all([river["area"], *strips]).buffer(0.7).buffer(-0.4)])] = -1.6
    near[wet(NEAR, [g.buffer(-1.4) for g in sinks])] -= 2.0
    for q in town["fountains"]:
        m = np.hypot(X - q["x"], Y - q["y"]) < max(q["a"], q["b"]) + 1
        near[m] = np.minimum(near[m], q["z"])

    X, Y = np.meshgrid(*nodes(MID))
    mid = Raster(gaussian_filter(dtm1.a, 2.5), dtm1.x0, dtm1.y1, 1.0).at(X, Y) - Z0
    mid[wet(MID, [river["area"]])] = -2.5

    x, y = nodes(FAR)
    X, Y = np.meshgrid(x, y)
    far = Raster(gaussian_filter(r20.a, 0.6), r20.x0, r20.y1, 20.0).at(X, Y) - Z0
    q = wet(FAR, [river["area"]])
    far[q] = np.where(X[q] > 4870, 417.3 - Z0, 0) - 4

    vis = np.zeros(far.shape, np.uint8)
    for px, py in ((0, -400), (-500, -500), (500, 0), (-60, 60), (-300, 300), (400, 300), (-900, -900), (900, 500), (-100, 900)):
        for pz in (60, 190):
            seen(far, (px - x[0]) / 32, (y[0] - py) / 32, float(pz), vis)
    vis = binary_dilation(vis > 0, iterations=3)
    angle, dist = rim(r20, r100, far, x, y)
    pickle.dump(dict(near=near, mid=mid, far=far, vis=vis, rim=angle, dist=dist), open("relief.pkl", "wb"))
    print("far grid visible", vis.mean().round(3), "rim", angle.shape, "highest", angle.max(1).round(2))


if __name__ == "__main__":
    main()
