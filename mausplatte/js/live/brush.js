// What the living layer draws with: single pixels and small sprites, tested against the distances in the picture and
// lit like everything else in it.

import { code } from "../scene/world.js";
import { BAYER } from "../scene/noise.js";

const lin = (v) => (v / 255) ** 2.2;
const out8 = (v) => 255 * Math.min(1, v > 0.8 ? (0.8 + (1 - Math.exp(-(v - 0.8) * 2.2)) * 0.2) ** 0.4545 : Math.max(0, v) ** 0.4545);
export const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
export const pack = ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;

export class Brush {
  /** The picture to draw on, its distances, and the light of the hour. */
  set(out, W, H, dep, L) {
    this.out = out;
    this.W = W;
    this.H = H;
    this.dep = dep;
    if (L !== this.L) {
      this.L = L;
      this.tints = new Map();
    }
  }

  /** A colour as it looks in this light; lit: 0 in the shade, 1 in the full sun. "!#rrggbb" shines by itself. */
  tint(hex, lit = 0.6) {
    const key = hex + (lit > 0.75 ? 2 : lit > 0.25 ? 1 : 0);
    let c = this.tints.get(key);
    if (c === undefined) {
      if (hex[0] === "!") c = pack(rgb(hex.slice(1)));
      else {
        const { amb, sun } = this.L, k = lit > 0.75 ? 0.95 : lit > 0.25 ? 0.5 : 0;
        c = pack(rgb(hex).map((v, i) => out8(lin(v) * (amb[i] * 0.98 + sun[i] * k))));
      }
      this.tints.set(key, c);
    }
    return c;
  }

  /** One pixel, d metres away (hidden behind anything more than `slack` metres nearer). */
  px(x, y, c, d, slack = 0) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    if (this.dep[i] >= code(Math.max(0, d - slack))) this.out[i] = c;
  }

  /** Mixes a colour in, a: 0..1. */
  mix(x, y, c, a, d = 0, slack = 0) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    if (d && this.dep[i] < code(Math.max(0, d - slack))) return;
    const o = this.out[i], b = 1 - a;
    this.out[i] = 0xff000000 | ((((o >> 16) & 255) * b + ((c >> 16) & 255) * a) << 16) | ((((o >> 8) & 255) * b + ((c >> 8) & 255) * a) << 8) | ((o & 255) * b + (c & 255) * a);
  }

  /** The same, all or nothing, by the dither pattern. */
  veil(x, y, c, a, d = 0, slack = 0) {
    if (a > BAYER[((y & 3) << 2) | (x & 3)]) this.px(x, y, c, d, slack);
  }

  /** A sprite with its foot's middle at (x, y). turn: 0 upright, 1 climbing (nose up), 3 falling. */
  sprite(S, x, y, d, { flip = false, lit = 0.6, slack = 0, turn = 0, pal = null } = {}) {
    const h = S.rows.length, w = S.rows[0].length, x0 = Math.round(x - (turn & 1 ? h : w) / 2), y0 = Math.round(y - (turn & 1 ? w : h));
    for (let j = 0; j < h; j++) {
      const r = S.rows[j];
      for (let i = 0; i < w; i++) {
        const k = r[flip ? w - 1 - i : i];
        if (k === "." || k === " ") continue;
        const c = this.tint((pal && pal[k]) || S.pal[k], lit);
        if (turn === 1) this.px(x0 + j, y0 + w - 1 - i, c, d, slack);
        else if (turn === 3) this.px(x0 + h - 1 - j, y0 + i, c, d, slack);
        else this.px(x0 + i, y0 + j, c, d, slack);
      }
    }
    return [x0, y0, turn & 1 ? h : w, turn & 1 ? w : h];
  }
}

/** Where something is along a line of the picture (see World.trace), s metres from its start: [x, y, metres away]. */
export const on = (line, s, out = [0, 0, 0]) => {
  let a = 0, b = line.length / 4 - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (line[m * 4 + 3] <= s) a = m;
    else b = m;
  }
  const p = a * 4, q = b * 4, t = Math.max(0, Math.min(1, (s - line[p + 3]) / (line[q + 3] - line[p + 3] || 1)));
  for (let k = 0; k < 3; k++) out[k] = line[p + k] + (line[q + k] - line[p + k]) * t;
  return out;
};
