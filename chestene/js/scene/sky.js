import { mix } from "./color.js";
import { bayer, rng } from "./noise.js";
import { W, clamp } from "./geometry.js";
import { Layer } from "./layer.js";
import { S } from "./season.js";

// The sky over the Rain, looking south-south-east in the afternoon: deep blue at the top left, paler and warmer
// towards the sun, which stands low on the right, behind the frame. It is painted on its own, a gradient in flat bands
// that dither only where two bands meet, warming into the season's glow low on the right; each cloud is a sprite of
// its own, so the clouds can drift and the weather can swap them later without touching the land.

const HORIZON = 246; // the sky's palest band: the foot of the Alps, behind the hills
const GLOW = { spring: 0.5, summer: 0.45, autumn: 0.7, winter: 0.75 }; // how strongly the low sun warms the haze

/**
 * The season's sky: flat bands from the zenith to the horizon, each dithering into the next over its last third. The
 * weather (js/live/weather.js) paints its own skies the same way, with its own bands, glow and strength of the glow.
 */
export function drawSky(L, bands = S.sky, glow = S.glow, strength = GLOW[S.key]) {
  const n = bands.length - 1;
  const last = Math.min(L.h, HORIZON + 70); // below this the land covers every column
  // every band's colour warmed by the glow in its six steps, worked out once
  const glowed = bands.map((c) => Array.from({ length: 7 }, (_, k) => mix(c, glow, k / 6)));
  for (let y = 0; y < last; y++) {
    const ty = y / HORIZON;
    const base = Math.pow(clamp(ty, 0, 1.2), 1.6) - 0.02;
    const pale = 0.2 * (1 - ty * 0.4);
    const row = y * L.w;
    for (let x = 0; x < W; x++) {
      const toSun = x / W; // the sun is on the right: the sky pales towards it, and the left keeps its deep blue
      // behind the Alps the air is a little deeper, so their sunlit snow stands out white against it
      const behind = x > 560 && y > 184 ? clamp((y - 184) / 24, 0, 1) * clamp((x - 560) / 80, 0, 1) : 0;
      const idx = clamp(base + (toSun - 0.3) * pale - 0.14 * behind, 0, 1) * n;
      const i = Math.min(n - 1, Math.floor(idx));
      // each band dithers into the next over the second half of its rows, in the Bayer's sixteen steps
      const edge = clamp((idx - i - 0.45) / 0.55, 0, 1);
      const b = bayer(x, y);
      const band = b < edge ? i + 1 : i;
      // the glow: low on the right, the light the sun throws across the haze, warmest when the sun is lowest
      let k = 0;
      if (ty > 0.45 && x > 320) {
        const g = Math.min(1.2, (ty - 0.45) / 0.55) ** 2 * Math.min(1, (x - 320) / 600) * strength * (1 - 0.6 * behind);
        k = Math.min(6, Math.floor((g + b * 0.12) * 6));
      }
      L.d[row + x] = k > 0 ? glowed[band][k] : bands[band];
    }
  }
  for (let y = last; y < L.h; y++) L.d.copyWithin(y * L.w, (last - 1) * L.w, last * L.w);
}

// ── Clouds. Each season has its own: April heaps and a shower drifting away east over the Chilchban, July towers
// building over the Oberland (rising from behind the Alps), a few fair-weather heaps in September, flat sheets on a
// frosty January afternoon. They keep out of the words' way: the heaps sit low, rising behind the hills and the Alps
// (the land is drawn over them), below the band a wide screen's bar can take (the frame always keeps the skyline
// clear of the bar, so the bar ends above row 200 or so); on tall screens the headline stands in the sky over the
// church and the pitch, so the flat sheets that fly high, where only a tall screen sees them, keep to the far left
// and the far right of it.
const CLOUDS = {
  spring: [
    { x: 170, y: 220, w: 110, h: 22, blobs: 9, seed: 3, kind: "shower" },
    { x: 540, y: 226, w: 44, h: 20, blobs: 5, seed: 13 },
    { x: 860, y: 210, w: 70, h: 22, blobs: 6, seed: 11 },
    { x: 960, y: 222, w: 56, h: 18, blobs: 5, seed: 31 },
    { x: 180, y: 150, w: 90, h: 8, blobs: 6, seed: 41, kind: "flat" },
    { x: 900, y: 140, w: 100, h: 8, blobs: 7, seed: 51, kind: "flat" },
  ],
  summer: [
    { x: 872, y: 192, w: 80, h: 58, blobs: 7, seed: 7, kind: "tower" },
    { x: 724, y: 212, w: 54, h: 36, blobs: 6, seed: 17, kind: "tower" },
    { x: 404, y: 218, w: 50, h: 18, blobs: 5, seed: 27 },
    { x: 60, y: 222, w: 90, h: 18, blobs: 7, seed: 37 },
    { x: 330, y: 224, w: 56, h: 14, blobs: 5, seed: 47 },
    { x: 940, y: 122, w: 70, h: 8, blobs: 6, seed: 57, kind: "flat" },
  ],
  autumn: [
    { x: 24, y: 222, w: 100, h: 20, blobs: 8, seed: 45 },
    { x: 536, y: 226, w: 46, h: 18, blobs: 5, seed: 25 },
    { x: 150, y: 150, w: 110, h: 8, blobs: 7, seed: 55, kind: "flat" },
    { x: 895, y: 140, w: 100, h: 8, blobs: 7, seed: 65, kind: "flat" },
  ],
  winter: [
    { x: 900, y: 146, w: 120, h: 9, blobs: 9, seed: 9, kind: "flat" },
    { x: 30, y: 224, w: 220, h: 9, blobs: 12, seed: 19, kind: "flat" },
    { x: 380, y: 226, w: 110, h: 7, blobs: 9, seed: 29, kind: "flat" },
    { x: 905, y: 104, w: 110, h: 8, blobs: 8, seed: 39, kind: "flat" },
    { x: 40, y: 112, w: 200, h: 8, blobs: 10, seed: 49, kind: "flat" },
  ],
};

export const cloudsFor = (key) => CLOUDS[key] || CLOUDS.autumn;

/** A cloud's puffs, its base row and its density at a pixel. */
export function cloudField(c) {
  const r = rng(c.seed * 7919);
  const blobs = [];
  const flat = c.kind === "flat";
  const tower = c.kind === "tower";
  const base = c.y + c.h;
  for (let i = 0; i < c.blobs; i++) {
    const u = (i + 0.5) / c.blobs;
    const hump = Math.pow(Math.sin(u * Math.PI), flat ? 0.4 : tower ? 1.4 : 0.8);
    const ry = c.h * (flat ? r.range(0.45, 0.7) : r.range(0.42, 0.62)) * (0.4 + hump * 0.75);
    const rx = ry * (flat ? r.range(2.4, 3.4) : r.range(1.05, 1.4));
    blobs.push({ x: c.x + u * c.w + r.range(-4, 4), y: base - ry * r.range(0.55, 0.85), rx, ry });
  }
  if (tower) {
    // a heap building into a tower, cauliflower-wise: four tiers, each narrower than the one below, of lobes that
    // grow smaller as they rise, the top tier leaning a little into the wind
    blobs.length = 0;
    const tiers = 4;
    let floor = base;
    for (let t = 0; t < tiers; t++) {
      const tw = c.w * (1 - t * 0.2);
      const th = (c.h / tiers) * (t === 0 ? 1.2 : 1);
      const tx = c.x + (c.w - tw) / 2 + t * 1.5 + r.range(-2, 2);
      const n = Math.max(2, c.blobs - t * 2);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const hump = Math.pow(Math.sin(u * Math.PI), 0.8);
        const ry = th * r.range(0.55, 0.7) * (0.55 + hump * 0.55);
        blobs.push({ x: tx + u * tw + r.range(-2, 2), y: floor - ry * r.range(0.6, 0.85), rx: ry * r.range(1.1, 1.3), ry, tier: t });
      }
      floor -= th * 0.8;
    }
  } else if (!flat) {
    // a second tier of puffs on the tallest heaps
    for (let i = 0; i < 3; i++) {
      const u = r.range(0.32, 0.68);
      const ry = c.h * r.range(0.3, 0.42);
      blobs.push({ x: c.x + u * c.w, y: base - c.h * r.range(0.75, 0.95), rx: ry * 1.2, ry });
    }
  }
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

/**
 * Paint one cloud. The sun is low on the right: a heap is lit on its right and its top, greying to its left and its
 * base. `tones` (five, from the shade to the light) are the season's, unless the weather brings its own.
 */
export function drawCloud(L, c, ox = 0, oy = 0, tones5 = S.cloud) {
  const { base, density } = cloudField(c);
  const x0 = Math.floor(c.x - c.w * 0.35);
  const x1 = Math.ceil(c.x + c.w * 1.35);
  const y0 = Math.floor(c.y - c.h * 1.3);
  const [deep, shadeC, mid, body, lit] = tones5;
  const tones = [deep, shadeC, mid, body, lit];
  const flat = c.kind === "flat";
  for (let y = y0; y < base; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = density(x, y);
      if (d <= 0) continue;
      const b = density.blob;
      const nx = (x + 0.5 - b.x) / b.rx;
      const ny = (y + 0.5 - b.y) / b.ry;
      const light = nx * 0.55 - ny * 0.65 + 0.15 + (bayer(x, y) - 0.5) * 0.25;
      let tone = light > 0.55 ? 4 : light > 0.1 ? 3 : light > -0.35 ? 2 : light > -0.75 ? 1 : 0;
      const fromBase = base - y;
      if (fromBase <= 1) tone = Math.min(tone, flat ? 1 : 0);
      else if (fromBase <= 3) tone = Math.min(tone, flat ? 2 : 1);
      else if (fromBase <= 5 && !flat) tone = Math.min(tone, 2);
      if (c.kind === "shower") {
        // a heavier cloud: a darker belly
        const belly = (y - (base - c.h * 0.45)) / (c.h * 0.45);
        if (belly > 0) tone = Math.max(0, Math.min(tone, Math.round(3 - belly * 3 + bayer(x, y))));
      }
      if (c.kind === "tower") {
        // the tower is shaded as one mass, lit on its upper right; each lobe's top rows catch the light a step more,
        // so the lobes read; the base is flat and slate
        const mx = (x + 0.5 - (c.x + c.w / 2)) / (c.w / 2);
        const my = (y + 0.5 - (base - c.h / 2)) / (c.h / 2);
        const mass = mx * 0.55 - my * 0.5 + (bayer(x, y) - 0.5) * 0.15;
        tone = mass > 0.3 ? 3 : mass > -0.25 ? 2 : 1;
        if (ny < -0.62 && mass > -0.45) tone = Math.min(4, tone + 1);
        if (fromBase <= 2) tone = 1;
        else if (fromBase <= 4) tone = Math.min(tone, 2);
      }
      L.px(x + ox, y + oy, tones[tone]);
    }
  }
  // an April shower drags grey veils of rain below it, thinning before they reach the ridge
  if (c.kind === "shower") {
    for (let x = Math.round(c.x + c.w * 0.15); x < c.x + c.w * 0.9; x++) {
      const len = 10 + ((x * 7) % 11);
      for (let y = base; y < base + len; y++) {
        const fade = (y - base) / len;
        if ((x + (y >> 1)) % 3 === 0 && bayer(x, y) > fade * 0.9) L.px(x + ox + ((y - base) >> 3), y + oy, mix(shadeC, mid, fade));
      }
    }
  }
}

/** One cloud painted into a sprite of its own, at its place; `speed` (world pixels a second) is set by the stage. */
export function cloudSprite(c, tones5 = S.cloud) {
  const x0 = Math.floor(c.x - c.w * 0.35);
  const x1 = Math.ceil(c.x + c.w * 1.35);
  const y0 = Math.floor(c.y - c.h * 1.3);
  const y1 = Math.ceil(c.y + c.h + (c.kind === "shower" ? 24 : 0));
  const L = new Layer(x1 - x0 + 1, y1 - y0 + 1);
  drawCloud(L, c, -x0, -y0, tones5);
  return { L, x: x0, y: y0, speed: 0, kind: c.kind || "heap" };
}

/**
 * The season's clouds, each painted once into a sprite of its own. `speed` is how fast it drifts (world pixels a
 * second; the stage, js/stage.js, moves them): the flat sheets high up slowly, the heaps a little faster; to the left
 * on the westerly air of April and July, to the right on January's Bise (from the north-east, behind the drone on
 * its left), barely at all on a still September afternoon.
 */
export function cloudSprites() {
  const drift = { spring: -1, summer: -0.6, autumn: -0.35, winter: 0.8 }[S.key] ?? -0.5;
  return cloudsFor(S.key).map((c) => {
    const s = cloudSprite(c);
    s.speed = (c.kind === "flat" ? 0.1 + (c.seed % 5) * 0.02 : 0.25 + ((c.seed * 7) % 10) * 0.03) * drift;
    return s;
  });
}
