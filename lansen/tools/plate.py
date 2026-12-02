"""Cut the Lansen hero painting out of the design shot (tools/shot.webp, 2000 x 1155).

    python3 lansen/tools/plate.py

Writes into lansen/assets/img/:
  meadow.webp, meadow-1280.webp   the painting with the shot's type, logo and buttons painted out (the page sets them live)
  meadow-data.png                 what the hero shader needs to know about each pixel, at half size:
                                    R  depth         0 far (the sky, the horizon) .. 1 near (the irises at the foot)
                                    G  water         the river
                                    B  sway          how much it moves in the wind (grass, flowers, leaves; not deer)
                                  (no alpha: browsers premultiply it on decode and the colour under a zero alpha is lost;
                                   the shader finds the violet irises from the painting's own colour instead)

Needs Pillow and numpy only.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "img"
OUT.mkdir(parents=True, exist_ok=True)

shot = np.asarray(Image.open(HERE / "shot.webp").convert("RGB")).astype(np.float32)
H, W, _ = shot.shape  # 1155, 2000


def dilate(mask, r):
    img = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.MaxFilter(r * 2 + 1))) > 127


def _box(a, r, axis):
    """Box blur of radius r along one axis (edges clamped), through a running sum."""
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(a, r):
    """Approximate Gaussian blur (three box passes each way) of a 2D float array."""
    k = max(1, int(round(r * 0.8)))
    out = a.astype(np.float32)
    for _ in range(3):
        out = _box(_box(out, k, 0), k, 1)
    return out


def inpaint(img, mask, iters=900):
    """Fill the masked pixels by diffusion from their surroundings (harmonic fill).
    Starts from a row-wise interpolation so it converges fast and keeps horizontal structure."""
    out = img.copy()
    ys, xs = np.where(mask)
    if len(ys) == 0:
        return out
    y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3
    sub = out[y0:y1, x0:x1].copy()
    m = mask[y0:y1, x0:x1]
    for y in range(sub.shape[0]):
        row_m = m[y]
        if not row_m.any():
            continue
        known = np.where(~row_m)[0]
        for c in range(3):
            sub[y, row_m, c] = np.interp(np.where(row_m)[0], known, sub[y, known, c])
    for _ in range(iters):
        avg = (np.roll(sub, 1, 0) + np.roll(sub, -1, 0) + np.roll(sub, 1, 1) + np.roll(sub, -1, 1)) / 4
        sub[m] = avg[m]
    out[y0:y1, x0:x1] = sub
    return out


def rows_fill(img, x0, x1, y0, y1, band=6):
    """Fill a rectangle row by row, interpolating between the mean colour of a band just left and just right of it.
    The rectangle's background is horizontal (sky into the horizon), so this keeps it straight and sharp."""
    out = img.copy()
    for y in range(y0, y1):
        left = img[y, x0 - band:x0].mean(0)
        right = img[y, x1:x1 + band].mean(0)
        t = np.linspace(0, 1, x1 - x0)[:, None]
        out[y, x0:x1] = left * (1 - t) + right * t
    return out


# ── 1. Paint out the type, the logo and the sign-in button (all on white fog) ──
lum_dev = 255 * 3 - shot.sum(2)
text_mask = np.zeros((H, W), bool)
for (x0, y0, x1, y1) in [
    (700, 236, 1305, 512),   # headline + subtitle
    (30, 30, 185, 85),       # logo
    (1830, 20, 1970, 95),    # sign in
]:
    box = np.zeros((H, W), bool)
    box[y0:y1, x0:x1] = True
    text_mask |= box & (lum_dev > 6)
text_mask = dilate(text_mask, 4)
plate = inpaint(shot, text_mask)

# ── 2. The Start Building button and its glow sit on the sky just above the horizon ──
plate = rows_fill(plate, 862, 1140, 524, 619)
# soften the seams the row fill leaves at its top and bottom
seam = np.zeros((H, W), bool)
seam[521:527, 860:1142] = True
seam[616:622, 860:1142] = True
plate = inpaint(plate, seam, 200)

# ── 3. A little of the painting's own grain back over the filled areas, so they don't read as flat ──
rng = np.random.default_rng(7)
filled = dilate(text_mask, 2)
filled[524:619, 862:1140] = True
grain = rng.normal(0, 0.9, (H, W, 1)).astype(np.float32)
plate = np.where(filled[..., None], plate + grain, plate)
plate = np.clip(plate, 0, 255)

img = Image.fromarray(plate.round().astype(np.uint8))
img.save(OUT / "meadow.webp", quality=90, method=6)
img.resize((1280, round(1280 * H / W)), Image.LANCZOS).save(OUT / "meadow-1280.webp", quality=86, method=6)

# ── 4. The data map ──
p = plate / 255.0
r, g, b = p[..., 0], p[..., 1], p[..., 2]
mx = p.max(2)
mn = p.min(2)
sat = (mx - mn) / np.maximum(mx, 1e-3)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
v = yy / H
u = xx / W

HORIZON = 600 / H  # the far edge of the meadow at the centre

# water: the river runs cyan (far, pale) to blue (near): green and blue both clearly above red, never the violet of
# the irises (where red is above green) nor the grass (where blue is below green); only below the horizon
water = ((g > r + 0.05) & (b > r + 0.10) & (b > g - 0.06) & (v > (628 / H))).astype(np.float32)
# ... and only inside a loose band round the river's course (x at each height, from the shot), which keeps out the
# blue-lit leaves on the right and the bluest petals of the irises
course = [(650, 1080, 270), (700, 900, 270), (760, 740, 210), (800, 720, 190), (840, 800, 210), (900, 1000, 270),
          (980, 1300, 310), (1060, 1600, 350), (1155, 1900, 390)]
cy = np.array([c[0] for c in course], np.float32)
cx = np.interp(yy[:, 0], cy, np.array([c[1] for c in course], np.float32))[:, None]
cw = np.interp(yy[:, 0], cy, np.array([c[2] for c in course], np.float32))[:, None]
water *= (np.abs(xx - cx) < cw).astype(np.float32)
water = blur(water, 2.0)
water = np.clip((water - 0.35) * 2.2, 0, 1)  # drop specks, keep the stream
water = blur(water, 1.2)

# irises / violet flowers: blue over green, red above green
bloom = ((b > g + 0.18) & (r > g - 0.02) & (sat > 0.25) & (v > HORIZON)).astype(np.float32)
bloom = np.clip(blur(bloom, 1.5) * 1.4, 0, 1)

# vegetation: green-dominant
green = ((g > r) & (g > b - 0.02) & (sat > 0.18)).astype(np.float32)
green = blur(green, 1.2)

# depth: far at the horizon, near at the foot; the trees down both edges come forward
ground = np.clip((v - HORIZON) / (1 - HORIZON), 0, 1) ** 0.85
edge = np.clip((np.abs(u - 0.5) - 0.30) / 0.2, 0, 1)
trees = edge * np.clip(1 - (v - 0.15) / 0.75, 0, 1) * (green > 0.3)
depth = np.maximum(ground, trees * 0.55 + ground * 0.45)
depth = np.where(v < HORIZON, np.maximum(trees * 0.5, 0), depth)
depth = np.maximum(depth, bloom * np.clip(ground + 0.15, 0, 1))  # flowers stand just in front of their grass
depth = blur(depth, 6)

# sway: grass and flowers more the nearer they are; leaves a little; deer, river, sky not at all
sway = np.clip(np.maximum(green, bloom) * (0.25 + 0.75 * ground) + trees * 0.35, 0, 1)
sway *= 1 - water
for (x0, y0, x1, y1) in [(450, 570, 520, 650), (1480, 575, 1630, 725)]:  # the two deer
    box = np.zeros((H, W), np.float32)
    box[y0:y1, x0:x1] = 1
    sway *= 1 - blur(box, 8)
sway = blur(sway, 2)

data = np.stack([depth, water, sway, bloom], -1)
data = (np.clip(data, 0, 1) * 255).round().astype(np.uint8)
Image.fromarray(data[..., :3], "RGB").resize((W // 2, H // 2), Image.LANCZOS).save(OUT / "meadow-data.png", optimize=True)

# previews of each channel for checking (not published: they go to tools/)
prev = HERE / "previews"
prev.mkdir(exist_ok=True)
for i, name in enumerate(["depth", "water", "sway", "bloom"]):
    Image.fromarray(data[..., i]).resize((W // 2, H // 2)).save(prev / f"{name}.png")
print("plate:", img.size, "data:", (W // 2, H // 2))
