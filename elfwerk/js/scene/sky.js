import { P, mix } from "./color.js";
import { bayer, rng } from "./noise.js";
import { HY, W } from "./geometry.js";
import { Layer } from "./layer.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** A band of the sky palette at t ∈ [0, 1] (zenith → horizon), dithered only where two bands meet. */
function skyAt(x, y, t) {
  const bands = P.sky;
  const idx = clamp(t, 0, 1) * (bands.length - 1);
  const i = Math.min(bands.length - 2, Math.floor(idx));
  const f = idx - i;
  const edge = clamp((f - 0.7) * 5 + 0.5, 0, 1); // most of a band is flat; its last third dithers into the next
  return bayer(x, y) < edge ? bands[i + 1] : bands[i];
}

export function drawSky(L) {
  const bottom = HY + 12;
  for (let y = 0; y < bottom; y++) {
    const ty = y / (HY + 4);
    for (let x = 0; x < W; x++) {
      // more bands near the horizon, and a warm glow low in the west where the sun is
      let t = Math.pow(ty, 2.1);
      const gx = (x + 120) / 700;
      const gy = (HY - y) / 260;
      const glow = Math.max(0, 1 - Math.sqrt(gx * gx + gy * gy * 2.2));
      t += glow * 0.12;
      L.px(x, y, skyAt(x, y, t));
    }
  }
}

// ── Clouds: soft late-summer cumulus, each a cluster of blobs with a flat, shaded base; lit from the upper left.
export const CLOUDS = [
  // a long, low bank lying on the Jura in the west
  { x: 40, y: 268, w: 230, h: 14, blobs: 16, seed: 3, flat: true },
  { x: 330, y: 282, w: 110, h: 8, blobs: 9, seed: 8, flat: true },
  // fair-weather heaps, in the band of sky every screen shows
  { x: 668, y: 216, w: 104, h: 26, blobs: 8, seed: 11 },
  { x: 880, y: 236, w: 82, h: 18, blobs: 7, seed: 21 },
  { x: 150, y: 228, w: 96, h: 20, blobs: 7, seed: 31 },
  { x: 404, y: 238, w: 58, h: 11, blobs: 5, seed: 41 },
  { x: 960, y: 262, w: 90, h: 12, blobs: 8, seed: 51, flat: true },
  // and higher, for tall screens
  { x: 520, y: 150, w: 90, h: 20, blobs: 7, seed: 61 },
  { x: 250, y: 120, w: 70, h: 14, blobs: 6, seed: 71 },
];

/** A cloud's puffs, its base row and its density at a pixel (the evening lights the same clouds again, evening.js). */
export function cloudField(c) {
  const r = rng(c.seed * 7919);
  const blobs = [];
  const base = c.y + c.h;
  for (let i = 0; i < c.blobs; i++) {
    const u = (i + 0.5) / c.blobs;
    // heaped in the middle, lower towards the ends
    const hump = Math.pow(Math.sin(u * Math.PI), c.flat ? 0.4 : 0.8);
    const ry = c.h * (c.flat ? r.range(0.45, 0.7) : r.range(0.5, 0.75)) * (0.45 + hump * 0.7);
    const rx = ry * (c.flat ? r.range(2.2, 3.2) : r.range(1.1, 1.5));
    blobs.push({ x: c.x + u * c.w + r.range(-4, 4), y: base - ry * r.range(0.55, 0.85), rx, ry });
  }
  // a second tier of puffs on the tallest heaps
  if (!c.flat) {
    for (let i = 0; i < 3; i++) {
      const u = r.range(0.3, 0.7);
      const ry = c.h * r.range(0.3, 0.42);
      blobs.push({ x: c.x + u * c.w, y: base - c.h * r.range(0.75, 0.95), rx: ry * 1.2, ry });
    }
  }
  /** The puff a pixel belongs to (the one it lies deepest inside), and how deep. */
  const density = (x, y) => {
    let d = 0;
    let which = null;
    for (const b of blobs) {
      const dx = (x - b.x) / b.rx;
      const dy = (y - b.y) / b.ry;
      const v = 1 - dx * dx - dy * dy;
      if (v > d) {
        d = v;
        which = b;
      }
    }
    density.blob = which;
    return d;
  };
  return { blobs, base, density };
}

export function drawCloud(L, c, ox = 0, oy = 0) {
  const { base, density } = cloudField(c);
  const x0 = Math.floor(c.x - c.w * 0.3);
  const x1 = Math.ceil(c.x + c.w * 1.3);
  const y0 = Math.floor(c.y - c.h * 1.2);
  const tones = [P.cloudShade, P.cloudMid, P.cloud, P.cloudLit];
  for (let y = y0; y < base; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = density(x, y);
      if (d <= 0) continue;
      // each puff is lit on its upper left and turns grey towards its lower right
      const b = density.blob;
      const nx = (x + 0.5 - b.x) / b.rx;
      const ny = (y + 0.5 - b.y) / b.ry;
      const light = -nx * 0.55 - ny * 0.85 + (bayer(x, y) - 0.5) * 0.22;
      let tone = light > 0.5 ? 3 : light > -0.05 ? 2 : light > -0.5 ? 1 : 0;
      const fromBase = base - y;
      if (fromBase <= 1) tone = 0;
      else if (fromBase <= 3) tone = Math.min(tone, 1);
      let col = tones[tone];
      const haze = clamp((y - 200) / 150, 0, 0.5);
      if (haze > 0) col = mix(col, P.sky[P.sky.length - 3], haze);
      L.px(x + ox, y + oy, col);
    }
  }
}

/**
 * Each cloud painted once into a sprite of its own, so it can drift over the sky behind the land. `speed` is in world
 * pixels a second, eastwards with the westerly wind: the low banks on the Jura barely move, the high heaps go faster.
 */
export function cloudSprites() {
  return CLOUDS.map((c) => {
    const x0 = Math.floor(c.x - c.w * 0.3);
    const x1 = Math.ceil(c.x + c.w * 1.3);
    const y0 = Math.floor(c.y - c.h * 1.2);
    const y1 = Math.ceil(c.y + c.h);
    const L = new Layer(x1 - x0 + 1, y1 - y0 + 1);
    drawCloud(L, c, -x0, -y0);
    const speed = c.flat ? 0.12 + (c.seed % 5) * 0.02 : 0.32 + ((c.seed * 7) % 10) * 0.035 + Math.max(0, 230 - c.y) * 0.004;
    return { L, x: x0, y: y0, speed };
  });
}
