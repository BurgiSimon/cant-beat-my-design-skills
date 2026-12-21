// Everything above the land that moves: the stars, turning as they really do; the sun's disc; the clouds; and the
// Matterhorn's banner, the cloud that forms in the lee of the summit when the wind is up.

import { hash, vnoise, clamp, smooth, BAYER } from "../scene/noise.js";
import { pack } from "./brush.js";
import { SKY } from "../scene/world.js";

const TW = 512, TH = 128, D = Math.PI / 180, LAT = 46.02 * D;

/** A tile of cloud, 0..255, that joins up with itself in both directions. */
const cloudTile = () => {
  const a = new Uint8Array(TW * TH);
  const n = (x, y, p, q, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), h = (i, j) => hash(((i % p) + p) % p, ((j % q) + q) % q, s);
    return (h(xi, yi) * (1 - U) + h(xi + 1, yi) * U) * (1 - V) + (h(xi, yi + 1) * (1 - U) + h(xi + 1, yi + 1) * U) * V;
  };
  for (let y = 0; y < TH; y++)
    for (let x = 0; x < TW; x++) {
      let v = 0, w = 0.5;
      for (let o = 0; o < 5; o++) {
        const p = 6 << o, q = 4 << o;
        v += n((x / TW) * p, (y / TH) * q, p, q, o * 7 + 3) * w;
        w *= 0.52;
      }
      a[y * TW + x] = clamp(v / 0.96) * 255;
    }
  return a;
};

// The brightest stars that Zermatt sees over the Matterhorn in some night of the year: right ascension in hours,
// declination in degrees, magnitude. The rest of the sky is strewn at random.
const BRIGHT = [[6.75, -16.7, -1.5], [5.92, 7.4, 0.5], [5.24, -8.2, 0.1], [5.42, 6.3, 1.6], [5.8, -9.7, 2.1], [5.6, -1.2, 1.7], [5.68, -1.9, 1.8], [5.53, -0.3, 2.2], [4.6, 16.5, 0.9], [7.65, 5.2, 0.4], [7.58, 31.9, 1.6], [7.75, 28, 1.1], [10.14, 12, 1.4], [13.42, -11.2, 1], [14.26, 19.2, 0], [16.49, -26.4, 1], [19.85, 8.9, 0.8], [18.62, 38.8, 0], [20.69, 45.3, 1.3], [22.96, -29.6, 1.2], [0.14, 29.1, 2.1], [0.73, -18, 2], [3.04, 4.1, 2.5], [2.12, 23.5, 2], [3.79, 24.1, 2.9], [11.82, 14.6, 2.1], [15.58, 26.7, 2.2], [17.58, 12.6, 2.1], [21.74, 9.9, 2.4], [23.08, 15.2, 2.5]];
const SIDEREAL = { winter: 7.93, spring: 14.85, summer: 19.45, autumn: 1.4 }; // the star time at midnight UTC of each day, hours
const TZ = { winter: 1, spring: 2, summer: 2, autumn: 2 };

export class Sky {
  constructor(season, horizon) {
    Object.assign(this, { season, h: horizon });
    this.tile = cloudTile();
    this.stars = [];
    // strewn evenly over the part of the sphere that ever passes this window
    for (let i = 0; i < 19000; i++) this.stars.push([hash(i, 1, 8) * 24, Math.asin(hash(i, 2, 8) * 1.38 - 0.66) / D, 2.4 + 3.4 * hash(i, 3, 8) ** 0.42, hash(i, 4, 8)]);
    BRIGHT.forEach((s, i) => this.stars.push([...s, hash(i, 5, 9)]));
    this.stars = this.stars.map(([ra, dec, mag, k]) => ({ ra: ra * 15 * D, sd: Math.sin(dec * D), cd: Math.cos(dec * D), mag, k }));
  }

  /** v: the view { X, Y }, b: the brush, s: { min, t, wind }. */
  draw(b, v, s) {
    const { L, out, dep, W, H } = b;
    if (L.night > 0.35) this.starlight(b, v, s, smooth(0.35, 0.95, L.night));
    if (s.sun && s.sun.sunX !== null && L.el > -1.2) this.disc(b, v, s.sun);
    // two layers of thin cloud, low over the ridge
    const bright = [0, 1, 2].map((i) => clamp(L.amb[i] * 1.7 + L.sun[i] * 0.75));
    this.hi = pack(bright.map((c) => 255 * c ** 0.4545));
    this.lo = pack(L.haze.map((c, i) => c * 0.72 + 255 * bright[i] ** 0.4545 * 0.28));
    const cover = this.season === "autumn" ? 0.62 : this.season === "winter" ? 0.66 : 0.6;
    for (const [y0, y1, sp, sc, sd] of [[176, 262, 0.9, 1, 0], [96, 176, 1.6, 1.3, 47]]) {
      const drift = -Math.floor(s.t * sp + s.min * 0.5);
      for (let wy = y0; wy < y1; wy++) {
        const y = wy - v.Y;
        if (y < 0 || y >= H) continue;
        const f = Math.sin(((wy - y0) / (y1 - y0)) * Math.PI), th = 255 * (cover + 0.34 * (1 - f)), ty = ((((wy - y0) * sc * 1.9 + sd) | 0) % TH) * TW;
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (dep[i] !== SKY) continue;
          const q = this.tile[ty + ((((x + v.X) * sc * 0.8 - drift) | 0) & (TW - 1))] - th;
          if (q <= 0) continue;
          const g = BAYER[((y & 3) << 2) | (x & 3)] * 46;
          if (q > g) out[i] = q > 26 + g * 0.6 ? this.hi : this.lo;
        }
      }
    }
  }

  starlight(b, v, s, k) {
    const { h } = this, lst = ((SIDEREAL[this.season] + (s.min / 60 - TZ[this.season]) * 1.00274) * 15 + 7.75) * D, sl = Math.sin(LAT), cl = Math.cos(LAT);
    // every eight minutes the ones that can come into the window are picked out; only they are worked out each time
    const fresh = Math.abs(s.min - (this.picked ?? -99)) > 8, from = fresh ? this.stars : this.close;
    if (fresh) (this.close = []), (this.picked = s.min);
    for (const q of from) {
      const ha = lst - q.ra, se = q.sd * sl + q.cd * cl * Math.cos(ha);
      if (se < 0 || se > 0.75) continue;
      const az = Math.atan2(-q.cd * Math.sin(ha), q.sd * cl - q.cd * sl * Math.cos(ha)) / D, da = ((az - h.az + 540 + 360) % 360) - 180;
      if (Math.abs(da) > 36) continue;
      if (fresh) this.close.push(q);
      const x = Math.floor(h.xc + Math.tan(da * D) * h.fh - v.X), y = Math.floor(h.yh - (se / Math.sqrt(1 - se * se)) * h.fv - v.Y);
      if (x < 0 || y < 0 || x >= b.W || y >= b.H || b.dep[y * b.W + x] !== SKY) continue;
      const a = k * clamp(1.2 - q.mag * 0.17 + (hash((s.t * 5) | 0, (q.k * 1e4) | 0) - 0.5) * 0.22), c = q.k < 0.2 ? 0xffb8d8ff : q.k > 0.75 ? 0xffffe2c8 : 0xffffffff;
      b.mix(x, y, c, a);
      if (q.mag < 1.7) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (b.dep[(y + dy) * b.W + x + dx] === SKY) b.mix(x + dx, y + dy, c, a * 0.35);
    }
  }

  disc(b, v, { sunX, sunY }) {
    const cx = sunX - v.X, cy = sunY - v.Y, r = 8, low = smooth(10, 0, b.L.el);
    for (let y = Math.floor(cy - 26); y <= cy + 26; y++)
      for (let x = Math.floor(cx - 26); x <= cx + 26; x++) {
        if (x < 0 || y < 0 || x >= b.W || y >= b.H || b.dep[y * b.W + x] !== SKY) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < r) b.out[y * b.W + x] = pack([255, 250 - 24 * low, 226 - 80 * low]);
        else if (d < 26) b.mix(x, y, pack([255, 236 - 40 * low, 170 - 60 * low]), 0.6 * (1 - (d - r) / 18) ** 2);
      }
  }

  /** The banner: it hangs on the lee side of the summit and streams to the left, longer the harder it blows. */
  banner(b, v, s) {
    const w = clamp((s.wind - 17) / 60), { L, out, dep, W, H } = b;
    if (w <= 0) return;
    const [sx, sy] = [this.top[0] - v.X, this.top[1] - v.Y], len = 46 + 215 * w ** 0.8, run = s.t * (7 + s.wind * 0.42);
    const lit = pack([0, 1, 2].map((i) => 255 * clamp(L.amb[i] * 1.5 + L.sun[i] * 0.95) ** 0.4545)), mid = pack([0, 1, 2].map((i) => 255 * clamp(L.amb[i] * 1.6 + L.sun[i] * 0.42) ** 0.4545)), dark = pack([0, 1, 2].map((i) => 255 * clamp(L.amb[i] * 1.15 + L.sun[i] * 0.1) ** 0.4545));
    for (let i = -5; i < len; i++) {
      const u = i / len, x = Math.round(sx - i), mid0 = sy + 13 - 18 * u - 9 * Math.sin(u * 4.2) * w + 2.6 * Math.sin(i / 15 - s.t * 2.1), half = (9 + 25 * Math.sqrt(Math.max(0, u + 0.04)) * (0.7 + 0.5 * w)) * (i < 0 ? 0.6 : 1), fade = smooth(1, 0.45, u) * smooth(-6, 3, i);
      if (x < 0 || x >= W) continue;
      for (let y = Math.max(0, Math.floor(mid0 - half)); y < Math.min(H, mid0 + half); y++) {
        const e = (y - mid0) / half, o = y * W + x;
        if (dep[o] !== SKY && (i > 34 || y < sy)) continue;
        const n = this.tile[((((y * 1.6 + 40) | 0) & (TH - 1)) * TW) + (((i * 1.5 - run * 1.5 + e * 9) | 0) & (TW - 1))] / 255, m = this.tile[((((y * 3 + 90) | 0) & (TH - 1)) * TW) + (((i * 3.2 - run * 2.3) | 0) & (TW - 1))] / 255;
        const q = (1 - e * e) * 0.95 + (n - 0.5) * 1.5 + (m - 0.5) * 0.7 - 0.42 + 0.3 * w, a = q * fade * (0.55 + 0.6 * w), g = BAYER[((y & 3) << 2) | (x & 3)];
        if (a > 0.16 + g * 0.42) out[o] = e < -0.25 + (n - 0.5) * 1.5 + g * 0.3 ? lit : e < 0.42 + (m - 0.5) * 1.1 + g * 0.25 ? mid : dark;
      }
    }
  }

  /** Mist over the village before the sun gets there. */
  mist(b, v, s) {
    const { L, W, H, dep, out } = b, k = smooth(-9, -1, L.el) * smooth(17, 6, L.el) * (L.az < 180 ? 1 : 0.35);
    if (k <= 0.02) return;
    const c = pack(L.haze.map((q, i) => clamp((q / 255) * 0.86 + L.amb[i] * 0.5) * 255)), run = (s.t * 1.5) | 0;
    for (let wy = 262; wy < 372; wy++) {
      const y = wy - v.Y;
      if (y < 0 || y >= H) continue;
      const f = Math.sin(((wy - 262) / 110) * Math.PI) * k;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, d = dep[i];
        if (d < 2400 || d > 11500) continue;
        const n = this.tile[((((wy * 1.1) | 0) & (TH - 1)) * TW) + (((x + v.X) * 0.7 + run) & (TW - 1))] / 255;
        if (smooth(0.2, 0.95, (n - 0.42) * 2.9 * f) > BAYER[((y & 3) << 2) | (x & 3)]) out[i] = c;
      }
    }
  }
}
export { vnoise };
