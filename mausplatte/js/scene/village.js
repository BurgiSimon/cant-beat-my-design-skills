// The village: every house of the federal register where it stands, the trees between them, and a fine height grid
// with all of them on it, for the shadows they throw.

import { M } from "./materials.js";
import { house, look } from "./houses.js";
import { tree } from "./wood.js";
import { hash } from "./noise.js";

/** Heights of the ground, roofs and trees at 3 m, for the village's own shadows. */
export class Roofs {
  constructor(land, { e0 = 2623200, n1 = 1097320, w = 580, h = 700, step = 3 } = {}) {
    Object.assign(this, { e0, n1, w, h, step, a: new Float32Array(w * h) });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.a[y * w + x] = land.z(e0 + (x + 0.5) * step, n1 - (y + 0.5) * step);
  }
  /** Raises a turned rectangle to z metres. */
  box(e, n, hl, hw, a, z) {
    const c = Math.cos(a), s = Math.sin(a), r = Math.hypot(hl, hw);
    this.each(e, n, r, (dx, dy, i) => {
      if (Math.abs(dx * c + dy * s) <= hl && Math.abs(-dx * s + dy * c) <= hw && this.a[i] < z) this.a[i] = z;
    });
  }
  cone(e, n, r, z, height) {
    this.each(e, n, Math.max(r, 2), (dx, dy, i) => {
      const v = z + height * (1 - 0.6 * Math.min(1, Math.hypot(dx, dy) / Math.max(r, 2)));
      if (this.a[i] < v) this.a[i] = v;
    });
  }
  each(e, n, r, f) {
    const { e0, n1, step, w, h } = this, x0 = Math.max(0, Math.floor((e - r - e0) / step)), x1 = Math.min(w - 1, Math.ceil((e + r - e0) / step)), y0 = Math.max(0, Math.floor((n1 - n - r) / step)), y1 = Math.min(h - 1, Math.ceil((n1 - n + r) / step));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = e0 + (x + 0.5) * step - e, dy = n1 - (y + 0.5) * step - n;
        if (dx * dx + dy * dy <= r * r) f(dx, dy, y * w + x);
      }
  }
}

export const paintVillage = (pen, land, map, roofs, season, marks, skip = () => false) => {
  const { cam, G } = pen, winter = season === "winter";
  const list = map.houses.map((h) => ({ ...h, d: Math.hypot(h.e - cam.e, h.n - cam.n) })).filter((h) => !skip(h)).sort((a, b) => b.d - a.d);
  for (const h of list) {
    const f = (h.e - cam.e) * cam.sin + (h.n - cam.n) * cam.cos;
    if (f < 60) continue;
    const o = look(h), z = land.z(h.e, h.n);
    // a garden tree or two behind it
    for (let k = 0; k < 2; k++) {
      const r = hash(h.id, k, 31);
      if (r > 0.4) continue;
      const a = hash(h.id, k, 32) * 6.283, q = Math.max(h.l, h.w) * 0.62 + 4, e = h.e + Math.cos(a) * q, n = h.n + Math.sin(a) * q, c = land.cover(e, n);
      if (c === 6 || c === 7) continue;
      const t = hash(h.id, k, 33), height = 7 + 7 * hash(h.id, k, 34);
      tree(G, cam, e, n, land.z(e, n), height, t < 0.35 ? 0 : t < 0.6 ? 2 : 3, h.id * 2 + k, winter);
      roofs.cone(e, n, 3, land.z(e, n), height);
    }
    const H = house(pen, land, h, o, winter);
    if (H) roofs.box(h.e, h.n, (h.l / 2) * 1.1, (h.w / 2) * 1.1, h.a, z + H * 0.86);
    h.z = z;
    h.H = H;
    h.o = o;
  }
  pen.own = 0;
  marks.houses = list;
};
