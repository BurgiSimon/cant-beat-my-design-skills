// The sky: the hour's gradient in dithered bands, the stars, the moon and the sun itself.

import { BAYER, hash, clamp, lerp } from "./noise.js";

const BANDS = 46;

/** The row of the world at which the sky ends, and how many rows over it the blue has reached its deepest. */
export const BASE = 250, HIGH = 470;

/** Paints the sky into the window (every pixel; the land goes over it). */
export const paintSky = (out, X, Y, W, H, L, { high = HIGH, sunX = null, sunY = 0 } = {}) => {
  const c = L.sky, stops = [0, 0.16, 0.45, 1], cols = new Uint32Array(BANDS + 2); // c: top … horizon
  const ramp = [c[3], c[2], c[1], c[0]];
  for (let b = 0; b < cols.length; b++) {
    const t = clamp(b / BANDS);
    let i = 0;
    while (i < 2 && t > stops[i + 1]) i++;
    const k = (t - stops[i]) / (stops[i + 1] - stops[i]), p = ramp[i], q = ramp[i + 1];
    cols[b] = 0xff000000 | (lerp(p[2], q[2], k) << 16) | (lerp(p[1], q[1], k) << 8) | lerp(p[0], q[0], k);
  }
  for (let y = 0; y < H; y++) {
    const wy = Y + y, t = clamp((BASE - wy) / high) * BANDS;
    for (let x = 0; x < W; x++) {
      const wx = X + x;
      let v = t;
      if (sunX !== null) {
        const dx = (wx - sunX) / 260, dy = (wy - sunY) / 150, g = Math.exp(-(dx * dx + dy * dy));
        v -= g * 9 * L.to;
      }
      const b = (v + BAYER[((wy & 3) << 2) | (wx & 3)]) | 0;
      out[y * W + x] = cols[b < 0 ? 0 : b];
    }
  }
};
