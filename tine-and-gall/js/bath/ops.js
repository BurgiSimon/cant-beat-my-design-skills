// Tine & Gall: marbling operations (Jaffer & Lu's area-preserving maps), their packing into the op texture, and a
// CPU mirror of the GLSL walk (glsl/evaluate.js) for pigmentAt() and the lab's round-trip checks.
//
// Tray space: q = (p - tray.xy) / tray.h, x in [0, aspect], y in [0, 1] top to bottom. A recipe is an ordered list of
// ops, oldest first. Each op activates on its clock (0 = the plate's T, 1 = wall seconds): a = clamp((now - t0) / dur).
// Evaluation walks newest to oldest applying inverse maps; the first drop disc containing the point wins.
//
// Packing (SPEC 5.3): RGBA32F, 4 texels per op, 128 ops per row, 11 rows.
//   t0 = (type, tStart, tDur, clock)
//   DROP   t1 = (cx, cy, r, slot)
//   CLEAR  t1 = (cx, cy, r, 0)            t2 = (fibre, 0, 0, 0)
//   TINE   t1 = (bx, by, alpha, lambda)   t2 = (phi, cos, sin, 0)
//   COMB   t1 = (bx, by, alpha, lambda)   t2 = (phi, pitch, alternate, tip)   t3 = (len, tipW, cos, sin)
//   WAVE   t1 = (ox, oy, amp, freq)       t2 = (phi, phase, cos, sin)
//   VORTEX t1 = (cx, cy, theta, sigma)
//   STROKE t1 = (ax, ay, bx, by)          t2 = (alpha, lambda, stretch, len)   t3 = (Mx, My, 0, 0)
//   SPRINKLE t1 = (cell, fill, seed, spread)  t2 = (slot0..3)   t3 = (cum1, cum2, cum3, round)
// cos/sin and the stroke direction are precomputed into spare slots so the shader never calls trig per op.
//
// Pigment slots: 0-7 index the row's palette (setPalette lerps them), 15 is clear size, 16-24 a house pigment
// directly (16 + index), for ops that must keep their colour whatever the palette (the egg's tulip, the gall).

export const OP = { DROP: 1, CLEAR: 2, TINE: 3, COMB: 4, WAVE: 5, VORTEX: 6, STROKE: 7, SPRINKLE: 8 };
export const OP_NAME = ["", "drop", "clear", "tine", "comb", "wave", "vortex", "stroke", "sprinkle"];
// a SPRINKLE slot that throws nothing: its cells keep what lay there
export const NONE = 14;
export const ROW = { FINALE: 7, USER: 8, YOURS: 9, SCRATCH: 10 };
export const ROWS = 11;
export const MAX_OPS = 128;
export const TEXELS = 4;
export const CLEAR = 15;
export const HOUSE_SLOT = 16;

// The house pigments, numbered like a colour card (index = number - 1).
export const HOUSE = [
  { no: "01", name: "Bone", hex: "#EEE6D2" },
  { no: "02", name: "Rose madder", hex: "#C24A5E" },
  { no: "03", name: "Turkey red", hex: "#A8322A" },
  { no: "04", name: "Indigo", hex: "#263A66" },
  { no: "05", name: "Prussian", hex: "#1E5272" },
  { no: "06", name: "Verdigris", hex: "#4E8F7A" },
  { no: "07", name: "Yellow ochre", hex: "#C99A3E" },
  { no: "08", name: "Raw umber", hex: "#6E5238" },
  { no: "09", name: "Lamp black", hex: "#1D1C1A" },
];

export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
}
export const HOUSE_LINEAR = HOUSE.map((p) => hexLinear(p.hex));

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dsmooth = (a, b, x) => { const t = (x - a) / (b - a); return t <= 0 || t >= 1 ? 0 : (6 * t * (1 - t)) / (b - a); };

// ── op constructors (plain objects; plates.js and the user log build these) ─────────────────────────────────────
export const drop = (x, y, r, slot, t0, dur, clock = 0) => ({ type: OP.DROP, x, y, r, slot, t0, dur, clock });
export const clear = (x, y, r, t0, dur, clock = 0, fibre = 0) => ({ type: OP.CLEAR, x, y, r, fibre, t0, dur, clock });
export const tine = (x, y, phi, alpha, lambda, t0, dur, clock = 0) => ({ type: OP.TINE, x, y, phi, alpha, lambda, t0, dur, clock });
// largest |profile| of a comb: an alternating rake's neighbours pull against it, a plain one's pull with it
const combPeak = (alternate, lambda, pitch) => (alternate ? 1 : 1 + lambda / (pitch + lambda));
export const comb = (x, y, phi, alpha, lambda, pitch, o, t0, dur, clock = 0) => ({
  type: OP.COMB, x, y, phi, alpha, lambda, pitch,
  alternate: o.alternate ? 1 : 0, tip: o.tip ? 1 : 0, len: o.len ?? 2,
  // the tip window widens with the shift so the rake's leading edge never folds the map (fold() <= 0.5)
  tipW: Math.max(0.08, 1.5 * alpha * combPeak(o.alternate, lambda, pitch)), t0, dur, clock,
});
export const wave = (x, y, phi, amp, freq, phase, t0, dur, clock = 0) => ({ type: OP.WAVE, x, y, phi, amp, freq, phase, t0, dur, clock });
export const vortex = (x, y, theta, sigma, t0, dur, clock = 0) => ({ type: OP.VORTEX, x, y, theta, sigma, t0, dur, clock });
export const stroke = (ax, ay, bx, by, alpha, lambda, t0, dur, clock = 0) => ({
  type: OP.STROKE, ax, ay, bx, by, alpha, lambda,
  // the caps are stretched along the pull so their slope stays under 0.6 (no folding however hard the pull)
  stretch: Math.max(1, alpha / (0.6 * lambda)), t0, dur, clock,
});

// A whole colour thrown at once from the whisk, as a stone: one drop per cell of a jittered grid (cell: its size in
// tray units), each landing at its own moment within the op (spread: 0 all together, 0.9 a long shower) and opening
// into the Voronoi cell around it until it fills `fill` of it, its corners rounded (round, a fraction of a cell).
// Everything that lay in the cell is pressed into the shell between the stone and the cell's edge (the cell's edge
// stays put, so neighbouring cells never tear apart): the veins. slots: up to four, with weights (NONE: no drop).
export function sprinkle(cell, fill, seed, spread, slots, weights, t0, dur, o = {}) {
  const sl = slots.slice(0, 4), w = (weights || sl.map(() => 1)).slice(0, sl.length);
  const tot = w.reduce((a, v) => a + v, 0) || 1;
  const cum = [];
  let acc = 0;
  for (let i = 0; i < 3; i++) { acc += (w[i] || 0) / tot; cum.push(i < sl.length - 1 ? acc : 2); }
  while (sl.length < 4) sl.push(sl[sl.length - 1]);
  return { type: OP.SPRINKLE, cell, fill, seed: seed >>> 0 & 0xffff, spread, slots: sl, cum, round: o.round ?? 0.05, t0, dur, clock: o.clock || 0 };
}

// A negative duration runs an op backwards: a = (t0 - now) / |dur| falls from 1 to 0 and the op is gone at t0. That is
// how a user op is taken back exactly (engine.js undo), the way scrolling back un-throws a plate.
const span = (op) => (op.dur < 0 ? Math.min(op.dur, -1e-4) : Math.max(op.dur, 1e-4));

// ── packing ────────────────────────────────────────────────────────────────────────────────────────────────────
export function packOp(op, out, o) {
  out.fill(0, o, o + 16);
  out[o] = op.type; out[o + 1] = op.t0; out[o + 2] = span(op); out[o + 3] = op.clock || 0;
  switch (op.type) {
    case OP.DROP:
    case OP.CLEAR:
      // t2.x: a drop's veil (how much of what it landed on shows through it), a clear's fibre
      // a spirit drop (veil > 0) is flagged by slot + 64: the walk draws the soft halo its gall leaves round it
      out.set(op.type === OP.DROP ? [op.x, op.y, op.r, op.slot + (op.veil > 0 ? 64 : 0), op.veil || 0] : [op.x, op.y, op.r, 0, op.fibre || 0], o + 4);
      // a user drop's frame (inverse Jacobian of the stirring at its throw, minus I, column-major): flagged in clock
      if (op.m) { out.set(op.m, o + 12); out[o + 3] = (op.clock || 0) + 2; }
      break;
    case OP.TINE:
      out.set([op.x, op.y, op.alpha, op.lambda, op.phi, Math.cos(op.phi), Math.sin(op.phi), 0], o + 4); break;
    case OP.COMB:
      out.set([op.x, op.y, op.alpha, op.lambda, op.phi, op.pitch, op.alternate, op.tip,
        op.len, op.tipW, Math.cos(op.phi), Math.sin(op.phi)], o + 4); break;
    case OP.WAVE:
      out.set([op.x, op.y, op.amp, op.freq, op.phi, op.phase, Math.cos(op.phi), Math.sin(op.phi)], o + 4); break;
    case OP.VORTEX:
      out.set([op.x, op.y, op.theta, op.sigma], o + 4); break;
    case OP.STROKE: {
      const dx = op.bx - op.ax, dy = op.by - op.ay, L = Math.hypot(dx, dy) || 1e-6;
      out.set([op.ax, op.ay, op.bx, op.by, op.alpha, op.lambda, op.stretch, L, dx / L, dy / L], o + 4); break;
    }
    case OP.SPRINKLE:
      out.set([op.cell, op.fill, op.seed, op.spread, ...op.slots, ...op.cum, op.round], o + 4); break;
  }
}

// One Float32Array for the whole texture; rows are rewritten in place and the texture re-uploaded.
export function createOpStore() {
  const data = new Float32Array(MAX_OPS * TEXELS * ROWS * 4);
  const counts = new Int32Array(ROWS);
  const lists = Array.from({ length: ROWS }, () => []);
  return {
    data, counts, lists,
    setRow(row, ops) {
      const n = Math.min(ops.length, MAX_OPS);
      if (ops.length > MAX_OPS) console.warn(`tine-and-gall: row ${row} has ${ops.length} ops, capped at ${MAX_OPS}`);
      const base = row * MAX_OPS * TEXELS * 4;
      data.fill(0, base, base + MAX_OPS * TEXELS * 4);
      for (let i = 0; i < n; i++) packOp(ops[i], data, base + i * 16);
      counts[row] = n;
      lists[row] = ops.slice(0, n);
    },
  };
}

// ── activation ─────────────────────────────────────────────────────────────────────────────────────────────────
export const activation = (op, T, clock) => clamp01(((op.clock ? clock : T) - op.t0) / span(op));
// how recently a drop finished growing: full while it grows, gone by 1.8 x its growth time
export const freshness = (op, T, clock) => 1 - smooth(0.6, 1.8, ((op.clock ? clock : T) - op.t0) / span(op));

// ── displacement fields (forward map P' = P + D(P)) and their inverses ────────────────────────────────────────
// Every map here moves points along one direction M while the coordinate across it (n) stays put, except the drop
// (radial) and the vortex (rotation). That is why the walk can invert them exactly, and why the tip and stroke
// inverses reduce to a 1-D root find along M.

function combProfile(op, n) {
  const u = n / op.pitch, k0 = Math.floor(u), f = u - k0;
  const d0 = f * op.pitch, d1 = (1 - f) * op.pitch, l = op.lambda;
  const s0 = op.alternate && (k0 & 1) ? -1 : 1, s1 = op.alternate && !(k0 & 1) ? -1 : 1;
  // the two nearest tines, so the alternating comb stays continuous between tines (their pulls cancel midway)
  return s0 * l / (d0 + l) + s1 * l / (d1 + l);
}
const tipPos = (op, a) => -(op.tipW + 0.12) + a * (op.len + 2 * (op.tipW + 0.12));

// shift along M at a point (s along M, n across), for the s-dependent maps
function combShift(op, a, s, n) {
  const prof = op.alpha * combProfile(op, n);
  if (!op.tip) return prof * a;
  const t = tipPos(op, a);
  return prof * (1 - smooth(t - op.tipW, t + op.tipW, s));
}
function combShiftDs(op, a, s, n) {
  if (!op.tip) return 0;
  const t = tipPos(op, a);
  return -op.alpha * combProfile(op, n) * dsmooth(t - op.tipW, t + op.tipW, s);
}
function strokeGeom(op) {
  const dx = op.bx - op.ax, dy = op.by - op.ay, L = Math.hypot(dx, dy) || 1e-6;
  return { L, mx: dx / L, my: dy / L };
}
// both caps are stretched along the pull: the needle eases fluid in behind it and pushes a bow wave ahead
// The capsule distance is rounded by 0.35 lambda (d = sqrt(e^2 + n^2 + r^2) - r) so the shift has no kink at the
// needle's line and tip: Newton then converges in two steps.
function strokeShift(op, a, L, s, n) {
  const tip = a * L;
  const amp = op.alpha * (1 - Math.exp(-tip / Math.max(op.alpha, 1e-5)));
  const e = (s < 0 ? s : s > tip ? s - tip : 0) / op.stretch, rr = 0.35 * op.lambda;
  const d = Math.sqrt(e * e + n * n + rr * rr) - rr;
  return amp * op.lambda / (d + op.lambda);
}
function strokeShiftDs(op, a, L, s, n) {
  const tip = a * L;
  const amp = op.alpha * (1 - Math.exp(-tip / Math.max(op.alpha, 1e-5)));
  if (s >= 0 && s <= tip) return 0;
  const e = (s < 0 ? s : s - tip) / op.stretch, rr = 0.35 * op.lambda;
  const D = Math.sqrt(e * e + n * n + rr * rr), d = D - rr;
  return -amp * op.lambda / ((d + op.lambda) ** 2) * (e / op.stretch) / D;
}

// 1-D inverse of s' = s + h(s): a fixed-point start, then two Newton steps (the GLSL does the same)
function invertAlong(sp, h, dh) {
  let s = sp - h(sp);
  for (let i = 0; i < 2; i++) s -= (s + h(s) - sp) / (1 + dh(s));
  return s;
}

// forward map of one op at activation a (exact; used by the round-trip check)
export function forward(op, a, x, y) {
  switch (op.type) {
    case OP.DROP: case OP.CLEAR: {
      const r = op.r * (1 - (1 - a) ** 3), vx = x - op.x, vy = y - op.y, L2 = vx * vx + vy * vy;
      const k = Math.sqrt(1 + (r * r) / Math.max(L2, 1e-12));
      return [op.x + vx * k, op.y + vy * k];
    }
    case OP.TINE: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const d = Math.abs((x - op.x) * -my + (y - op.y) * mx);
      const sh = op.alpha * a * op.lambda / (d + op.lambda);
      return [x + mx * sh, y + my * sh];
    }
    case OP.COMB: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const s = (x - op.x) * mx + (y - op.y) * my, n = (x - op.x) * -my + (y - op.y) * mx;
      const sh = combShift(op, a, s, n);
      return [x + mx * sh, y + my * sh];
    }
    case OP.WAVE: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const n = (x - op.x) * -my + (y - op.y) * mx;
      const sh = op.amp * a * Math.sin(op.freq * n + op.phase);
      return [x + mx * sh, y + my * sh];
    }
    case OP.VORTEX: {
      const vx = x - op.x, vy = y - op.y;
      const ang = op.theta * a * Math.exp(-(vx * vx + vy * vy) / (op.sigma * op.sigma));
      const c = Math.cos(ang), s = Math.sin(ang);
      return [op.x + c * vx - s * vy, op.y + s * vx + c * vy];
    }
    case OP.STROKE: {
      const g = strokeGeom(op);
      const s = (x - op.ax) * g.mx + (y - op.ay) * g.my, n = (x - op.ax) * -g.my + (y - op.ay) * g.mx;
      const sh = strokeShift(op, a, g.L, s, n);
      return [x + g.mx * sh, y + g.my * sh];
    }
  }
  return [x, y];
}

// inverse map of one non-drop op (drops are handled inside the walk, which needs the disc test)
export function inverse(op, a, x, y) {
  switch (op.type) {
    case OP.TINE: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const d = Math.abs((x - op.x) * -my + (y - op.y) * mx);
      const sh = op.alpha * a * op.lambda / (d + op.lambda);
      return [x - mx * sh, y - my * sh];
    }
    case OP.COMB: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const sp = (x - op.x) * mx + (y - op.y) * my, n = (x - op.x) * -my + (y - op.y) * mx;
      if (!op.tip) { const sh = combShift(op, a, sp, n); return [x - mx * sh, y - my * sh]; }
      const s = invertAlong(sp, (t) => combShift(op, a, t, n), (t) => combShiftDs(op, a, t, n));
      return [x + mx * (s - sp), y + my * (s - sp)];
    }
    case OP.WAVE: {
      const mx = Math.cos(op.phi), my = Math.sin(op.phi);
      const n = (x - op.x) * -my + (y - op.y) * mx;
      const sh = op.amp * a * Math.sin(op.freq * n + op.phase);
      return [x - mx * sh, y - my * sh];
    }
    case OP.VORTEX: {
      const vx = x - op.x, vy = y - op.y;
      const ang = -op.theta * a * Math.exp(-(vx * vx + vy * vy) / (op.sigma * op.sigma));
      const c = Math.cos(ang), s = Math.sin(ang);
      return [op.x + c * vx - s * vy, op.y + s * vx + c * vy];
    }
    case OP.STROKE: {
      const g = strokeGeom(op);
      const sp = (x - op.ax) * g.mx + (y - op.ay) * g.my, n = (x - op.ax) * -g.my + (y - op.ay) * g.mx;
      const s = invertAlong(sp, (t) => strokeShift(op, a, g.L, t, n), (t) => strokeShiftDs(op, a, g.L, t, n));
      return [x + g.mx * (s - sp), y + g.my * (s - sp)];
    }
  }
  return [x, y];
}

// ── the sprinkle's cells (mirrored exactly in glsl/evaluate.js: integer hashes, so CPU and GPU agree) ──────────
const SP_J = 0.86, SP_OFF = 4096;
export function hashU(cx, cy, s) {
  let h = (Math.imul((cx + SP_OFF) >>> 0, 0x8da6b343) ^ Math.imul((cy + SP_OFF) >>> 0, 0xd8163841) ^ Math.imul(s >>> 0, 0xcb1ab31f)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}
const hashF = (cx, cy, s) => (hashU(cx, cy, s) >>> 8) / 16777216;
// a site: jittered in its cell, then the lattice itself is drawn out of true by a slow swell (up to a quarter cell),
// so the stones run larger in places and smaller in others, as a whisk throws them
export function sprinkleSite(op, cx, cy) {
  const sd = op.seed * 4, cs = op.cell, ph = op.seed * 0.618;
  const x = cx + 0.5 + SP_J * (hashF(cx, cy, sd) - 0.5), y = cy + 0.5 + SP_J * (hashF(cx, cy, sd + 1) - 0.5);
  return [(x + 0.25 * Math.sin(0.83 * y + 0.31 * x + ph)) * cs, (y + 0.25 * Math.sin(0.97 * x - 0.27 * y + ph * 1.7)) * cs];
}
export function sprinkleSlot(op, cx, cy) {
  const h = hashF(cx, cy, op.seed * 4 + 2);
  return h < op.cum[0] ? op.slots[0] : h < op.cum[1] ? op.slots[1] : h < op.cum[2] ? op.slots[2] : op.slots[3];
}
// when a cell's drop lands, as a fraction of the sprinkle's spread
export const sprinkleLand = (op, cx, cy) => hashF(cx, cy, op.seed * 4 + 3);
// the sprinkle's inverse map at age (unclamped, in its own durations): a hit, or the point it came from
function sprinkleAt(op, age, x, y) {
  const cs = op.cell, sd = op.seed * 4;
  const gx = Math.floor(x / cs), gy = Math.floor(y / cs);
  const S = [];
  let best = Infinity, bi = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const cx = gx + i, cy = gy + j, s = sprinkleSite(op, cx, cy);
    const dd = (x - s[0]) ** 2 + (y - s[1]) ** 2;
    if (dd < best) { best = dd; bi = S.length; }
    S.push([s[0], s[1], cx, cy]);
  }
  const [c0x, c0y, ox, oy] = S[bi];
  const slot = sprinkleSlot(op, ox, oy);
  if (slot === NONE) return null;
  const hc = hashF(ox, oy, sd + 3), sp = op.spread, cellAge = (age - sp * hc) / Math.max(1 - sp, 1e-3);
  if (cellAge <= 0) return null;
  const rho = Math.sqrt(best);
  const ux = rho > 1e-9 ? (x - c0x) / rho : 1, uy = rho > 1e-9 ? (y - c0y) / rho : 0;
  let tmin = 1e9;
  const ts = [];
  for (let k = 0; k < S.length; k++) {
    if (k === bi) continue;
    const dx = S[k][0] - c0x, dy = S[k][1] - c0y, dd = dx * dx + dy * dy;
    const den = ux * dx + uy * dy;
    if (den > 1e-9) { const t = (0.5 * dd) / den; ts.push(t); tmin = Math.min(tmin, t); }
  }
  const kk = op.round * cs;
  let sum = 0;
  for (const t of ts) sum += Math.exp(-(t - tmin) / kk);
  const bs = tmin - kk * Math.log(Math.max(sum, 1));
  const a = Math.min(cellAge, 1), gr = 1 - (1 - a) ** 3;
  // a drop lands round and grows as a disc until it meets its cell's edges, then flattens against them and fills the
  // corners last, every one by the end (glsl/evaluate.js: the same). The later a drop lands, the less room it finds: its stone fills a
  // little less of its cell
  const Sr = op.fill * (1 - Math.min(0.03, (1 - op.fill) * 0.8) * hc) * Math.min(bs, cs * (0.9 * gr + 2 * gr ** 8));
  // a shower that fills its cells closes into one film as its drops meet: no rim where two of them touch
  if (rho < Sr) return { hit: true, slot, rho: Sr - rho + (op.fill > 0.999 ? cs * smooth(0.95, 1, gr) : 0), fresh: 1 - smooth(0.6, 1.8, cellAge) };
  const bh = tmin;
  const r0 = rho >= bh ? rho : bh * Math.sqrt(Math.max(0, (rho * rho - Sr * Sr) / Math.max(bh * bh - Sr * Sr, 1e-12)));
  return { hit: false, x: c0x + ux * r0, y: c0y + uy * r0, near: rho - Sr };
}

// ── the walk (CPU mirror of glsl/evaluate.js) ──────────────────────────────────────────────────────────────────
// rows: [{ ops, T, clock }] newest row first (user ops, then the plate). Returns { slot, rho, fresh, op } where op
// is the index of the hit op in its row (-1 for the ground).
// A spirit eye (a drop with a veil) is a thin film of what it opened in: like the GPU (plate.js reports an eye as
// its host), the hit is the eye's, its slot the first colour found under the eye's centre (the eye's own over clear
// size), and eye: true.
export function walk(x, y, rows, ground) {
  let eye = null;
  for (const row of rows) {
    const { ops, T, clock } = row;
    for (let i = ops.length - 1; i >= 0; i--) {
      const op = ops[i];
      const a = activation(op, T, clock);
      if (a <= 0) continue;
      if (op.type === OP.DROP || op.type === OP.CLEAR) {
        const r = op.r * (1 - (1 - a) ** 3), vx = x - op.x, vy = y - op.y, m = op.m;
        const wx = m ? vx + m[0] * vx + m[2] * vy : vx, wy = m ? vy + m[1] * vx + m[3] * vy : vy;
        const L2 = wx * wx + wy * wy;
        if (L2 < r * r) {
          const slot = op.type === OP.CLEAR ? CLEAR : op.slot;
          if (eye) return { ...eye, slot: slot === CLEAR ? eye.slot : slot };
          const h = { slot, rho: r - Math.sqrt(L2), fresh: freshness(op, T, clock), op: i };
          if (!(op.type === OP.DROP && op.veil > 0)) return h;
          // look under the eye from where it landed
          eye = { ...h, eye: true };
          x = op.x; y = op.y;
          continue;
        }
        const k = Math.sqrt(1 - (r * r) / L2);
        x = op.x + vx * k; y = op.y + vy * k;
      } else if (op.type === OP.SPRINKLE) {
        const age = ((op.clock ? clock : T) - op.t0) / span(op);
        const r = sprinkleAt(op, age, x, y);
        if (r && r.hit) return eye ? { ...eye, slot: r.slot === CLEAR ? eye.slot : r.slot } : { slot: r.slot, rho: r.rho, fresh: r.fresh, op: i };
        if (r) { x = r.x; y = r.y; }
      } else {
        [x, y] = inverse(op, a, x, y);
      }
    }
  }
  if (eye) return ground === CLEAR ? eye : { ...eye, slot: ground };
  return { slot: ground, rho: 1, fresh: 0, op: -1 };
}

// Largest round-trip error |inverse(forward(P)) - P| of the tip/stroke ops in flight, in tray units, over a grid.
// The lab paints it as a heatmap and rejects any recipe over 0.25 px.
export function roundTripError(op, a, x, y) {
  const [fx, fy] = forward(op, a, x, y);
  const [ix, iy] = inverse(op, a, fx, fy);
  return Math.hypot(ix - x, iy - y);
}
export const needsIteration = (op) => (op.type === OP.COMB && op.tip) || op.type === OP.STROKE;

// The fold number: the largest slope of the shift along its own direction. Under 1 the forward map is monotone
// (no folding, so the inverse exists and the Newton steps converge). Shears along M (tine, comb without tip, wave)
// cannot fold whatever alpha is: their shift depends only on the coordinate across M.
export function fold(op) {
  if (op.type === OP.COMB && op.tip) return op.alpha * combPeak(op.alternate, op.lambda, op.pitch) * 1.5 / (2 * op.tipW);
  if (op.type === OP.STROKE) return op.alpha / (op.lambda * op.stretch);
  return 0;
}
