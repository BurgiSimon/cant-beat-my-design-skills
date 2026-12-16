// Tine & Gall: the seven plates and the finale, as seeded recipes of marbling ops (SPEC 5.9).
//
//   buildPlate(id, aspect, { budget })  -> { id, ops, ground, palette, tEnd, tMin, H, stats }
//   buildFinale({ base, pigments, scale }, aspect, { budget, t0 })  -> the same, on the wall clock (2.4 s)
//   PLATES[id]  -> { id, key, name, pattern, palette, ground, H }
//
// Every recipe is generated for the tray's aspect (x 0..aspect, y 0..1) from a fixed seed per plate (mulberry32),
// drops placed per colour by Bridson Poisson-disc sampling, evenly spread. Spacing is >= 1.6 r for the light bursts;
// the heavy ones (coverage > 0.7) throw closer on purpose, so their stones press each other into polygons as a real
// stone does. Each recipe finishes by T = H - 1.1, so the outgoing plate is complete (and frozen) before its sheet is
// laid; ops at T < 0 bloom while the sheet lifts.
// Slots index the plate's palette (setPalette can recolour them); 15 is clear size.
import { drop, clear, tine, comb, wave, stroke, CLEAR, OP, fold, HOUSE } from "./ops.js";

// house pigment indices, by name
const BONE = 0, ROSE = 1, RED = 2, INDIGO = 3, PRUSSIAN = 4, VERDIGRIS = 5, OCHRE = 6, UMBER = 7, BLACK = 8;

export const PLATES = [
  { id: 0, key: "cover", name: "Battal", pattern: "Battal · stone", H: 1.6, palette: [BONE, INDIGO, OCHRE, RED], ground: CLEAR },
  { id: 1, key: "bath", name: "Suminagashi", pattern: "Suminagashi", H: 2.2, palette: [INDIGO, BLACK], ground: CLEAR },
  { id: 2, key: "throw", name: "Stone", pattern: "Turkish stone", H: 2.4, palette: [BONE, PRUSSIAN, ROSE, OCHRE], ground: 0 },
  { id: 3, key: "comb", name: "Nonpareil", pattern: "Gelgit · nonpareil", H: 2.6, palette: [INDIGO, BONE, RED, OCHRE], ground: 0 },
  { id: 4, key: "hand", name: "Lale", pattern: "Hatip · lale", H: 2.2, palette: [BONE, VERDIGRIS, ROSE, RED, UMBER], ground: 0 },
  { id: 5, key: "pull", name: "Spanish wave", pattern: "Spanish wave", H: 2.6, palette: [PRUSSIAN, OCHRE, BONE, INDIGO], ground: 0 },
  { id: 6, key: "edge", name: "Peacock", pattern: "Peacock", H: 2.4, palette: [BLACK, VERDIGRIS, OCHRE, ROSE, BONE], ground: 0 },
  { id: 7, key: "order", name: "Your bath", pattern: "Commission", H: 1.0, palette: [BONE, INDIGO, OCHRE, RED], ground: 0 },
];
export const PIGMENTS = HOUSE;

// ── seeded randomness ──────────────────────────────────────────────────────────────────────────────────────────
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

// Bridson's Poisson-disc sampling in [x0,x1] x [y0,y1] with minimum distance d (k candidates per active point).
export function poisson(rng, x0, y0, x1, y1, d, k = 30, avoid = null) {
  const cell = d / Math.SQRT2, gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((y1 - y0) / cell);
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts = [], active = [];
  const fits = (x, y) => {
    if (x < x0 || x >= x1 || y < y0 || y >= y1) return false;
    if (avoid && avoid(x, y)) return false;
    const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell);
    for (let j = Math.max(0, gy - 2); j <= Math.min(gh - 1, gy + 2); j++) {
      for (let i = Math.max(0, gx - 2); i <= Math.min(gw - 1, gx + 2); i++) {
        const n = grid[j * gw + i];
        if (n >= 0) { const p = pts[n]; if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < d * d) return false; }
      }
    }
    return true;
  };
  const add = (x, y) => { grid[Math.floor((y - y0) / cell) * gw + Math.floor((x - x0) / cell)] = pts.length; active.push(pts.length); pts.push([x, y]); };
  for (let tries = 0; tries < 20 && !pts.length; tries++) { const x = lerp(x0, x1, rng()), y = lerp(y0, y1, rng()); if (fits(x, y)) add(x, y); }
  while (active.length) {
    const ai = Math.floor(rng() * active.length), [px, py] = pts[active[ai]];
    let found = false;
    for (let n = 0; n < k; n++) {
      const ang = rng() * Math.PI * 2, rad = d * (1 + rng());
      const x = px + Math.cos(ang) * rad, y = py + Math.sin(ang) * rad;
      if (fits(x, y)) { add(x, y); found = true; break; }
    }
    if (!found) active.splice(ai, 1);
  }
  return pts;
}

// ── recipe building blocks ─────────────────────────────────────────────────────────────────────────────────────
// A burst: n drops of one slot thrown over [t0, t1], each growing over dur. A burst is specified by its coverage s:
// the area thrown as a fraction of the area it lands on. Each throw pushes out about its own area of what was there,
// so the survivors of a colour go as exp(-s of everything after it): that sets the vein / stone balance, the same at
// any aspect and budget. n is the count on a 16:10 desktop tray; fewer drops (portrait, low budget) are simply
// larger. Positions are Poisson-disc over the tray plus a margin, thrown in random order.
function burst(ctx, o) {
  const { rng, A } = ctx;
  const n0 = Math.max(1, Math.round(o.n * ctx.nScale));
  const reg = o.region || [-0.04, -0.04, A + 0.04, 1.04];
  const area = (reg[2] - reg[0]) * (reg[3] - reg[1]);
  // Bridson fills about 0.62 points per d^2; aim a little sparse, then thin the closest pairs down to n, so the
  // drops are spread evenly (a random subset would leave holes the size of a stone)
  const d = Math.max(1e-3, Math.sqrt((0.56 * area) / n0));
  const pts = poisson(rng, reg[0], reg[1], reg[2], reg[3], d);
  while (pts.length > n0) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const dd = (pts[i][0] - pts[j][0]) ** 2 + (pts[i][1] - pts[j][1]) ** 2;
      if (dd < bd) { bd = dd; bi = rng() < 0.5 ? i : j; }
    }
    pts.splice(bi, 1);
  }
  shuffle(rng, pts);
  const n = Math.max(1, pts.length);
  const rm = Math.sqrt((o.s * area) / (n * Math.PI));
  const jit = o.jitter ?? 0.3;
  const rs = pts.map(() => 1 + jit * (2 * rng() - 1));
  const norm = Math.sqrt(n / rs.reduce((a, r) => a + r * r, 0));
  const dur = o.dur ?? 0.1;
  const span = Math.max(0, o.t[1] - o.t[0] - dur);
  return pts.map(([x, y], i) => {
    const u = pts.length > 1 ? i / (pts.length - 1) : 0;
    const t0 = o.t[0] + span * Math.min(1, Math.max(0, u + ((rng() - 0.5) * 0.6) / pts.length));
    return { ...drop(x, y, rm * rs[i] * norm, o.slot, t0, dur), burst: 1 };
  }).sort((a, b) => a.t0 - b.t0);
}

// nested drops at one centre (a hatip or a flower's cup): radii are the visible ring widths, outermost first thrown
function nested(c, rings, t0, t1, dur) {
  const n = rings.length;
  return rings.map(([slot, r], i) => drop(c[0], c[1], r, slot, lerp(t0, t1 - dur, n > 1 ? i / (n - 1) : 0), dur));
}

function finish(id, ctx, ops, meta) {
  ops.sort((a, b) => a.t0 - b.t0);
  if (ops.length > ctx.budget) {
    // over budget: drop the smallest of the earliest drops (they end up as the thinnest veins)
    const removable = ops.map((op, i) => ({ op, i })).filter(({ op }) => op.type === OP.DROP);
    removable.sort((a, b) => (a.op.t0 - b.op.t0) * 0.0001 + (a.op.r - b.op.r));
    const cut = new Set(removable.slice(0, ops.length - ctx.budget).map((e) => e.i));
    ops = ops.filter((_, i) => !cut.has(i));
  }
  let tMin = Infinity, tEnd = -Infinity, drops = 0;
  for (const op of ops) {
    if (op.clock) continue;
    tMin = Math.min(tMin, op.t0);
    // a drop is done when its fresh glint has gone (1.8 x its growth), a stroke or comb when it stops moving
    tEnd = Math.max(tEnd, op.t0 + op.dur * (op.type === OP.DROP || op.type === OP.CLEAR ? 1.8 : 1));
    if (op.type === OP.DROP || op.type === OP.CLEAR) drops++;
    const f = fold(op);
    if (f >= 0.95) console.warn(`tine-and-gall: plate ${id} op folds the map (fold ${f.toFixed(2)})`, op);
  }
  const P = PLATES[id] || PLATES[7];
  return { id, ops, ground: meta.ground ?? P.ground, palette: (meta.palette || P.palette).slice(), tMin, tEnd, H: P.H, stats: { ops: ops.length, drops } };
}

// ── the plates ─────────────────────────────────────────────────────────────────────────────────────────────────
// Coverage is the lever: the last colour's stones overlap and press each other into polygons (every rim still pools,
// so a stone stays a stone beside its own colour) while the earlier colours are squeezed into veins and crescents.
const BUILD = {
  // Pl. 0 Battal, the cover stone, thrown by the intro's clock (T 0 -> 1.7 = 3.2 s -> 4.9 s). The ground is clear
  // size: the first burst is the Bone ground itself (large drops that fill the fresh water), so the pour shows clean
  // water; what clear survives runs as dark veins. Everything, glints included, is done by T 1.7.
  0(ctx) {
    return [
      ...burst(ctx, { slot: 0, s: 2.8, n: 12, t: [0.0, 0.42], dur: 0.24, jitter: 0.2 }),
      ...burst(ctx, { slot: 1, s: 0.7, n: 18, t: [0.42, 0.8], dur: 0.14 }),
      ...burst(ctx, { slot: 2, s: 0.85, n: 30, t: [0.8, 1.18], dur: 0.13 }),
      ...burst(ctx, { slot: 3, s: 0.5, n: 24, t: [1.16, 1.46], dur: 0.12 }),
      ...burst(ctx, { slot: 0, s: 0.025, n: 8, t: [1.3, 1.52], dur: 0.09, jitter: 0.45 }),
    ];
  },

  // Pl. I Suminagashi: rings round three centres (ink, clear, ink, clear...), then two long gentle pulls and a wave
  // bend them into wood grain. Each centre's drops are sized from the ring widths wanted at the end (the first drop
  // thrown ends outermost), a little off-centre so the rings swell and thin like brushed ink. Finishes by T 1.04.
  1(ctx) {
    const { rng, A, portrait } = ctx;
    const cs = portrait
      ? [[A * 0.46, 0.29, 0.4], [A * 0.58, 0.72, 0.4], [A * 0.1, 0.5, 0.2]]
      : [[A * 0.25, 0.4, 0.4], [A * 0.63, 0.64, 0.4], [A * 0.9, 0.2, 0.2]];
    const rings = ctx.budget - 4;
    const seq = [0, CLEAR, 1, CLEAR];
    const ops = [];
    cs.forEach(([cx, cy, share], j) => {
      const N = Math.max(6, Math.round(rings * share));
      const R0 = (portrait ? 0.27 : 0.42) * Math.sqrt(share / 0.4);
      // ring widths, outermost first: ink thinner than the clear between, all thinning towards the rim
      const w = [];
      for (let k = 0; k < N; k++) w.push((seq[k % 4] === CLEAR ? 1.15 : 0.8) * (0.55 + 0.9 * rng()) * (0.65 + 0.7 * (k / N)));
      const sc = R0 / w.reduce((a, v) => a + v, 0);
      let R = R0;
      for (let k = 0; k < N; k++) {
        const Rn = R - w[k] * sc;
        const r = Math.sqrt(R * R - Rn * Rn);
        R = Rn;
        const slot = seq[k % 4];
        const jx = (rng() - 0.5) * 0.014, jy = (rng() - 0.5) * 0.014;
        const t0 = ((k + j / 3) / N) * 0.56;
        ops.push(slot === CLEAR ? clear(cx + jx, cy + jy, r, t0, 0.05) : drop(cx + jx, cy + jy, r, slot, t0, 0.05));
      }
    });
    ops.sort((a, b) => a.t0 - b.t0);
    // the grain: two long, gentle opposite pulls and a slow wave across them
    const L = portrait ? 0.08 : 0.15;
    ops.push(stroke(-L, 0.34, A + L, 0.46, 0.09, 0.13, 0.62, 0.22));
    ops.push(stroke(A + L, 0.74, -L, 0.6, 0.08, 0.12, 0.72, 0.22));
    ops.push(wave(0, 0, Math.PI / 2, 0.03, (Math.PI * 2 * 1.4) / Math.max(A, 0.6), 0.7, 0.82, 0.22));
    return ops;
  },

  // Pl. II Turkish stone: Prussian, Rose, then the largest Ochre stones, then high-gall Bone spirit drops that open
  // pale eyes. Finishes by T 1.3.
  2(ctx) {
    return [
      ...burst(ctx, { slot: 1, s: 1.4, n: 8, t: [0.0, 0.36], dur: 0.07, jitter: 0.2 }),
      ...burst(ctx, { slot: 2, s: 0.9, n: 22, t: [0.38, 0.74], dur: 0.07 }),
      ...burst(ctx, { slot: 3, s: 1.0, n: 40, t: [0.76, 1.1], dur: 0.07, jitter: 0.35 }),
      ...burst(ctx, { slot: 0, s: 0.06, n: 22, t: [1.12, 1.25], dur: 0.025, jitter: 0.4 }),
    ];
  },

  // Pl. III Gelgit then nonpareil: a stone already thrown (it blooms as the sheet lifts) over the Indigo ground, an
  // alternating rake across (gelgit) that draws it into zigzag streaks, then a fine comb down (nonpareil) that turns
  // each streak into rows of small arches. Finishes by T 1.4.
  3(ctx) {
    const { A } = ctx;
    return [
      ...burst(ctx, { slot: 1, s: 1.0, n: 22, t: [-0.34, -0.22], dur: 0.04 }),
      ...burst(ctx, { slot: 2, s: 0.41, n: 20, t: [-0.22, -0.11], dur: 0.04 }),
      ...burst(ctx, { slot: 3, s: 0.29, n: 18, t: [-0.11, -0.01], dur: 0.04 }),
      comb(-0.05, 0.013, 0, 0.9, 0.03, 0.06, { alternate: true, tip: true, len: A + 0.1 }, 0.1, 0.6),
      comb(0.004, -0.05, Math.PI / 2, 0.035, 0.0045, 0.011, { alternate: false, tip: true, len: 1.1 }, 0.8, 0.6),
    ];
  },

  // Pl. IV Hatip and lale: a fine sprinkle of Verdigris and Umber on Bone, three hatips (drop in drop), then two
  // tulips pulled by a needle.
  // Finishes by T 1.08.
  4(ctx) {
    const { A, portrait } = ctx;
    const s = portrait ? 0.8 : 1.3;
    const ops = [
      ...burst(ctx, { slot: 4, s: 0.004, n: 14, t: [-0.34, -0.2], dur: 0.04, jitter: 0.4 }),
      ...burst(ctx, { slot: 1, s: 0.014, n: 40, t: [-0.26, -0.02], dur: 0.04, jitter: 0.45 }),
    ];
    // landscape: the chapter's card is recto (the right ~42 % of the tray), so the master's work stays left of it
    const hat = portrait
      ? [[A * 0.26, 0.11], [A * 0.76, 0.5], [A * 0.3, 0.9]]
      : [[A * 0.09, 0.2], [A * 0.31, 0.86], [A * 0.5, 0.18]];
    hat.forEach((c, i) => {
      const t0 = 0.08 + i * 0.1;
      ops.push(...nested(c, [[2, 0.06 * s], [0, 0.045 * s], [3, 0.03 * s], [0, 0.012 * s]], t0, t0 + 0.16, 0.05));
    });
    const tul = portrait ? [[A * 0.46, 0.25], [A * 0.5, 0.6]] : [[A * 0.24, 0.38], [A * 0.44, 0.54]];
    tul.forEach((c, i) => {
      const t = 0.46 + i * 0.27;
      const R = 0.085 * s;
      ops.push(...nested(c, [[3, 0.05 * s], [0, 0.038 * s], [2, 0.03 * s], [0, 0.022 * s], [3, 0.014 * s]], t, t + 0.08, 0.03));
      const [x, y] = c;
      // down through the centre: the cup's point; then two short upward pulls at its shoulders: the petal tips
      ops.push(stroke(x, y - R * 1.1, x, y + R * 0.95, 0.07 * s, 0.009 * s, t + 0.08, 0.07));
      ops.push(stroke(x - R * 0.52, y - R * 0.05, x - R * 0.62, y - R * 0.9, 0.035 * s, 0.006 * s, t + 0.15, 0.04));
      ops.push(stroke(x + R * 0.52, y - R * 0.05, x + R * 0.62, y - R * 0.9, 0.035 * s, 0.006 * s, t + 0.18, 0.04));
      // the stem: a Verdigris drop below, pulled down; a leaf pulled out diagonally from another
      ops.push(drop(x, y + R * 1.35, 0.016 * s, 1, t + 0.19, 0.02));
      ops.push(stroke(x, y + R * 1.2, x + R * 0.12, y + R * 3.1, 0.06 * s, 0.006 * s, t + 0.2, 0.04));
      ops.push(drop(x + R * 0.42, y + R * 2.0, 0.02 * s, 1, t + 0.21, 0.02));
      ops.push(stroke(x + R * 0.3, y + R * 2.2, x + R * 1.25, y + R * 1.35, 0.05 * s, 0.008 * s, t + 0.22, 0.04));
    });
    return ops;
  },

  // Pl. V Spanish wave: Indigo, Ochre and Bone thrown on Prussian, combed fine across, then waved. Finishes by T 0.9.
  5(ctx) {
    const { A } = ctx;
    return [
      ...burst(ctx, { slot: 3, s: 0.6, n: 18, t: [-0.34, -0.24], dur: 0.04 }),
      ...burst(ctx, { slot: 1, s: 0.6, n: 26, t: [-0.24, -0.12], dur: 0.04 }),
      ...burst(ctx, { slot: 2, s: 0.36, n: 24, t: [-0.12, -0.01], dur: 0.04 }),
      comb(-0.05, 0.004, 0, 0.3, 0.012, 0.03, { alternate: true, tip: true, len: A + 0.1 }, 0.0, 0.45),
      wave(0, 0, Math.PI / 2, 0.035, (Math.PI * 2 * 6) / 1.75, 0, 0.45, 0.45),
    ];
  },

  // Pl. VI Peacock: a stone on Lamp black, gelgit across, gelgit down, a fine comb (nonpareil), then the peacock
  // pass: a wider comb drawn along a serpentine path, which the walk gets exactly as a wave, a straight comb, and the
  // wave undone (all three in step, so the plate never sways). Finishes by T 1.2.
  6(ctx) {
    const { A } = ctx;
    const k = (Math.PI * 2) / 0.1, amp = 0.018;
    return [
      ...burst(ctx, { slot: 1, s: 0.8, n: 18, t: [-0.34, -0.26], dur: 0.03 }),
      ...burst(ctx, { slot: 2, s: 0.4, n: 16, t: [-0.26, -0.18], dur: 0.03 }),
      ...burst(ctx, { slot: 3, s: 0.35, n: 16, t: [-0.18, -0.1], dur: 0.03 }),
      ...burst(ctx, { slot: 4, s: 0.25, n: 14, t: [-0.1, -0.02], dur: 0.03 }),
      comb(-0.05, 0.02, 0, 0.3, 0.02, 0.05, { alternate: true, tip: true, len: A + 0.1 }, 0.0, 0.3),
      comb(0.02, -0.05, Math.PI / 2, 0.1, 0.02, 0.05, { alternate: true, tip: true, len: 1.1 }, 0.3, 0.3),
      comb(0.008, -0.05, Math.PI / 2, 0.03, 0.005, 0.016, { alternate: false, tip: true, len: 1.1 }, 0.6, 0.3),
      wave(0, 0, 0, amp, k, 0, 0.9, 0.3),
      comb(0.025, -0.05, Math.PI / 2, 0.06, 0.02, 0.05, { alternate: false, tip: true, len: 1.1 }, 0.9, 0.3),
      wave(0, 0, 0, -amp, k, 0, 0.9, 0.3),
    ];
  },
};

// ── public ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function budgetFor(tier) { return tier === "low" ? 56 : 96; }

export function buildPlate(id, aspect, { budget = 96 } = {}) {
  const A = Math.max(0.3, aspect);
  const make = (nScale) => {
    const ctx = { rng: mulberry32(0x7a11 + id * 7919), A, budget, portrait: A < 1, nScale };
    return { ctx, ops: BUILD[id](ctx) };
  };
  // stones keep their size relative to the tray's short side (portrait trays are A wide, 1 tall)
  const areaScale = A < 1 ? 1 / (A * 1.75) : A / 1.75;
  let b = make(Math.min(1, areaScale));
  // over budget: thin every burst alike (fewer, larger drops: the same coverage and colour balance)
  const nb = b.ops.filter((op) => op.burst).length, fixed = b.ops.length - nb;
  if (b.ops.length > budget && nb > 0) b = make(b.ctx.nScale * Math.max(0.2, (budget - fixed) / nb) * 0.98);
  return finish(id, b.ctx, b.ops, {});
}

// The finale: the base plate's recipe recoloured (first pigment = the ground, which reads as the veins; the rest
// fill the thrown colours in order), drop radii and comb pitch scaled, and re-timed onto the wall clock: thrown in
// 2.4 s from t0 (seconds of the engine clock).
export function buildFinale({ base = 2, pigments = [BONE, INDIGO, OCHRE, RED], scale = 1 } = {}, aspect, { budget = 96, t0 = 0 } = {}) {
  const src = buildPlate(base, aspect / scale, { budget });
  const P = PLATES[base];
  const palette = P.palette.slice();
  const pig = pigments.length ? pigments : [BONE];
  palette[0] = pig[0];
  for (let i = 1; i < palette.length; i++) palette[i] = pig[1 + ((i - 1) % Math.max(1, pig.length - 1))] ?? pig[0];
  const t0s = src.tMin, span = Math.max(1e-3, src.tEnd - src.tMin);
  const k = 2.4 / span;
  const ops = src.ops.map((op) => {
    const o = { ...op, clock: 1, t0: t0 + (op.t0 - t0s) * k, dur: op.dur * k };
    // scale about the tray's origin: the recipe was built for aspect / scale, so it covers the tray at scale
    for (const key of ["x", "y", "ax", "ay", "bx", "by", "r", "pitch", "lambda", "alpha", "amp", "sigma", "len", "tipW"]) if (key in o) o[key] *= scale;
    if ("freq" in o) o.freq /= scale;
    return o;
  });
  return { id: 7, ops, ground: P.ground, palette, tMin: t0, tEnd: t0 + 2.4 * 1.1, H: 1, stats: { ops: ops.length, drops: src.stats.drops } };
}
