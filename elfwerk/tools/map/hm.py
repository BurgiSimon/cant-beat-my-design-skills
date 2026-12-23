"""Shared by houses.py and walls.py: triangles into a height raster seen from above (a z-buffer)."""
import numba as nb


@nb.njit(cache=True)
def heightmap(T, x0, y1, st, H, ids, tid):
    h, w = H.shape
    for k in range(T.shape[0]):
        ax, ay, az = T[k, 0]
        bx, by, bz = T[k, 1]
        cx, cy, cz = T[k, 2]
        d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(d) < 1e-6:
            continue
        i0, i1 = max(0, int((y1 - max(ay, by, cy)) / st)), min(h - 1, int((y1 - min(ay, by, cy)) / st) + 1)
        j0, j1 = max(0, int((min(ax, bx, cx) - x0) / st)), min(w - 1, int((max(ax, bx, cx) - x0) / st) + 1)
        for i in range(i0, i1 + 1):
            y = y1 - (i + 0.5) * st
            for j in range(j0, j1 + 1):
                x = x0 + (j + 0.5) * st
                u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d
                v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d
                if u < -1e-9 or v < -1e-9 or u + v > 1 + 1e-9:
                    continue
                z = az + u * (bz - az) + v * (cz - az)
                if z > H[i, j]:
                    H[i, j] = z
                    ids[i, j] = tid[k]
