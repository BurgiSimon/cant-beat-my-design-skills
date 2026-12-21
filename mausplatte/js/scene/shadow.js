// Who stands in whose shadow, for the sun as it stands now. One sweep over a height grid, from the sun's side to the
// other: every cell learns how high the shadow reaches above it. A place is in the sun if it stands higher than that.
// The mountains use the 50 m grid; the village has a finer one of its own, with every roof and tree on it.

export class ShadowGrid {
  constructor({ e0, n1, w, h, step, a, bias, edge }) {
    Object.assign(this, { e0, n1, w, h, step, a, bias, edge });
    this.s = new Float32Array(w * h);
  }

  /** Sweeps for a sun at az and el degrees. */
  sweep(az, el) {
    const { w, h, step, a, s } = this;
    const r = (az * Math.PI) / 180, sx = Math.sin(r), sy = -Math.cos(r); // towards the sun, in columns and rows
    const te = Math.tan((el * Math.PI) / 180);
    s.fill(-1e4);
    if (Math.abs(sy) >= Math.abs(sx)) {
      // row by row, away from the sun
      const dir = sy > 0 ? -1 : 1, k = sx / Math.abs(sy), drop = step * Math.hypot(1, k) * te;
      let last = 0;
      for (let q = 1; q < h; q++) {
        const y = dir > 0 ? q : h - 1 - q, py = y - dir, sh = Math.round(q * k), o = sh - last;
        last = sh;
        const row = y * w, prow = py * w, x0 = Math.max(0, -o), x1 = Math.min(w, w - o);
        for (let x = x0; x < x1; x++) {
          const i = prow + x + o, v = a[i] > s[i] ? a[i] : s[i];
          s[row + x] = v - drop;
        }
      }
    } else {
      const dir = sx > 0 ? -1 : 1, k = sy / Math.abs(sx), drop = step * Math.hypot(1, k) * te;
      let last = 0;
      for (let q = 1; q < w; q++) {
        const x = dir > 0 ? q : w - 1 - q, px = x - dir, sh = Math.round(q * k), o = sh - last;
        last = sh;
        const y0 = Math.max(0, -o), y1 = Math.min(h, h - o);
        for (let y = y0; y < y1; y++) {
          const i = (y + o) * w + px, v = a[i] > s[i] ? a[i] : s[i];
          s[y * w + x] = v - drop;
        }
      }
    }
  }
}
