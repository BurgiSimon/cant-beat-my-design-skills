import { mix } from "./color.js";
import { bayer, rng } from "./noise.js";
import { HY, W, clamp } from "./geometry.js";
import { Layer } from "./layer.js";
import { S } from "./season.js";

// The sky has more room here than over Solothurn: it carries the weather. It is painted on its own, a gradient in
// flat bands that dither only where two bands meet, and each cloud is a sprite of its own, so the clouds can drift and
// the weather can swap them later without touching the land.

export const SKY_BOTTOM = HY + 30; // the sky runs on behind the Jura, so the Klus has sky in it

/** The season's sky: flat bands from the zenith to the horizon, each dithering into the next over its last third. */
export function drawSky(L) {
  const bands = S.sky;
  const n = bands.length - 1;
  for (let y = 0; y < SKY_BOTTOM; y++) {
    const ty = y / (HY - 20);
    const base = Math.pow(clamp(ty, 0, 1.2), 1.7);
    const tilt = 0.05 * (1 - ty * 0.5); // the sun stands behind the drone's left shoulder: a touch paler to the left
    const row = y * L.w;
    for (let x = 0; x < W; x++) {
      const idx = clamp(base + (1 - x / W) * tilt, 0, 1) * n;
      const i = Math.min(n - 1, Math.floor(idx));
      const edge = clamp((idx - i - 0.65) * 4 + 0.5, 0, 1);
      L.d[row + x] = bayer(x, y) < edge ? bands[i + 1] : bands[i];
    }
  }
}

// ── Clouds. Each season has its own: small April heaps and a shower over the west chain, July towers building over
// the Roggen, fair-weather heaps over the Roggen in September, a few flat sheets on a frosty January noon. They keep
// out of the words' way: the cumulus sit low, rising from behind the ridges (the land is drawn over them), so the
// sky band where a phone or a tablet shows the headline (x 450–770 down to y 240) stays clear, and so does the band
// where a wide screen's bar shows the name and the tagline (left of x 460, y 186–262). The flat sheets fly high and
// off to the sides, where only a tall screen sees them.
const CLOUDS = {
  spring: [
    { x: 196, y: 262, w: 124, h: 22, blobs: 10, seed: 3, kind: "shower" },
    { x: 452, y: 252, w: 40, h: 22, blobs: 5, seed: 13 },
    { x: 592, y: 254, w: 46, h: 22, blobs: 5, seed: 21 },
    { x: 760, y: 262, w: 70, h: 24, blobs: 6, seed: 11 },
    { x: 930, y: 270, w: 60, h: 20, blobs: 5, seed: 31 },
    { x: 60, y: 270, w: 70, h: 14, blobs: 6, seed: 41, kind: "flat" },
    { x: 820, y: 96, w: 120, h: 8, blobs: 8, seed: 51, kind: "flat" },
  ],
  summer: [
    { x: 652, y: 241, w: 76, h: 39, blobs: 6, seed: 7, kind: "tower" },
    { x: 776, y: 258, w: 70, h: 24, blobs: 6, seed: 17 },
    { x: 458, y: 258, w: 40, h: 20, blobs: 5, seed: 27 },
    { x: 250, y: 270, w: 80, h: 20, blobs: 7, seed: 37 },
    { x: 40, y: 272, w: 70, h: 16, blobs: 6, seed: 47 },
    { x: 940, y: 276, w: 70, h: 14, blobs: 6, seed: 57, kind: "flat" },
  ],
  autumn: [
    { x: 452, y: 252, w: 48, h: 26, blobs: 6, seed: 25 },
    { x: 566, y: 250, w: 66, h: 30, blobs: 7, seed: 5 },
    { x: 690, y: 258, w: 84, h: 30, blobs: 8, seed: 15 },
    { x: 860, y: 266, w: 96, h: 22, blobs: 8, seed: 35 },
    { x: 150, y: 272, w: 90, h: 18, blobs: 7, seed: 45 },
    { x: 280, y: 276, w: 60, h: 8, blobs: 5, seed: 55, kind: "flat" },
    { x: 860, y: 120, w: 110, h: 8, blobs: 7, seed: 65, kind: "flat" },
  ],
  winter: [
    { x: 700, y: 252, w: 240, h: 10, blobs: 14, seed: 9, kind: "flat" },
    { x: 60, y: 270, w: 260, h: 9, blobs: 12, seed: 19, kind: "flat" },
    { x: 470, y: 258, w: 120, h: 7, blobs: 9, seed: 29, kind: "flat" },
    { x: 780, y: 150, w: 200, h: 8, blobs: 10, seed: 39, kind: "flat" },
    { x: 60, y: 120, w: 260, h: 8, blobs: 11, seed: 49, kind: "flat" },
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
    // a heap building into a tower: two more heaps stacked on the first, each narrower, made the same way
    blobs.length = 0;
    const tiers = 3;
    let floor = base;
    for (let t = 0; t < tiers; t++) {
      const tw = c.w * (1 - t * 0.27);
      const th = (c.h / tiers) * (t === 0 ? 1.15 : 0.95);
      const tx = c.x + (c.w - tw) / 2 + r.range(-3, 3);
      const n = Math.max(3, c.blobs - t * 2);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const hump = Math.pow(Math.sin(u * Math.PI), 0.8);
        const ry = th * r.range(0.5, 0.66) * (0.5 + hump * 0.6);
        blobs.push({ x: tx + u * tw + r.range(-2, 2), y: floor - ry * r.range(0.6, 0.85), rx: ry * r.range(1.05, 1.3), ry, tier: t });
      }
      floor -= th * 0.82;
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

/** Paint one cloud. The sun is behind the drone, so a heap is lit almost full on, greying to its right and its base. */
export function drawCloud(L, c, ox = 0, oy = 0) {
  const { base, density } = cloudField(c);
  const x0 = Math.floor(c.x - c.w * 0.35);
  const x1 = Math.ceil(c.x + c.w * 1.35);
  const y0 = Math.floor(c.y - c.h * 1.3);
  const [deep, shadeC, mid, body, lit] = S.cloud;
  const tones = [deep, shadeC, mid, body, lit];
  const flat = c.kind === "flat";
  for (let y = y0; y < base; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = density(x, y);
      if (d <= 0) continue;
      const b = density.blob;
      const nx = (x + 0.5 - b.x) / b.rx;
      const ny = (y + 0.5 - b.y) / b.ry;
      const light = -nx * 0.45 - ny * 0.75 + 0.25 + (bayer(x, y) - 0.5) * 0.25;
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
        // each heap of the tower is shaded on its own, in hard steps: the lobes stay crisp, the lower heaps sit in
        // the shade of the ones above, and the base is flat and slate
        tone = light > 0.5 ? 4 : light > 0.05 ? 3 : light > -0.4 ? 2 : 1;
        if (b.tier === 0 && ny > 0.1) tone = Math.min(tone, 2);
        if (fromBase <= 2) tone = 0;
        else if (fromBase <= 4) tone = Math.min(tone, 1);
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

/** Each cloud painted once into a sprite of its own; `speed` (world pixels a second) is for the animation, later. */
export function cloudSprites() {
  return cloudsFor(S.key).map((c) => {
    const x0 = Math.floor(c.x - c.w * 0.35);
    const x1 = Math.ceil(c.x + c.w * 1.35);
    const y0 = Math.floor(c.y - c.h * 1.3);
    const y1 = Math.ceil(c.y + c.h + (c.kind === "shower" ? 24 : 0));
    const L = new Layer(x1 - x0 + 1, y1 - y0 + 1);
    drawCloud(L, c, -x0, -y0);
    const speed = c.kind === "flat" ? 0.1 + (c.seed % 5) * 0.02 : 0.25 + ((c.seed * 7) % 10) * 0.03;
    return { L, x: x0, y: y0, speed, kind: c.kind || "heap" };
  });
}
