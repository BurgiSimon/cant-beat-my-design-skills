"""Rome's ink map from its line map: python3 -I -B wend/tools/ink.py wend/assets/lines/rome-lines.webp wend/assets/stills/rome-ink.webp

Per plane (channel) of the line map (960 x 540 RGBA, R z1, G z2, B z3, A z4, straight alpha): the strokes (> 96)
thinned to one pixel (Zhang-Suen), a stroke's end (its direction taken over its last 4 px) bridged to another stroke it
points at (up to 3 px roughly ahead, 7 px straight ahead), fragments still under 8 px dropped; stored as nearness to
the segments joining the strokes' pixels (255 on a stroke, 0 three texels away). Saved lossless, RGB kept under zero
alpha (exact). The obscura seam (js/seams/obscura.js) loads it as data. This is the same procedure the seam ran in the
browser before it was baked, step for step and in the same order (rows bottom-first, as GL reads a flipped bitmap), so
the result is byte-identical to what it made."""
import math
import sys

import numpy as np
from PIL import Image


def js_round(v):
    return math.floor(v + 0.5)


def js_hypot(a, b):
    # V8's Math.hypot (Kahan-summed squares of the values over their largest)
    a, b = abs(a), abs(b)
    m = max(a, b)
    if m == 0:
        return 0.0
    s = c = 0.0
    for v in (a, b):
        n = v / m
        summand = n * n - c
        pre = s + summand
        c = (pre - s) - summand
        s = pre
    return math.sqrt(s) * m


def ink_map(src):
    """src: H x W x 4 uint8, rows bottom-first. Returns the ink map in the same layout."""
    H, W = src.shape[:2]
    N = W * H
    flat = src.reshape(-1, 4)
    out = np.zeros((N, 4), np.uint8)
    NX = [0, 1, 1, 1, 0, -1, -1, -1]
    NY = [-1, -1, 0, 1, 1, 1, 0, -1]
    NB = [NY[k] * W + NX[k] for k in range(8)]
    b = bytearray(N)
    lab = [0] * N

    def label(ink):
        for i in range(N):
            lab[i] = 0
        size = [0]
        for i in ink:
            if not b[i] or lab[i]:
                continue
            ident = len(size)
            st = [i]
            lab[i] = ident
            n = 0
            while st:
                j = st.pop()
                n += 1
                for k in range(8):
                    q = j + NB[k]
                    if b[q] and not lab[q]:
                        lab[q] = ident
                        st.append(q)
            size.append(n)
        return size

    for c in range(4):
        ch = flat[:, c].tolist()
        ink = []
        for y in range(1, H - 1):
            i = y * W + 1
            for x in range(1, W - 1):
                v = 1 if ch[i] > 96 else 0
                b[i] = v
                if v:
                    ink.append(i)
                i += 1
        # thinned (Zhang-Suen)
        gone = 1
        while gone:
            gone = 0
            for s in range(2):
                dele = []
                for i in ink:
                    p = [b[i + NB[k]] for k in range(8)]
                    n = sum(p)
                    if n < 2 or n > 6:
                        continue
                    t = 0
                    for k in range(8):
                        if not p[k] and p[(k + 1) & 7]:
                            t += 1
                    if t != 1 or ((p[0] & p[2] & p[6]) | (p[0] & p[4] & p[6]) if s else (p[0] & p[2] & p[4]) | (p[2] & p[4] & p[6])):
                        continue
                    dele.append(i)
                for i in dele:
                    b[i] = 0
                gone += len(dele)
            ink = [i for i in ink if b[i]]
        # bridged (the list grows as it is walked: a new pixel is visited too)
        label(ink)
        for i in ink:
            n = kb = 0
            for k in range(8):
                if b[i + NB[k]]:
                    n += 1
                    kb = k
            if n != 1:
                continue
            j, prev = i + NB[kb], i
            for _ in range(3):
                nx = -1
                for k in range(8):
                    q = j + NB[k]
                    if b[q] and q != prev and q != i:
                        nx = q
                        break
                if nx < 0:
                    break
                prev, j = j, nx
            x0 = i % W
            y0 = (i - x0) // W
            jx = j % W
            dx = float(x0 - jx)
            dy = float(y0 - (j - jx) // W)
            best, bd = -1, 50
            dl = js_hypot(dx, dy) or 1.0
            dx /= dl
            dy /= dl
            for oy in range(-7, 8):
                for ox in range(-7, 8):
                    d = ox * ox + oy * oy
                    x, y = x0 + ox, y0 + oy
                    if d >= bd or x < 1 or y < 1 or x >= W - 1 or y >= H - 1:
                        continue
                    q = y * W + x
                    if not b[q] or lab[q] == lab[i] or (ox * dx + oy * dy) / math.sqrt(d) < (0.3 if d <= 9 else 0.9):
                        continue
                    best, bd = q, d
            if best < 0:
                continue
            x1 = best % W
            y1 = (best - x1) // W
            m = max(abs(x1 - x0), abs(y1 - y0))
            for k in range(1, m):
                q = js_round(y0 + ((y1 - y0) * k) / m) * W + js_round(x0 + ((x1 - x0) * k) / m)
                if not b[q]:
                    b[q] = 1
                    ink.append(q)
        # the nearness field of what is 8 px or longer
        size = label(ink)
        o = out[:, c]
        for i in ink:
            if size[lab[i]] < 8:
                continue
            x0 = i % W
            y0 = (i - x0) // W
            for k in range(2, 6):
                ex, ey = NX[k], NY[k]
                L = ex * ex + ey * ey
                if not b[i + NB[k]]:
                    continue
                for y in range(max(0, y0 - 3), min(H - 1, y0 + ey + 3) + 1):
                    for x in range(max(0, x0 + min(0, ex) - 3), min(W - 1, x0 + max(0, ex) + 3) + 1):
                        px, py = x - x0, y - y0
                        t = min(1.0, max(0.0, (px * ex + py * ey) / L))
                        qx, qy = px - t * ex, py - t * ey
                        d2 = qx * qx + qy * qy
                        if d2 < 9:
                            v = 255 - js_round(85 * math.sqrt(d2))
                            q = y * W + x
                            if v > o[q]:
                                o[q] = v
        for i in ink:
            b[i] = 0
    return out.reshape(H, W, 4)


if __name__ == "__main__":
    im = Image.open(sys.argv[1])
    im.load()
    a = np.asarray(im.convert("RGBA"), dtype=np.uint8)
    ink = ink_map(np.ascontiguousarray(a[::-1]))[::-1]
    Image.fromarray(np.ascontiguousarray(ink), "RGBA").save(sys.argv[2], "WEBP", lossless=True, quality=100, method=6, exact=True)
