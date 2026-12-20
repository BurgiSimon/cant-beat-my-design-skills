// A Layer is a grid of packed pixels (see color.js) with the few drawing tools a pixel painter needs.
// A colour argument can also be a function (x, y) => colour, which is how roofs get their tiles and fields their rows.
//
// The land layer also keeps planes: for every pixel it records, next to the colour, how far away the thing is, the
// row where it stands on the ground, a few flags (faces the sky, can look wet, must survive snow, is glass), which
// object it belongs to and what a click on it would mean. The painters set these with stamp() before they paint a
// thing, and every pixel they write takes the current stamp. Two more planes are written apart from the stamp: where
// a shadow lies (mark()), so a grey sky can take the shadows away again, and a fixed noise byte per pixel, so snow
// and frost can come and go by a threshold and always settle on the same pixels first. The weather, the night and
// the life on the scene will read these, so none of them has to paint the world again. They do not hold the colours
// before the light: the colours are baked, so a new season is a new paint (see README.md).
//
// A layer with planes can also hide what it paints behind what is already there: with zt set (metres), a pixel is
// only written where nothing nearer than the stamp's depth by more than zt has been painted. world.js paints the
// ground first and then everything that stands on it from far to near this way, so the crest of the Rain hides the
// houses behind it and the slope in front of a house hides its foot.

export const FLAG = {
  UP: 1, // faces the sky: snow lies here, rain shines here
  WET: 2, // roofs, roads and tracks, which darken in the rain
  EDGE: 4, // hedges, tracks and eaves, which stay dark under snow
  GLASS: 8, // windows, lit at night
  WATER: 16, // streams
  PUDDLE: 32, // where puddles form on tracks and the path
  LEAF: 64, // foliage, which the seasons recolour
  WALL: 128, // walls and fronts
};

/** What the shadow plane holds at a pixel. */
export const SHADE = {
  NONE: 0,
  CAST: 1, // a cast shadow of the sun: a tree's, a house's, the chestnut's
  CLOUD: 2, // a cloud's shadow on the meadow
};

export class Planes {
  constructor(n, w) {
    this.depth = new Uint16Array(n); // metres from the drone; 0 is the open sky
    this.foot = new Uint16Array(n); // the world row where the thing stands on the ground
    this.flags = new Uint8Array(n);
    this.hit = new Uint8Array(n); // what a click here means (marks.js, HIT)
    this.obj = new Uint16Array(n); // which parcel, house or tree (marks.js)
    this.shadow = new Uint8Array(n); // SHADE: what shadow lies here
    this.noise = new Uint8Array(n); // a fixed value per pixel, 0–255, for thresholds that must not flicker
    for (let i = 0; i < n; i++) {
      let h = Math.imul(i % w, 374761393) + Math.imul((i / w) | 0, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      this.noise[i] = (h ^ (h >>> 16)) & 255;
    }
    this.s = { depth: 0, foot: 0, flags: 0, hit: 0, obj: 0 };
  }

  put(i) {
    const s = this.s;
    this.depth[i] = s.depth;
    this.foot[i] = s.foot;
    this.flags[i] = s.flags;
    this.hit[i] = s.hit;
    this.obj[i] = s.obj;
    this.shadow[i] = 0;
  }
}

export class Layer {
  constructor(w, h, planes = false) {
    this.w = w;
    this.h = h;
    this.buffer = new ArrayBuffer(w * h * 4);
    this.d = new Uint32Array(this.buffer);
    this.g = planes ? new Planes(w * h, w) : null;
    this.zt = 0; // the depth test's tolerance in metres; 0 is off
  }

  /** Whether pixel i may be painted: always, unless the depth test is on and something nearer is there. */
  open(i) {
    if (!this.zt) return true;
    const d = this.g.depth[i];
    return d === 0 || d + this.zt >= this.g.s.depth;
  }

  /** Write one plane at a pixel directly, outside the stamp (for the shadow plane). */
  mark(x, y, plane, v) {
    if (!this.g || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.g[plane][(y | 0) * this.w + (x | 0)] = v;
  }

  /** Set part of the stamp every following pixel records; returns the previous stamp, for restore(). */
  stamp(values) {
    if (!this.g) return null;
    const s = this.g.s;
    const before = { depth: s.depth, foot: s.foot, flags: s.flags, hit: s.hit, obj: s.obj };
    if (values.depth !== undefined) s.depth = values.depth;
    if (values.foot !== undefined) s.foot = values.foot;
    if (values.flags !== undefined) s.flags = values.flags;
    if (values.hit !== undefined) s.hit = values.hit;
    if (values.obj !== undefined) s.obj = values.obj;
    return before;
  }

  restore(before) {
    if (this.g && before) this.g.s = before;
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
    const i = y * this.w + x;
    if (this.zt && !this.open(i)) return;
    this.d[i] = typeof c === "function" ? c(x, y) : c;
    if (this.g) this.g.put(i);
  }

  rect(x, y, w, h, c) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + w));
    const y1 = Math.min(this.h, Math.floor(y + h));
    const fn = typeof c === "function";
    for (let yy = y0; yy < y1; yy++) {
      const row = yy * this.w;
      for (let xx = x0; xx < x1; xx++) {
        if (this.zt && !this.open(row + xx)) continue;
        this.d[row + xx] = fn ? c(xx, yy) : c;
        if (this.g) this.g.put(row + xx);
      }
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
        for (let x = xa; x <= xb; x++) {
          if (this.zt && !this.open(row + x)) continue;
          this.d[row + x] = fn ? c(x, y) : c;
          if (this.g) this.g.put(row + x);
        }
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

  /** A copy of a rectangle of this layer, as a new layer without planes (for sprites). */
  crop(x, y, w, h) {
    const out = new Layer(w, h);
    for (let yy = 0; yy < h; yy++) {
      const sy = y + yy;
      if (sy < 0 || sy >= this.h) continue;
      for (let xx = 0; xx < w; xx++) {
        const sx = x + xx;
        if (sx < 0 || sx >= this.w) continue;
        out.d[yy * w + xx] = this.d[sy * this.w + sx];
      }
    }
    return out;
  }

  toImageData() {
    return new ImageData(new Uint8ClampedArray(this.buffer), this.w, this.h);
  }
}
