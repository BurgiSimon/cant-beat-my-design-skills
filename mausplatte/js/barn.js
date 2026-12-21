// The barn cut open: the five services as five parts of one building. The barn is painted once per season as bare
// colour, then lit by its own lamps for day or night; what moves is drawn on top, twelve times a second at most and
// only while the drawing is on screen. One metre is 26 pixels. Choosing a part turns the rest into a grey drawing.

import { BAYER, hash, vnoise, clamp, lerp } from "./scene/noise.js";
import { L } from "./lang.js";

export const W = 344, H = 318;
const PARTS = ["foot", "plate", "door", "cat", "roof"], [FOOT, PLATE, DOOR, CAT, ROOF] = [1, 2, 3, 4, 5];

// heights: the ridge, the upper floor, the threshing floor, the ring of beams under the legs, the floor of the foot
const RIDGE = 24, MID = 190, UP = 130, TENN = 198, RING = 231, BASE = 298;
const LEGS = [110, 164, 218, 272];
const roofY = (x) => RIDGE + Math.abs(x - MID) * 0.5;
const groundY = (x) => (x < MID ? 266 : 268 + (x - 288) * 0.07) + (vnoise(x / 17, 3, 5) - 0.5) * 3;

// ── colour: kept in linear light, as in the big picture
const lin = (v) => (v / 255) ** 2.2, LUT = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) {
  const v = i / 1536;
  LUT[i] = 255 * Math.min(1, v > 0.8 ? (0.8 + (1 - Math.exp(-(v - 0.8) * 2.2)) * 0.2) ** 0.4545 : v ** 0.4545);
}
const out8 = (v) => LUT[v > 2.66 ? 4095 : (v * 1536) | 0], SHADE = Float32Array.from({ length: 65 }, (_, i) => 1.075 ** (i - 32));
const cache = new Map();
/** "#rrggbb" takes the light of its place, "!#rrggbb" shines by itself. */
const col = (s) => {
  let c = cache.get(s);
  if (!c) {
    const o = s[0] === "!" ? 1 : 0, v = [1, 3, 5].map((k) => parseInt(s.slice(o + k, o + k + 2), 16));
    cache.set(s, (c = [...v.map(lin), o, (0xff000000 | (v[2] << 16) | (v[1] << 8) | v[0]) >>> 0]));
  }
  return c;
};

const OUT = 0, CUT = 1, INFOOT = 2, UNDER = 3, HALL = 4, LOFT = 5; // where a pixel is, for the light

/** What both the paper and the moving pictures can do. */
class Pen {
  rect(x, y, w, h, c, t = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, t);
  }
  /** A sheet of metal or a board with a light upper and a dark lower edge. */
  slab(x, y, w, h, c, t = 0) {
    this.rect(x, y, w, h, c, t);
    this.rect(x, y, w, 1, c, t + 4);
    this.rect(x, y + h - 1, w, 1, c, t - 5);
    this.rect(x + w - 1, y + 1, 1, h - 1, c, t - 3);
  }
  line(x0, y0, x1, y1, c, t = 0) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c, t);
  }
  /** A thick line with a dark side: arms, legs, poles. */
  limb(ax, ay, bx, by, r, c, t = 0, dark = 1) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.max(ay, by) + r; y++)
      for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.max(ax, bx) + r; x++) {
        const k = clamp(((x - ax) * dx + (y - ay) * dy) / l), ex = x - ax - dx * k, ey = y - ay - dy * k;
        if (ex * ex + ey * ey <= r * r) this.put(x, y, c, t + (ex * dark > r * 0.35 ? -4 : ex * dark < -r * 0.5 ? 2 : 0));
      }
  }
  art(rows, pal, x, y, flip = false, t = 0) {
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) {
        const k = r[flip ? r.length - 1 - i : i];
        if (k !== "." && k !== " ") this.put(x + i, y + j, pal[k], t);
      }
    });
  }
}

/** The sheet the barn is painted on: bare colour, no light yet. */
class Sheet extends Pen {
  constructor() {
    super();
    const n = W * H;
    this.rgb = new Float32Array(n * 3);
    this.on = new Uint8Array(n);
    this.glow = new Uint32Array(n);
    this.room = new Uint8Array(n);
    this.part = new Uint8Array(n);
    this.near = new Uint8Array(n); // in front of whoever walks past
    Object.assign(this, { r: OUT, p: 0, f: 0 });
  }
  at(room, part, front = 0) {
    Object.assign(this, { r: room, p: part, f: front });
    return this;
  }
  put(x, y, c, t = 0) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x, v = col(c), k = SHADE[clamp(Math.round(t) + 32, 0, 64)];
    this.rgb[i * 3] = v[0] * k;
    this.rgb[i * 3 + 1] = v[1] * k;
    this.rgb[i * 3 + 2] = v[2] * k;
    this.on[i] = 1;
    this.glow[i] = v[3] ? v[4] : 0;
    this.room[i] = this.r;
    this.part[i] = this.p;
    this.near[i] = this.f;
  }
  /** Darkens or lightens what is there. */
  tone(x, y, t) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3, k = SHADE[clamp(Math.round(t) + 32, 0, 64)];
    for (let q = 0; q < 3; q++) this.rgb[i + q] *= k;
  }
  clear(x, y) {
    if (x >= 0 && y >= 0 && x < W && y < H) this.on[y * W + x] = 0;
  }
}

// ── materials
const LARCH = ["#8a6547", "#7f5b3f", "#957051"], OLD = ["#55392a", "#493025", "#604231"], ENDS = ["#cfa877", "#c49b6a", "#d8b486"], BOARD = ["#a3805c", "#987553", "#ad8a66"];
const SLABS = ["#8f8c87", "#a5a19b", "#77757a", "#8c7c6c", "#86898f", "#9b9288"];
const GNEISS = ["#93908a", "#a09c96", "#85837f", "#978a7a", "#8b8f94", "#7b7977"];

/** A lamp on its cord. */
const pendant = (g, x, y0, y) => {
  g.rect(x, y0, 1, y - y0, "#23272d");
  for (let j = 0; j < 4; j++) g.rect(x - 1 - j, y + j, 3 + j * 2, 1, "#4f6474", j ? 0 : 4);
  g.rect(x - 2, y + 4, 5, 1, "!#fff0c8");
  g.rect(x - 1, y + 5, 3, 1, "!#ffe2a0");
};

/** Logs lying one on the other, seen from their long side. */
const logs = (g, x0, y0, x1, y1, h, seed, cols, t = 0, inside = null) => {
  for (let y = y0; y < y1; y++) {
    const row = Math.floor((y - y0) / h), k = (y - y0) % h, joint = Math.floor(hash(row, seed, 4) * (x1 - x0) * 1.6) + x0;
    for (let x = x0; x < x1; x++) {
      if (inside && !inside(x, y)) continue;
      const half = x < joint ? 0 : 1, c = cols[Math.floor(hash(row, seed + half, 1) * cols.length)];
      const grain = vnoise(x / 11 + row * 7, y * 0.9 + seed, 3), fine = hash(x >> 2, y, seed);
      let v = t + (grain - 0.5) * 7 + (fine - 0.5) * 2 + (hash(row, half, seed + 9) - 0.5) * 4;
      if (k === 0) v += 3;
      if (k === h - 1) v -= 11;
      else if (k === h - 2) v -= 3;
      if (x === joint) v -= 8;
      else if (vnoise(x / 7, y * 3.1, seed + 30) > 0.84) v -= 5; // cracks
      g.put(x, y, c, v);
    }
    if (k === 3 && hash(row, seed, 77) < 0.55) {
      const x = Math.floor(lerp(x0 + 6, x1 - 6, hash(row, seed, 78)));
      if (!inside || inside(x, y)) g.put(x, y, cols[0], -8), g.put(x + 1, y, cols[0], -6), g.put(x, y - 1, cols[0], -5);
    }
  }
};

/** A log cut across, with its rings. */
const end = (g, x, y, w, h, seed) => {
  const c = ENDS[Math.floor(hash(seed, 1) * 3)], cx = x + w * (0.3 + 0.4 * hash(seed, 2)), cy = y + h * (0.35 + 0.4 * hash(seed, 3)), split = hash(seed, 4) * 6.28;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = x + i + 0.5 - cx, dy = y + j + 0.5 - cy, d = Math.hypot(dx, dy), edge = i === w - 1 || j === h - 1;
      let t = edge ? -11 : (Math.floor(d * 0.75 + hash(seed, 5)) & 1 ? -3 : 1) + (i === 0 || j === 0 ? 2 : 0);
      if (!edge && d > 1 && Math.abs(Math.sin(Math.atan2(dy, dx) - split)) < 0.16 && Math.cos(Math.atan2(dy, dx) - split) > 0) t -= 7;
      g.put(x + i, y + j, c, t);
    }
};

/** A dry stone wall. */
const masonry = (g, x0, y0, x1, y1, seed, t = 0, inside = null, big = 1) => {
  let y = y0, row = 0;
  while (y < y1) {
    const h = Math.round((5 + hash(row, seed, 1) * 4) * big);
    let x = x0 - Math.floor(hash(row, seed, 2) * 9), n = 0;
    while (x < x1) {
      const w = Math.round((7 + hash(n, row, seed) * 10) * big), c = GNEISS[Math.floor(hash(n, row, seed + 1) * GNEISS.length)], k = (hash(n, row, seed + 2) - 0.5) * 6;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const X = x + i, Y = y + j;
          if (X < x0 || X >= x1 || Y >= y1 || (inside && !inside(X, Y))) continue;
          const corner = (i === 0 || i === w - 2) && (j === 0 || j === h - 2), gap = i === w - 1 || j === h - 1 || (corner && hash(n, row, seed + i * 3 + j) < 0.7);
          g.put(X, Y, gap ? "#4c4743" : c, t + (gap ? -2 : k + (j === 0 ? 4 : 0) + (i === 0 ? 2 : 0) + (j === h - 2 ? -4 : 0) + (vnoise(X / 3, Y / 2, seed) - 0.5) * 5));
        }
      x += w;
      n++;
    }
    y += h;
    row++;
  }
};

/** Boards seen on their upper side, running away from us: a narrow band. */
const boards = (g, x0, y0, x1, h, seed, cols) => {
  for (let x = x0; x < x1; x++) {
    const a = MID + (x - MID) * 1, n = Math.floor(a / 13 + 40);
    for (let j = 0; j < h; j++) {
      const s = Math.round((x - MID) * (h - j) * 0.012), k = Math.floor((x + s) / 13 + 40), seam = (((x + s) % 13) + 13) % 13 === 0;
      g.put(x, y0 + j, cols[Math.floor(hash(k, seed) * cols.length)], (seam ? -8 : 0) + j * 0.7 - 1 + (hash(x, j, seed + n) - 0.5) * 3);
    }
  }
};

/** A floor in section: the ends of its boards, and the beam that carries them. */
const floorCut = (g, x0, x1, y, h, seed) => {
  for (let x = x0, n = 0; x < x1; n++) {
    const w = Math.min(x1 - x, 9 + Math.floor(hash(n, seed) * 5));
    for (let j = 0; j < 3; j++) for (let i = 0; i < w; i++) g.put(x + i, y + j, ENDS[n % 3], i === w - 1 ? -10 : j === 0 ? 3 : j === 2 ? -4 : (hash(x + i, j, seed) - 0.5) * 4);
    x += w;
  }
  for (let j = 3; j < h; j++) for (let x = x0 - 4; x < x1 + 4; x++) g.put(x, y + j, OLD[2], (vnoise(x / 13, j * 0.8, seed) - 0.5) * 8 + (j === 3 ? 3 : j === h - 1 ? -8 : 2));
  for (const x of [x0 - 4, x1 - h + 7]) end(g, x, y + 3, h - 3, h - 3, seed + x);
};

const screen = (g, x, y, w, h) => {
  g.slab(x, y, w, h, "#7d868d", -1);
  g.rect(x + 1, y + 1, w - 2, h - 3, "#2a3036");
  g.rect(x + w / 2 - 2, y + h, 4, 2, "#5d666d", -2);
  g.rect(x + w / 2 - 4, y + h + 2, 8, 1, "#5d666d");
};

const CASE = "#a7b0b5", CASE2 = "#949ea4";
const cabinet = (g, x, y, w, h, { open = false, c = CASE } = {}) => {
  g.rect(x, y - 2, w, 2, c, 3); // its top
  g.slab(x, y, w, h, c);
  g.rect(x, y + h - 3, w, 3, "#5d666d", -3);
  if (!open) {
    g.rect(x + 1, y + 1, w - 2, 1, c, -5);
    g.rect(x + w - 4, y + 15, 1, 6, "#4b5359");
    for (let k = 0; k < 3; k++) g.rect(x + 4, y + h - 13 + k * 2, w - 9, 1, c, -7);
    g.rect(x + 3, y + 3, 8, 3, "#e8e6dc");
    g.rect(x + 4, y + 4, 5, 1, "#5d666d");
  } else {
    g.rect(x + 2, y + 2, w - 4, h - 6, "#39424a");
    for (let k = 0; k < 4; k++) {
      const yy = y + 4 + k * 8;
      g.rect(x + 3, yy + 5, w - 6, 1, "#c6ccd0"); // the rail
      for (let i = 0, X = x + 3; X < x + w - 5; i++) {
        const m = 2 + Math.floor(hash(i, k, 91) * 4), cc = ["#cdd2d4", "#6f7d88", "#8fa0a8", "#3f5866", "#b9b39f"][Math.floor(hash(i, k, 92) * 5)];
        g.rect(X, yy, Math.min(m, x + w - 4 - X), 5, cc, hash(i, k, 93) * 4 - 2);
        g.put(X, yy + 1, "#1f252b");
        X += m + 1;
      }
      for (let X = x + 4; X < x + w - 4; X += 2) if (hash(X, k, 94) < 0.7) g.put(X, yy + 6, ["#3d6a8c", "#7a9a48", "#8c3b30", "#2a2d33"][Math.floor(hash(X, k, 95) * 4)]);
    }
  }
};

// ── the devices on the shelves: seven columns of four
export const DEVICES = [];
for (let c = 0; c < 7; c++) for (let r = 0; r < 4; r++) DEVICES.push({ x: 151 + c * 16, y: BASE - 48 + r * 14, kind: Math.floor(hash(c, r, 12) * 6), n: DEVICES.length });
const device = (g, d) => {
  const { x, y, kind: k } = d; // y: the board it stands on
  if (k === 0) {
    g.slab(x, y - 9, 12, 9, "#98a2a8");
    g.rect(x + 1, y - 3, 10, 1, "#3a4048");
    for (let i = 1; i < 11; i += 2) g.put(x + i, y - 2, "#d9c27a"), g.put(x + i, y - 8, "#4b5359");
    g.rect(x + 2, y - 7, 5, 3, "#2e3f3a");
  } else if (k === 1) {
    g.slab(x + 1, y - 5, 10, 5, "#3a4048", 2);
    g.rect(x + 2, y - 11, 1, 6, "#23272d");
    g.rect(x + 9, y - 11, 1, 6, "#23272d");
    for (let i = 3; i < 8; i += 2) g.put(x + i, y - 3, "#7d868d");
  } else if (k === 2) {
    g.slab(x, y - 6, 12, 6, "#4f6474");
    for (let i = 1; i < 10; i += 2) g.put(x + i, y - 3, "#141a20"), g.put(x + i, y - 2, "#c9b26a");
  } else if (k === 3) {
    // a coil of cable
    for (let j = 0; j < 9; j++) for (let i = 0; i < 11; i++) { const e = Math.hypot(i - 5, j - 4); if (e < 5 && e > 1.7) g.put(x + i, y - 9 + j, "#2d3f55", Math.floor(e * 1.4) & 1 ? 5 : -1); }
  } else if (k === 4) {
    g.slab(x + 1, y - 10, 5, 10, "#b4bbbf");
    g.slab(x + 6, y - 10, 5, 10, "#a7b0b5");
    for (const i of [2, 7]) g.rect(x + i, y - 8, 3, 2, "#2e3f3a"), g.rect(x + i, y - 5, 3, 1, "#4b5359"), g.rect(x + i, y - 3, 3, 1, "#4b5359");
  } else {
    g.slab(x + 1, y - 8, 10, 8, "#c4beac");
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) if (Math.hypot(i - 2.5, j - 2) < 3) g.put(x + 3 + i, y - 7 + j, "#efeee6");
    g.line(x + 5, y - 4, x + 7, y - 6, "#23272d");
  }
  // its number
  g.rect(x + 2, y, 8, 3, "#e9e7de");
  for (let i = 0; i < 2; i++) g.rect(x + 3 + i * 3, y + 1, 2 - (hash(d.n, i) < 0.4 ? 1 : 0), 1, "#2a2d33");
};

// ── painting it all, from the back to the front
const inLoft = (x, y) => y < UP && x >= 92 && x < 289 && y > roofY(x) + 12;

const paintGround = (g, season) => {
  const snow = season === "winter", grass = { spring: ["#7b9c52", "#8fae5c"], summer: ["#6f9148", "#82a254"], autumn: ["#a08a45", "#b59a4c"], winter: ["#f1f3fa", "#dfe5f2"] }[season];
  g.at(OUT, 0);
  for (let x = 4; x < W - 3; x++) {
    const inBarn = x > 94 && x < 286, top = Math.round(groundY(x)), side = Math.min(x - 4, W - 4 - x), deep = 26 + 12 * vnoise(x / 23, 1, 9);
    for (let y = inBarn ? BASE + 2 : top; y < H; y++) {
      const d = y - (inBarn ? 268 : top), b = BAYER[((y & 3) << 2) | (x & 3)], hatch = ((x + y) % 6) === 0;
      const solid = clamp((deep - d) / 11) * clamp((side + 3) / 14);
      if (solid > b) {
        const big = vnoise(x / 7, y / 4.6, 61), c = d < 4 && !inBarn ? "#5d4632" : big > 0.7 ? "#85807a" : "#6e5741";
        g.put(x, y, c, (vnoise(x / 3, y / 2.4, 62) - 0.5) * 9 + (big > 0.7 && vnoise(x / 7, (y + 1) / 4.6, 61) <= 0.7 ? -7 : 0) + (hash(x, y, 63) < 0.05 ? -7 : 0) - d * 0.08);
      } else if (hatch && d < deep + 12 && side > 3) g.put(x, y, "#8d8a86", -2);
    }
    if (inBarn) continue;
    if (snow) {
      const n = 5 + Math.round(vnoise(x / 13, 8, 3) * 4);
      for (let y = top - n; y < top + 1; y++) if (side > 10 || BAYER[((y & 3) << 2) | (x & 3)] < side / 10) g.put(x, y, grass[y > top - 2 || y === top - n ? 1 : 0], y === top - n ? -2 : 0);
    } else {
      for (let j = 0; j < 3; j++) if (side > 5 || hash(x, j) < side / 6) g.put(x, top + j, grass[hash(x, j, 5) < 0.5 ? 0 : 1], -j * 3);
      const n = hash(x, 1, 6), h = n < 0.2 ? 4 : n < 0.45 ? 2 : n < 0.7 ? 1 : 0;
      for (let j = 0; j < h; j++) g.put(x + (j > 2 ? 1 : 0), top - 1 - j, grass[j & 1], j * 1.5 - 1);
      if (h > 3 && side > 12 && season !== "autumn" && hash(x, 4, 8) < 0.55) g.put(x + 1, top - 5, ["#e2b13c", "#fbfaf4", "#d2453a", "#8a7fc0"][Math.floor(hash(x, 5) * 4)], 2), g.put(x + 1, top - 6, ["#e2b13c", "#fbfaf4", "#d2453a", "#8a7fc0"][Math.floor(hash(x, 5) * 4)], 4);
    }
  }
};

const paintFoot = (g) => {
  g.at(INFOOT, FOOT);
  masonry(g, 106, RING + 6, 274, BASE - 6, 11, -5);
  for (let x = 106; x < 274; x++) for (let j = 0; j < 6; j++) g.put(x, BASE - 6 + j, "#8f8a82", (vnoise(x / 9, j, 4) - 0.5) * 7 + j * 0.8 - 3 - (((x + j * (x < MID ? 1 : -1)) % 19 === 0) ? 7 : 0));
  g.rect(106, RING + 6, 168, 2, OLD[1], -2); // the ceiling's boards
  // a slot in the wall for air and a little daylight
  g.rect(114, RING + 12, 20, 9, "#5d5650", -5);
  g.rect(116, RING + 13, 16, 7, "!#c9dcea");
  g.rect(121, RING + 13, 1, 7, "#3a4048");
  g.rect(126, RING + 13, 1, 7, "#3a4048");
  // the rack
  for (const x of [148, 204, 263]) g.rect(x, BASE - 60, 2, 58, "#6d767c", -1), g.rect(x + 1, BASE - 60, 1, 58, "#6d767c", -6);
  for (let r = 0; r < 4; r++) {
    g.rect(148, BASE - 48 + r * 14, 117, 3, "#7d868d", -2);
    g.rect(148, BASE - 48 + r * 14, 117, 1, "#a7b0b5");
    for (let x = 150; x < 263; x++) g.tone(x, BASE - 45 + r * 14, -7), g.tone(x, BASE - 44 + r * 14, -4);
  }
  for (const d of DEVICES) device(g, d);
  pendant(g, 139, RING + 8, RING + 11);
  // the ladder that whoever wants to come along has to carry
  g.limb(111, BASE - 3, 108, BASE - 40, 0.8, "#b9bfc2");
  g.limb(117, BASE - 2, 113, BASE - 40, 0.8, "#b9bfc2");
  for (let k = 0; k < 7; k++) g.line(110.6 - k * 0.45, BASE - 7 - k * 5, 116 - k * 0.55, BASE - 7 - k * 5, "#98a2a8");
  // the walls, cut
  g.at(CUT, FOOT);
  masonry(g, 93, RING + 7, 106, BASE + 1, 21, 1);
  masonry(g, 274, RING + 7, 287, BASE + 1, 25, 1);
  for (let x = 90; x < 290; x++) for (let j = 0; j < 5; j++) g.put(x, BASE + j, GNEISS[Math.floor(hash(Math.floor(x / 23), 9) * 6)], (x % 23 === 0 ? -9 : 0) + (j === 0 ? 4 : j === 4 ? -7 : 0) + (vnoise(x / 4, j, 7) - 0.5) * 5);
  for (let y = RING + 7; y < BASE; y++) g.tone(105, y, -5), g.tone(274, y, 3);
};

const leg = (g, x, k, t) => {
  // k: 1 in front, smaller behind
  const y0 = k === 1 ? TENN + 15 : TENN + 14, y1 = k === 1 ? RING : RING - 2;
  for (let y = y0; y < y1; y++) {
    const w = (4.2 + ((y - y0) / (y1 - y0)) * 1.8) * k;
    for (let i = Math.round(-w); i < Math.round(w); i++) g.put(x + i, y, OLD[2], t + (i < -w + 2 ? 3 : i > w - 3 ? -6 : 0) + (vnoise(i * 0.8, y / 6, x) - 0.5) * 9 + (y < y0 + 2 ? -6 : 0));
  }
  const r = Math.round(13 * k), h = k === 1 ? 6 : 4, c = GNEISS[Math.floor(hash(x, 3) * 3)];
  for (let j = 0; j < h; j++) {
    const inset = j === 0 ? 2 : j === h - 1 ? 3 : j === 1 || j === h - 2 ? 1 : 0;
    for (let i = -r + inset + (hash(x, j, 5) < 0.4 ? 1 : 0); i < r - inset; i++) g.put(x + i, TENN + 10 + j, c, t + (j === 0 ? 7 : j === 1 ? 4 : j === h - 1 ? -9 : 0) + (vnoise(i / 3 + x, j, 8) - 0.5) * 8);
  }
};

const paintLegs = (g, snow) => {
  g.at(UNDER, PLATE);
  for (const x of LEGS) leg(g, Math.round(MID + (x - MID) * 0.84), 0.8, -8);
  for (const x of LEGS) leg(g, x, 1, 0);
  g.at(CUT, PLATE);
  for (let j = 0; j < 7; j++) for (let x = 88; x < 292; x++) g.put(x, RING + j, OLD[2], (vnoise(x / 15, j * 0.9, 31) - 0.5) * 9 + (j === 0 ? 5 : j === 6 ? -9 : 1));
  end(g, 84, RING, 8, 7, 41);
  end(g, 288, RING, 8, 7, 42);
  for (const x of LEGS) g.put(x, RING + 3, "#d9a868"), g.put(x + 1, RING + 3, "#d9a868", -5); // the pegs
  if (snow) for (const x of [84, 85, 86, 87, 88, 291, 292, 293, 294, 295]) g.put(x, RING - 1, "#f1f3fa");
};

const WIN = [[122, 152, 16, 15], [180, 70, 22, 19]];
const frameAt = (g, [x, y, w, h]) => g.slab(x - 2, y - 2, w + 4, h + 4, "#a3805c", 2);
/** What the two windows and the slot in the foot show: the sky of the hour, and from the loft the mountain. */
const paintOutlook = (g, dark) => {
  const sky = dark ? ["!#121b40", "!#1f2c5a", "!#3c4c82"] : ["!#5b98d0", "!#8fbfe2", "!#cfe4f0"], hill = dark ? ["!#4b5c94", "!#2b3763"] : ["!#a08c86", "!#74686e"];
  WIN.forEach(([x, y, w, h], n) => {
    g.at(n ? LOFT : HALL, n ? ROOF : DOOR);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = Math.min(2, Math.floor((j / h) * 2.4 + BAYER[((j & 3) << 2) | (i & 3)] * 0.9)), top = n ? 4 + Math.max((12 - i) * (i < 12 ? 1.25 : 0), (i - 12) * 1.5) - (i > 8 && i < 13 ? 1 : 0) + hash(i, 2) : 9 + Math.sin(i / 3) * 2;
        g.put(x + i, y + j, j > top + (n && i > 17 ? -3 : 0) ? (i > 12 || !n ? hill[1] : hill[0]) : dark && hash(i, j, 14 + n) < 0.03 ? "!#e8ecf4" : sky[k]);
      }
    g.at(n ? LOFT : HALL, n ? ROOF : DOOR);
    g.rect(x + (w >> 1), y, 1, h, "#a3805c", 2);
    g.rect(x, y + (h >> 1), w, 1, "#a3805c", 2);
  });
  g.at(INFOOT, FOOT);
  for (const [x, w] of [[116, 5], [122, 4], [127, 5]]) g.rect(x, RING + 13, w, 7, dark ? "!#1f2c5a" : "!#cfe4f0");
};

const paintHall = (g) => {
  g.at(HALL, CAT);
  const top = UP + 8;
  logs(g, 98, top, 283, TENN - 6, 9, 51, LARCH);
  boards(g, 98, TENN - 6, 283, 6, 52, BOARD);
  for (let x = 98; x < 283; x++) for (let j = 0; j < 5; j++) if (BAYER[((j & 3) << 2) | (x & 3)] > j / 5) g.tone(x, top + j, -5); // under the ceiling
  for (let x = 98; x < 283; x++) g.tone(x, TENN - 6, -6);
  frameAt(g, WIN[0]);
  // the post in the middle of the floor, with its two braces
  g.limb(158, top + 13, 166, top + 1, 1.6, OLD[2], 2);
  g.limb(151, top + 13, 143, top + 1, 1.6, OLD[2], 2);
  for (let y = top; y < TENN - 3; y++) for (let i = 0; i < 6; i++) g.put(152 + i, y, OLD[2], (i === 0 ? 5 : i === 5 ? -7 : 1) + (vnoise(i * 0.9, y / 7, 71) - 0.5) * 8);
  // cable trunking along the wall, and what drops out of it
  g.slab(170, top + 3, 108, 4, "#b4bbbf");
  for (let x = 174; x < 276; x += 6) g.put(x, top + 5, "#7d868d");
  const cy = TENN - 42;
  for (const [x, w] of [[176, 3], [199, 4], [246, 4], [262, 3]]) for (let i = 0; i < w; i++) g.line(x + i, top + 7, x + i, cy, ["#2a2d33", "#3d6a8c", "#5d666d", "#2a2d33"][i], -1);
  cabinet(g, 169, cy, 22, 39);
  cabinet(g, 192, cy, 22, 39, { open: true });
  cabinet(g, 215, cy, 24, 39, { c: CASE2 });
  cabinet(g, 240, cy, 19, 39);
  cabinet(g, 260, cy, 19, 39);
  // the warm one: a round thermometer, and Ida's blanket on top
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (Math.hypot(i - 3, j - 3) < 3.6) g.put(224 + i, cy + 9 + j, Math.hypot(i - 3, j - 3) > 2.6 ? "#4b5359" : "#efeee6");
  g.line(227, cy + 12, 229, cy + 10, "#23272d");
  g.rect(215, cy - 3, 24, 2, "#8c3b30");
  for (let x = 216; x < 239; x += 3) g.put(x, cy - 2, "#efe6d0");
  for (const x of [214, 215, 238, 239]) g.rect(x, cy - 2, 1, 3, "#8c3b30", -3);
  for (let x = 168; x < 281; x++) g.tone(x, TENN - 3, -8), g.tone(x, TENN - 2, -4); // their shadow on the boards
  // the telephone of whoever is on duty
  g.slab(159, top + 20, 8, 13, "#3a4048", 2);
  // ── by the door
  g.at(HALL, DOOR);
  for (let y = top; y < TENN; y++) for (let x = 98; x < 152; x++) g.part[y * W + x] = DOOR;
  // the visitors' book
  g.limb(117, TENN - 4, 119, TENN - 20, 0.9, OLD[2]);
  g.limb(129, TENN - 4, 127, TENN - 20, 0.9, OLD[2]);
  g.slab(113, TENN - 23, 20, 3, "#8f5f34");
  g.rect(115, TENN - 25, 8, 2, "#efeee6");
  g.rect(123, TENN - 25, 8, 2, "#efeee6", -2);
  g.rect(122, TENN - 25, 1, 2, "#7d868d");
  // the camera over the door
  g.rect(98, top + 5, 3, 2, "#5d666d");
  g.slab(101, top + 4, 8, 4, "#c6ccd0");
  g.rect(99, top + 5, 2, 2, "#23272d");
  // the recording lamp beside it is drawn live; a coat on its hook, the ceiling lamp
  g.rect(141, top + 15, 9, 2, OLD[2], 4);
  g.limb(145, top + 18, 145, top + 31, 2.6, "#4a5d75");
  pendant(g, 128, top, top + 5);
  for (let y = top + 12; y < TENN - 2; y++) for (let x = 90; x < 98; x++) g.put(x, y, OLD[x & 1], (x === 97 ? 4 : -4) + (vnoise(x, y / 9, 12) - 0.5) * 6); // the thickness of the wall, seen through the doorway
  g.at(CUT, DOOR);
  floorCut(g, 92, 288, TENN, 10, 81);
  for (let k = 0; k < 7; k++) end(g, 282, top + k * 9 - 1, 9, 9, 90 + k);
  end(g, 89, top, 9, 9, 101);
  g.slab(88, top + 8, 11, 5, "#cf9b5a"); // the lintel
  g.slab(88, TENN - 2, 11, 3, "#cf9b5a");
  for (let y = top; y < TENN + 10; y++) for (let x = 157; x < 300; x++) if (g.part[y * W + x] === DOOR) g.part[y * W + x] = CAT;
};

const sheaf = (g, x, y, k, inside) => {
  // a sheaf of rye lying down, its ears to the left: straw by straw, tied with straw
  for (let j = -4; j <= 4; j++)
    for (let i = 0; i < 31; i++) {
      const h = i < 11 ? 4.4 - i * 0.16 : i < 15 ? 2.6 : 2.6 + (i - 15) * 0.11, ear = i < 9 + ((j * 5 + k) & 3);
      if (Math.abs(j) > h || !inside(x + i, y + j) || (i < 3 && hash(i, j, k) < 0.5) || (i > 28 && hash(i, j, k) < 0.5)) continue;
      const row = (j + (i > 14 ? Math.round((i - 14) * j * 0.02) : 0)) & 1;
      const c = i === 12 || i === 13 ? "#7d5f2e" : ear ? ((i + Math.abs(j)) % 3 === 0 ? "#94723a" : "#c49f55") : row ? "#c9ab66" : "#dcc489";
      g.put(x + i, y + j, c, (j < -h + 1.4 ? 3 : j > h - 1.4 ? -8 : 0) + (hash(i >> 3, j, k) - 0.5) * 6);
    }
};

const SCREENS = [157, 180];
const paintLoft = (g) => {
  g.at(LOFT, ROOF);
  logs(g, 92, RIDGE, 289, UP - 6, 9, 61, LARCH, 0, inLoft);
  boards(g, 92, UP - 6, 289, 6, 62, BOARD);
  for (let x = 92; x < 289; x++) {
    g.tone(x, UP - 6, -6);
    for (let j = 0; j < 7; j++) { const y = Math.round(roofY(x)) + 13 + j; if (BAYER[((y & 3) << 2) | (x & 3)] > j / 7) g.tone(x, y, -6); }
  }
  frameAt(g, WIN[1]);
  // the tie beam, and on it what a barn is for
  for (let k = 0; k < 4; k++) sheaf(g, 129 + k * 31, 54, k, inLoft);
  sheaf(g, 145, 46, 8, inLoft);
  sheaf(g, 176, 46, 9, inLoft);
  sheaf(g, 207, 46, 10, inLoft);
  sheaf(g, 192, 38, 11, inLoft);
  for (let j = 0; j < 6; j++) for (let x = 92; x < 289; x++) if (inLoft(x, 58 + j)) g.put(x, 58 + j, OLD[2], (vnoise(x / 14, j, 33) - 0.5) * 9 + (j === 0 ? 5 : j === 5 ? -8 : 2));
  // shelf with folders, the coffee pot on top
  g.slab(98, UP - 32, 25, 29, "#8f5f34");
  for (let r = 0; r < 2; r++) {
    g.rect(100, UP - 30 + r * 13, 21, 11, "#4a2f1e");
    for (let i = 0; i < 7; i++) g.slab(100 + i * 3, UP - 28 + r * 13 + (hash(i, r, 3) < 0.3 ? 1 : 0), 3, 9 - (hash(i, r, 3) < 0.3 ? 1 : 0), ["#c6ccd0", "#5d7086", "#e9e7de", "#7d868d", "#8c3b30"][Math.floor(hash(i, r, 5) * 5)]), g.put(101 + i * 3, UP - 25 + r * 13, "#2a2d33");
  }
  g.art(["..k..", ".mmm.", ".mMmk", ".mMm.k", "kkkkk", ".mMmk", "mmMmm", "mmMmm"], { k: "#23272d", m: "#a7b0b5", M: "#d9dee0" }, 103, UP - 40);
  g.rect(111, UP - 36, 4, 4, "#efeee6");
  g.rect(115, UP - 35, 1, 2, "#efeee6", -3);
  // the plan of the line, pinned up
  g.rect(209, 70, 28, 18, "#e9e7de");
  g.rect(209, 88, 28, 1, "#e9e7de", -5);
  for (let x = 211; x < 235; x++) g.put(x, Math.round(86 - ((x - 211) / 24) ** 1.4 * 12), "#5d666d"), x % 6 || g.rect(x, Math.round(86 - ((x - 211) / 24) ** 1.4 * 12), 1, 3, "#5d666d");
  g.rect(211, 72, 9, 1, "#98a2a8");
  g.rect(211, 74, 6, 1, "#98a2a8");
  // the lamp over the desk, and the clock
  pendant(g, 148, 64, 82);
  for (let j = 0; j < 11; j++) for (let i = 0; i < 11; i++) { const e = Math.hypot(i - 5, j - 5); if (e < 5.6) g.put(124 + i, 78 + j, e > 4.4 ? "#3a4048" : "#efeee6", e > 4.4 ? 0 : 1); }
  // the desk with its two grey screens
  g.slab(152, UP - 24, 52, 3, "#c08a4e");
  g.rect(154, UP - 21, 2, 18, "#5d666d");
  g.rect(200, UP - 21, 2, 18, "#5d666d");
  g.slab(188, UP - 21, 12, 14, "#a7b0b5", -3);
  g.rect(191, UP - 17, 6, 1, "#4b5359");
  g.rect(191, UP - 11, 6, 1, "#4b5359");
  for (const x of SCREENS) screen(g, x, UP - 41, 21, 14);
  g.rect(163, UP - 25, 10, 1, "#c6ccd0", -2);
  for (let x = 152; x < 206; x++) g.tone(x, UP - 3, -7), g.tone(x, UP - 2, -3);
  // the hand lever: a cast foot, a scale, and the lever itself is drawn live
  for (let a = 0; a <= 40; a++) { const q = -Math.PI * (0.17 + (a / 40) * 0.66), r = 17; for (const e of [0, 1, 2]) g.put(Math.round(247 + Math.cos(q) * (r + e)), Math.round(UP - 15 + Math.sin(q) * (r + e)), e === 1 && a % 5 === 0 ? "#efeee6" : "#4b5359", e === 0 ? 2 : -2); }
  g.slab(241, UP - 18, 13, 15, "#4b5359");
  g.rect(238, UP - 5, 19, 3, "#3a4048");
  g.put(243, UP - 6, "#98a2a8"), g.put(251, UP - 6, "#98a2a8");
  for (let x = 236; x < 260; x++) g.tone(x, UP - 2, -6);
  g.slab(244, 70, 7, 3, "#5d666d");
  g.rect(245, 73, 5, 1, "!#fff0c8");
  // rope and helmet on the wall
  for (let j = 0; j < 12; j++) for (let i = 0; i < 10; i++) { const e = Math.hypot((i - 4.5) * 1.15, j - 5.5); if (e < 6 && e > 3.2) g.put(270 + i, UP - 36 + j, "#7f9f8c", Math.floor(i + j) & 1 ? 2 : -4); }
  g.rect(274, UP - 38, 2, 3, "#8f5f34");
  g.art([".wwwww.", "wwwwwww", "wwwwwww", "wWWWWWww"], { w: "#efeee6", W: "#b4bbbf" }, 258, UP - 40);
  g.rect(272, UP - 14, 14, 11, "#8f5f34", -1);
  for (let k = 0; k < 3; k++) g.rect(272, UP - 14 + k * 4, 14, 1, "#8f5f34", -8);
  g.at(CUT, ROOF);
  floorCut(g, 86, 294, UP, 8, 83);
  for (const x of [83, 289]) for (let y = UP - 9, k = 0; y > roofY(x + 4) + 9; y -= 9, k++) end(g, x, y, 9, 9, 110 + k + x);
};

const paintRoof = (g, snow) => {
  g.at(CUT, ROOF);
  const x0 = 62, x1 = 318;
  for (let x = x0; x < x1; x++) {
    const y = Math.round(roofY(x) + 0.01);
    if (Math.abs(x - MID) < 126) for (let j = 5; j < 7; j++) g.put(x, y + j, "#b08a62", (j === 5 ? 1 : -3) + (((x >> 1) % 9) ? 0 : -6));
    if (Math.abs(x - MID) < 122) for (let j = 7; j < 13; j++) g.put(x, y + j, OLD[2], (vnoise(x / 13, j + (x - MID) * 0.0, 45) - 0.5) * 7 + (j === 7 ? 3 : j === 12 ? -9 : 2));
  }
  end(g, MID - 5, RIDGE + 12, 10, 9, 121); // the ridge beam, and the two between it and the walls
  for (const s of [-1, 1]) end(g, MID + s * 51 - 4, Math.round(roofY(MID + 51)) + 12, 9, 9, 122 + s);
  // the slabs: every one lies on the one below it, its lower end in the air
  for (const s of [-1, 1])
    for (let d = 133, n = 0; d > -4; n++) {
      const len = 15 + Math.floor(hash(n, s, 7) * 9), c = SLABS[Math.floor(hash(n, s, 8) * SLABS.length)], t = (hash(n, s, 10) - 0.5) * 5;
      for (let i = 0; i < len + 7; i++) {
        const q = d - i, x = MID + (s > 0 ? q : -q - 1), y = Math.round(RIDGE + 5 + q * 0.5 - 4.4 * (1 - i / (len + 7)));
        if (q < -2) break;
        for (let j = 0; j < 5; j++) g.put(x, y - 4 + j, c, t + (j === 0 ? 7 : j === 1 ? 2 : j === 4 ? -12 : -2) + (i === 0 ? -8 : 0) + (vnoise(x / 3, j * 1.3, n + 50) - 0.5) * 8);
      }
      d -= len;
    }
  for (let x = 57; x < 323; x++) {
    // no daylight between the slabs and the boards
    let y = 0;
    while (y < H && !g.on[y * W + x]) y++;
    for (const y1 = roofY(x) + 5; y < y1; y++) if (!g.on[y * W + x]) g.put(x, y, "#3c3836");
  }
  if (snow)
    for (let x = x0 - 6; x < x1 + 6; x++) {
      const e = Math.min(x - x0 + 6, x1 + 5 - x), n = Math.round(Math.min(9, 2 + e * 0.9) + vnoise(x / 12, 2, 3) * 3.4);
      let y = 0;
      while (y < H && !g.on[y * W + clamp(x, 58, 321)]) y++;
      for (let j = -n; j < 1; j++) g.put(x, y + j, j > -2 ? "#c9d2e4" : j === -n ? "#cbd5e8" : "#f1f3fa");
      if (e > 6 && e < 20 && hash(x, 3) < 0.4) for (let j = 0; j < 4 + hash(x, 4) * 8; j++) g.put(x, Math.round(roofY(x)) + 7 + j, "#cfdfec", 2); // icicles
    }
  // the mast with the wind cups
  g.at(OUT, 0);
  g.rect(MID + 9, 7, 1, RIDGE - 3, "#4b4d52");
};

/** The steps, the landing, and the lamp over the door. */
export const STEP = (x) => (x >= 60 ? TENN : Math.min(Math.round(groundY(20)), TENN + Math.ceil((60 - x) / 5.6) * 7.4));
const paintSteps = (g, snow) => {
  g.at(OUT, DOOR);
  g.limb(64, TENN + 5, 64, 266, 1.7, OLD[2]);
  g.limb(84, TENN + 5, 84, 266, 1.7, OLD[2], -3);
  g.limb(66, 262, 82, TENN + 8, 1.1, OLD[1], 2);
  for (const k of [0, 1]) for (let i = 0; i <= 50; i++) for (let j = 0; j < 4; j++) g.put(61 - i, Math.round(TENN + 3 + i * 1.3) + j + k, OLD[k ? 2 : 1], j === 0 ? 3 : j === 3 ? -6 : 0);
  for (let n = 1; n < 9; n++) {
    const x = Math.round(60 - n * 5.6), y = Math.round(TENN + n * 7.4);
    g.slab(x - 3, y, 11, 3, "#8f5f34", 1);
    if (snow) g.rect(x - 3, y - 1, 6, 1, "#f1f3fa");
  }
  for (let x = 58; x < 92; x++) for (let j = 0; j < 4; j++) g.put(x, TENN + j, "#8f5f34", (x % 8 === 0 ? -8 : 0) + (j === 0 ? 5 : j === 3 ? -7 : 0) + (vnoise(x / 5, j, 3) - 0.5) * 4);
  if (snow) for (let x = 58; x < 70; x++) g.put(x, TENN - 1, "#f1f3fa");
  // the keypad on its post, and the lamp over the door
  g.at(OUT, DOOR);
  g.rect(82, TENN - 17, 2, 17, "#5d666d"), g.rect(83, TENN - 17, 1, 17, "#5d666d", -6);
  g.slab(79, TENN - 28, 8, 12, "#98a2a8");
  g.rect(80, TENN - 27, 6, 2, "#23302c");
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) g.put(80 + i * 2, TENN - 23 + j * 2, "#23272d");
  g.rect(84, 143, 5, 1, "#3a4048");
  g.rect(81, 143, 1, 3, "#3a4048"), g.rect(82, 142, 5, 1, "#3a4048");
  g.rect(79, 146, 5, 1, "#3a4048");
  g.rect(80, 147, 3, 3, "!#ffe2a0");
  // the rail in front of whoever climbs up
  g.at(OUT, DOOR, 1);
  g.limb(59, TENN, 59, TENN - 21, 1, OLD[2]);
  g.limb(13, 262, 13, 240, 1, OLD[2]);
  g.limb(59, TENN - 21, 12, 240, 1, "#8f5f34");
};

/** The one cable, the diode it goes through, and the pole it leaves by. */
export const CABLE = [[284, TENN - 14], [297, TENN - 14], [299, TENN - 12], [299, TENN + 3], [299, 216], [299, 226], [300, 240], [305, 250], [313, 252], [320, 246], [324, 236], [326, 226]];
const paintCable = (g) => {
  g.at(CUT, PLATE);
  for (let k = 0; k < CABLE.length - 1; k++) g.line(...CABLE[k], ...CABLE[k + 1], "#3a4048"), g.line(CABLE[k][0] + 1, CABLE[k][1], CABLE[k + 1][0] + 1, CABLE[k + 1][1], "#5d666d");
  g.at(OUT, PLATE);
  g.limb(327, 270, 327, 200, 1.5, OLD[2]);
  g.slab(321, 218, 12, 13, "#a7b0b5");
  g.rect(323, 221, 8, 1, "#5d666d");
  for (const [i, j] of [[0, 0], [-3, 1], [3, 1], [-5, 3], [5, 3]]) g.rect(327 + i, 201 + j, 1, 5, "#7d868d");
  g.line(321, 206, 333, 206, "#7d868d");
  // the diode: a box with the sign on it
  g.at(CUT, PLATE);
  g.slab(289, TENN + 5, 21, 15, "#c6ccd0");
  g.rect(290, TENN + 6, 19, 13, "#dfe3e6");
  for (let i = 0; i < 5; i++) g.rect(299 - (4 - i), TENN + 9 + i, 9 - i * 2, 1, "#23272d"); // it points down: outwards
  g.rect(295, TENN + 14, 9, 1, "#23272d");
  g.rect(299, TENN + 6, 1, 3, "#23272d"), g.rect(299, TENN + 15, 1, 4, "#23272d");
  g.rect(286, TENN + 10, 3, 2, "#4b5359"), g.rect(286, TENN + 16, 3, 2, "#4b5359");
};

const STEPS = [(g) => paintGround(g, g.season), paintFoot, (g) => paintLegs(g, g.snow), paintHall, paintLoft, (g) => paintRoof(g, g.snow), (g) => paintSteps(g, g.snow), paintCable];
const blank = (season) => Object.assign(new Sheet(), { season, snow: season === "winter" });
export const paintBarn = (season) => STEPS.reduce((g, step) => (step(g), g), blank(season));

// ── light
//            outside            the cut            the foot            under the floor     the threshing floor   the loft
const AMB = {
  light: [[1, 1, 1.03], [1.08, 1.05, 1], [0.36, 0.37, 0.42], [0.8, 0.82, 0.88], [0.56, 0.55, 0.56], [0.6, 0.59, 0.6]],
  dark: [[0.2, 0.25, 0.42], [0.3, 0.29, 0.33], [0.11, 0.115, 0.16], [0.12, 0.155, 0.28], [0.1, 0.1, 0.15], [0.1, 0.1, 0.15]],
};
const WARM = [1.5, 1.04, 0.62], COOL = [0.42, 0.55, 0.68], RED = [1.05, 0.03, 0.03], SKY = [0.62, 0.7, 0.8];
/** Every lamp: where, how far, its colour, what it lights (by room), and how much of it burns by day. */
export const LAMPS = {
  desk: { x: 148, y: 88, r: 112, c: WARM, in: { [LOFT]: 1, [CUT]: 0.45 }, day: 0.45, down: 1 },
  screens: { x: 179, y: 98, r: 40, c: COOL, in: { [LOFT]: 1 }, day: 0.5 },
  hall: { x: 128, y: 146, r: 84, c: WARM, in: { [HALL]: 1, [CUT]: 0.4 }, day: 0.45, down: 1 },
  cabinets: { x: 226, y: 144, r: 96, c: WARM, in: { [HALL]: 0.9, [CUT]: 0.4 }, day: 0.4 },
  door: { x: 81, y: 149, r: 96, c: WARM, in: { [OUT]: 0.9, [CUT]: 0.7, [UNDER]: 0.6 }, day: 0 },
  diode: { x: 312, y: 196, r: 46, c: COOL, in: { [OUT]: 0.7, [CUT]: 0.7, [UNDER]: 0.6 }, day: 0 },
  sill: { x: 191, y: 206, r: 120, c: WARM, in: { [UNDER]: 0.75, [OUT]: 0.35, [CUT]: 0.25 }, day: 0 },
  lever: { x: 247, y: 74, r: 84, c: WARM, in: { [LOFT]: 0.75, [CUT]: 0.2 }, day: 0.25, down: 1 },
  foot: { x: 139, y: 248, r: 92, c: WARM, in: { [INFOOT]: 0.7, [CUT]: 0.25 }, day: 0.8 },
  torch: { x: 0, y: 0, r: 37, c: [1.7, 1.5, 1.15], in: { [INFOOT]: 1 }, day: 0.8 },
  slot: { x: 124, y: 247, r: 44, c: SKY, in: { [INFOOT]: 0.7 }, day: 1, night: 0 },
  window: { x: 130, y: 160, r: 46, c: SKY, in: { [HALL]: 0.7 }, day: 1, night: 0 },
  gable: { x: 191, y: 80, r: 54, c: SKY, in: { [LOFT]: 0.7 }, day: 1, night: 0 },
  rec: { x: 114, y: 142, r: 40, c: RED, in: { [HALL]: 1.1, [CUT]: 0.8 }, day: 0.7, on: 0 },
  phone: { x: 163, y: 164, r: 26, c: COOL, in: { [HALL]: 1 }, day: 0.7, on: 0 },
};

/** The barn in the light of an hour: every pixel's light (for what moves in front) and its colour on the screen. */
export class Lit {
  constructor(sheet) {
    this.sheet = sheet;
    this.light = new Float32Array(W * H * 3);
    this.out = new Uint32Array(W * H);
    this.lamps = Object.fromEntries(Object.entries(LAMPS).map(([k, l]) => [k, { ...l, on: l.on ?? 1 }]));
  }
  set(theme) {
    this.theme = theme;
    paintOutlook(this.sheet, theme === "dark");
    this.relight(0, 0, W, H);
  }
  /** Sets a lamp, and lights its surroundings again if anything changed. */
  lamp(name, on, x, y) {
    const l = this.lamps[name];
    if (l.on === on && (x === undefined || (l.x === x && l.y === y))) return;
    const [ax, ay] = [l.x, l.y];
    l.on = on;
    if (x !== undefined) (l.x = x), (l.y = y);
    const r = l.r + 1;
    this.relight(Math.max(0, Math.min(ax, l.x) - r), Math.max(0, Math.min(ay, l.y) - r), Math.min(W, Math.max(ax, l.x) + r), Math.min(H, Math.max(ay, l.y) + r));
  }
  relight(x0, y0, x1, y1) {
    const { sheet: s, light, out } = this, amb = AMB[this.theme], day = this.theme === "light";
    const lamps = Object.values(this.lamps).map((l) => ({ ...l, k: l.on * (day ? l.day : l.night ?? 1) })).filter((l) => l.k > 0);
    for (let y = y0 | 0; y < y1; y++)
      for (let x = x0 | 0; x < x1; x++) {
        const i = y * W + x, room = s.on[i] ? s.room[i] : OUT, a = amb[room], b = BAYER[((y & 3) << 2) | (x & 3)];
        let r = a[0], g = a[1], u = a[2];
        for (const l of lamps) {
          const m = l.in[room];
          if (!m) continue;
          const dx = x - l.x, dy = y - l.y, d2 = dx * dx + dy * dy;
          if (d2 > l.r * l.r) continue;
          let f = 1 - Math.sqrt(d2) / l.r;
          f *= f * 1.5;
          if (l.down && dy < 0) f *= Math.max(0.25, 1 + dy / 26);
          f = Math.floor(f * 7 + b) / 7; // light falls off in steps, and the steps are dithered
          f *= m * l.k;
          r += l.c[0] * f;
          g += l.c[1] * f;
          u += l.c[2] * f;
        }
        const j = i * 3;
        light[j] = r;
        light[j + 1] = g;
        light[j + 2] = u;
        out[i] = !s.on[i] ? 0 : s.glow[i] || (0xff000000 | (out8(s.rgb[j + 2] * u) << 16) | (out8(s.rgb[j + 1] * g) << 8) | out8(s.rgb[j] * r)) >>> 0;
      }
  }
}

// ── the ones who move
const HAIR = { a: "#6b4630", b: "#2b2622", c: "#c9a35e", d: "#8d8a86" };
const HEADS = {
  // seen from the side, looking right; two pixels of neck at 4 and 5
  bun: ["...hhhhh..", "hhhhhHhhh.", "hhhhhhhhh.", "hhhhhhsss.", "..hhhsskss", "..hhssssss", "..hhsssss.", "...hssssS.", "....sssS..", "....SS...."],
  beard: ["...hhhhh..", "..hhhHhhh.", ".hhhhhhhh.", ".hhhhhsss.", ".hhhsskss.", ".hhhssssss", "..hbsssbb.", "..hbbbbbb.", "...bbbbb..", "....SS...."],
  tail: ["...hhhhh..", "..hhhHhhh.", ".hhhhhhhh.", ".hhhhhsss.", "hhhgsskss.", "hhggssssss", "hhhgsssss.", "hh.hgssss.", "hh..sggS..", ".h..SS...."],
  cap: ["...ccccc..", "..cccCccc.", ".cccccccc.", ".cccccccccc", ".hhhsskss.", ".hhsssssss", "..hssshhh.", "...sssssS.", "....sssS..", "....SS...."],
};
const PEOPLE = {
  counter: { head: "bun", h: HAIR.a, coat: "#5f7f6e", legs: "#3a4252", shoe: "#26221f", skin: "#dba884" },
  host: { head: "beard", h: HAIR.b, coat: "#7a8894", legs: "#4a4038", shoe: "#26221f", skin: "#c98f6c" },
  watch: { head: "tail", h: HAIR.c, coat: "#a34a3f", legs: "#39435a", shoe: "#26221f", skin: "#e4b594" },
  visitor: { head: "cap", h: HAIR.d, coat: "#3f5f86", legs: "#2f3640", shoe: "#1d1c1e", skin: "#dba884", cap: "#31496a" },
};
const joint = (ax, ay, bx, by, l1, l2, s) => {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy) || 0.01, l1 + l2 - 0.01), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = 1 / (Math.hypot(dx, dy) || 1);
  return [ax + dx * k * a - dy * k * h * s, ay + dy * k * a + dx * k * h * s];
};

const CATS = {
  sleep: ["............k...k.", "....kkkkk..kkk.kkk", "..kkkkkkkkkkkkkkkk", ".kkkKkkkkkkkkkkkkk", "kkkkkkkkkkkkkddkdd", "kkkkkkkkkkkkkkkpkk", "kKkkkkkkkkkwwwwwwk", ".kkkkkkkkkkwwwww..", "..KKkkkkkkwwwkkk.."],
  ear: ["............k.....", "....kkkkk..kkk.kk.", "..kkkkkkkkkkkkkkkk", ".kkkKkkkkkkkkkkkkk", "kkkkkkkkkkkkkddkdd", "kkkkkkkkkkkkkkkpkk", "kKkkkkkkkkkwwwwwwk", ".kkkkkkkkkkwwwww..", "..KKkkkkkkwwwkkk.."],
  wake: ["...........k....k.", "...........kk..kk.", "....kkkkk..kkkkkk.", "..kkkkkkkkkkgdkgd.", ".kkkKkkkkkkkgdkgd.", "kkkkkkkkkkkkkkpkk.", "kkkkkkkkkkkkwwwww.", "kKkkkkkkkkkkwwww..", ".kkkkkkkkkkwwwwk..", "..KKkkkkkkwwwkkk.."],
  sit: ["k....k........", "kk..kk........", "kkkkkk........", "gdkgdk........", "gdkgdkk.......", "kkpkkkk.......", "wwwwkkkk......", ".wwwkkkkk.....", ".wwwwkkkkk....", ".kwwwkkkkkk...", ".kwwwkkkkkk...", ".kkwwkkkkkkk..", ".kkwwkkkkkkk..", ".kk.kkkkkkkk.k", ".ww.wwkkkkkkkk"],
  sitblink: ["k....k........", "kk..kk........", "kkkkkk........", "kkkkkk........", "ddkddkk.......", "kkpkkkk.......", "wwwwkkkk......", ".wwwkkkkk.....", ".wwwwkkkkk....", ".kwwwkkkkkk...", ".kwwwkkkkkk...", ".kkwwkkkkkkk..", ".kkwwkkkkkkkk.", ".kk.kkkkkkkkk.", ".ww.wwkkkkkk.."],
};
const FUR = { k: "#34323a", K: "#47444e", d: "#17161b", w: "#efeae2", g: "!#b9d26a", p: "#d99a96" };
const MICE = [[".......gg..", "..gggggpg..", ".gggggggggg", "ggggggggkgp", ".g.gg..gg.."], [".......gg..", "..gggggpg..", ".gggggggggg", "ggggggggkgp", "..gg....gg."]];
const MOUSE = { g: "#a5a2a8", p: "#d99a96", k: "#1c1a20" };

/** One picture: the lit barn, and everybody in it. */
export class Frame extends Pen {
  constructor() {
    super();
    this.out = new Uint32Array(W * H);
    this.part = new Uint8Array(W * H);
    this.p = 0;
    this.veil = 1;
  }
  begin(lit) {
    this.lit = lit;
    this.out.set(lit.out);
    this.part.set(lit.sheet.part);
    this.veil = 1;
  }
  put(x, y, c, t = 0) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    if (this.lit.sheet.near[i] || (this.veil < 1 && this.veil <= BAYER[((y & 3) << 2) | (x & 3)])) return;
    const v = col(c), l = this.lit.light, j = i * 3, k = SHADE[clamp(Math.round(t) + 32, 0, 64)];
    this.out[i] = v[3] ? v[4] : (0xff000000 | (out8(v[2] * k * l[j + 2]) << 16) | (out8(v[1] * k * l[j + 1]) << 8) | out8(v[0] * k * l[j])) >>> 0;
    this.part[i] = this.p;
  }
  /** A shadow on what is there. */
  shade(x, y) {
    const i = y * W + x, c = this.out[i];
    if (y >= 0 && y < H && c) this.out[i] = (0xff000000 | (((c >> 1) & 0x7f7f7f) + ((c >> 3) & 0x1f1f1f))) >>> 0;
  }
  /** A small one with its foot's middle at (x, y). turn: 0 on its feet, 1 climbing, 2 on its back, 3 head down. */
  sprite(rows, pal, x, y, { flip = false, turn = 0 } = {}) {
    const h = rows.length, w = rows[0].length;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = rows[j][flip ? w - 1 - i : i];
        if (k === "." || !k) continue;
        const u = i - (w >> 1), v = h - 1 - j; // v: up from its feet
        if (turn === 0) this.put(x + u, y - 1 - v, pal[k]);
        else if (turn === 1) this.put(x + v, y - (flip ? -u : u), pal[k]);
        else if (turn === 2) this.put(x + u, y + v, pal[k]);
        else this.put(x - v, y + (flip ? -u : u), pal[k]);
      }
  }

  /** Somebody, seen from the side. x, y: the ground under the hips; d: 1 looks right, -1 left; feet and hands in
   *  front (+) of the hips and above the ground, hands from the shoulder. */
  person(who, { x, y, d = 1, walk = null, feet = null, hands = null, hip = 20, lean = 0, nod = 0, turn = 1, hold = null }) {
    const P = PEOPLE[who], X = (v) => x + d * v;
    let bob = 0;
    if (walk !== null) {
      const step = (k) => { const p = (((walk + k) % 1) + 1) % 1, q = (p - 0.5) * 2; return p < 0.5 ? [5.5 - p * 22, 0] : [-5.5 + q * 11, Math.sin(q * Math.PI) * 3.4]; };
      feet = feet || [step(0), step(0.5)];
      hands = hands || [[Math.sin(walk * 6.283) * 6, 14.5], [-Math.sin(walk * 6.283) * 6, 14.5]];
      bob = Math.abs(Math.sin(walk * 6.283)) * 1;
      lean = lean || 1;
    }
    feet = feet || [[2, 0], [-2, 0]];
    hands = hands || [[2, 15], [-1, 15]];
    const hy = y - hip - bob, sy = hy - 13.5, sx = X(lean), legs = (k, t) => {
      const [fx, fy] = feet[k], ax = X(fx - 0.5), ay = y - fy - 2, [kx, ky] = joint(x, hy, ax, ay, 9.6, 9.6, d > 0 ? -1 : 1);
      this.limb(x, hy, kx, ky, 2.5, P.legs, t, d);
      this.limb(kx, ky, ax, ay, 2, P.legs, t, d);
      for (let i = -1; i < 4; i++) this.put(Math.round(ax + d * i), Math.round(ay + 1), P.shoe, t + 4), this.put(Math.round(ax + d * i), Math.round(ay), P.shoe, i > 1 ? -40 : t + 6);
    };
    const arm = (k, t) => {
      const [hx, hv] = hands[k], ax = sx + d * (k ? -0.5 : 0), ay = sy + 2, bx = X(lean + hx), by = sy + 2 + hv, [ex, ey] = joint(ax, ay, bx, by, 8, 8, d > 0 ? 1 : -1);
      this.limb(ax, ay, ex, ey, 1.9, P.coat, t, d);
      this.limb(ex, ey, bx, by, 1.5, P.coat, t, d);
      this.rect(Math.round(bx - 0.5), Math.round(by - 0.5), 2, 2, P.skin, t);
      return [bx, by];
    };
    for (let i = -7; i < 7; i++) this.shade(Math.round(x) + i, Math.round(y)), Math.abs(i) < 5 && this.shade(Math.round(x) + i, Math.round(y) + 1);
    legs(1, -6);
    arm(1, -7);
    legs(0, 0);
    for (let j = -1; j < 17; j++) {
      const v = clamp(j / 14), cx = lerp(sx, x, v), w = j < 0 ? 2.4 : j === 0 ? 3.6 : lerp(4.1, 4.6, v) + (j > 13 ? 0.4 : 0);
      for (let i = Math.round(-w); i < Math.round(w); i++) {
        const front = d > 0 ? i / w : -i / w;
        this.put(Math.round(cx) + i, Math.round(sy + j), P.coat, (front > 0.45 ? 3 : front < -0.45 ? -5 : 0) + (j === 16 ? -7 : j < 1 ? 3 : 0) + (j === 9 && front > 0 ? -5 : 0));
      }
    }
    const a = HEADS[P.head], pal = { h: P.h, H: P.h, s: P.skin, S: P.skin, k: "#1d1c1e", b: P.h, c: P.cap, C: P.cap, g: "#23272d" }, look = d * turn;
    const hx = Math.round(sx) - (look > 0 ? 4 : 5), hy2 = Math.round(sy) - 10 + nod;
    a.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== ".") this.put(hx + (look > 0 ? i : 9 - i), hy2 + j, pal[r[i]], r[i] === "H" || r[i] === "C" ? 5 : r[i] === "S" ? -5 : 0); });
    arm(0, 1);
    if (hold) hold(X(lean + hands[0][0]), sy + 2 + hands[0][1]);
  }

  /** Two small strokes on each side: something makes a noise here. */
  noise(x, y, k, c = "!#fff0c8") {
    for (const s of [-1, 1]) for (let r = 0; r <= k; r++) for (let j = -1 - r; j <= 1 + r; j++) if (Math.abs(j) !== 0 || r > -1) this.put(x + s * (4 + r * 3 + (Math.abs(j) > r ? -1 : 0)), y + j, c);
  }
}

// ── what they do. Each part has a quiet version and one for when it has been chosen; both are only functions of the
//    seconds since they began, so any moment of them can be shown as a still.
/** Where something is that stands at the first number's place at the second number's second: [[second, place], …]. */
const track = (keys, t) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [a, x] = keys[i], [b, z] = keys[i + 1] || keys[i], k = clamp((t - a) / (b - a || 1));
  return { x: lerp(x, z, k), way: k > 0 && k < 1 ? Math.sign(z - x) : 0 };
};
const between = (t, a, b) => t >= a && t < b;
const LAMP = "!#d6f2d8", INK = { light: "!#161b26", dark: "!#e6ebf0" };

const ACTS = {
  foot(f, t, on, c) {
    f.p = FOOT;
    const each = on ? 0.32 : 0.95, all = DEVICES.length, k = t / each, n = Math.floor(k) % (all + (on ? 9 : 6)), at = Math.min(n, all - 1), dev = DEVICES[at], back = n >= all;
    const col = Math.floor(at / 4), stand = 142 + col * 16, was = 142 + Math.max(0, col - 1) * 16, into = ((at % 4) + (k % 1)) / 1.4;
    const x = back ? lerp(142 + 6 * 16, 142, clamp((k - Math.floor(k / (all + (on ? 9 : 6))) * (all + (on ? 9 : 6)) - all - 1) / (on ? 7 : 3))) : lerp(was, stand, clamp(into)), moving = back ? x > 142.5 && x < 237 : col > 0 && into < 1;
    for (const d of DEVICES) {
      const lit = !on || (d.n <= at && !back) || back;
      f.rect(d.x + 9, d.y - 5, 2, 1, lit ? LAMP : "#1f2329");
      if (!lit) f.rect(d.x + 2, d.y, 8, 3, "#7d868d", -4);
    }
    const tx = dev.x + 5, ty = dev.y - 5;
    c.lit.lamp("torch", back ? 0 : 1, tx, ty);
    f.person("counter", {
      x, y: BASE - 1, d: back && moving ? -1 : 1, walk: moving ? x / 20 : null, nod: back ? 0 : ty > BASE - 24 ? 1 : 0,
      hands: moving && back ? null : [[8.5, clamp(ty - (BASE - 34.5) - 1, -3, 10)], [5.5, 9]],
      hold: (hx, hy) => { if (back) return; f.rect(Math.round(hx), Math.round(hy) - 1, 4, 2, "#23272d"); f.rect(Math.round(hx) + 4, Math.round(hy) - 1, 1, 2, "!#fff6dc"); },
    });
    if (!(back && moving)) {
      const bx = Math.round(x + 5), by = BASE - 28;
      for (let j = 0; j < 8; j++) f.rect(bx + (j >> 2), by + j, 5, 1, j === 0 ? "#5d666d" : "#efeee6", j ? 0 : -2);
      f.rect(bx + 1, by + 3, 3, 1, "#7d868d"), f.rect(bx + 2, by + 5, 3, 1, "#7d868d");
    }
  },

  plate(f, t, on, c) {
    f.p = PLATE;
    // the mouse: along the beam, up a leg, under the stone, and down
    const order = [2, 1], run = 1.5, T = on ? 4 : 12, n = Math.floor(t / T), s = t - n * T - (on ? 0 : 6), leg = LEGS[order[n & 1]] + 2, from = LEGS[order[(n + 1) & 1]] + 19, dir = Math.sign(leg - from) || 1, pose = (m) => MICE[Math.floor(m) & 1], y0 = RING;
    const tail = (x, y, dx, dy) => { for (let i = 0; i < 5; i++) f.put(Math.round(x + dx * i), Math.round(y + dy * i + (i > 2 ? Math.sin(t * 9) * 0.8 : 0)), "#d99a96"); };
    if (s < 0) f.sprite(MICE[0], MOUSE, from, y0 - (Math.sin(t * 5) > 0.8 ? 1 : 0), { flip: dir < 0 }), tail(from - dir * 6, y0 - 1, -dir, 0);
    else if (s < run) { const x = lerp(from, leg, s / run); f.sprite(pose(t * 12), MOUSE, x, y0, { flip: dir < 0 }); tail(x - dir * 6, y0 - 2, -dir, 0); }
    else if (s < run + 0.5) { const y = lerp(y0 - 4, TENN + 21, (s - run) / 0.5); f.sprite(pose(t * 12), MOUSE, leg + 2, y, { turn: 1 }); tail(leg, y + 6, 0.2, 1); }
    else if (s < run + 1.5) { const u = s - run - 0.5, x = leg + 2 + clamp((u - 0.5) / 0.5) * 8 + Math.sin(u * 14) * 0.8; if (u < 0.5) f.sprite(pose(t * 14), MOUSE, x, TENN + 21, { turn: 1 }), tail(x - 2, TENN + 27, 0.2, 1); else f.sprite(pose(t * 14), MOUSE, x, TENN + 16, { turn: 2 }), tail(x - 6, TENN + 17, -0.6, 0.8); }
    else if (s < run + 2) { const u = (s - run - 1.5) / 0.5, x = leg + 10 + u * 7; f.sprite(MICE[1], MOUSE, x, lerp(TENN + 18, y0 - 4, u * u), { turn: u < 0.6 ? 3 : 0 }); tail(x, lerp(TENN + 14, y0 - 10, u * u), 0.3, -1); }
    else { const x = leg + 17; f.sprite(MICE[0], MOUSE, x, y0, { flip: true }); tail(x + 6, y0 - 1, 1, 0); if (s < run + 2.6 && (t * 6) & 1) f.put(x - 3, y0 - 9, "#efeee6"), f.put(x + 1, y0 - 10, "#efeee6"); }
    // the cable: light goes out through the diode; what comes in from outside meets the bar and drops off
    const gap = on ? 26 : 62, v = on ? 34 : 24, total = c.path.at(-1)[2];
    for (let d = (t * v) % gap; d < total; d += gap) { const [x, y] = c.along(d); if (y > TENN + 5 && y < 217) continue; f.rect(x - 1, y - 1, 3, 3, "!#ffd76a"); f.put(x, y, "!#fffbe8"); }
    const lit = c.along(((t * v) % gap) + Math.floor((c.diode - ((t * v) % gap)) / gap) * gap), pass = c.diode - (((t * v) % gap) + Math.floor((c.diode - ((t * v) % gap)) / gap) * gap) < 12;
    if (pass && lit) for (let i = 0; i < 5; i++) f.rect(299 - (4 - i), TENN + 9 + i, 9 - i * 2, 1, "!#b98a1e");
    const P = on ? 3.6 : 9, u = t % P - (on ? 0.4 : 5), back = total - u * 40, ink = INK[c.theme], hollow = (x, y) => { x = Math.round(x), y = Math.round(y); f.rect(x - 2, y - 2, 5, 5, ink); f.rect(x - 1, y - 1, 3, 3, c.theme === "dark" ? "!#12161f" : "!#eceff1"); };
    if (u > 0) {
      if (back > c.diode + 4) hollow(...c.along(back));
      else {
        const w = u - (total - c.diode - 4) / 40, y = 222 - 26 * w + 95 * w * w;
        f.p = PLATE;
        if (w < 0.25) f.rect(293, TENN + 21, 3, 1, ink), f.rect(304, TENN + 21, 3, 1, ink);
        if (w < 1.2) hollow(301 + Math.min(w, 0.78) * 14, Math.min(y, groundY(309) - 3));
      }
    }
  },

  door(f, t, on, c) {
    const T = 23.5, s = on ? t % T : 0, foot = TENN - 1;
    const v = track([[3.4, 73], [6.2, 149], [11.6, 149], [14.6, 73], [16.4, 73], [18.9, 13], [19.9, 13], [22.6, 73]], s), h = track([[1.4, 140], [2.4, 110], [2.9, 110], [3.6, 127], [15.1, 127], [15.8, 110], [16.5, 110], [17.5, 140]], s);
    const open = clamp((s - 2.8) / 0.4) * (1 - clamp((s - 15.4) / 0.4)), rec = on && between(s, 2.5, 16);
    c.lit.lamp("rec", rec ? 1 : 0);
    f.p = DOOR;
    // the door: a thin edge when shut, its face when it stands open
    const face = Math.round(open * 21);
    if (open < 0.5) f.slab(91, UP + 21, 4, 45, "#8a6547", 2), f.rect(95, UP + 43, 2, 1, "#c6ccd0");
    if (face > 1) {
      for (let i = 0; i < face; i++) for (let j = 0; j < 45; j++) f.put(97 + i, UP + 21 + j, "#8f6a49", (i % 5 === 4 ? -8 : 0) + (i === face - 1 ? -9 : 0) + (j === 0 ? 4 : 0) + (hash(i, j >> 2, 3) - 0.5) * 4);
      for (const j of [7, 34]) f.rect(97, UP + 21 + j, Math.max(1, face - 4), 2, "#3a4048");
      f.rect(97 + face - 4, UP + 43, 2, 3, "#c6ccd0");
    }
    // the red lamp says: this is being recorded
    f.rect(111, UP + 10, 8, 2, "#3a4048");
    f.rect(112, UP + 12, 6, 3, rec ? "!#ff4236" : "#5e2a28");
    f.rect(113, UP + 15, 4, 1, rec ? "!#ff4236" : "#5e2a28", -4);
    if (rec) f.rect(113, UP + 12, 2, 2, "!#ffd8d0");
    f.rect(80, TENN - 27, 6, 2, open > 0 ? LAMP : "!#4d5a52");
    // who is on duty: writes in the book, opens, waits, writes again
    const knock = on && s > 0.5 && s < 1.5, writing = h.x > 139 && !c.call, wave = Math.sin(t * 7);
    const duty = () => {
      if (c.call) return; // on the telephone, see the cat
      f.p = DOOR;
      f.person("host", {
        x: h.x, y: foot, d: h.way || (between(s, 4.4, 12.6) ? 1 : -1), walk: h.way ? h.x / 20 : null, nod: writing && !knock ? 1 : 0,
        hands: h.way ? null : between(s, 2.4, 2.9) || between(s, 15.9, 16.5) ? [[13, 4], [-1, 15]] : writing ? [[10, 9 + (knock ? 0 : wave > 0 ? 0.6 : 0)], [7, 10]] : [[4, 8], [3, 9]],
      });
    };
    duty();
    // the visitor
    f.p = DOOR;
    const gone = on ? clamp(Math.min(1, s < 19.4 ? (19.3 - s) / 0.7 : (s - 19.5) / 0.7)) : 1, busy = between(s, 6.2, 11.6), hit = knock && [0.6, 0.9, 1.2].some((k) => between(s, k, k + 0.14));
    f.veil = gone;
    const steps = v.x < 59, vy = v.x > 59 ? foot - (v.x > 88 ? 0 : 0) : STEP(v.x) - 1;
    f.person("visitor", {
      x: v.x, y: vy, d: v.way || (s > 15 && s < 16.4 ? -1 : 1), walk: v.way ? v.x / (steps ? 22 : 20) : null,
      hands: v.way ? [[1, 15], [-1, 15]] : knock ? [[hit ? 15 : 11, 1], [-1, 15]] : busy ? [[11, 5 + (wave > 0.3 ? 1 : 0)], [8, 8]] : !on && t % 9 > 7.4 ? [[7, 3], [-1, 15]] : [[2, 15], [-1, 15]], nod: !on && t % 9 > 7.4 ? 1 : 0,
      hold: (hx, hy) => { if (busy) f.slab(Math.round(hx) - 1, Math.round(hy) - 4, 6, 5, "#23272d"), f.rect(Math.round(hx), Math.round(hy) - 3, 4, 3, "!#a9cfdc"); },
    });
    if (!busy) { const bx = Math.round(v.x) - (v.way < 0 ? -1 : 6), by = Math.round(vy) - 17; f.slab(bx, by, 9, 7, "#4b3a2c", 3); f.rect(bx + 3, by - 2, 3, 1, "#26221f"); f.put(bx + 4, by + 3, "#c9b26a"); }
    f.veil = 1;
    if (hit) for (const [i, j] of [[89, -34], [87, -37], [89, -28], [86, -31]]) f.rect(i, TENN + j + 2, 2, 1, INK[c.theme]);
  },

  cat(f, t, on, c) {
    const s = on ? t % 11 : -1, cy = TENN - 42, ring = between(s, 2.8, 5.4), odd = on && s < 7;
    // small lamps on the cabinets; in the open one a module that nobody knows
    f.p = CAT;
    for (const [x, k] of [[184, 1], [252, 2], [271, 3]]) for (let i = 0; i < 2; i++) f.rect(x + i * 3 - 1, cy + 4, 2, 2, (t * (0.35 + 0.1 * i) + k * 0.37) % 1 < 0.86 ? LAMP : "#3a4048");
    for (let i = 0; i < 9; i++) if (hash(i, Math.floor(t * 1.5 + i * 0.3), 3) < 0.6) f.put(196 + Math.floor(hash(i, 5) * 14), cy + 5 + (i % 4) * 8, LAMP);
    if (odd) {
      f.slab(203, cy + 11, 7, 7, "#23272d", 4);
      if ((t * 8) & 1) f.rect(205, cy + 13, 3, 2, "!#fff0c8");
      if ((t * 3) % 1 < 0.5) for (const [i, j] of [[212, 10], [214, 8], [212, 18], [214, 20], [215, 14], [213, 14]]) f.rect(i, cy + j, 1, 2, "!#fff0c8");
    }
    // the telephone
    f.p = CAT;
    c.lit.lamp("phone", ring || c.call ? 1 : 0);
    const shake = ring ? Math.round(Math.sin(t * 40)) : 0;
    f.slab(159 + shake, UP + 28, 8, 13, "#3a4048", 2);
    f.rect(160 + shake, UP + 30, 6, 5, ring || c.call ? "!#e8f6fb" : "#6d767c");
    f.rect(160 + shake, UP + 37, 2, 1, "#a7b0b5"), f.rect(164 + shake, UP + 37, 2, 1, "#a7b0b5");
    if (ring && (t * 5) & 1) for (const [i, j] of [[-3, 0], [-5, -2], [11, 0], [13, -2], [-3, 8], [11, 8]]) f.rect(159 + i, UP + 30 + j, 1, 3, "!#e8f6fb");
    if (!c.call) f.rect(158 + shake, UP + 27, 10, 3, "#23272d", 3);
    if (c.call) {
      // whoever is on duty answers
      const w = track([[3.4, 140], [4.6, 151], [8.6, 151], [9.6, 140]], s), talks = between(s, 4.8, 8.4);
      f.person("host", { x: w.x, y: TENN - 1, d: w.way || 1, walk: w.way ? w.x / 20 : null, hands: talks ? [[4, -4.5], [-1, 15]] : w.way ? null : [[10, 4], [-1, 15]], hold: talks ? (hx, hy) => f.rect(Math.round(hx) - 1, Math.round(hy) - 3, 3, 6, "#23272d") : null });
    }
    // Ida
    const a = s < 0 ? (t % 7 < 0.25 || between(t % 7, 0.5, 0.7) ? "ear" : "sleep") : s < 1 ? ((t * 4) & 1 ? "ear" : "sleep") : s < 1.8 || s > 9.6 ? (s > 10.2 ? "sleep" : "wake") : t % 3.1 < 0.15 ? "sitblink" : (t * 0.8) % 1 < 0.8 ? "sit" : "sitblink";
    f.p = CAT;
    f.sprite(CATS[a], FUR, 228, cy - 2);
  },

  roof(f, t, on, c) {
    const s = on ? t % 16 : -1, out = s >= 0 && s < 14.4;
    f.p = ROOF;
    c.lit.lamp("screens", out ? 0 : 1);
    SCREENS.forEach((x, n) => {
      const y = UP - 40;
      if (out) {
        f.rect(x + 1, y, 19, 11, "#1b2025");
        if (s < 0.25) f.rect(x + 1, y + 5, 19, 1, "!#e6ebf0");
        return;
      }
      f.rect(x + 1, y, 19, 11, c.theme === "dark" ? "!#7c878f" : "!#a9b2b9");
      const ink = c.theme === "dark" ? "!#3a444c" : "!#59646c", pale = c.theme === "dark" ? "!#aab4bb" : "!#dfe3e6";
      if (n) { for (let i = 0; i < 17; i++) f.put(x + 2 + i, y + 5 + Math.round(Math.sin((i + Math.floor(t * 2)) * 0.5) * 1.6), ink); f.rect(x + 2, y + 9, 17, 1, pale); f.rect(x + 2, y + 1, 6, 1, ink); }
      else { f.rect(x + 3, y + 3, 14, 1, ink), f.rect(x + 3, y + 7, 14, 1, ink); f.rect(x + 3, y + 3, 1, 5, ink), f.rect(x + 16, y + 3, 1, 5, ink); f.rect(x + 5 + (Math.floor(t * 1.5) % 9), y + 2, 2, 2, pale); f.rect(x + 13 - (Math.floor(t * 1.5) % 9), y + 7, 2, 2, pale); }
    });
    // the clock keeps the time of the whole page
    const m = c.min, hand = (a, l) => f.line(129, 83, Math.round(129 + Math.sin(a) * l), Math.round(83 - Math.cos(a) * l), "#23272d");
    hand((m / 720) * 6.283, 2.4), hand((m / 60) * 6.283, 3.6);
    // steam from the cup on the desk
    f.rect(196, UP - 28, 4, 4, "#efeee6"), f.rect(200, UP - 27, 1, 2, "#efeee6", -3);
    for (let i = 0; i < 3; i++) if (hash(i, Math.floor(t * 3)) < 0.7) f.put(197 + Math.round(Math.sin(t * 1.6 + i) * 1.2), UP - 31 - i * 2, "#e8e6dc", -4);
    // the lever: its grip is orange as long as it waits for a hand
    const pull = s < 0 ? 0 : clamp((s - 5) / 1.2) * (1 - clamp((s - 9.6) / 0.8)), k = pull * pull * (3 - 2 * pull), a = lerp(-2.32, -0.86, k), gx = 247 + Math.cos(a) * 31, gy = UP - 15 + Math.sin(a) * 31;
    const lever = () => {
      f.limb(247, UP - 14, gx, gy, 1.4, "#98a2a8", 2);
      f.limb(lerp(247, gx, 0.8), lerp(UP - 14, gy, 0.8), gx, gy, 1.9, out && s < 10.4 ? "!#ff6a13" : "#23272d", 2);
      f.rect(245, UP - 16, 5, 5, "#7d868d"), f.put(247, UP - 14, "#23272d");
    };
    const w = track([[1.2, 141], [4.6, 219], [5, 219], [6.2, 254], [9.6, 254], [10.4, 219], [10.7, 219], [14, 141]], s), sits = s < 0.8 || s > 14.3, held = between(s, 4.7, 10.5);
    // the chair
    f.rect(136, UP - 14, 10, 2, "#4a5d75"), f.rect(135, UP - 27, 2, 14, "#4a5d75"), f.rect(140, UP - 12, 2, 8, "#5d666d"), f.rect(136, UP - 4, 10, 1, "#3a4048"), f.put(136, UP - 3, "#23272d"), f.put(145, UP - 3, "#23272d");
    lever();
    const type = !out && t % 5 < 3.2 && (t * 5) & 1 ? 0.8 : 0;
    if (sits) f.person("watch", { x: 141, y: UP - 1, hip: 15, feet: [[10, 0], [6, 0]], hands: [[14, 4.4 + type], [12, 5.2 - type]], lean: 1 });
    else {
      const reach = held ? [[clamp((gx - w.x) * 1 - 1, -15, 15), clamp(gy - (UP - 1 - 33.5 + 2), -13, 12)], [clamp(gx - w.x - 2, -15, 15), clamp(gy - (UP - 1 - 33.5) + 3, -12, 14)]] : null, far = held && s > 5 && s < 10.4;
      f.person("watch", { x: far ? gx - 12 + (held ? 0 : 0) : w.x, y: UP - 1, d: held ? 1 : w.way || 1, walk: !held && w.way ? w.x / 20 : null, hands: held ? [[far ? 11 : reach[0][0], reach[0][1]], [far ? 9 : reach[1][0], reach[1][1]]] : null, feet: held ? [[6, 0], [-5, 0]] : null, lean: held ? lerp(-1, 2, k) : 0 });
    }
  },
};

const FIGURES = ["", "..#../.##../#.#../..#../..#../..#../..#..", ".###./#...#/....#/...#./..#../.#.../#####", ".###./#...#/....#/..##./....#/#...#/.###.", "..#../..#../.#.../.#.#./#..#./#####/...#.", "#####/#..../####./....#/....#/#...#/.###."].map((s) => s.split("/"));
/** Where the numbered plates stand, small or twice as large, and where their lines go. */
const SIGNS = [
  null,
  { at: [10, 290], big: [14, 290], to: [99, 290] },
  { at: [334, 178], big: [330, 178], via: [[312, 178]], to: [279, 211] },
  { at: [10, 134], big: [14, 130], via: [[82, 134]], via2: [[82, 130]], to: [95, 146] },
  { at: [334, 146], big: [330, 146], to: [237, 146] },
  { at: [10, 66], big: [14, 52], via: [[56, 66]], via2: [[56, 52]], to: [84, 80] },
];

/** Draws everything that moves, then turns grey what was not chosen, then adds the numbers. */
export class Cast {
  constructor() {
    this.spin = 0;
    let s = 0;
    this.path = CABLE.map(([x, y], i) => [x, y, (s += i ? Math.hypot(x - CABLE[i - 1][0], y - CABLE[i - 1][1]) : 0)]);
    this.diode = this.path[4][2];
  }
  along(d) {
    let i = 0;
    while (i < this.path.length - 2 && this.path[i + 1][2] < d) i++;
    const [a, b, s] = this.path[i], [x, y, e] = this.path[i + 1], k = clamp((d - s) / (e - s || 1));
    return [Math.round(lerp(a, x, k)), Math.round(lerp(b, y, k))];
  }
  /** now: seconds that never stop; since: seconds since `part` (1 to 5, or 0) was chosen. */
  draw(f, lit, { part, now, since, min, wind = 14 }) {
    this.lit = lit;
    this.theme = lit.theme;
    this.min = min;
    this.call = part === CAT && between(since % 11, 3.4, 9.6);
    const go = (k) => { if (k !== part) return [now + 40, false]; return [since, true]; };
    // the lamps first, they change the picture underneath
    if (part !== DOOR) lit.lamp("rec", 0);
    if (part !== CAT) lit.lamp("phone", 0);
    f.begin(lit);
    PARTS.forEach((name, i) => ACTS[name](f, ...go(i + 1), this));
    f.p = 0;
    for (let k = 0; k < 3; k++) { const a = this.spin + k * 2.094; f.rect(Math.round(MID + 9 + Math.cos(a) * 5), 7, Math.sin(a) > 0 ? 2 : 1, Math.sin(a) > 0 ? 2 : 1, Math.sin(a) > 0 ? "#c8352c" : "#7c2a24"); }
  }
}
/** How a part of the drawing that was not chosen looks: the page's greys, four of them, dithered. */
export const greys = (hexes) => {
  const v = hexes.map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))), table = new Uint32Array(64 * 16);
  for (let l = 0; l < 64; l++)
    for (let b = 0; b < 16; b++) {
      const q = Math.min(v.length - 1, Math.floor((l / 63) * (v.length - 1) + BAYER[b] * 0.999)), [r, g, u] = v[q];
      table[l * 16 + b] = (0xff000000 | (u << 16) | (g << 8) | r) >>> 0;
    }
  return table;
};
/** level: for each part how far it has gone grey, 0 to 1. */
export const fade = ({ out, part }, level, table) => {
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const c = out[i], b = ((y & 3) << 2) | (x & 3);
      if (c && level[part[i]] > BAYER[b]) out[i] = table[(((c & 255) * 2 + ((c >> 8) & 255) * 5 + ((c >> 16) & 255)) >> 5) * 16 + b];
    }
};

const pack = (hex) => (0xff000000 | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;
/** A numbered plate, k pixels to one of its own, its middle at (x, y); lines are drawn on the paper or over the barn. */
const sign = (out, w, h, n, x, y, k, { ink, page }, full) => {
  const box = (a, b, c, d, v) => { for (let q = Math.max(0, b); q < Math.min(h, b + d); q++) for (let p = Math.max(0, a); p < Math.min(w, a + c); p++) out[q * w + p] = v; };
  const s = 13 * k, x0 = Math.round(x - s / 2), y0 = Math.round(y - s / 2);
  box(x0, y0, s, s, ink);
  if (!full) box(x0 + k, y0 + k, s - 2 * k, s - 2 * k, page);
  FIGURES[n].forEach((r, j) => { for (let i = 0; i < 5; i++) if (r[i] === "#") box(x0 + (4 + i) * k, y0 + (3 + j) * k, k, k, full ? page : ink); });
};
/** The plates beside the whole drawing with their lines: dark on the page and on what has gone grey, light where they
 *  cross the lit barn. */
const signs = (f, k, marks, chosen, level) => {
  const { out, lit, part } = f, on = lit.sheet.on;
  SIGNS.forEach((s, n) => {
    if (!s) return;
    const [sx, sy] = k > 1 ? s.big : s.at, put = (x, y) => { const i = y * W + x; out[i] = on[i] && lit.sheet.room[i] !== OUT && level[part[i]] < 0.5 ? marks.light : marks.ink; };
    let [x, y] = [sx, sy];
    for (const [a, b] of [...(k > 1 ? s.via2 || s.via || [] : s.via || []), s.to]) {
      const m = Math.max(Math.abs(a - x), Math.abs(b - y));
      for (let i = 0; i <= m; i++) put(Math.round(lerp(x, a, i / m)), Math.round(lerp(y, b, i / m)));
      [x, y] = [a, b];
    }
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) put(x + i, y + j);
    sign(out, W, H, n, sx, sy, k, marks, n === chosen);
  });
};

// ── on the page
const TELL = {
  foot: L("28 things on the shelves. Each one gets a lamp once it is on the list.", "28 Dinge im Gestell. Jedes bekommt ein Licht, sobald es auf der Liste steht."),
  plate: L("The mouse tries again. Through the diode, light goes out and nothing comes in.", "Die Maus versucht’s nochmals. Durch die Diode geht Licht hinaus, herein kommt nichts."),
  door: L("Knock, open, record, goodbye. While the lamp is red, somebody is watching.", "Anklopfen, öffnen, aufzeichnen, adieu. Solange die Lampe rot ist, schaut jemand zu."),
  cat: L("Something in the second cabinet is new. Ida heard it first.", "Im zweiten Schrank ist etwas neu. Ida hat’s als Erste gehört."),
  roof: L("Screens off, hand on the lever. The plant runs on.", "Bildschirme aus, Hand an den Hebel. Die Anlage läuft weiter."),
};
const HINT = L("Press a number, or the part itself.", "Drücken Sie auf eine Nummer oder direkt auf das Teil.");
const STILL = [3, 5.2, 3.1, 8.2, 3.1, 7.6]; // the second of each act that makes the best picture when nothing may move
const FOCUS = [null, [190, 266], [250, 222], [98, 172], [214, 168], [190, 92]]; // the middle of each part, for a close view

export function mount(app, stage) {
  const canvas = stage.querySelector("[data-barn-view]"), ctx = canvas.getContext("2d"), list = document.querySelector("[data-parts]"), items = [...list.children], buttons = items.map((li) => li.querySelector("button"));
  // the drawing and its line of text stay in view together while the list goes by
  const html = document.documentElement, view = document.createElement("div"), caption = document.createElement("p");
  view.className = "barn__view";
  caption.className = "barn__tell";
  caption.textContent = HINT;
  view.append(canvas, caption);
  stage.append(view);

  const frame = new Frame(), cast = new Cast(), whole = new ImageData(new Uint8ClampedArray(frame.out.buffer), W, H);
  let lit, table, marks, season = "";
  let chosen = 0, hover = 0, reading = 0, over = 0, shown = 0, now = 3, since = 0, seen = false, dirty = true, last = 0, due = 0;
  let close = null, cam = null, was = null, swap = 1; // the close view: { w, h, k }; the picture before the light changed
  const level = [0, 0, 0, 0, 0, 0];

  const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
  const colours = () => {
    const page = css(html, "--page"), ink = css(html, "--ink"), panel = css(html, "--panel"), dark = app.theme === "dark";
    marks = { ink: pack(ink), page: pack(page), light: pack(dark ? ink : panel) };
    table = greys(dark ? [page, panel, "#2b3444", css(html, "--line"), "#5b6880"] : ["#8f99a1", css(html, "--line"), "#c0c8cd", css(html, "--well"), panel]);
  };
  const breath = () => new Promise((ok) => setTimeout(ok));
  const build = async () => {
    const s = html.dataset.season || "summer";
    if (s === season) return;
    season = s;
    const sheet = blank(s);
    for (const step of STEPS) {
      step(sheet);
      await breath(); // storey by storey, so that scrolling stays smooth
    }
    if (s !== season) return;
    lit = new Lit(sheet);
    lit.set(app.theme);
    dirty = true;
    wake();
  };

  // ── which part is shown: the chosen one, else the one pointed at; in the close view else the one being read
  const show = () => {
    const p = chosen || (close ? reading : hover);
    if (p === shown) return;
    shown = p;
    since = app.paused ? STILL[p] : 0;
    dirty = true;
    if (app.paused) level.forEach((_, i) => (level[i] = p && i !== p ? 1 : 0));
    items.forEach((li, i) => li.toggleAttribute("data-shown", i + 1 === p));
    wake();
  };
  const choose = (p) => {
    chosen = p === chosen ? 0 : p;
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === chosen)));
    caption.textContent = chosen ? TELL[PARTS[chosen - 1]] : HINT;
    if (chosen) app.say(caption.textContent);
    dirty = true;
    show();
    wake();
  };

  // ── the picture
  const paint = () => {
    cast.draw(frame, lit, { part: shown, now, since, min: app.clock.min });
    if (level.some((v) => v > 0)) fade(frame, level, table);
    if (close && shown) sign(frame.out, W, H, shown, Math.max(0, Math.round(cam[0])) + 12, Math.max(0, Math.round(cam[1])) + 12, 1, marks, !!chosen);
    if (!close) signs(frame, size().k < 2 ? 2 : 1, marks, chosen || shown || over, level);
    if (swap < 1 && was) for (let i = 0, { out } = frame; i < out.length; i++) if (BAYER[(((i / W) & 3) << 2) | ((i % W) & 3)] >= swap) out[i] = was[i];
    if (!close) return ctx.putImageData(whole, 0, 0);
    const { w, h } = close, x = Math.round(cam[0]), y = Math.round(cam[1]);
    ctx.clearRect(0, 0, w, h);
    ctx.putImageData(whole, -x, -y);
  };
  const aim = () => {
    const [x, y] = FOCUS[shown || 1], { w, h } = close;
    return [w >= W ? (W - w) / 2 : clamp(x - w / 2, 0, W - w), clamp(y - h / 2, 0, H - h)];
  };
  let raf = 0;
  const wake = () => { if (!raf && seen && lit) raf = requestAnimationFrame(loop); };
  const loop = (t) => {
    raf = 0;
    const dt = clamp((t - last) / 1000, 0, 0.1); // a frame's time can lie just before the moment that woke the loop
    last = t;
    const moving = !app.paused;
    let quick = false;
    if (moving) {
      now += dt;
      since += dt;
      cast.spin += dt * (0.8 + app.plant.wind * 0.42);
      level.forEach((v, i) => { const to = shown && i !== shown ? 1 : 0; if (v !== to) (level[i] = clamp(v + Math.sign(to - v) * dt * 3.2)), (quick = true); });
    }
    if (swap < 1) (swap = moving ? Math.min(1, swap + dt * 1.6) : 1), (quick = true);
    if (close) {
      const to = aim(), d = Math.hypot(to[0] - cam[0], to[1] - cam[1]);
      if (d > 0.6 && moving) (cam = cam.map((v, i) => v + (to[i] - v) * Math.min(1, dt * 9))), (quick = true);
      else if (d) (cam = to), (dirty = true);
    }
    due += dt;
    if (dirty || (moving && due >= (quick ? 1 / 24 : 1 / 12) - 0.004)) {
      due = 0;
      dirty = false;
      paint();
    }
    if (seen && (moving || dirty || swap < 1)) wake();
  };

  // ── its size: whole numbers from the stylesheet (--k), and on narrow screens the close view while the list is read
  let sized = null;
  const size = () => (sized ??= { k: +css(stage, "--k") || 1, peek: parseFloat(css(stage, "--peek")) || 0, zoom: +css(stage, "--zoom") || 2, bar: parseFloat(css(html, "--bar")) || 56 });
  const fit = () => {
    const { k, peek, zoom, bar } = size(), r = view.getBoundingClientRect(), near = peek > 0 && r.top <= bar - (r.height - peek) + 1;
    if (near) {
      const line = bar + peek + (innerHeight - bar - peek) * 0.34;
      reading = 1 + items.findLastIndex((li) => li.getBoundingClientRect().top <= line);
      reading = Math.max(1, reading);
      const w = Math.ceil(view.clientWidth / zoom), h = Math.ceil(peek / zoom);
      if (!close || close.w !== w || close.h !== h) {
        close = { w, h };
        Object.assign(canvas, { width: w, height: h });
        canvas.style.cssText = `width:${w * zoom}px;height:${h * zoom}px`;
        view.dataset.close = "";
        cam = null;
      }
      if (chosen) {
        // out of sight, let go
        const c = items[chosen - 1].getBoundingClientRect();
        if (c.bottom < bar + peek || c.top > innerHeight) choose(chosen);
      }
      show();
      if (!cam) (cam = aim()), (dirty = true);
    } else if (close || canvas.width !== W) {
      close = null;
      Object.assign(canvas, { width: W, height: H });
      canvas.style.cssText = "";
      delete view.dataset.close;
      dirty = true;
      show();
    }
    if (canvas.width === W && !close && k) canvas.style.cssText = "";
    wake();
  };
  let asked = 0;
  const later = () => { asked ||= requestAnimationFrame(() => { asked = 0; fit(); }); };
  addEventListener("scroll", () => { if (size().peek && (seen || close)) later(); }, { passive: true });
  new ResizeObserver(() => { sized = null; dirty = true; later(); }).observe(html);

  // ── the hands on it
  const under = (e) => {
    const r = canvas.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * canvas.width + (close ? cam[0] : 0)), y = Math.floor(((e.clientY - r.top) / r.height) * canvas.height + (close ? cam[1] : 0));
    if (!close) {
      const k = size().k < 2 ? 2 : 1, n = SIGNS.findIndex((s) => s && Math.max(Math.abs(x - (k > 1 ? s.big : s.at)[0]), Math.abs(y - (k > 1 ? s.big : s.at)[1])) <= 7 * k + 2);
      if (n > 0) return n;
    }
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    // between the legs and under the cable there is only air, but whoever clicks there means the plates
    return frame.part[y * W + x] || (y >= TENN + 8 && y < RING && x > 88 && x < 340 ? PLATE : 0);
  };
  canvas.addEventListener("click", (e) => { const p = under(e); if (p || chosen) choose(p || chosen); });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const p = under(e);
    canvas.style.cursor = p ? "pointer" : "";
    if (p !== over) (over = p), (dirty = true), wake();
  });
  canvas.addEventListener("pointerleave", () => { over = 0; dirty = true; wake(); });
  items.forEach((li, i) => {
    buttons[i].addEventListener("click", () => choose(i + 1));
    li.addEventListener("click", (e) => { if (!e.target.closest("button") && !String(getSelection())) choose(i + 1); });
    li.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") (hover = i + 1), show(); });
    li.addEventListener("pointerleave", () => { hover = 0; show(); });
  });
  list.addEventListener("keydown", (e) => { if (e.key === "Escape" && chosen) choose(chosen); });

  app.addEventListener("theme", () => {
    colours();
    if (!lit) return;
    was = frame.out.slice();
    swap = 0;
    lit.set(app.theme);
    dirty = true;
    wake();
  });
  app.addEventListener("pause", () => {
    dirty = true;
    if (app.paused) level.forEach((_, i) => (level[i] = shown && i !== shown ? 1 : 0));
    wake();
  });
  new MutationObserver(build).observe(html, { attributes: true, attributeFilter: ["data-season"] });
  colours();
  build();
  if (app.paused) now = STILL[0];
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    last = performance.now();
    dirty = true;
    if (seen) fit();
  }).observe(view);
}
