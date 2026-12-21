// The lights of the night: every window pane with hours of its own, and the street lamps with the light they throw.

import { M } from "./materials.js";
import { hash, clamp, smooth } from "./noise.js";

const WARM = [[255, 207, 122], [255, 186, 96], [255, 226, 176], [255, 196, 112], [246, 214, 150], [205, 222, 255]];

/** Whether the pane with this number (0..1, twice) is lit at `min` minutes after midnight. */
export const awake = (r, q, min) => {
  if (r < 0.035) return true; // somebody is always up
  if (r > 0.86) return false; // and somebody is always away
  const on = 1000 + q * 220, off = 1275 + ((r * 7.31) % 1) * 210, up = 318 + ((q * 5.17) % 1) * 130, out = up + 55 + ((r * 3.7) % 1) * 70;
  return (min >= on && min < off) || (min + 1440 < off) || (q < 0.62 && min >= up && min < out);
};

/** Collects the panes and lamps of a finished picture. */
export class Lamps {
  constructor(G, alb) {
    this.G = G;
    this.alb = alb;
    const at = [], r = [], q = [], c = [];
    for (let i = 0; i < G.win.length; i++) {
      if (!G.win[i] || G.mat[i] !== M.glass) continue;
      const a = hash(G.own[i], G.win[i], 3), b = hash(G.own[i], G.win[i], 4), k = hash(G.own[i], G.win[i] >> 2, 5);
      at.push(i);
      r.push(a);
      q.push(b);
      c.push(k > 0.93 ? 5 : Math.floor((k / 0.93) * 5));
    }
    this.at = Int32Array.from(at);
    this.r = Float32Array.from(r);
    this.q = Float32Array.from(q);
    this.c = Uint8Array.from(c);
    this.pool = new Map(); // pixel → how much lamplight falls on it
    this.bulbs = [];
  }

  /** A street lamp at (e, n): its bulb, and the light on whatever stands around its foot. */
  street(cam, e, n, z) {
    const { G } = this, p = cam.project(e, n, z + 5), f = cam.project(e, n, z);
    if (!p) return;
    const x = p[0] | 0, y = p[1] | 0, d = p[2];
    if (x < 1 || y < 1 || x >= G.w - 1 || y >= G.h - 1 || G.dep[y * G.w + x] < d - 24) return;
    this.bulbs.push(y * G.w + x);
    this.shine(f[0], f[1] - 1, 6.4 * cam.sx(d), 3.2 * cam.sy(d) + 1, d, 22, 0.85);
  }

  /** Light around (cx, cy): an ellipse of pixels standing not much nearer or farther than d. */
  shine(cx, cy, rx, ry, d, reach, k) {
    const { G } = this;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(G.h - 1, cy + ry); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(G.w - 1, cx + rx); x++) {
        const w = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry), i = y * G.w + x;
        if (w > 0 && G.mat[i] && Math.abs(G.dep[i] - d) < reach) this.pool.set(i, Math.min(1, (this.pool.get(i) || 0) + w * k));
      }
  }

  seal() {
    this.pi = Int32Array.from(this.pool.keys());
    this.pw = Float32Array.from(this.pool.values());
    this.pool = null;
    this.bulbs = Int32Array.from(this.bulbs);
  }

  /** Adds the lights to a picture painted for this minute. dark: 0 by day … 1 at night. */
  draw(out, X, Y, W, H, min, dark, always = null) {
    const { G, alb } = this, on = smooth(0.12, 0.5, dark);
    if (on <= 0) return;
    const spot = (i) => {
      const x = (i % G.w) - X, y = ((i / G.w) | 0) - Y;
      return x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1;
    };
    const k = 215 * on;
    for (let j = 0; j < this.pi.length; j++) {
      const i = this.pi[j], o = spot(i);
      if (o < 0) continue;
      const m = G.mat[i] * 3, w = Math.sqrt(this.pw[j]) * k * 0.8, c = out[o];
      const r = Math.min(255, (c & 255) + w * Math.sqrt(alb[m]) * 0.95), g = Math.min(255, ((c >> 8) & 255) + w * Math.sqrt(alb[m + 1]) * 0.66), b = Math.min(255, ((c >> 16) & 255) + w * Math.sqrt(alb[m + 2]) * 0.3);
      out[o] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
    for (let j = 0; j < this.at.length; j++) {
      if (!(always ? always(this.r[j]) : awake(this.r[j], this.q[j], min))) continue;
      const o = spot(this.at[j]);
      if (o < 0) continue;
      const [r, g, b] = WARM[this.c[j]], c = out[o], t = clamp(on * 1.1);
      out[o] = 0xff000000 | (((c >> 16) & 255) * (1 - t) + b * t) << 16 | ((((c >> 8) & 255) * (1 - t) + g * t) << 8) | ((c & 255) * (1 - t) + r * t);
      // a little of it falls on what is below
      if (o + W < out.length && !G.win[this.at[j] + G.w]) {
        const v = out[o + W];
        out[o + W] = 0xff000000 | (Math.min(255, ((v >> 16) & 255) + 10 * t) << 16) | (Math.min(255, ((v >> 8) & 255) + 26 * t) << 8) | Math.min(255, (v & 255) + 40 * t);
      }
    }
    if (on > 0.2)
      for (const i of this.bulbs) {
        const o = spot(i);
        if (o >= 0) out[o] = 0xff9ae4ff;
      }
  }
}
