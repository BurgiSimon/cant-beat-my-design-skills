#!/usr/bin/env python3
"""Wend: the stills, composited from the processed planes and each leg's layout (never from a source picture).

    python3 -I wend/tools/stills.py --leg valley [--leg rome ...]     the named legs' stills
    python3 -I wend/tools/stills.py --all                             every leg's (valley, astronaut, rome, fuji,
                                                                      verdigris, arch, figure, dawn)
    python3 -I wend/tools/stills.py --leg fuji --preview 390x844 --out /some/scratch/fuji-390.jpg
                                                                      one viewport, for tuning a layout by eye
    python3 -I wend/tools/stills.py --og                              assets/img/og.jpg (1200 x 630, the valley
                                                                      still with WEND, for link previews)
    options: --notype (leave the type plane out), --type (draw it on a preview of any leg), --nograde,
             --tier l|s (the planes drawn; default l)

Writes assets/stills/<leg>-<land|port>-<l|s>.webp (WebP q78): landscape at the frame size (S 1280 wide), portrait at
1080 x 1920 (S 720 x 1280). Only valley and dawn carry their type plane (WEND), drawn with PIL from tools/archivo-x125.ttf
(the Archivo X instance: Archivo at wdth 125, wght kept). Dawn is the valley in the dawn grade. Every still is graded
with its leg's grade (legs.json), without grain or vignette; the valley and dawn carry the ship's shadow.

The layout engine here is the one the stage uses (assets/layouts/<leg>.json; see README.md):
- cover fit: scale k = max(Vw / Fw, Vh / Fh) x zoom; the frame's focus (uv) goes to the viewport centre, then the
  frame is clamped so it covers the viewport;
- per plane, frame space ({dx, dy, s | sx, sy, pivot}: scaled about pivot (frame uv at rest; default the box centre),
  then offset by dx, dy frame units) or view space ({view: {at: [x, y] viewport fractions, anchor: [u, v] in the
  plane's box, w | h fraction of the viewport width | height}}), or {hide: true}; {flip: true} mirrors a plane in u;
- the type block: x0, x1 the ink extent of the widest line, baseline the first line's alphabetic baseline, in frame uv,
  or in viewport fractions under "view"; lines below the first are `leading` x the font size apart; colours run from
  the first line's cap top to the last line's baseline; `after` is the plane the type is drawn in front of.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
ASSETS = os.path.join(SITE, "assets")
FONT = os.path.join(HERE, "archivo-x125.ttf")
LEGS = ["valley", "astronaut", "rome", "fuji", "verdigris", "arch", "figure", "dawn"]
TYPED = {"valley", "dawn"}
PORT = {"l": (1080, 1920), "s": (720, 1280)}
QUALITY = 78


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def load_json(p):
    with open(p) as f:
        return json.load(f)


# ------------------------------------------------------------------------------------------------------ layout
def side_of(layout, vw, vh):
    """The active composition: "port" when the viewport aspect is < 0.8 (and the layout has one)."""
    port = vw / vh < 0.8
    side = (layout.get("port") if port else None) or layout.get("land") or {}
    land = layout.get("land") or {}
    return ("port" if port and layout.get("port") else "land"), side, land


def cover(side, F, V):
    """Scale and origin of the drawn frame. F: frame px (any tier), V: viewport px."""
    (fw, fh), (vw, vh) = F, V
    k = max(vw / fw, vh / fh) * side.get("zoom", 1.0)
    dw, dh = fw * k, fh * k
    fu, fv = side.get("focus", [0.5, 0.5])

    def clamp(o, d, v):
        lo, hi = min(v - d, 0.0), max(v - d, 0.0)
        return min(max(o, lo), hi)

    ox = clamp(vw / 2 - fu * dw, dw, vw)
    oy = clamp(vh / 2 - fv * dh, dh, vh)
    return k, (ox, oy), (dw, dh)


def plane_rect(box, spec, F, V, origin, D):
    """CSS-px rectangle [x, y, w, h] of a plane's texture box, and whether it is mirrored."""
    (fw, fh), (vw, vh) = F, V
    (ox, oy), (dw, dh) = origin, D
    x, y, w, h = box
    if "view" in spec:
        v = spec["view"]
        aspect = (w * fw) / (h * fh)
        if "w" in v:
            pw = v["w"] * vw
            ph = pw / aspect
        else:
            ph = v["h"] * vh
            pw = ph * aspect
        au, av = v.get("anchor", [0.5, 0.5])
        ax, ay = v.get("at", [0.5, 0.5])
        return [ax * vw - au * pw, ay * vh - av * ph, pw, ph], bool(spec.get("flip"))
    s = spec.get("s", 1.0)
    sx, sy = spec.get("sx", s), spec.get("sy", s)
    pu, pv = spec.get("pivot", [x + w / 2, y + h / 2])
    px, py = ox + pu * dw, oy + pv * dh
    rx, ry = ox + x * dw, oy + y * dh
    rx = px + (rx - px) * sx
    ry = py + (ry - py) * sy
    rx += spec.get("dx", 0.0) * dw
    ry += spec.get("dy", 0.0) * dh
    return [rx, ry, w * dw * sx, h * dh * sy], bool(spec.get("flip"))


def type_block(side, land):
    """The type block of a side, inheriting text, weight, colours, alpha and haze from the landscape block."""
    t = dict(land.get("type") or {})
    st = side.get("type")
    if st is None:
        return t or None
    if side is land:
        return t
    for k in ("x0", "x1", "baseline", "view"):
        t.pop(k, None)
    t.update(st)
    return t


# ------------------------------------------------------------------------------------------------------ drawing
def premul(img):
    a = np.asarray(img.convert("RGBA"), np.float32) / 255
    a[..., :3] *= a[..., 3:4]
    return a


def draw_plane(canvas, tex, rect, flip, shade=None):
    """Composite a premultiplied texture into the canvas at a CSS-px rect (Lanczos resample, then paste)."""
    vh, vw = canvas.shape[:2]
    x, y, w, h = rect
    iw, ih = max(1, int(round(w))), max(1, int(round(h)))
    ix, iy = int(round(x)), int(round(y))
    # only the part of the rect that lands on the canvas is resampled
    x0, y0 = max(ix, 0), max(iy, 0)
    x1, y1 = min(ix + iw, vw), min(iy + ih, vh)
    if x1 <= x0 or y1 <= y0:
        return
    th, tw = tex.shape[:2]
    if flip:
        tex = tex[:, ::-1]
    # source window in texture px for the visible part
    sx0, sx1 = (x0 - ix) / iw * tw, (x1 - ix) / iw * tw
    sy0, sy1 = (y0 - iy) / ih * th, (y1 - iy) / ih * th
    out = np.zeros((y1 - y0, x1 - x0, 4), np.float32)
    for c in range(4):
        im = Image.fromarray(tex[..., c], "F")
        out[..., c] = np.asarray(im.resize((x1 - x0, y1 - y0), Image.LANCZOS, box=(sx0, sy0, sx1, sy1)), np.float32)
    out[..., 3] = np.clip(out[..., 3], 0, 1)
    out[..., :3] = np.clip(out[..., :3], 0, out[..., 3:4])
    if shade is not None:
        out[..., :3] *= shade(x0, y0, x1, y1)[..., None]
    a = out[..., 3:4]
    canvas[y0:y1, x0:x1] = out[..., :3] + canvas[y0:y1, x0:x1] * (1 - a)


def ink_metrics(font, text):
    """Ink box of a line at the font's size, relative to the origin on the alphabetic baseline (rendered, not the
    advance box PIL's getbbox gives)."""
    l, t, r, b = font.getbbox(text, anchor="ls")
    pad = int(font.size * 0.2) + 4
    im = Image.new("L", (int(r - l) + 2 * pad, int(b - t) + 2 * pad))
    ImageDraw.Draw(im).text((pad - l, pad - t), text, font=font, fill=255, anchor="ls")
    a = np.asarray(im) > 0
    xs, ys = np.nonzero(a.any(0))[0], np.nonzero(a.any(1))[0]
    ox, oy = pad - l, pad - t
    return xs.min() - ox, xs.max() + 1 - ox, ys.min() - oy, ys.max() + 1 - oy


def draw_type(canvas, t, F, V, origin, D, ss=2):
    """The type plane: Archivo X at t.weight, ink spanning x0-x1, on the baseline; vertical gradient, haze, alpha.
    Sized as js/sky/type.js typeGeometry does: by x0-x1 (the widest line's ink), else by "cap" (the cap height, frame
    v or viewport fraction), else at 0.1 of the frame (or viewport) height; x0 defaults to 0.1, baseline to 0.5."""
    vh, vw = canvas.shape[:2]
    (ox, oy), (dw, dh) = origin, D
    lines = t.get("lines") or [t.get("text", "")]
    if "view" in t:
        src, X, Y, span = t["view"], (lambda u: u * vw), (lambda q: q * vh), vh
    else:
        src, X, Y, span = t, (lambda u: ox + u * dw), (lambda q: oy + q * dh), dh
    X0, B = X(src.get("x0", 0.1)), Y(src.get("baseline", 0.5))
    font = ImageFont.truetype(FONT, 1000)
    font.set_variation_by_axes([float(t.get("weight", 700))])
    widths = [ink_metrics(font, ln) for ln in lines]
    widest = max(max(m[1] - m[0] for m in widths), 1)
    if src.get("x1") is not None:
        size1 = (X(src["x1"]) - X0) / widest * 1000
    elif src.get("cap") is not None:
        size1 = src["cap"] * span / max(1, -ink_metrics(font, "H")[2]) * 1000
    else:
        size1 = 0.1 * span
    X1 = X0 + widest * size1 / 1000
    size = size1 * ss
    font = ImageFont.truetype(FONT, size)
    font.set_variation_by_axes([float(t.get("weight", 700))])
    lead = t.get("leading", 1.0) * size
    align = t.get("align", "center")
    W, H = vw * ss, vh * ss
    mask = Image.new("L", (W, H))
    d = ImageDraw.Draw(mask)
    tops, base_last = [], None
    for i, ln in enumerate(lines):
        il, ir, it, ib = ink_metrics(font, ln)
        by = B * ss + i * lead
        if align == "left":
            x = X0 * ss - il
        elif align == "right":
            x = X1 * ss - ir
        else:
            x = (X0 + X1) / 2 * ss - (il + ir) / 2
        d.text((x, by), ln, font=font, fill=255, anchor="ls")
        cap = -ink_metrics(font, "H")[2]
        tops.append(by - cap)
        base_last = by
    mask = mask.resize((vw, vh), Image.LANCZOS) if ss != 1 else mask
    m = np.clip(np.asarray(mask, np.float32) / 255, 0, 1)
    c0, c1 = hexc(t["colors"][0]), hexc(t["colors"][-1])
    yy = (np.arange(vh, dtype=np.float32) * ss - tops[0]) / max(1.0, base_last - tops[0])
    g = np.clip(yy, 0, 1)[:, None, None]
    col = c0[None, None] * (1 - g) + c1[None, None] * g
    if t.get("haze"):
        col = col * (1 - t["haze"]) + hexc(t.get("hazeColor", "#FFFFFF"))[None, None] * t["haze"]
    a = (m * t.get("alpha", 1.0))[..., None]
    canvas[:] = col * a + canvas * (1 - a)


def grade(img, g):
    if not g:
        return img
    c = img * np.array(g["gain"], np.float32) + np.array(g["lift"], np.float32) * (1 - img)
    c = np.power(np.maximum(c, 0), 1 / np.array(g["gamma"], np.float32))
    tint = np.array(g["tint"], np.float32)
    return np.clip(c * (1 - tint[3]) + tint[:3] * tint[3], 0, 1)


def shadow_fn(anchor, rect, box, flip):
    """The ship's shadow on a plane: darkens by anchor.k inside a soft ellipse fixed in the plane's own frame uv."""
    cu, cv = anchor["c"]
    ru, rv = anchor["r"]
    soft, k = anchor.get("soft", 0.35), anchor.get("k", 0.22)
    rx, ry, rw, rh = rect
    bx, by, bw, bh = box

    def f(x0, y0, x1, y1):
        xs = (np.arange(x0, x1) + 0.5 - rx) / rw
        if flip:
            xs = 1 - xs
        u = bx + xs * bw
        v = by + (np.arange(y0, y1) + 0.5 - ry) / rh * bh
        d = np.sqrt(((u[None, :] - cu) / ru) ** 2 + ((v[:, None] - cv) / rv) ** 2)
        t = np.clip((d - (1 - soft)) / soft, 0, 1)
        m = 1 - t * t * (3 - 2 * t)
        return (1 - k * m).astype(np.float32)

    return f


def render(leg, legs, layout, V, tier="l", with_type=True, with_grade=True):
    data = legs[leg]
    src = legs[data["uses"]] if data.get("uses") else data
    F = tuple(src["frame"][tier])
    vw, vh = V
    name, side, land = side_of(layout, vw, vh)
    _, origin, D = cover(side, F, V)
    canvas = np.zeros((vh, vw, 3), np.float32)
    t = type_block(side, land) if with_type else None
    anchor = src.get("anchors", {}).get("shadow")
    for p in sorted(src["planes"], key=lambda p: p["z"]):
        spec = (side.get("planes") or {}).get(str(p["z"]), {})
        if not spec.get("hide"):
            tex = premul(Image.open(os.path.join(ASSETS, p["files"][tier])))
            rect, flip = plane_rect(p["box"], spec, F, V, origin, D)
            shade = shadow_fn(anchor, rect, p["box"], flip) if anchor and p["z"] in anchor.get("on", []) else None
            draw_plane(canvas, tex, rect, flip, shade)
        if t and t.get("after", 0) == p["z"]:
            draw_type(canvas, t, F, V, origin, D)
    if with_grade:
        canvas = grade(canvas, data.get("grade"))
    return name, canvas


def to_image(c):
    return Image.fromarray((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--leg", action="append", default=[])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--preview")
    ap.add_argument("--out")
    ap.add_argument("--tier", default="l")
    ap.add_argument("--notype", action="store_true")
    ap.add_argument("--type", action="store_true", help="draw the type plane on a preview of any leg")
    ap.add_argument("--nograde", action="store_true")
    ap.add_argument("--og", action="store_true", help="write assets/img/og.jpg (1200 x 630, the valley with WEND)")
    a = ap.parse_args()
    legs = load_json(os.path.join(ASSETS, "legs.json"))
    names = LEGS if a.all else a.leg
    if a.og:
        layout = load_json(os.path.join(ASSETS, "layouts", "valley.json"))
        _, c = render("valley", legs, layout, (1200, 630), "l", True, True)
        os.makedirs(os.path.join(ASSETS, "img"), exist_ok=True)
        p = os.path.join(ASSETS, "img", "og.jpg")
        to_image(c).save(p, quality=84, optimize=True, progressive=True)
        print(f"og: 1200 x 630 -> img/og.jpg {os.path.getsize(p) / 1024:.1f} kB")
    if not names and not a.og:
        ap.error("name a --leg or use --all")
    for leg in names:
        data = legs[leg]
        lay_leg = data.get("uses") or leg
        layout = load_json(os.path.join(ASSETS, "layouts", f"{lay_leg}.json"))
        typed = (leg in TYPED or (a.type and a.preview)) and not a.notype
        if a.preview:
            w, h = (int(v) for v in a.preview.lower().split("x"))
            side, c = render(leg, legs, layout, (w, h), a.tier, typed, not a.nograde)
            out = a.out or f"{leg}-{w}x{h}.jpg"
            to_image(c).save(out, quality=90)
            print(f"{leg}: {side} composition at {w} x {h} -> {out}")
            continue
        src = legs[data["uses"]] if data.get("uses") else data
        os.makedirs(os.path.join(ASSETS, "stills"), exist_ok=True)
        fl = tuple(src["frame"]["l"])
        sizes = {("land", "l"): fl, ("land", "s"): (1280, round(1280 * fl[1] / fl[0])),
                 ("port", "l"): PORT["l"], ("port", "s"): PORT["s"]}
        for (orient, tier), V in sizes.items():
            side, c = render(leg, legs, layout, V, "l", typed, not a.nograde)
            p = os.path.join(ASSETS, "stills", f"{leg}-{orient}-{tier}.webp")
            to_image(c).save(p, "WEBP", quality=QUALITY, method=6)
            print(f"{leg}: {orient} {tier} {V[0]} x {V[1]} ({side} composition{', with its type' if typed else ''}) "
                  f"-> stills/{os.path.basename(p)} {os.path.getsize(p) / 1024:.1f} kB")


if __name__ == "__main__":
    sys.exit(main())
