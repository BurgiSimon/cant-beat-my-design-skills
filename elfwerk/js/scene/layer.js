// A Layer is a grid of packed pixels (see color.js) with the few drawing tools a pixel painter needs.
// A colour argument can also be a function (x, y) => colour, which is how roofs get their tiles and walls their stones.

export class Layer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.buffer = new ArrayBuffer(w * h * 4);
    this.d = new Uint32Array(this.buffer);
  }

  clear() {
    this.d.fill(0);
  }

  get(x, y) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[y * this.w + x];
  }

  px(x, y, c) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = typeof c === "function" ? c(x, y) : c;
  }

  rect(x, y, w, h, c) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + w));
    const y1 = Math.min(this.h, Math.floor(y + h));
    const fn = typeof c === "function";
    for (let yy = y0; yy < y1; yy++) {
      const row = yy * this.w;
      for (let xx = x0; xx < x1; xx++) this.d[row + xx] = fn ? c(xx, yy) : c;
    }
  }

  hline(x0, x1, y, c) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    this.rect(x0, y, x1 - x0 + 1, 1, c);
  }

  vline(x, y0, y1, c) {
    if (y1 < y0) [y0, y1] = [y1, y0];
    this.rect(x, y0, 1, y1 - y0 + 1, c);
  }

  /** A pixel line (Bresenham). */
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Fill a polygon [[x, y], …] by scanline, sampling pixel centres. */
  poly(pts, c) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const fn = typeof c === "function";
    const xs = [];
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > sy !== yj > sy) xs.push(xi + ((sy - yi) / (yj - yi)) * (xj - xi));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
        const xb = Math.min(this.w - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
        const row = y * this.w;
        for (let x = xa; x <= xb; x++) this.d[row + x] = fn ? c(x, y) : c;
      }
    }
  }

  /** Fill an ellipse centred on (cx, cy). */
  ellipse(cx, cy, rx, ry, c) {
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    const fn = typeof c === "function";
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (dy * dy > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      const xa = Math.ceil(cx - half - 0.5);
      const xb = Math.ceil(cx + half - 0.5) - 1;
      for (let x = xa; x <= xb; x++) this.px(x, y, fn ? c(x, y) : c);
    }
  }

  /** Copy another layer onto this one; fully transparent pixels are skipped. */
  draw(src, dx = 0, dy = 0) {
    for (let y = 0; y < src.h; y++) {
      const ty = y + dy;
      if (ty < 0 || ty >= this.h) continue;
      for (let x = 0; x < src.w; x++) {
        const c = src.d[y * src.w + x];
        if (c >>> 24 === 0) continue;
        const tx = x + dx;
        if (tx < 0 || tx >= this.w) continue;
        this.d[ty * this.w + tx] = c;
      }
    }
  }

  toImageData() {
    return new ImageData(new Uint8ClampedArray(this.buffer), this.w, this.h);
  }
}
