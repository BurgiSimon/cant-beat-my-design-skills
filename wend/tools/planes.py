#!/usr/bin/env python3
"""Wend's plane pipeline: everything the Sky draws, cut, cleaned, measured and written into wend/assets/.

    python3 -I wend/tools/planes.py --raw rome=<folder> --raw verdigris=<folder>         every leg
    python3 -I wend/tools/planes.py --raw rome=<folder> --raw verdigris=<folder> --leg rome --check <scratch dir>

Inputs
  - the raw layered paintings for rome and verdigris, each given as --raw <leg>=<folder> (the folders live outside the
    repo; their names are never written here). Layers inside a folder are found by their NN_zK_ prefix, the flat
    picture by the one file that has no such prefix. Only rome and verdigris are cut from the raw files.
  - Loggia's processed planes (loggia/assets/scenes/ and its manifest.json) for valley, astronaut, arch, fuji, figure.

Outputs (paths relative to wend/assets/; every name is a leg id, never a raw name)
  planes/<leg>-z<k>-<l|s>.webp   each cropped to its alpha box + 8 px (Rome + 40 px, so the soft copies' halos fit),
                                 colour bled 16 px into transparency, WebP q82 (z0 q80), lossless alpha, exact RGB.
                                 The l and s files cover the same frame-uv box. Pinholes (PINHOLES: specks a front
                                 plane hides at rest but its parallax uncovers) are filled first.
  planes/rome-z<k>-soft.webp     k 0-4: the 960-wide frame, premultiplied Gaussian sigma 6 px, cropped like the plane
  lines/rome-lines.webp          960 x 540 RGBA line maps (R z1, G z2, B z3, A z4), lossless; load as data. After a
                                 change, re-bake stills/rome-ink.webp (the obscura seam's ink map) with tools/ink.py
  sprites/cranes-<l|s>.webp      atlas of fuji z2's crane blobs (fuji.atlas; rects, painted boxes and poses in
                                 fuji.sprites)
  holes/<leg>-z<k>.png           512 wide, frame-aligned: 255 = a hole (inside the plane's row-wise silhouette,
                                 transparent, hidden at rest by the planes in front), 160 = the 2 px band at a frame
                                 edge the plane is cut by. Only planes that have either (never z0).
  legs.json                      the single source for the stage and the tools (schema in the README)

Rome:      raw 1344 x 756 upscaled to the 1920 x 1080 frame (Lanczos + unsharp 0.6 px 60%); each plane's visible region
           re-cut from the flat picture when its mean abs difference after a +-8 px offset search is < 8/255; z1's duplicate
           aqueduct erased; z1's amphitheatre made continuous behind the piers; z3's road filled under the travellers
           (push-pull + noise) and extended 60 px upward inside the central opening.
Verdigris: raw upscaled to the 2048 x 1152 frame; z2-z4 re-cut by the same rule; z0, z1 colour-matched to the source by
           a per-channel linear fit over their uncovered pixels; z3's left 9% of the frame feathered to 0; the sun
           (disc, not glow) and the peaks measured.

Needs Python 3 with numpy and Pillow (no scipy).
"""
import argparse
import glob
import json
import math
import os
import re
import sys
import time

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
WEND = os.path.dirname(HERE)
REPO = os.path.dirname(WEND)
ASSETS = os.path.join(WEND, "assets")
LOGGIA = os.path.join(REPO, "loggia", "assets", "scenes")

# Our own names for the planes (never the raw files' names).
NAMES = {
    "valley": ["sky and mountains", "valley floor and river", "pines", "front-left foliage"],
    "astronaut": ["teal sky", "ringed planet", "cloud sea", "the Lookout on his island"],
    "rome": ["sky and open country", "amphitheatre and ruins", "the arch", "road, low walls and greenery", "travellers"],
    "fuji": ["seigaiha sky", "Fuji and the low hills", "cranes", "snowy pines and forest"],
    "verdigris": ["sky, sun and peaks", "the distant flight by the sun", "craft, centre right", "craft, upper left",
                  "craft, lower left (the largest)"],
    "arch": ["deep-blue sky and moon", "the arch and cypress", None, "wildflower hillside and its stair"],
    "figure": ["dark ground and the painted shaft", "the draped figure"],
}

LEGS = {
    "valley":    dict(src="loggia", l=(2048, 1143), s=(1280, 714), z=[0, 1, 2, 3]),
    "astronaut": dict(src="loggia", l=(2048, 1143), s=(1280, 714), z=[0, 1, 2, 3]),
    "rome":      dict(src="raw", l=(1920, 1080), s=(1280, 720), z=[0, 1, 2, 3, 4], pad=40),
    "fuji":      dict(src="loggia", l=(2048, 1143), s=(1280, 714), z=[0, 1, 2, 3]),
    "verdigris": dict(src="raw", l=(2048, 1152), s=(1280, 720), z=[0, 1, 2, 3, 4]),
    "arch":      dict(src="loggia", l=(2048, 1143), s=(1280, 714), z=[0, 1, 3]),   # z2 (the stair plane) unused
    "figure":    dict(src="loggia", l=(1344, 756), s=(1280, 720), z=[0, 1]),
}
ORDER = ["valley", "astronaut", "rome", "fuji", "verdigris", "arch", "figure"]

PAD = 8           # px at L around each alpha box
BLEED = 16        # px of colour dilation into transparency
STEP = 0.0025     # budget step (frame units)
UNLIMITED = 1.0   # a budget direction nothing constrains

LOG = []


def log(*a):
    s = " ".join(str(x) for x in a)
    LOG.append(s)
    print(s, flush=True)


# ----------------------------------------------------------------------------------------------------------- basics
def gauss_kernel(sigma):
    r = max(1, int(math.ceil(3.0 * sigma)))
    x = np.arange(-r, r + 1, dtype=np.float32)
    k = np.exp(-0.5 * (x / sigma) ** 2)
    return (k / k.sum()).astype(np.float32), r


def blur(img, sigma):
    """Separable Gaussian, reflect-padded, on a 2D or 3D float array."""
    if sigma <= 0:
        return img.astype(np.float32)
    k, r = gauss_kernel(sigma)
    out = img.astype(np.float32)
    for axis in (0, 1):
        n = out.shape[axis]
        rr = min(r, n - 1)
        pad = [(0, 0)] * out.ndim
        pad[axis] = (rr, rr)
        p = np.pad(out, pad, mode="reflect")
        if rr < r:  # tiny arrays: trim the kernel
            kk = k[r - rr:r + rr + 1]
            kk = kk / kk.sum()
        else:
            kk = k
        acc = np.zeros_like(out)
        for i, w in enumerate(kk):
            sl = [slice(None)] * out.ndim
            sl[axis] = slice(i, i + n)
            acc += w * p[tuple(sl)]
        out = acc
    return out


def resize(arr, size, resample=Image.LANCZOS):
    """Resize a float HxW or HxWxC array to size=(w, h), channel by channel in float."""
    w, h = size
    if arr.ndim == 2:
        return np.asarray(Image.fromarray(arr.astype(np.float32), "F").resize((w, h), resample), dtype=np.float32)
    return np.dstack([resize(arr[:, :, c], size, resample) for c in range(arr.shape[2])])


def shift_max(m, r):
    """Binary dilation by a (2r+1) square."""
    out = m.copy()
    H, W = m.shape
    P = np.pad(m, r)
    for dy in range(2 * r + 1):
        for dx in range(2 * r + 1):
            out |= P[dy:dy + H, dx:dx + W]
    return out


def erode(m, r):
    return ~shift_max(~m, r)


def lum(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def hexc(rgb):
    r, g, b = [int(round(max(0, min(1, float(c))) * 255)) for c in rgb]
    return "#%02X%02X%02X" % (r, g, b)


def bleed(rgb, a, px=BLEED):
    """Dilate colour px pixels into the transparent pixels (mean of filled 8-neighbours), then fill the rest flat
    with the plane's mean colour. Seeds are pixels with alpha >= 0.02."""
    H, W = a.shape
    filled = a >= 0.02
    out = rgb.copy()
    if not filled.any():
        return out
    mean = (rgb[filled]).mean(axis=0)
    for _ in range(px):
        if filled.all():
            break
        col = out * filled[..., None]
        cnt = filled.astype(np.float32)
        P = np.pad(col, ((1, 1), (1, 1), (0, 0)))
        Q = np.pad(cnt, 1)
        s = np.zeros_like(col)
        c = np.zeros_like(cnt)
        for dy in range(3):
            for dx in range(3):
                s += P[dy:dy + H, dx:dx + W]
                c += Q[dy:dy + H, dx:dx + W]
        new = (~filled) & (c > 0)
        out[new] = s[new] / c[new][:, None]
        filled = filled | new
    out[~filled] = mean
    return out


def alpha_box(a, thr=0.5 / 255):
    ys, xs = np.nonzero(a > thr)
    if not len(xs):
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def save_webp(path, rgb, a, q, lossless=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    c = np.clip(np.round(rgb * 255), 0, 255).astype(np.uint8)
    if a is None:
        im = Image.fromarray(c, "RGB")
    else:
        al = np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
        im = Image.fromarray(np.dstack([c, al]), "RGBA")
    if lossless:
        im.save(path, "WEBP", lossless=True, quality=100, method=6, exact=True)
    else:
        im.save(path, "WEBP", quality=q, method=6, exact=True, alpha_quality=100)
    return os.path.getsize(path)


def load_rgba(path):
    im = Image.open(path)
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    arr = np.asarray(im, dtype=np.float32) / 255.0
    return arr[:, :, :3].copy(), arr[:, :, 3].copy()


def front_cov(planes, zs, k):
    """Coverage (0..1) of the planes in front of z=k, at rest."""
    cov = None
    for z in zs:
        if z <= k:
            continue
        a = planes[z][1]
        cov = a.copy() if cov is None else 1 - (1 - cov) * (1 - a)
    if cov is None:
        cov = np.zeros_like(planes[k][1])
    return cov


def composite(planes, zs, bg=None):
    H, W = planes[zs[0]][1].shape
    out = np.zeros((H, W, 3), np.float32) if bg is None else bg.copy()
    for z in zs:
        rgb, a = planes[z]
        out = rgb * a[..., None] + out * (1 - a[..., None])
    return out


# --------------------------------------------------------------------------------------------------------- loading
def raw_folder(raw, leg):
    folder = (raw or {}).get(leg)
    if not folder or not os.path.isdir(folder):
        sys.exit(f"planes.py: give the raw folder for {leg} as --raw {leg}=<folder>")
    return folder


def raw_source(folder):
    """The flat picture: the one image in the folder without an NN_zK_ layer prefix."""
    hits = [f for f in sorted(glob.glob(os.path.join(folder, "*.png")))
            if not re.match(r"\d\d_z\d+_", os.path.basename(f))]
    if len(hits) != 1:
        sys.exit(f"planes.py: expected one flat picture in {folder}, found {len(hits)}")
    return hits[0]


def raw_layer(folder, k):
    hits = sorted(glob.glob(os.path.join(folder, f"[0-9][0-9]_z{k}_*")))
    if len(hits) != 1:
        sys.exit(f"planes.py: expected one z{k} layer, found {len(hits)}")
    return hits[0]


def load_loggia(leg, cfg):
    man = json.load(open(os.path.join(LOGGIA, "manifest.json")))[leg]
    W, H = cfg["l"]
    assert tuple(man["frame"]) == (W, H), (leg, man["frame"])
    planes = {}
    for layer in man["layers"]:
        z = layer["z"]
        if z not in cfg["z"]:
            continue
        rgb, a = load_rgba(os.path.join(LOGGIA, layer["files"]["l"]["src"]))
        x0, y0 = int(round(layer["x"] * W)), int(round(layer["y"] * H))
        h, w = a.shape
        frgb = np.zeros((H, W, 3), np.float32)
        fa = np.zeros((H, W), np.float32)
        frgb[y0:y0 + h, x0:x0 + w] = rgb
        fa[y0:y0 + h, x0:x0 + w] = a
        if z == 0:
            fa[:] = 1.0
        planes[z] = [frgb, fa]
    return planes


def upscale_raw(path, size, sharpen=True):
    rgb, a = load_rgba(path)
    rgb = bleed(rgb, a, 24)
    up = resize(rgb, size)
    ua = np.clip(resize(a, size), 0, 1)
    if sharpen:  # unsharp mask, 0.6 px, 60%
        up = up + 0.6 * (up - blur(up, 0.6))
    return np.clip(up, 0, 1), ua


def load_raw(leg, cfg, raw):
    folder = raw_folder(raw, leg)
    planes = {}
    for z in cfg["z"]:
        rgb, a = upscale_raw(raw_layer(folder, z), cfg["l"])
        if z == 0:
            a[:] = 1.0
        planes[z] = [rgb, a]
    src = Image.open(raw_source(folder)).convert("RGB")
    if src.size != tuple(cfg["l"]):
        src = src.resize(cfg["l"], Image.LANCZOS)
    return planes, np.asarray(src, dtype=np.float32) / 255.0


# --------------------------------------------------------------------------------------------- re-cut and colour fit
def visible_region(planes, zs, k, erode_px=2):
    a = planes[k][1]
    F = front_cov(planes, zs, k)
    v = (a >= 0.98) & (F <= 0.02)
    return erode(v, erode_px) if erode_px else v


def shifted(img, dx, dy):
    H, W = img.shape[:2]
    ys = np.clip(np.arange(H) + dy, 0, H - 1)
    xs = np.clip(np.arange(W) + dx, 0, W - 1)
    return img[ys][:, xs]


def recut(planes, zs, k, src, leg, rng):
    rgb, a = planes[k]
    V = visible_region(planes, zs, k, 2)
    n = int(V.sum())
    if n < 500:
        log(f"  {leg} z{k}: visible region {n} px, too small to judge; kept upscaled")
        return False
    ys, xs = np.nonzero(V)
    sel = rng.choice(len(ys), min(len(ys), 60000), replace=False)
    ys, xs = ys[sel], xs[sel]
    H, W = a.shape
    best = (1e9, 0, 0)
    U = rgb[ys, xs]
    for dy in range(-8, 9):
        for dx in range(-8, 9):
            S = src[np.clip(ys + dy, 0, H - 1), np.clip(xs + dx, 0, W - 1)]
            m = float(np.abs(U - S).mean())
            if m < best[0]:
                best = (m, dx, dy)
    _, dx, dy = best
    S = shifted(src, dx, dy)
    mad = float(np.abs(rgb[V] - S[V]).mean())
    ok = mad < 8 / 255
    log(f"  {leg} z{k}: visible {n} px, best offset ({dx:+d}, {dy:+d}) px, MAD {mad * 255:.2f}/255 -> "
        + ("RE-CUT from source" if ok else "kept upscaled raw"))
    guard = 0
    if ok:
        Vfull = visible_region(planes, zs, k, 0)
        w = np.clip(blur(V.astype(np.float32), 1.5), 0, 1) * Vfull
        # a local guard: where the source shows something the plane does not (a house, a figure, a lit patch the
        # layer painted otherwise), keep the plane's own pixels, so every plane stays one consistent picture
        d = np.abs(rgb - S).mean(axis=2)
        loc = blur(d * V, 4) / np.maximum(blur(V.astype(np.float32), 4), 1e-3)
        g = np.clip((28 / 255 - loc) / (12 / 255), 0, 1)
        guard = int(((g < 0.5) & V).sum())
        w = w * g
        planes[k][0] = S * w[..., None] + rgb * (1 - w[..., None])
        log(f"    guard: {guard} px ({100 * guard / max(n, 1):.1f}% of the region) differ locally by > 22/255 and "
            f"keep the plane's own pixels")
    return ok, mad, (dx, dy), n, guard


def colour_fit(planes, zs, k, src, leg):
    """Per-channel linear fit (gain, offset) of the plane to the source over its uncovered pixels. The fit is made on
    lightly blurred copies (so brush texture that does not line up exactly does not flatten the gain) and is robust
    (iteratively reweighted towards least absolute deviation). It is applied only if it lowers the mean absolute
    difference."""
    rgb, a = planes[k]
    V = visible_region(planes, zs, k, 2)
    before = float(np.abs(rgb[V] - src[V]).mean())
    rb = np.stack([blur(rgb[:, :, c], 3) for c in range(3)], -1)
    sb = np.stack([blur(src[:, :, c], 3) for c in range(3)], -1)
    idx = np.flatnonzero(V.ravel())
    if len(idx) > 300000:
        idx = np.random.default_rng(7).choice(idx, 300000, replace=False)
    out = rgb.copy()
    fit = []
    for c in range(3):
        x, y = rb[:, :, c].ravel()[idx], sb[:, :, c].ravel()[idx]
        A = np.vstack([x, np.ones_like(x)]).T
        w = np.ones_like(x)
        for _ in range(8):
            sw = np.sqrt(w)
            (m, b), *_ = np.linalg.lstsq(A * sw[:, None], y * sw, rcond=None)
            r = np.abs(y - (m * x + b))
            w = 1.0 / np.maximum(r, 1.0 / 255)
        out[:, :, c] = rgb[:, :, c] * m + b
        fit.append((round(float(m), 4), round(float(b), 4)))
    out = np.clip(out, 0, 1)
    after = float(np.abs(out[V] - src[V]).mean())
    if after < before:
        planes[k][0] = out
        verdict = "applied"
    else:
        fit, after, verdict = [(1.0, 0.0)] * 3, before, "not applied (it did not lower the difference)"
    log(f"  {leg} z{k}: colour-matched over {int(V.sum())} uncovered px, per-channel (gain, offset) {fit}; "
        f"MAD {before * 255:.2f} -> {after * 255:.2f}/255, {verdict}")
    return fit, before, after


# --------------------------------------------------------------------------------------------------- rome fixes
def rome_fixes(planes, zs, s, check):
    """s: raw px -> L px. Coordinates below are in the 1344 raw frame."""
    H, W = planes[0][1].shape
    X = lambda v: int(round(v * s))

    # 1. the duplicate aqueduct: z1 holds it at x < 300, z3 paints it again. Clear z1 there.
    rgb1, a1 = planes[1]
    over = (a1[:, :X(300)] > 0.5) & (planes[3][1][:, :X(300)] > 0.5)
    log(f"  rome z1: erased the duplicate aqueduct at x < 300 raw ({int((a1[:, :X(300)] > 0.5).sum())} px at L, "
        f"{int(over.sum())} overlapping z3; {int(over.sum() / s / s)} at raw scale)")
    a1[:, :X(300)] = 0

    # 2. a continuous amphitheatre behind the arch's piers
    amphitheatre(planes, s, check)

    # 3. z3: fill the road under the travellers (push-pull + noise)
    rgb3, a3 = planes[3]
    a4 = planes[4][1]
    hole = (a4 >= 0.9) & (a3 < 0.99)
    rows = np.nonzero((a3 > 0.5).any(axis=1))[0]
    hole[:rows.min()] = False
    n = int(hole.sum())
    filled = push_pull(rgb3, a3)
    # noise at the road's locally measured sigma (luminance std of the real road around each hole, blurred)
    L3 = lum(rgb3)
    w = (a3 > 0.99).astype(np.float32)
    m1 = blur(L3 * w, 12) / np.maximum(blur(w, 12), 1e-4)
    m2 = blur(L3 * L3 * w, 12) / np.maximum(blur(w, 12), 1e-4)
    sd = np.sqrt(np.clip(m2 - m1 * m1, 0, None))
    rng = np.random.default_rng(7)
    noise = blur(rng.standard_normal((H, W)).astype(np.float32), 0.8)
    noise /= noise.std() + 1e-6
    fillc = np.clip(filled + (noise * sd)[..., None] * np.array([1.0, 0.97, 0.9], np.float32), 0, 1)
    rgb3[hole] = fillc[hole]
    a3[hole] = 1.0
    log(f"  rome z3: filled {n} px at L ({int(n / s / s)} at raw scale) under the travellers (push-pull + noise, "
        f"mean local sigma {float(sd[hole].mean()) * 255:.1f}/255)")

    # 4. z3: extend the road 60 px upward inside the central opening (x 600-760), repeating its top rows, feathered
    x0, x1 = X(600), X(760)
    ext = X(60)
    rep = X(10)  # the band of top rows that is repeated (mirrored), starting 2 px under the edge
    cnt = 0
    for x in range(x0, x1):
        col = np.nonzero(a3[:, x] > 0.98)[0]
        if not len(col):
            continue
        t = int(col.min()) + X(2)
        band = rgb3[t:t + rep, x].copy()
        for j in range(1, ext + 1):
            y = t - j
            if y < 0:
                break
            # mirror-repeat the band upward
            q = (j - 1) % (2 * rep)
            q = q if q < rep else 2 * rep - 1 - q
            f = 1.0 - (j / ext) ** 1.5                        # vertical feather to 0 at the top
            e = min(1.0, (x - x0) / X(12), (x1 - 1 - x) / X(12))  # horizontal feather at the ends
            fa = max(0.0, min(1.0, f)) * max(0.0, e)
            if fa <= a3[y, x]:
                continue
            na = fa
            rgb3[y, x] = (band[q] * fa + rgb3[y, x] * a3[y, x] * (1 - fa)) / max(na + a3[y, x] * (1 - fa), 1e-6)
            a3[y, x] = na + a3[y, x] * (1 - fa)
            cnt += 1
    log(f"  rome z3: extended the road {ext} px (L) upward inside the central opening x {x0}-{x1} (L), {cnt} px")

    # 5. z2: the small holes at the piers' feet (cut round the travellers, hidden at rest by them and the road) are
    # filled like the road (push-pull + noise), so nothing opens when the travellers thin to a haze at 13:30. Large
    # hidden areas (the openings' feet behind the road) stay open: the country is behind them.
    rgb2, a2 = planes[2]
    front = 1 - (1 - planes[3][1]) * (1 - planes[4][1])
    cand = silhouette_rows(a2) & (a2 < 0.5) & (front >= 0.9)
    cand[: int(H * 0.6)] = False
    lim = X(40) ** 2
    hole = np.zeros_like(cand)
    sizes = []
    for ys, xs in components(cand):
        sizes.append(len(ys))
        if len(ys) <= lim:
            hole[ys, xs] = True
    hole = shift_max(hole, 2) & (a2 < 0.99) & (front >= 0.9)
    if hole.any():
        filled = push_pull(rgb2, a2)
        L2 = lum(rgb2)
        w = (a2 > 0.99).astype(np.float32)
        m1 = blur(L2 * w, 12) / np.maximum(blur(w, 12), 1e-4)
        m2 = blur(L2 * L2 * w, 12) / np.maximum(blur(w, 12), 1e-4)
        sd = np.sqrt(np.clip(m2 - m1 * m1, 0, None))
        noise = blur(np.random.default_rng(11).standard_normal((H, W)).astype(np.float32), 0.8)
        noise /= noise.std() + 1e-6
        fillc = np.clip(filled + (noise * sd)[..., None], 0, 1)
        rgb2[hole] = fillc[hole]
        a2[hole] = 1.0
    log(f"  rome z2: filled {int(hole.sum())} px at L in {sum(1 for n in sizes if n <= lim)} small hidden holes at the "
        f"piers' feet (push-pull + noise); left open {sum(1 for n in sizes if n > lim)} large hidden areas "
        f"({sum(n for n in sizes if n > lim)} px, the openings' feet behind the road)")


def components(mask):
    """8-connected components of a boolean mask, as (ys, xs) index arrays (a plain breadth-first flood fill)."""
    H, W = mask.shape
    seen = np.zeros_like(mask, bool)
    out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        q, ys, xs = [(y0, x0)], [], []
        while q:
            y, x = q.pop()
            ys.append(y)
            xs.append(x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        q.append((yy, xx))
        out.append((np.array(ys), np.array(xs)))
    return out


def push_pull(rgb, a, floor=8):
    """Alpha-weighted push-pull fill: halve down to <= floor px, then upsample and composite back."""
    levels = []
    c = rgb * a[..., None]
    w = a.copy()
    while min(w.shape) > floor:
        levels.append((c, w))
        H, W = w.shape
        H2, W2 = (H + 1) // 2, (W + 1) // 2
        cp = np.pad(c, ((0, H2 * 2 - H), (0, W2 * 2 - W), (0, 0)), mode="edge")
        wp = np.pad(w, ((0, H2 * 2 - H), (0, W2 * 2 - W)), mode="edge")
        c = cp.reshape(H2, 2, W2, 2, 3).sum(axis=(1, 3))
        w = wp.reshape(H2, 2, W2, 2).sum(axis=(1, 3))
        nz = w > 1
        c[nz] /= w[nz][:, None]
        w = np.minimum(w, 1.0)
    col = c / np.maximum(w, 1e-6)[..., None]
    col[w <= 0] = (c.sum(axis=(0, 1)) / max(w.sum(), 1e-6))
    for cl, wl in reversed(levels):
        H, W = wl.shape
        up = resize(col, (W, H), Image.BILINEAR)
        known = cl / np.maximum(wl, 1e-6)[..., None]
        ww = np.clip(wl, 0, 1)[..., None]
        col = known * ww + up * (1 - ww)
    return np.clip(col, 0, 1)


def amphitheatre(planes, s, check):
    """A continuous amphitheatre in z1 behind the arch's piers (raw x ~749-998, y ~380-620, plus ~590-607).
    The right-hand part is extended leftward bay by bay (bay width by autocorrelation), its phase and height matched
    to the piece seen through the small right opening; the top silhouette runs as a straight line from the central
    piece's top at its right edge to the right part's top; the piece seen through the central opening is mirrored
    at most 40 px leftward; every pixel of z1 visible at rest is kept exactly, the joins feathered over 12 px."""
    rgb1, a1 = planes[1]
    a2 = planes[2][1]
    H, W = a1.shape
    X = lambda v: int(round(v * s))
    op = a1 > 0.5
    band = op[X(380):X(620)]
    cols = band.any(axis=0)
    R0 = next(x for x in range(X(960), W) if cols[x])
    R1 = next(x for x in range(R0, W) if not cols[x])
    C1 = max(x for x in range(X(600), X(800)) if cols[x]) + 1         # the central piece's right edge
    # bay width: autocorrelation of the column-luminance profile over rows 430-590 raw, in the right part
    rows = slice(X(430), X(590))
    prof = []
    for x in range(R0 + X(4), R1 - X(4)):
        m = op[rows, x]
        prof.append(lum(rgb1[rows, x])[m].mean() if m.sum() > 10 else np.nan)
    prof = np.array(prof, np.float64)
    prof = np.where(np.isnan(prof), np.nanmean(prof), prof)
    prof = prof - blur(prof[None, :], X(20))[0]
    ac = np.correlate(prof, prof, mode="full")[len(prof) - 1:]
    ac /= ac[0]
    lo, hi = X(12), X(60)
    P = lo + int(np.argmax(ac[lo:hi]))
    log(f"  rome z1: right-hand amphitheatre x {R0}-{R1} (L); bay width by autocorrelation {P} px at L "
        f"({P / s:.1f} raw, peak {ac[P]:.2f})")

    def top_of(x):
        c = np.nonzero(op[X(300):X(640), x])[0]
        return c.min() + X(300) if len(c) else None

    def bot_of(x):
        c = np.nonzero(op[X(300):X(640), x])[0]
        return c.max() + X(300) if len(c) else None

    tr = np.median([top_of(x) for x in range(R0 + X(2), R0 + X(14)) if top_of(x) is not None])
    tl = np.median([top_of(x) for x in range(C1 - X(10), C1) if top_of(x) is not None])
    bot = int(np.median([bot_of(x) for x in range(R0 + X(2), R0 + 3 * P) if bot_of(x) is not None]))
    F0, F1 = C1 - X(12), R0 + X(30)                                     # past R0: closes the small gaps at the join
    # the source chunk: three bays of the right part, starting just inside its left edge
    src0 = R0 + X(10)
    K = min(3 * P, R1 - src0 - X(4))
    # match phase and height to the piece seen through the small right opening (x ~837-896 raw)
    mid = op.copy()
    mid[:, :X(800)] = False
    mid[:, X(960):] = False
    my, mx = np.nonzero(mid)
    best = (1e9, 0, 0)
    for dy in range(-X(8), X(8) + 1):
        for ph in range(0, K, 2):
            xs_ = src0 + (mx - ph) % K
            ys_ = np.clip(my + dy, 0, H - 1)
            ok = op[ys_, xs_]
            if ok.sum() < 0.5 * len(my):
                continue
            dd = np.abs(rgb1[ys_, xs_][ok] - rgb1[my, mx][ok]).mean()
            if dd < best[0]:
                best = (dd, ph, dy)
    _, ph, dy = best
    fc = np.zeros_like(rgb1)
    fa = np.zeros_like(a1)
    yy = np.arange(H, dtype=np.float32)
    for x in range(F0, F1):
        xsrc = src0 + (x - ph) % K
        t = tl + (tr - tl) * (x - F0) / max(1, (F1 - F0))
        col = np.clip(np.arange(H) + dy, 0, H - 1)
        fc[:, x] = rgb1[col, xsrc]
        fa[:, x] = np.clip(yy - t + 0.5, 0, 1) * np.clip(bot + 1.5 - yy, 0, 1)
    # keep every z1 pixel visible at rest exactly (and 3 px round it); the fill takes over behind the piers,
    # feathered over 12 px (raw) round the visible pixels and at both ends of the fill
    vis = shift_max((a1 > 0.02) & (a2 < 0.5), 3)
    k = np.maximum(np.clip(blur(vis.astype(np.float32), X(6)) * 2.0, 0, 1), vis)
    f = X(12)
    endr = np.zeros(W, np.float32)
    for x in range(W):
        if x < F0 or x >= F1:
            endr[x] = 1
        else:
            endr[x] = max(0.0, 1 - (x - F0) / f, 1 - (F1 - 1 - x) / f)
    k = np.maximum(k, endr[None, :])
    ka = k * a1
    out_a = ka + fa * (1 - ka)
    out_c = (rgb1 * ka[..., None] + fc * (fa * (1 - ka))[..., None]) / np.maximum(out_a, 1e-6)[..., None]
    out_c = np.where(out_a[..., None] > 1e-6, out_c, rgb1)
    filled = int(((out_a > 0.5) & (a1 <= 0.5)).sum())
    # the piece seen through the central opening: mirror at most 40 px (raw) leftward, row by row about its own edge
    mir = 0
    lim = X(40)
    for y in range(X(380), X(625)):
        row = a1[y]
        xs_ = np.nonzero(row[X(600):X(760)] > 0.5)[0]
        if not len(xs_):
            continue
        e = X(600) + xs_.min()
        n = min(lim, e - X(585))
        for j in range(1, n + 1):
            x, xm = e - j, e - 1 + j
            w = 1.0 if j <= n - X(12) else max(0.0, (n - j) / X(12))
            add = row[xm] * w
            if add <= out_a[y, x]:
                continue
            na = add + out_a[y, x] * (1 - add)
            out_c[y, x] = (rgb1[y, xm] * add + out_c[y, x] * out_a[y, x] * (1 - add)) / max(na, 1e-6)
            out_a[y, x] = na
            mir += 1
    planes[1][0] = np.clip(out_c, 0, 1)
    planes[1][1] = np.clip(out_a, 0, 1)
    log(f"  rome z1: amphitheatre filled behind the piers x {F0}-{F1} (L): {filled} new px at L; 3-bay chunk from "
        f"x {src0} (L), phase {ph} px and height {dy:+d} px matched to the small-opening piece (mean diff "
        f"{best[0] * 255:.1f}/255); top line from y {tl:.0f} to {tr:.0f}, bottom {bot}; the central piece mirrored "
        f"up to {lim} px (L) leftward, row by row ({mir} px)")


# ----------------------------------------------------------------------------------------------- verdigris fixes
def verdigris_fixes(planes):
    rgb3, a3 = planes[3]
    H, W = a3.shape
    fw = int(round(0.09 * W))
    x = np.arange(fw, dtype=np.float32) / fw
    ramp = x * x * (3 - 2 * x)
    a3[:, :fw] *= ramp[None, :]
    log(f"  verdigris z3: alpha feathered to 0 over the frame's left 9% ({fw} px at L)")


# ---------------------------------------------------------------------------------------------- holes and budgets
def silhouette_rows(a):
    """Inside the plane's row-wise silhouette (between its leftmost and rightmost opaque pixel in the row) AND its
    column-wise one, so sky above a ragged top edge (pine tips, a road's horizon) is not taken for a hole."""
    m = a >= 0.5

    def rows(m):
        H, W = m.shape
        has = m.any(axis=1)
        left = np.argmax(m, axis=1)
        right = W - 1 - np.argmax(m[:, ::-1], axis=1)
        xs = np.arange(W)
        return (xs[None, :] >= left[:, None]) & (xs[None, :] <= right[:, None]) & has[:, None]

    return rows(m) & rows(m.T).T


# Pinholes: specks of a plane that a front plane hides at rest but its parallax uncovers (valley z2's pines let the
# sky through 7 specks, 108 px at L, while z3 moves away from them). They are filled solid in the plane's own colour,
# bled in from the opaque pixels around them. leg -> {plane: the largest speck filled, L px}
PINHOLES = {"valley": {2: 100}}


def components(m):
    """8-connected components of a boolean mask: (labels, {label: size})."""
    H, W = m.shape
    lab = np.zeros((H, W), np.int32)
    sizes = {}
    n = 0
    for y0, x0 in zip(*np.nonzero(m)):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        stack, cnt = [(y0, x0)], 0
        while stack:
            y, x = stack.pop()
            cnt += 1
            for yy in range(max(0, y - 1), min(H, y + 2)):
                for xx in range(max(0, x - 1), min(W, x + 2)):
                    if m[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n
                        stack.append((yy, xx))
        sizes[n] = cnt
    return lab, sizes


def fill_pinholes(planes, zs, k, max_px):
    """Fill the plane's hidden holes (as holes_and_budget finds them) of up to max_px pixels, and the soft ring
    around each, opaque, in the colour of the opaque pixels around them."""
    rgb, a = planes[k]
    holes = silhouette_rows(a) & (a < 0.5) & (front_cov(planes, zs, k) >= 0.9)
    lab, sizes = components(holes)
    keep = [i for i, c in sizes.items() if c <= max_px]
    if not keep:
        return 0, 0
    fill = np.isin(lab, keep)
    region = fill | (shift_max(fill, 1) & (a < 1.0))
    seed = np.where((a >= 0.9) & ~region, 1.0, 0.0).astype(np.float32)
    col = bleed(rgb, seed, 16)
    rgb[region] = col[region]
    a[region] = 1.0
    return int(fill.sum()), len(keep)


def edge_bands(a, width=1):
    """Which frame edges the plane is cut by, as row/column masks along that edge."""
    m = a >= 0.5
    return {"left": m[:, 0], "right": m[:, -1], "top": m[0, :], "bottom": m[-1, :], "none": np.zeros(1, bool)}


def holes_and_budget(planes, zs, k):
    a = planes[k][1]
    H, W = a.shape
    F = front_cov(planes, zs, k)
    if k == zs[0]:
        holes = np.zeros_like(a, dtype=bool)
    else:
        holes = silhouette_rows(a) & (a < 0.5) & (F >= 0.9)
        # the holes the 512-wide mask keeps (>= 25 % of a mask pixel): specks under a pixel there are dropped from
        # the budget too, so the budget and ?holes agree
        w, h = 512, int(round(512 * H / W))
        small = resize(holes.astype(np.float32), (w, h), Image.BOX) >= 0.25
        big = np.asarray(Image.fromarray(small.astype(np.uint8) * 255).resize((W, H), Image.NEAREST)) > 0
        holes = holes & shift_max(big, 2)
    unc = F < 0.5
    bands = edge_bands(a)
    if k == zs[0]:
        bands = {e: (np.ones_like(v) if e != "none" else v) for e, v in bands.items()}
    tol = max(24, int(0.00002 * W * H))   # a revealed speck up to ~7 x 7 px at L is not a hole on screen

    def revealed(dx, dy, use_holes, edge):
        """Hole pixels (and the strip a cut edge leaves) that land on uncovered pixels after a shift (dx, dy) px."""
        n = 0
        if use_holes and holes.any():
            hs = np.zeros_like(holes)
            ys0, ys1 = max(0, dy), min(H, H + dy)
            xs0, xs1 = max(0, dx), min(W, W + dx)
            hs[ys0:ys1, xs0:xs1] = holes[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
            n += int((hs & unc).sum())
        b = bands[edge]
        if b.any():
            if edge == "left" and dx > 0:
                n += int((unc[:, :dx] & b[:, None]).sum())
            elif edge == "right" and dx < 0:
                n += int((unc[:, W + dx:] & b[:, None]).sum())
            elif edge == "top" and dy > 0:
                n += int((unc[:dy, :] & b[None, :]).sum())
            elif edge == "bottom" and dy < 0:
                n += int((unc[H + dy:, :] & b[None, :]).sum())
        return n

    out, out_h = {}, {}
    for name, ax, sign, edge in (("x+", 0, 1, "left"), ("x-", 0, -1, "right"), ("y+", 1, 1, "top"),
                                 ("y-", 1, -1, "bottom")):
        n = W if ax == 0 else H
        for res, use_edge in ((out_h, False), (out, True)):
            if not holes.any() and (not use_edge or not bands[edge].any()):
                res[name] = UNLIMITED
                continue
            best = 0.0
            i = 1
            while i * STEP <= 0.5 + 1e-9:
                d = int(round(sign * i * STEP * n))
                dx, dy = (d, 0) if ax == 0 else (0, d)
                r = revealed(dx, dy, True, edge if use_edge else "none")
                if r > tol:
                    break
                best = i * STEP
                i += 1
            res[name] = round(best, 4)
    budget = {"x": [-round(out["x-"], 4), round(out["x+"], 4)], "y": [-round(out["y-"], 4), round(out["y+"], 4)]}
    budget_h = {"x": [-round(out_h["x-"], 4), round(out_h["x+"], 4)],
                "y": [-round(out_h["y-"], 4), round(out_h["y+"], 4)]}
    return holes, bands, budget, budget_h


def write_holes(path, holes, bands, k, z0):
    H, W = holes.shape
    w = 512
    h = int(round(512 * H / W))
    small = resize(holes.astype(np.float32), (w, h), Image.BOX) >= 0.25
    img = np.where(small, 255, 0).astype(np.uint8)
    any_band = False
    if k != z0:
        b = {e: (resize(v.astype(np.float32)[None, :] if e in ("top", "bottom") else v.astype(np.float32)[:, None],
                        (w, 1) if e in ("top", "bottom") else (1, h), Image.BOX) >= 0.5) for e, v in bands.items()}
        if b["left"].any():
            img[:, :2][b["left"][:, 0] & (img[:, :2].max(axis=1) < 255)] = 160
            any_band = True
        if b["right"].any():
            img[:, -2:][b["right"][:, 0] & (img[:, -2:].max(axis=1) < 255)] = 160
            any_band = True
        if b["top"].any():
            sel = b["top"][0]
            img[:2, sel] = np.maximum(img[:2, sel], 160)
            any_band = True
        if b["bottom"].any():
            sel = b["bottom"][0]
            img[-2:, sel] = np.maximum(img[-2:, sel], 160)
            any_band = True
    if not small.any() and not any_band:
        return None
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(img, "L").save(path, optimize=True)
    return int(small.sum())


# ------------------------------------------------------------------------------------------------- encoding planes
def plane_box(a, pad):
    H, W = a.shape
    b = alpha_box(a)
    x0, y0, x1, y1 = [int(v) for v in b]
    return max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)


def encode_plane(leg, k, rgb, a, cfg, opaque):
    W, H = cfg["l"]
    Ws, Hs = cfg["s"]
    pad = cfg.get("pad", PAD)
    x0, y0, x1, y1 = (0, 0, W, H) if opaque else plane_box(a, pad)
    crgb, ca = rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]
    files, px, kb = {}, {}, {}
    q = 80 if opaque else 82
    if not opaque:
        crgb = bleed(crgb, ca)
    fl = f"planes/{leg}-z{k}-l.webp"
    kb["l"] = save_webp(os.path.join(ASSETS, fl), crgb, None if opaque else ca, q)
    files["l"], px["l"] = fl, [x1 - x0, y1 - y0]
    sw = max(1, int(round((x1 - x0) * Ws / W)))
    sh = max(1, int(round((y1 - y0) * Hs / H)))
    srgb = np.clip(resize(crgb, (sw, sh)), 0, 1)
    sa = None if opaque else np.clip(resize(ca, (sw, sh)), 0, 1)
    if not opaque:
        srgb = bleed(srgb, sa, 8)
    fs = f"planes/{leg}-z{k}-s.webp"
    kb["s"] = save_webp(os.path.join(ASSETS, fs), srgb, sa, q)
    files["s"], px["s"] = fs, [sw, sh]
    box = [round(x0 / W, 6), round(y0 / H, 6), round((x1 - x0) / W, 6), round((y1 - y0) / H, 6)]
    wsum = float(a.sum())
    avg = hexc((rgb * a[..., None]).reshape(-1, 3).sum(axis=0) / max(wsum, 1e-6))
    return {"box": box, "files": files, "px": px, "kb": {t: round(v / 1024, 1) for t, v in kb.items()}, "avg": avg,
            "_px_box": (x0, y0, x1, y1)}


def soft_copies(leg, planes, zs, entries, cfg):
    """Rome: the 960-wide frame, premultiplied Gaussian sigma 6 px, cropped like the plane."""
    W, H = cfg["l"]
    w2, h2 = 960, int(round(960 * H / W))
    for k in zs:
        rgb, a = planes[k]
        pr = resize(rgb * a[..., None], (w2, h2))
        pa = np.clip(resize(a, (w2, h2)), 0, 1)
        pr = blur(pr, 6.0)
        pa = np.clip(blur(pa, 6.0), 0, 1)
        col = np.clip(pr / np.maximum(pa, 1e-4)[..., None], 0, 1)
        x0, y0, x1, y1 = entries[k]["_px_box"]
        sx0, sy0 = int(round(x0 * w2 / W)), int(round(y0 * h2 / H))
        sx1, sy1 = int(round(x1 * w2 / W)), int(round(y1 * h2 / H))
        cc, ca = col[sy0:sy1, sx0:sx1], pa[sy0:sy1, sx0:sx1]
        opaque = k == zs[0]
        if not opaque:
            cc = bleed(cc, ca, 8)
        f = f"planes/{leg}-z{k}-soft.webp"
        size = save_webp(os.path.join(ASSETS, f), cc, None if opaque else ca, 80 if opaque else 82)
        entries[k]["soft"] = f
        entries[k]["kb"]["soft"] = round(size / 1024, 1)
        entries[k]["px"]["soft"] = [sx1 - sx0, sy1 - sy0]
    log(f"  rome: soft copies z0-z4 at {w2} x {h2} (sigma 6 px)")


def line_maps(leg, planes, zs, cfg, check):
    """Rome: 960 x 540 RGBA, R z1, G z2, B z3, A z4. Gaussian 1.2, Sobel, top 12 %, thinned (non-maximum
    suppression), dilated 1 px, masked by the plane's own alpha where it is visible at rest."""
    W, H = cfg["l"]
    w2, h2 = 960, int(round(960 * H / W))
    small = {k: [np.clip(resize(planes[k][0], (w2, h2)), 0, 1), np.clip(resize(planes[k][1], (w2, h2)), 0, 1)]
             for k in zs}
    chans = []
    for k in zs[1:]:
        rgb, a = small[k]
        F = front_cov(small, zs, k)
        vis = a * (1 - F)
        avg = (rgb * a[..., None]).reshape(-1, 3).sum(axis=0) / max(float(a.sum()), 1e-6)
        Lm = lum(rgb * a[..., None] + avg * (1 - a[..., None]))
        g = blur(Lm, 1.2)
        P = np.pad(g, 1, mode="edge")
        gx = (P[:-2, 2:] + 2 * P[1:-1, 2:] + P[2:, 2:]) - (P[:-2, :-2] + 2 * P[1:-1, :-2] + P[2:, :-2])
        gy = (P[2:, :-2] + 2 * P[2:, 1:-1] + P[2:, 2:]) - (P[:-2, :-2] + 2 * P[:-2, 1:-1] + P[:-2, 2:])
        mag = np.hypot(gx, gy)
        region = vis > 0.5
        if not region.any():
            chans.append(np.zeros((h2, w2), np.float32))
            continue
        thr = np.percentile(mag[region], 88)
        # non-maximum suppression along the gradient direction (4 sectors)
        ang = (np.degrees(np.arctan2(gy, gx)) + 180) % 180
        M = np.pad(mag, 1)
        nb = {0: ((0, 1), (0, -1)), 45: ((-1, 1), (1, -1)), 90: ((1, 0), (-1, 0)), 135: ((-1, -1), (1, 1))}
        sector = (np.round(ang / 45) % 4 * 45).astype(int)
        keep = np.zeros_like(mag, dtype=bool)
        for sct, ((ay, ax), (by, bx)) in nb.items():
            n1 = M[1 + ay:1 + ay + h2, 1 + ax:1 + ax + w2]
            n2 = M[1 + by:1 + by + h2, 1 + bx:1 + bx + w2]
            keep |= (sector == sct) & (mag >= n1) & (mag >= n2)
        edges = keep & (mag >= thr) & region
        edges = shift_max(edges, 1)
        chans.append(edges.astype(np.float32) * np.clip(vis, 0, 1))
    rgba = np.dstack(chans)
    os.makedirs(os.path.join(ASSETS, "lines"), exist_ok=True)
    f = "lines/rome-lines.webp"
    im = Image.fromarray(np.clip(np.round(rgba * 255), 0, 255).astype(np.uint8), "RGBA")
    im.save(os.path.join(ASSETS, f), "WEBP", lossless=True, quality=100, method=6, exact=True)
    log(f"  rome: line maps {w2} x {h2}, lit px per plane z1-z4: {[int((c > 0.5).sum()) for c in chans]}, "
        f"{os.path.getsize(os.path.join(ASSETS, f)) // 1024} kB")
    if check:
        vis_img = np.ones((h2, w2, 3), np.float32)
        colours = [(0.85, 0.35, 0.1), (0.1, 0.45, 0.85), (0.15, 0.6, 0.2), (0.8, 0.1, 0.6)]
        for c, col in zip(chans, colours):
            vis_img = vis_img * (1 - c[..., None]) + np.array(col) * c[..., None]
        Image.fromarray((vis_img * 255).astype(np.uint8)).save(os.path.join(check, "rome-lines-check.png"))
    return f


# ---------------------------------------------------------------------------------------------------- fuji extras
def fuji_sprites(planes, cfg, check):
    rgb, a = planes[2]
    W, H = cfg["l"]
    Ws, Hs = cfg["s"]
    m = a > 0.5
    md = shift_max(m, 2)
    # 8-way connected components (iterative labelling)
    lab = np.zeros(m.shape, np.int32)
    n = 0
    Hh, Ww = m.shape
    for y, x in zip(*np.nonzero(md)):
        if lab[y, x]:
            continue
        n += 1
        stack = [(y, x)]
        lab[y, x] = n
        while stack:
            cy, cx = stack.pop()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < Hh and 0 <= nx < Ww and md[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n
                        stack.append((ny, nx))
    comps = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero((lab == i) & m)
        if len(ys) < 30:
            continue
        x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        comps.append((x0, y0, x1, y1, len(ys)))
    comps.sort(key=lambda c: c[0])
    log(f"  fuji cranes: {len(comps)} blobs (8-way, after a 2 px dilation)")
    # pack in one row-major atlas with 8 px padding
    pad = 8
    sprites = []
    cells = []
    for (x0, y0, x1, y1, npx) in comps:
        X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
        cells.append((X0, Y0, X1, Y1))
    # pose: where the alpha mass sits in the box (upper third, middle, lower third)
    atlas_w = 0
    rowx, rowy, rowh = 0, 0, 0
    maxw = 1024
    placed = []
    for (X0, Y0, X1, Y1) in cells:
        w, h = X1 - X0, Y1 - Y0
        if rowx + w > maxw:
            rowx, rowy, rowh = 0, rowy + rowh, 0
        placed.append((rowx, rowy, w, h))
        rowx += w
        rowh = max(rowh, h)
        atlas_w = max(atlas_w, rowx)
    atlas_h = rowy + rowh
    argb = np.zeros((atlas_h, atlas_w, 3), np.float32)
    aa = np.zeros((atlas_h, atlas_w), np.float32)
    for i, ((X0, Y0, X1, Y1), (ax, ay, w, h), comp) in enumerate(zip(cells, placed, comps)):
        # only this blob's pixels (another blob's edge may fall inside the padded box)
        cid = None
        sub_l = lab[Y0:Y1, X0:X1]
        vals, counts = np.unique(sub_l[sub_l > 0], return_counts=True)
        cid = vals[np.argmax(counts)]
        mask = shift_max(sub_l == cid, 1).astype(np.float32)
        argb[ay:ay + h, ax:ax + w] = rgb[Y0:Y1, X0:X1]
        aa[ay:ay + h, ax:ax + w] = a[Y0:Y1, X0:X1] * mask
        x0, y0, x1, y1, npx = comp
        sub = a[y0:y1, x0:x1] * (lab[y0:y1, x0:x1] == cid)
        rows_mass = sub.sum(axis=1)
        cy = float((rows_mass * np.arange(len(rows_mass))).sum() / max(rows_mass.sum(), 1e-6)) / max(1, (y1 - y0))
        pose = "up" if cy < 1 / 3 else ("down" if cy > 2 / 3 else "level")
        # a finer test: compare the mass in the upper and lower thirds
        third = max(1, (y1 - y0) // 3)
        up_m, lo_m = sub[:third].sum(), sub[-third:].sum()
        sprites.append({"rect": [int(ax), int(ay), int(w), int(h)],
                        "box": [round(X0 / W, 6), round(Y0 / H, 6), round((X1 - X0) / W, 6), round((Y1 - Y0) / H, 6)],
                        "pos": [round((x0 + x1) / 2 / W, 5), round((y0 + y1) / 2 / H, 5)],
                        "size": [int(x1 - x0), int(y1 - y0)], "pose": pose, "pair": False,
                        "_mass": [round(cy, 3), round(float(up_m / max(sub.sum(), 1e-6)), 3),
                                  round(float(lo_m / max(sub.sum(), 1e-6)), 3)]})
    # poses, checked by eye on the atlas (left to right in the painting): the mass-in-thirds test reads every
    # crane as "level" because the body dominates, so the beat (the pose of the raised or lowered strokes) decides
    BY_EYE = ["up", "level", "down", "level", "level", "up", "up"]
    areas = [c[4] for c in comps]
    med = float(np.median(areas))
    PAIR_BY_EYE = 3                                  # the one blob that holds two touching cranes
    for i, sp in enumerate(sprites):
        sp["pair"] = bool(areas[i] > 1.6 * med)
        if len(sprites) == len(BY_EYE):
            sp["pose"] = BY_EYE[i]
            sp["pair"] = i == PAIR_BY_EYE
        sp.pop("_mass", None)
    argb = bleed(argb, aa, 8)
    files, px, kb = {}, {}, {}
    f = "sprites/cranes-l.webp"
    kb["l"] = round(save_webp(os.path.join(ASSETS, f), argb, aa, 82) / 1024, 1)
    files["l"], px["l"] = f, [atlas_w, atlas_h]
    sw, sh = int(round(atlas_w * Ws / W)), int(round(atlas_h * Hs / H))
    sr, sa = np.clip(resize(argb, (sw, sh)), 0, 1), np.clip(resize(aa, (sw, sh)), 0, 1)
    sr = bleed(sr, sa, 6)
    f = "sprites/cranes-s.webp"
    kb["s"] = round(save_webp(os.path.join(ASSETS, f), sr, sa, 82) / 1024, 1)
    files["s"], px["s"] = f, [sw, sh]
    if check:
        bg = np.ones((atlas_h, atlas_w, 3), np.float32) * np.array([0.2, 0.3, 0.45])
        img = argb * aa[..., None] + bg * (1 - aa[..., None])
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((atlas_w * 2, atlas_h * 2))
        d = ImageDraw.Draw(im)
        for i, sp in enumerate(sprites):
            x, y, w, h = sp["rect"]
            d.rectangle([x * 2, y * 2, (x + w) * 2 - 1, (y + h) * 2 - 1], outline=(255, 200, 0))
            d.text((x * 2 + 4, y * 2 + 2), f"{i} {sp['pose']}{' pair' if sp['pair'] else ''}", fill=(255, 255, 255))
        im.save(os.path.join(check, "fuji-cranes-atlas.png"))
    return {"files": files, "px": px, "kb": kb, "sprites": sprites}


# ----------------------------------------------------------------------------------------------------- anchors
def r4(v):
    return round(float(v), 4)


def plain(o):
    """numpy scalars -> Python numbers, recursively."""
    if isinstance(o, dict):
        return {k: plain(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [plain(v) for v in o]
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.floating):
        return float(o)
    return o


def blobs(mask):
    """4-way connected components of a small boolean mask -> list of (count, ys, xs), largest first."""
    lab = np.zeros(mask.shape, np.int32)
    out = []
    H, W = mask.shape
    n = 0
    for y, x in zip(*np.nonzero(mask)):
        if lab[y, x]:
            continue
        n += 1
        stack = [(y, x)]
        lab[y, x] = n
        ys, xs = [], []
        while stack:
            cy, cx = stack.pop()
            ys.append(cy)
            xs.append(cx)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    stack.append((ny, nx))
        out.append((len(ys), np.array(ys), np.array(xs)))
    out.sort(key=lambda t: -t[0])
    return out


def fit_circle(xs, ys):
    A = np.vstack([xs, ys, np.ones_like(xs)]).T
    b = -(xs ** 2 + ys ** 2)
    (D, E, Fc), *_ = np.linalg.lstsq(A, b, rcond=None)
    cx, cy = -D / 2, -E / 2
    r = math.sqrt(max(cx * cx + cy * cy - Fc, 0))
    return cx, cy, r


def anchors_for(leg, planes, zs, cfg):
    W, H = cfg["l"]
    A = {}
    if leg == "valley":
        a1 = planes[1][1]
        u, v = 0.58, 0.78
        x, y = int(u * W), int(v * H)
        rx, ry = int(0.045 * W), int(0.0125 * H)
        cov = float((a1[y - ry:y + ry, x - rx:x + rx] > 0.5).mean())
        F = front_cov(planes, zs, 1)
        vis = float(((a1 > 0.5) & (F < 0.5))[y - ry:y + ry, x - rx:x + rx].mean())
        A["shadow"] = {"c": [u, v], "r": [0.045, 0.0125], "on": [1, 2], "soft": 0.35, "k": 0.22}
        log(f"  valley shadow (0.58, 0.78): z1 covers {cov:.0%} of its ellipse box, z1 visible on {vis:.0%}")
    elif leg == "astronaut":
        a2 = planes[2][1]
        tops = []
        for x in range(0, W, 4):
            col = np.nonzero(a2[:, x] > 0.5)[0]
            if len(col):
                tops.append(col.min())
        tops = np.array(tops)
        horizon = float(np.median(tops)) / H
        A["horizon"] = r4(horizon)
        a3 = planes[3][1]
        x0, y0, x1, y1 = alpha_box(a3, 0.5)
        A["lookout"] = [r4((x0 + x1) / 2 / W), r4((y0 + y1) / 2 / H)]
        A["lookoutBox"] = [r4(x0 / W), r4(y0 / H), r4((x1 - x0) / W), r4((y1 - y0) / H)]
        # the planet's disc, without its rings: open the alpha (rings are thin), take the largest blob
        a1 = planes[1][1] > 0.5
        sm = a1[::4, ::4]
        op = shift_max(erode(sm, 3), 3)
        bl = blobs(op)[0]
        ys, xs = bl[1] * 4, bl[2] * 4
        # fit a circle to the disc's boundary
        edge = op & ~erode(op, 1)
        lab = np.zeros_like(op)
        lab[bl[1], bl[2]] = True
        e = edge & lab
        ey, ex = np.nonzero(e)
        ok = (ey > 1) & (ex < op.shape[1] - 2)
        cx, cy, r = fit_circle(ex[ok] * 4.0 + 2, ey[ok] * 4.0 + 2)
        A["planet"] = [r4((cx - r) / W), r4((cy - r) / H), r4(2 * r / W), r4(2 * r / H)]
        A["planetDisc"] = {"c": [r4(cx / W), r4(cy / H)], "r": r4(r / W)}
        log(f"  astronaut: horizon {horizon:.4f} (median top of z2), lookout box centre {A['lookout']}, "
            f"planet disc c ({cx / W:.4f}, {cy / H:.4f}) r {r / W:.4f} W")
    elif leg == "rome":
        a2 = planes[2][1]
        # the central opening: scan up from its middle to the soffit, then left and right to the piers, row by row,
        # down to where the piers end
        xc, yc = int(0.505 * W), int(0.75 * H)
        y = yc
        while y > 0 and a2[y, xc] < 0.5:
            y -= 1
        top = y + 1
        L_, R_, rows = [], [], []
        for y in range(top, H):
            row = a2[y]
            l = xc
            while l > 0 and row[l] < 0.5:
                l -= 1
            r_ = xc
            while r_ < W - 1 and row[r_] < 0.5:
                r_ += 1
            if l <= int(0.40 * W) or r_ >= int(0.62 * W):
                break          # a pier has ended: the opening runs out onto the road
            L_.append(l + 1)
            R_.append(r_)
            rows.append(y)
        bay = [r4(np.median(L_) / W), r4(top / H), r4(np.median(R_) / W), r4((rows[-1] + 1) / H)]
        A["bay"] = bay
        A["road"] = [0.5, 0.94]
        log(f"  rome: central bay {bay} (expected [0.452, 0.53, 0.557, 0.90]), road (0.5, 0.94)")
    elif leg == "fuji":
        a1 = planes[1][1]
        ys, xs = np.nonzero(a1 > 0.5)
        i = np.argmin(ys)
        top = ys[i]
        near = xs[ys <= top + 3]
        A["fuji"] = [r4(np.median(near) / W), r4(top / H)]
        # the hills' top line and the land's horizon (the seigaiha's lowest row above the land)
        b1 = alpha_box(a1, 0.5)
        A["coastStart"] = {"u": -0.85, "uPhone": -0.25, "hillsEnd": r4(b1[2] / W),
                           "note": "frame u where the coast begins: the painting is u 0..1 and the handscroll's strip "
                                   "extends left of it (read right to left), 2.2 frame widths with the coast its last "
                                   "0.35 (1.6 and 0.35 on phones). hillsEnd: where z1's hills end in the painting"}
        log(f"  fuji: peak {A['fuji']}, z1's hills end at u {A['coastStart']['hillsEnd']}")
    elif leg == "verdigris":
        z0 = planes[0][0]
        # the disc: white (min channel high), not the pale-yellow glow; fit a circle to its upper boundary
        mn = z0.min(axis=2)
        reg = np.zeros_like(mn, dtype=bool)
        X0, Y0, X1, Y1 = int(0.72 * W), int(0.55 * H), W, H
        reg[Y0:Y1, X0:X1] = True
        disc = (mn > 0.93) & reg
        bl = blobs(disc[::2, ::2])[0]
        dys, dxs = bl[1] * 2, bl[2] * 2
        pts_x, pts_y = [], []
        for x in range(dxs.min(), dxs.max() + 1, 2):
            col = dys[dxs == x]
            if len(col):
                pts_x.append(x)
                pts_y.append(col.min())
        pts_x, pts_y = np.array(pts_x, float), np.array(pts_y, float)
        # keep the upper arc (the middle 80 % of the disc's width)
        span = pts_x.max() - pts_x.min()
        keep = (pts_x > pts_x.min() + 0.1 * span) & (pts_x < pts_x.max() - 0.1 * span)
        cx, cy, r = fit_circle(pts_x[keep], pts_y[keep])
        res = np.abs(np.hypot(pts_x[keep] - cx, pts_y[keep] - cy) - r)
        good = res < 3
        cx, cy, r = fit_circle(pts_x[keep][good], pts_y[keep][good])
        A["sun"] = {"c": [r4(cx / W), r4(cy / H)], "r": r4(r / W), "rv": r4(r / H)}
        log(f"  verdigris sun: centre ({cx / W:.4f}, {cy / H:.4f}), radius {r / W:.4f} W ({r:.1f} px at L) "
            f"(expected about (0.879, 0.82), 0.095 W); {int(good.sum())} edge points")
        Lz = lum(z0) * 255
        pk = []
        for u in np.linspace(0.876, 1.0, 25):
            x = min(W - 1, int(round(u * W)))
            col = np.nonzero(Lz[int(0.55 * H):, x] < 70)[0]
            pk.append([r4(u), r4((col.min() + int(0.55 * H)) / H) if len(col) else 1.0])
        A["peaks"] = pk
        crafts = {}
        for k in (1, 2, 3, 4):
            b = alpha_box(planes[k][1], 0.5)
            crafts[f"z{k}"] = [r4(b[0] / W), r4(b[1] / H), r4((b[2] - b[0]) / W), r4((b[3] - b[1]) / H)]
        A["craft"] = crafts
        log(f"  verdigris peaks (luminance < 70, x 0.876-1): top v from {pk[0][1]} to {pk[-1][1]}, min "
            f"{min(p[1] for p in pk)}; craft boxes {crafts}")
    elif leg == "arch":
        z0 = planes[0][0]
        Lz = lum(z0)
        reg = np.zeros_like(Lz, dtype=bool)
        reg[int(0.1 * H):int(0.32 * H), int(0.15 * W):int(0.35 * W)] = True
        m = (Lz > 0.6) & reg
        bl = blobs(m)[0]
        ys, xs = bl[1], bl[2]
        A["moon"] = [r4(xs.mean() / W), r4(ys.mean() / H)]
        A["moonBox"] = [r4(xs.min() / W), r4(ys.min() / H), r4((xs.max() + 1 - xs.min()) / W),
                        r4((ys.max() + 1 - ys.min()) / H)]
        b = alpha_box(planes[1][1], 0.5)
        A["arch"] = [r4(b[0] / W), r4(b[1] / H), r4(b[2] / W), r4(b[3] / H)]
        a3 = planes[3][1]
        slope = []
        for u in np.linspace(0, 1, 32):
            x = min(W - 1, int(round(u * W)))
            col = np.nonzero(a3[:, x] > 0.5)[0]
            slope.append([r4(u), r4(col.min() / H) if len(col) else 1.0])
        A["slope"] = slope
        log(f"  arch: moon {A['moon']} (expected (0.2458, 0.206)), arch {A['arch']} (expected [0.773, 0.011, "
            f"0.971, 0.398]), slope from {slope[0]} to {slope[-1]}")
    elif leg == "figure":
        rgb1, a1 = planes[1]
        # the head: the centroid of z1's topmost 12 % of the frame height (the skull, above the neck)
        ys, xs = np.nonzero(a1 > 0.5)
        top = ys.min()
        sel = ys < top + int(0.12 * H)
        A["head"] = [r4(xs[sel].mean() / W), r4(ys[sel].mean() / H)]
        # the palm: the right-most reach of z1 between v 0.6 and 0.9, centroid of its last 3 % of width
        band = a1[int(0.6 * H):int(0.9 * H)] > 0.5
        xs_r = np.nonzero(band.any(axis=0))[0].max()
        sel = band[:, xs_r - int(0.03 * W):xs_r + 1]
        ys, xs = np.nonzero(sel)
        A["palm"] = [r4((xs.mean() + xs_r - int(0.03 * W)) / W), r4((ys.mean() + int(0.6 * H)) / H)]
        A["reach"] = [r4(xs_r / W), A["palm"][1]]
        # the shaft: the painted light in z0. Per row (blurred), its shadow edge (the strongest dark-to-light step)
        # and its far edge (the strongest light-to-dark step after it); the centre line is fitted over v 0.01-0.13,
        # where the band is clean above the figure, and extended to v 0.40.
        L0 = blur(lum(planes[0][0]), 8)
        rows = []
        for v in np.arange(0.01, 0.135, 0.01):
            y = int(v * H)
            row = L0[y]
            g = np.gradient(row)
            lo, hi = int(0.12 * W), int(0.6 * W)
            e = lo + int(np.argmax(g[lo:hi]))
            r_ = e + int(0.02 * W) + int(np.argmin(g[e + int(0.02 * W):e + int(0.25 * W)]))
            rows.append((y, e, r_))
        R = np.array(rows, float)
        mm, cc = np.polyfit(R[:, 0], (R[:, 1] + R[:, 2]) / 2, 1)   # x = mm * y + cc
        me, ce = np.polyfit(R[:, 0], R[:, 1], 1)
        ang = math.degrees(math.atan2(1.0, mm))
        widthx = float((R[:, 2] - R[:, 1]).mean())
        width = widthx * math.sin(math.radians(ang)) / W
        p0 = [r4(cc / W), 0.0]
        p1 = [r4((mm * 0.40 * H + cc) / W), 0.40]
        A["shaft"] = {"p0": p0, "p1": p1, "width": r4(width), "angle": round(ang, 1),
                      "edge": [[r4(ce / W), 0.0], [r4((me * 0.40 * H + ce) / W), 0.40]],
                      "at": [r4((mm * 0.20 * H + cc) / W), 0.20]}
        log(f"  figure: head {A['head']} (expected (0.41, 0.24)), palm {A['palm']} (expected ~(0.69, 0.76)), "
            f"shaft {A['shaft']} (expected (0.26, 0) -> (0.40, 0.40), ~57 deg)")
    return A


def palette(img, n=6, seed=3):
    px = img[::6, ::6].reshape(-1, 3)
    rng = np.random.default_rng(seed)
    c = px[rng.choice(len(px), n, replace=False)]
    for _ in range(25):
        d = ((px[:, None, :] - c[None, :, :]) ** 2).sum(axis=2)
        lab = d.argmin(axis=1)
        for i in range(n):
            if (lab == i).any():
                c[i] = px[lab == i].mean(axis=0)
    counts = np.bincount(lab, minlength=n)
    order = np.argsort(-counts)
    return [hexc(c[i]) for i in order]


# ------------------------------------------------------------------------------------------------------ static data
ALT = {
    "valley": "A wide green valley in morning light: a river winds through fields between pine-covered slopes toward "
              "far mountains under a towering white cloud. Pine branches and tall grass frame the left foreground.",
    "astronaut": "Above a sea of white cloud under a teal sky, a huge cratered planet with rings hangs high on the "
                 "right. On a small floating island of rock in the foreground, a figure in an orange suit stands "
                 "looking out.",
    "rome": "A view of Rome in warm afternoon light: a great triumphal arch of weathered stone stands across a sandy "
            "road, the curved wall of the ancient amphitheatre visible through and beside it. Travellers in long "
            "coats and cloaks stand and talk in the road; ruined arches and trees stand at the left.",
    "fuji": "A woodblock-style winter scene: snow-capped Mount Fuji rises over rolling white hills beneath a sky "
            "patterned with indigo waves. Cranes fly across the middle distance, and snow-laden pines with a gnarled "
            "branch fill the foreground.",
    "verdigris": "Four dark, long-nosed craft streak to the right over an emerald sea of cloud lined in yellow. A white "
                 "sun sets behind dark peaks on the right, where a distant flight of smaller craft crosses it.",
    "arch": "Under a deep ultramarine sky with a thin moon, a white marble stair climbs a green hillside scattered with "
            "red poppies to a lone stone arch beside a tall cypress at the top. Through the arch there is only sky.",
    "figure": "In near darkness, a gaunt figure draped in black looks upward into a shaft of light falling from the "
              "upper left, one hand on his chest and the other arm reaching out, palm open.",
    "dawn": "A wide green valley at dawn: a river winds through fields between pine-covered slopes toward far "
            "mountains under a towering cloud lit rose and gold. Pine branches and tall grass frame the left "
            "foreground.",
}

# One day of light. out = pow(max(c * gain + lift * (1 - c), 0), 1 / gamma), then mix(out, tint.rgb, tint.a);
# per channel, on sRGB-encoded values. Every number stays within 8 % of identity.
GRADE_FORMULA = ("c = pow(max(c * gain + lift * (1.0 - c), 0.0), 1.0 / gamma); c = mix(c, tint.rgb, tint.a); "
                 "per channel, sRGB-encoded 0..1, before grain and vignette")
GRADES = {
    "valley":    {"name": "warm morning", "lift": [0.012, 0.008, 0.0], "gamma": [1.0, 1.0, 0.99],
                  "gain": [1.03, 1.01, 0.97], "tint": [1.0, 0.89, 0.72, 0.03]},
    "astronaut": {"name": "neutral high light", "lift": [0.0, 0.004, 0.012], "gamma": [1.02, 1.02, 1.02],
                  "gain": [1.0, 1.0, 1.01], "tint": [0.85, 0.92, 0.95, 0.0]},
    "rome":      {"name": "warm noon", "lift": [0.015, 0.008, 0.0], "gamma": [1.02, 1.0, 0.98],
                  "gain": [1.04, 1.01, 0.95], "tint": [1.0, 0.85, 0.63, 0.03]},
    "fuji":      {"name": "cool afternoon", "lift": [0.0, 0.006, 0.018], "gamma": [0.99, 1.0, 1.02],
                  "gain": [0.97, 1.0, 1.04], "tint": [0.86, 0.91, 0.96, 0.03]},
    "verdigris": {"name": "none (the painting is the light)", "lift": [0.0, 0.0, 0.0], "gamma": [1.0, 1.0, 1.0],
                  "gain": [1.0, 1.0, 1.0], "tint": [0.0, 0.0, 0.0, 0.0]},
    "arch":      {"name": "blue hour", "lift": [0.0, 0.004, 0.02], "gamma": [0.97, 0.98, 1.0],
                  "gain": [0.94, 0.96, 1.02], "tint": [0.16, 0.22, 0.54, 0.04]},
    "figure":    {"name": "night", "lift": [0.0, 0.0, 0.006], "gamma": [0.97, 0.97, 0.96],
                  "gain": [0.97, 0.96, 0.95], "tint": [0.086, 0.075, 0.059, 0.04]},
    "dawn":      {"name": "rose-gold", "lift": [0.04, 0.02, 0.03], "gamma": [1.02, 0.98, 0.96],
                  "gain": [1.05, 0.98, 0.93], "tint": [0.953, 0.788, 0.659, 0.08]},
}


def stills_entry(leg):
    return {"land": {"l": f"stills/{leg}-land-l.webp", "s": f"stills/{leg}-land-s.webp"},
            "port": {"l": f"stills/{leg}-port-l.webp", "s": f"stills/{leg}-port-s.webp"},
            "graded": True, "type": leg in ("valley", "dawn")}


# ------------------------------------------------------------------------------------------------------- per leg
def process(leg, raw, check):
    cfg = LEGS[leg]
    W, H = cfg["l"]
    zs = cfg["z"]
    t0 = time.time()
    log(f"{leg}: frame L {W} x {H}, S {cfg['s'][0]} x {cfg['s'][1]}, planes {zs}")
    recuts = {}
    if cfg["src"] == "loggia":
        planes = load_loggia(leg, cfg)
    else:
        planes, src = load_raw(leg, cfg, raw)
        rng = np.random.default_rng(11)
        if leg == "rome":
            for k in zs:
                r = recut(planes, zs, k, src, leg, rng)
                recuts[k] = {"recut": bool(r[0]), "mad": round(r[1] * 255, 2), "offset": list(r[2]), "px": r[3],
                             "kept": r[4]} if isinstance(r, tuple) else {"recut": False}
            rome_fixes(planes, zs, W / 1344.0, check)
        else:
            for k in (2, 3, 4):
                r = recut(planes, zs, k, src, leg, rng)
                recuts[k] = {"recut": bool(r[0]), "mad": round(r[1] * 255, 2), "offset": list(r[2]), "px": r[3],
                             "kept": r[4]} if isinstance(r, tuple) else {"recut": False}
            for k in (0, 1):
                fit, b, a_ = colour_fit(planes, zs, k, src, leg)
                recuts[k] = {"recut": False, "colourFit": fit, "mad": round(b * 255, 2), "madAfter": round(a_ * 255, 2)}
            verdigris_fixes(planes)
    anchors = anchors_for(leg, planes, zs, cfg)
    for k, max_px in PINHOLES.get(leg, {}).items():
        n, c = fill_pinholes(planes, zs, k, max_px)
        log(f"  {leg} z{k}: filled {n} px of pinholes in {c} specks (hidden at rest, uncovered by the parallax)")

    entries = {}
    hole_info = {}
    for k in zs:
        rgb, a = planes[k]
        holes, bands, budget, budget_h = holes_and_budget(planes, zs, k)
        e = encode_plane(leg, k, rgb, a, cfg, opaque=(k == zs[0]))
        e = {"z": k, "name": NAMES[leg][k], **e}
        hp = os.path.join(ASSETS, "holes", f"{leg}-z{k}.png")
        if os.path.exists(hp):
            os.remove(hp)
        n = write_holes(hp, holes, bands, k, zs[0]) if k != zs[0] else None
        if n is not None:
            e["holes"] = f"holes/{leg}-z{k}.png"
        e["budget"] = budget
        e["budgetHoles"] = budget_h
        entries[k] = e
        hole_info[k] = int(holes.sum())
        log(f"  {leg} z{k} '{e['name']}': box {e['box']}, L {e['px']['l']} {e['kb']['l']} kB, S {e['px']['s']} "
            f"{e['kb']['s']} kB, holes {hole_info[k]} px at L{' (+ edge bands)' if n is not None else ''}, "
            f"budget {budget} (holes only {budget_h})")
    extra = {}
    if leg == "rome":
        soft_copies(leg, planes, zs, entries, cfg)
        extra["lines"] = line_maps(leg, planes, zs, cfg, check)
    if leg == "fuji":
        sp = fuji_sprites(planes, cfg, check)
        extra["sprites"] = sp.pop("sprites")      # fuji.sprites: one record per crane blob
        extra["atlas"] = sp                       # fuji.atlas: the sprite sheet's files, sizes and weights
    comp = composite(planes, zs)
    pal = palette(comp)
    if check:
        os.makedirs(check, exist_ok=True)
        Image.fromarray((np.clip(comp, 0, 1) * 255).astype(np.uint8)).save(os.path.join(check, f"{leg}-rest.jpg"),
                                                                          quality=88)
        check_images(leg, planes, zs, cfg, anchors, check)
        holes_check(leg, entries, cfg, check, comp)
    for e in entries.values():
        e.pop("_px_box", None)
    data = {
        "frame": {"l": list(cfg["l"]), "s": list(cfg["s"])},
        "planes": [entries[k] for k in zs],
        "anchors": anchors,
        "grade": {**GRADES[leg], "formula": GRADE_FORMULA},
        "stills": stills_entry(leg),
        "alt": ALT[leg],
        "palette": pal,
    }
    if recuts:
        data["source"] = {f"z{k}": v for k, v in recuts.items()}
    data.update(extra)
    log(f"{leg}: done in {time.time() - t0:.1f} s")
    return data, planes


def check_images(leg, planes, zs, cfg, anchors, check):
    W, H = cfg["l"]
    comp = composite(planes, zs)
    im = Image.fromarray((np.clip(comp, 0, 1) * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    red = (255, 40, 200)

    def pt(u, v, r=10, c=red):
        d.ellipse([u * W - r, v * H - r, u * W + r, v * H + r], outline=c, width=3)

    a = anchors
    if leg == "valley":
        s = a["shadow"]
        d.ellipse([(s["c"][0] - s["r"][0]) * W, (s["c"][1] - s["r"][1]) * H, (s["c"][0] + s["r"][0]) * W,
                   (s["c"][1] + s["r"][1]) * H], outline=red, width=3)
    elif leg == "astronaut":
        d.line([0, a["horizon"] * H, W, a["horizon"] * H], fill=red, width=2)
        pt(*a["lookout"])
        x, y, w, h = a["planet"]
        d.rectangle([x * W, y * H, (x + w) * W, (y + h) * H], outline=red, width=3)
    elif leg == "rome":
        x0, y0, x1, y1 = a["bay"]
        d.rectangle([x0 * W, y0 * H, x1 * W, y1 * H], outline=red, width=3)
        ex = [0.452, 0.53, 0.557, 0.90]
        d.rectangle([ex[0] * W, ex[1] * H, ex[2] * W, ex[3] * H], outline=(0, 255, 255), width=1)
        pt(*a["road"])
    elif leg == "fuji":
        pt(*a["fuji"])
    elif leg == "verdigris":
        s = a["sun"]
        cx, cy, r = s["c"][0] * W, s["c"][1] * H, s["r"] * W
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=red, width=3)
        d.line([(p[0] * W, p[1] * H) for p in a["peaks"]], fill=(0, 255, 255), width=3)
        for k, (x, y, w, h) in a["craft"].items():
            d.rectangle([x * W, y * H, (x + w) * W, (y + h) * H], outline=(255, 255, 0), width=2)
    elif leg == "arch":
        pt(*a["moon"], r=14)
        x0, y0, x1, y1 = a["arch"]
        d.rectangle([x0 * W, y0 * H, x1 * W, y1 * H], outline=red, width=3)
        d.line([(p[0] * W, p[1] * H) for p in a["slope"]], fill=(255, 255, 0), width=3)
    elif leg == "figure":
        pt(*a["head"], r=14)
        pt(*a["palm"], r=14)
        s = a["shaft"]
        d.line([s["p0"][0] * W, s["p0"][1] * H, s["p1"][0] * W, s["p1"][1] * H], fill=(255, 255, 0), width=3)
        d.line([s["edge"][0][0] * W, 0, s["edge"][1][0] * W, 0.4 * H], fill=(0, 255, 255), width=2)
        pt(*s["at"], r=8, c=(255, 255, 0))
    im.save(os.path.join(check, f"{leg}-anchors.jpg"), quality=85)
    if leg == "rome":
        # the amphitheatre fill check: z0 + z1, with z2-z4 at 25 %
        p2 = {k: [planes[k][0], planes[k][1] * (0.25 if k >= 2 else 1.0)] for k in zs}
        c2 = composite(p2, zs)
        Image.fromarray((np.clip(c2, 0, 1) * 255).astype(np.uint8)).save(os.path.join(check, "rome-amph-check.jpg"),
                                                                        quality=90)
        for k in zs:
            rgb, al = planes[k]
            mg = rgb * al[..., None] + np.array([1, 0, 1]) * (1 - al[..., None])
            Image.fromarray((np.clip(mg, 0, 1) * 255).astype(np.uint8)).save(
                os.path.join(check, f"rome-z{k}-plane.jpg"), quality=85)


def holes_check(leg, entries, cfg, check, comp):
    H, W = comp.shape[:2]
    tiles = []
    for k, e in entries.items():
        if "holes" not in e:
            continue
        m = np.asarray(Image.open(os.path.join(ASSETS, e["holes"])), dtype=np.float32) / 255
        m = resize(m, (W // 2, H // 2), Image.NEAREST)
        base = resize(comp, (W // 2, H // 2)) * 0.45
        base[m > 0.9] = [1, 0, 1]
        base[(m > 0.5) & (m <= 0.9)] = [0, 1, 1]
        img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8))
        ImageDraw.Draw(img).text((8, 8), f"{leg} z{k}", fill=(255, 255, 255))
        tiles.append(img)
    if tiles:
        w, h = tiles[0].size
        sheet = Image.new("RGB", (w * min(2, len(tiles)), h * ((len(tiles) + 1) // 2)))
        for i, t in enumerate(tiles):
            sheet.paste(t, ((i % 2) * w, (i // 2) * h))
        sheet.save(os.path.join(check, f"{leg}-holes.jpg"), quality=85)


# ------------------------------------------------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw", action="append", metavar="LEG=FOLDER",
                    help="a raw layered painting folder for rome or verdigris (repeatable)")
    ap.add_argument("--leg", action="append", choices=ORDER, help="only these legs (repeatable); default all")
    ap.add_argument("--check", help="write check images (composites, anchors, holes, amphitheatre, atlas) here")
    args = ap.parse_args()
    legs = args.leg or ORDER
    raw = dict(r.split("=", 1) for r in (args.raw or []))
    if any(LEGS[l]["src"] == "raw" and l not in raw for l in legs):
        sys.exit("planes.py: give --raw rome=<folder> and --raw verdigris=<folder>")
    if args.check:
        os.makedirs(args.check, exist_ok=True)
    path = os.path.join(ASSETS, "legs.json")
    data = json.load(open(path)) if os.path.exists(path) else {}
    for leg in legs:
        d, planes = process(leg, raw, args.check)
        d = plain(d)
        data[leg] = d
        if leg == "valley":
            dawn = json.loads(json.dumps(d))
            dawn["uses"] = "valley"
            dawn["grade"] = {**GRADES["dawn"], "formula": GRADE_FORMULA}
            dawn["stills"] = stills_entry("dawn")
            dawn["alt"] = ALT["dawn"]
            dawn["palette"] = data.get("dawn", {}).get("palette", d["palette"])
            data["dawn"] = dawn
    ordered = {k: data[k] for k in ORDER + ["dawn"] if k in data}
    write_json(path, ordered)
    if args.check:
        with open(os.path.join(args.check, "planes-log.txt"), "w") as f:
            f.write("\n".join(LOG) + "\n")
    log(f"wrote {path}")


def write_json(path, data):
    """Readable JSON: objects indented, short arrays of numbers on one line."""
    s = json.dumps(data, indent=1, ensure_ascii=False)
    import re
    s = re.sub(r"\[\s+([-0-9.e,\s]+?)\s+\]", lambda m: "[" + " ".join(m.group(1).split()) + "]", s)
    s = re.sub(r"\[\s+(\[[^\[\]]*\](?:,\s+\[[^\[\]]*\])*)\s+\]",
               lambda m: "[" + re.sub(r",\s+\[", ", [", m.group(1)) + "]", s)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(s + "\n")
    os.replace(tmp, path)


if __name__ == "__main__":
    main()
