// Tine & Gall: the seven plates and the finale, as seeded recipes of marbling ops (SPEC 5.9).
//
//   buildPlate(id, aspect, { budget, tier, px, safe, height, night })  -> { id, ops, ground, palette, tEnd, tMin, H, stats }
//   buildFinale({ base, pigments, scale, safe, night }, aspect, { budget, t0, tier, px })  -> the same, on the wall clock
//   finalePalette(pigments)  -> the finale's 8 slots (house pigment indices)
//   PLATES[id]  -> { id, key, name, pattern, palette, ground, H }
//
// Every recipe is generated for the tray's aspect (x 0..aspect, y 0..1) from a fixed seed per plate (mulberry32),
// drops placed per colour by Bridson Poisson-disc sampling, evenly spread. Spacing is >= 1.6 r for the light bursts;
// the heavy ones (coverage > 0.7) throw closer on purpose, so their stones press each other into polygons as a real
// stone does. Each recipe finishes by T = H - 1.1, so the outgoing plate is complete (and frozen) before its sheet is
// laid; ops at T < 0 bloom while the sheet lifts.
// Slots index the plate's palette (setPalette can recolour them); 15 is clear size.
import { drop, clear, tine, comb, wave, stroke, sprinkle, sprinkleSlot, walk, forward, CLEAR, NONE, OP, fold, HOUSE, HOUSE_LINEAR, MAX_OPS } from "./ops.js";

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
  // o.avoid: earlier ops; this burst keeps clear of the hearts of their stones as they lie now (walked through every
  // later throw), so a drop never lands deep inside an earlier stone and nests in it like a fried egg: it lands in a
  // vein or near a stone's rim and presses its neighbours into crescents and polygons, as a stone should
  const prev = o.avoid || [];
  // o.away (x, y) -> true: places this burst keeps out of altogether (Pl. IV: where its tulips will be drawn)
  const away = o.away || null;
  const keep = (f) => (away && f ? (x, y) => away(x, y) || f(x, y) : away || f);
  const keepOut = (deep) => (x, y) => {
    const h = walk(x, y, [{ ops: prev, T: 99, clock: 0 }], CLEAR);
    const op = h.op >= 0 ? prev[h.op] : null;
    return !!(op && op.stone && h.rho > op.r * deep);
  };
  // o.inside: earlier ops; each drop lands well inside one of their stones (a spirit eye opens in one stone's film,
  // never astride a vein): at least 1.8 of its own radii from the stone's rim. The first colour's shower, pressed
  // into the veins, is no stone
  const inside = o.inside && o.inside.length ? (() => {
    const rows = [{ ops: o.inside, T: 99, clock: 0 }];
    const need = 1.8 * (o.r ?? Math.sqrt((o.s * area) / (n0 * Math.PI))) * (1 + (o.jitter ?? 0.3));
    return (x, y) => {
      const h = walk(x, y, rows, CLEAR), op = h.op >= 0 ? o.inside[h.op] : null;
      const stone = op && h.slot !== CLEAR && (op.type === OP.DROP || (op.type === OP.SPRINKLE && op.fill < 0.999));
      return !(stone && h.rho > need);
    };
  })() : null;
  let pts = poisson(rng, reg[0], reg[1], reg[2], reg[3], d, 30, keep(inside || (prev.length ? keepOut(o.deep ?? 0) : null)));
  if (inside && pts.length < n0) {
    // too few hearts at this spacing: a closer spacing, still never astride a vein
    const more = poisson(rng, reg[0], reg[1], reg[2], reg[3], d * 0.6, 30, keep(inside));
    if (more.length > pts.length) pts = more;
  }
  // too crowded to keep out of every stone: let the drops land a little way in (crescents), never in a heart
  if (prev.length && pts.length < n0 * 0.7) pts = poisson(rng, reg[0], reg[1], reg[2], reg[3], d, 30, keep(keepOut(0.35)));
  if (pts.length < n0 * 0.5 && !inside) pts = poisson(rng, reg[0], reg[1], reg[2], reg[3], d, 30, keep(null));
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
  // o.r: the mean radius itself (the eyes keep their size against the stones on any tray), else from the coverage
  const rm = o.r ?? Math.sqrt((o.s * area) / (n * Math.PI));
  const jit = o.jitter ?? 0.3;
  const rs = pts.map(() => 1 + jit * (2 * rng() - 1));
  const norm = Math.sqrt(n / rs.reduce((a, r) => a + r * r, 0));
  const dur = o.dur ?? 0.1;
  const span = Math.max(0, o.t[1] - o.t[0] - dur);
  // o.slots: two or more colours thrown together (a mosaic of stones), alternating unless the stones pick
  const slots = o.slots || [o.slot];
  const out = pts.map(([x, y], i) => {
    const u = pts.length > 1 ? i / (pts.length - 1) : 0;
    const t0 = o.t[0] + span * Math.min(1, Math.max(0, u + ((rng() - 0.5) * 0.6) / pts.length));
    const op = { ...drop(x, y, rm * rs[i] * norm, slots[i % slots.length], t0, dur), burst: 1 };
    if (o.stone) op.stone = 1;
    // a spirit (gall-heavy) drop: it opens a pale eye that lets a little of what it landed on show through
    if (o.eye) { op.eye = 1; op.veil = o.veil ?? 0.3; }
    return op;
  }).sort((a, b) => a.t0 - b.t0);
  if (o.stone) settle(rng, out, prev, slots, d, o.deep ?? 0.25);
  return out;
}

// Stones, thrown one by one onto the water as it lies by then (every earlier drop walked through every later one):
// a drop that would land deep in an earlier stone's heart (it would nest there, a fried egg) is moved, within a
// little of where it fell, to the vein or the rim nearest; and of the colours this round throws it takes the one its
// neighbours show least, so two stones of one colour seldom meet and merge into one large shape.
function settle(rng, ops, prev, slots, d, deep) {
  const placed = prev.slice();
  for (const op of ops) {
    const rows = [{ ops: placed, T: 99, clock: 0 }];
    const at = (x, y) => { const h = walk(x, y, rows, CLEAR); return h.op >= 0 ? { h, q: placed[h.op] } : { h, q: null }; };
    const depth = (x, y) => { const { h, q } = at(x, y); return q && q.stone ? h.rho / q.r : 0; };
    let bx = op.x, by = op.y, bd = depth(bx, by);
    for (let k = 0; k < 16 && bd > deep; k++) {
      const a = rng() * Math.PI * 2, rr = d * 0.65 * Math.sqrt(rng());
      const x = op.x + Math.cos(a) * rr, y = op.y + Math.sin(a) * rr, v = depth(x, y);
      if (v < bd) { bd = v; bx = x; by = y; }
    }
    op.x = bx; op.y = by;
    if (slots.length > 1) {
      const score = slots.map(() => rng() * 0.6);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2, rr = op.r * 1.12;
        const { q } = at(op.x + Math.cos(a) * rr, op.y + Math.sin(a) * rr);
        const j = q && q.stone ? slots.indexOf(q.slot) : -1;
        if (j >= 0) score[j] += 1;
      }
      let best = 0;
      for (let k = 1; k < slots.length; k++) if (score[k] < score[best]) best = k;
      op.slot = slots[best];
    }
    placed.push(op);
  }
}

// After a stone is thrown the water settles: two slow swells draw it out of true and two short ones, a little over
// two stones long, bow every stone's sides (gentle: never more than a few px, so nothing smears)
function settleWaves(A, c, t0) {
  const k = (Math.PI * 2) / (c * 2.3);
  return [
    wave(0, 0, 0.35, 0.011, (Math.PI * 2 * 1.3) / Math.max(A, 1), 0.7, t0, 0.12),
    wave(0, 0, 2.2, 0.009, Math.PI * 2 * 1.9, 2.1, t0 + 0.02, 0.12),
    wave(0, 0, 1.1, c * 0.07, k, 0.3, t0 + 0.03, 0.12),
    wave(0, 0, 2.75, c * 0.06, k * 1.17, 1.9, t0 + 0.04, 0.12),
  ];
}

// how many of a sprinkle's cells throw a drop on the tray (its count of drops, for the readouts)
export function sprinkleCount(op, A) {
  let n = 0;
  const x1 = Math.ceil(A / op.cell), y1 = Math.ceil(1 / op.cell);
  for (let j = 0; j < y1; j++) for (let i = 0; i < x1; i++) if (sprinkleSlot(op, i, j) !== NONE) n++;
  return n;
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
    if (op.type === OP.SPRINKLE) { op.count = sprinkleCount(op, ctx.A); drops += op.count; }
    if (op.clock) continue;
    tMin = Math.min(tMin, op.t0);
    // a drop is done when its fresh glint has gone (1.8 x its growth), a stroke or comb when it stops moving; a
    // sprinkle when its last cell's glint has gone
    const k = op.type === OP.DROP || op.type === OP.CLEAR ? 1.8 : op.type === OP.SPRINKLE ? op.spread + 1.8 * (1 - op.spread) : 1;
    tEnd = Math.max(tEnd, op.t0 + op.dur * k);
    if (op.type === OP.DROP || op.type === OP.CLEAR) drops++;
    const f = fold(op);
    if (f >= 0.95) console.warn(`tine-and-gall: plate ${id} op folds the map (fold ${f.toFixed(2)})`, op);
  }
  const P = PLATES[id] || PLATES[7];
  return { id, ops, ground: meta.ground ?? P.ground, palette: (meta.palette || P.palette).slice(), tMin, tEnd, H: P.H, stats: { ops: ops.length, drops } };
}

// The finale's column in the band between the order's cards (Pl. IV): a hatip at the head and foot and a tulip
// between, centred both ways with at least 0.4 R of water to the cards and the rims, smaller where the band is short.
// A hatip opens to about 1.75 R across (pressed a little off round) and 1.3 R up and down; a tulip reaches 2.1 R
// above its cup's centre (the middle petal), 0.6 R below it (the leaves) and 1.15 R to its larger leaf's side, 0.55 R
// to the other (so it is thrown 0.3 R off the column's line, to centre it). On the night after booking the footer's
// card covers the bath from ctx.night.y down (tray units of the recipe, from its top edge): that edge falls between
// two motifs (or above or below them all), never through one, and the column stays centred: the same water above
// the head as below the foot (as much as the edge allows, never under 0.4 R), the gaps between the motifs as even as
// it allows; of the ways to have it so, the one that moves the motifs least from the centred column. Returns the
// hatips' and the tulip's centres (y1, y3; y2), the radii and the tulip's sideways shift.
function finaleColumn(ctx, bw, xs, s) {
  const Hy = ctx.H || 1, nt = ctx.night;
  const EH = 1.3, WH = 1.75, UP = 2.1, DN = 0.6, WL = (1.15 + 0.55) / 2 + 0.07;      // (+: the twin's leaves splay a little wider)
  let Rh = Math.min(0.075 * s, bw / (2 * (WH + 0.4))), Rl = Math.min(0.12 * s, bw / (2 * (WL + 0.4)));
  // the night card's edge matters only where it crosses a column
  const half = Math.max(WH * Rh, WL * Rl);
  const cut = nt && xs.some((x) => nt.x0 < x + half && nt.x1 > x - half) ? nt.y : null;
  // tops of the three motifs, the gaps and the margins shared out evenly within each stretch of the tray
  const spread = (hs, a, b, gmin) => {
    if (!hs.length) return [];
    const free = b - a - hs.reduce((u, v) => u + v, 0), sp = free / (hs.length + 1);
    if (free < 0 || (hs.length > 1 && sp < gmin)) return null;
    const out = [];
    let y = a + sp;
    for (const h of hs) { out.push(y); y += h + sp; }
    return out;
  };
  for (let k = 0; k < 10; k++, Rh *= 0.93, Rl *= 0.93) {
    const hs = [2 * EH * Rh, (UP + DN) * Rl, 2 * EH * Rh];
    const mr = 0.4 * Rh, gmin = 0.4 * Math.min(Rh, Rl), me = 0.4 * Rh;
    const base = spread(hs, mr, Hy - mr, gmin);
    if (!base) continue;
    let tops = base;
    const hit = (t) => cut != null && t.some((y, i) => cut > y - me && cut < y + hs[i] + me);
    // the column framed by M of water at the head and at the foot, the card's edge in the gap before motif j (j 0:
    // above them all, 3: below them all), at least me from it; the two gaps even unless the edge needs one wider
    const framed = (M, j) => {
      const G = Hy - 2 * M - hs[0] - hs[1] - hs[2];
      let g1 = G / 2;
      if (j === 0 && M < cut + me) return null;
      if (j === 3 && Hy - M > cut - me) return null;
      if (j === 1) { if (M + hs[0] + me > cut) return null; g1 = Math.max(g1, cut + me - M - hs[0]); }
      if (j === 2) { if (Hy - M - hs[2] - me < cut) return null; g1 = Math.min(g1, cut - me - M - hs[0] - hs[1]); }
      if (g1 < gmin || G - g1 < gmin) return null;
      return [M, M + hs[0] + g1, Hy - M - hs[2]];
    };
    if (hit(base)) {
      // (shared out within each side of the edge instead, the head would be pressed up to the rim and the foot float
      // high above it: the column would sit high in the band)
      tops = null;
      for (let i = 0; i <= 24 && !tops; i++) {
        const M = base[0] - ((base[0] - mr) * i) / 24;
        let best = Infinity;
        for (let j = 0; j <= 3; j++) {
          const t = framed(M, j);
          if (!t) continue;
          const d = t.reduce((u, y, n) => u + Math.abs(y - base[n]), 0);
          if (d < best) { best = d; tops = t; }
        }
      }
      if (!tops) continue;
    }
    return { Rh, Rl, y1: tops[0] + EH * Rh, y2: tops[1] + UP * Rl, y3: tops[2] + EH * Rh, lx: -0.3 * Rl };
  }
  Rh = Math.min(0.075 * s, bw / 4); Rl = Math.min(0.12 * s, bw / 2.6);
  return { Rh, Rl, y1: 0.23 * Hy, y2: 0.5 * Hy, y3: 0.8 * Hy, lx: -0.3 * Rl };
}

// Pl. IV's composition (BUILD[4] corrects its hatips' places and calls it again): shift[k] moves the k-th hatip.
// Returns the ops and, per hatip, where it was thrown, its radius, its first moment and its own ops. In the finale,
// sshift[k] moves the k-th tulip's stem drop the same way (stems: where it is to be when its cup is thrown).
function lale4(ctx, shift, sshift = []) {
  const { A, portrait, rng } = ctx;
  const s = portrait ? 0.8 : 1.0;
  // The print is the bath mirrored about the tray's centre line: a motif kept clear of the cards on the water
  // lands under them on the print. So in a landscape tray every motif off the centre line gets a twin at its
  // mirror place (under the cards on the water, clear of them on the print), a different flower, not a copy.
  const twin = (x) => (portrait || Math.abs(x - A / 2) < 0.12 ? null : A - x);
  // where the tulips will stand ([x, y, R, side, t]), worked out first: in a landscape tray the ground's specks are
  // thrown clear of them (a speck in a tulip's path is drawn up by its needles into a flame beside the flower)
  let col = null, cols = null, tulips;
  if (ctx.safe && !portrait) {
    const [b0, b1] = ctx.safe, bw = b1 - b0, bc = (b0 + b1) / 2;
    cols = [[bc, 1], [twin(bc), -1]].filter(([x]) => x != null);
    col = finaleColumn(ctx, bw, cols.map(([x]) => x), s);
    tulips = cols.map(([x, k]) => [x + k * col.lx, col.y2, col.Rl, -k, 0.46]);
  } else if (portrait) {
    const R = Math.min(0.13 * s, A * 0.42);
    tulips = [[A * 0.5, 0.32, R, 1, 0.4], [A * 0.48, 0.7, R, -1, 0.6]];
  } else {
    // landscape: the chapter's card is five columns of twelve on one side, so its inner edge is a twelfth of the
    // viewport's width from the centre line (a little more than A / 12 of the tray). The two tulips stand one above
    // the other near that line, each 1.2 R clear of the card on the water and on the print, the larger leaf of each
    // swept in towards the line
    const off = A / 12, dx = 0.014;
    const R = Math.min(0.13 * s, (off - dx) / 1.2);
    tulips = [[A / 2 - dx, 0.33, R, 1, 0.4], [A / 2 + dx, 0.73, R, -1, 0.6]];
  }
  // (in the finale, the whole column: a speck beside a hatip is pressed into a crescent that hugs it like a shadow)
  const away = portrait ? null
    : col ? (x) => cols.some(([cx]) => Math.abs(x - cx) < (ctx.safe[1] - ctx.safe[0]) / 2 + 0.02)
    : (x, y) => tulips.some(([fx, fy, R]) => Math.abs(x - fx) < 1.2 * R && y > fy - 2.7 * R && y < fy + 1.9 * R);
  // the ground: Bone pressed into a pale polygonal stone (only its pooled rims show), sprinkled with Umber and
  // Verdigris
  const ops = [
    ...burst(ctx, { slot: 0, s: 1.3, n: 24, t: [-0.36, -0.3], dur: 0.03, jitter: 0.35 }),
    ...burst(ctx, { slot: 4, s: 0.006, n: 14, t: [-0.3, -0.27], dur: 0.03, jitter: 0.45, away }),
    ...burst(ctx, { slot: 1, s: 0.02, n: 28, t: [-0.28, -0.24], dur: 0.03, jitter: 0.45, away }),
  ];
  const hats = [];
  // goal (optional): where the hatip's centre is to end, after everything thrown later has pressed it (BUILD[4])
  const hatip = ([x0, y0], R, t0, goal = null) => {
    const [dx, dy] = shift[hats.length] || [0, 0];
    const x = x0 + dx, y = y0 + dy, n0 = ops.length;
    ops.push(...nested([x, y], [[3, R], [0, R * 0.72], [2, R * 0.48]], t0, t0 + 0.1, 0.04));
    const a0 = rng() * Math.PI * 2;
    for (let i = 0; i < 5; i++) {
      const a = a0 + (i * Math.PI * 2) / 5, ux = Math.cos(a), uy = Math.sin(a);
      ops.push(stroke(x + ux * R * 1.4, y + uy * R * 1.4, x + ux * R * 0.5, y + uy * R * 0.5, 0.34 * R, 0.08 * R, t0 + 0.12 + i * 0.012, 0.04));
    }
    ops.push(drop(x + R * 0.12, y - R * 0.1, R * 0.2, 4, t0 + 0.2, 0.03));
    hats.push({ x, y, R, t0, goal, own: new Set(ops.slice(n0)) });
  };
  // a tulip, the stem and leaves first: a Verdigris drop pressed into one slim line between two Bone drops thrown
  // either side (on the Bone ground only their pooled rims show; they also clear the ground's specks from the
  // flower's place), two Verdigris drops against its foot swept from their roots out and up into curved blades; then
  // the cup thrown just above the stem's head: three rings drawn up by one wide pull (wider than the cup, so the
  // whole cup rises into a tall rounded one and takes the stem's head into its foot, rather than parting into a
  // heart), pointed by three needles (the side petals' from the shoulders, the middle one's longest)
  // (aim, the finale's: the two Bone drops press the stem sideways as well as thin, one after the other, and so do the
  // twin flower's beside it, so its line would end half a cup aside, a loose hook apart from the leaves. The stem drop
  // and its two presses are thrown together wherever they must be for the line to stand right under the cup when the
  // cup is thrown, so the wide pull takes its head into the cup's foot: BUILD[4] corrects them as it does a hatip.)
  const stems = [];
  const lale = ([x, y], R, t, side, aim = false) => {
    const rg = 0.17 * R, Rb = (portrait || aim ? 0.6 : 0.95) * R;      // (narrow on a phone, the hatips are close; in the finale, the twin)
    const [ex, ey] = (aim && sshift[stems.length]) || [0, 0];
    const sx = x + ex, sy = y + 0.85 * R + ey;
    ops.push(drop(sx, sy, rg, 1, t, 0.02));
    if (aim) stems.push({ op: ops[ops.length - 1], goal: [x, sy], t1: t + 0.16 });
    ops.push(drop(sx - Rb - 0.3 * rg, sy + 0.08 * R, Rb, 0, t + 0.02, 0.03));
    ops.push(drop(sx + Rb + 0.3 * rg, sy - 0.08 * R, Rb, 0, t + 0.04, 0.03));
    for (const [k, sd, f] of [[1.3, side, 1], [1.05, -side, 0.85]]) {
      const r = 0.14 * R * f, ly = y + k * R, lx = x + sd * r * 0.9;
      ops.push(drop(lx, ly, r, 1, t + 0.08, 0.02));
      ops.push(stroke(lx + sd * r * 0.3, ly, lx + sd * 0.9 * R * f, ly - 0.7 * R * f, 0.62 * R * f, 0.4 * r, t + 0.1, 0.04));
    }
    const tc = t + 0.16;
    ops.push(...nested([x, y], [[3, R * 0.5], [0, R * 0.34], [2, R * 0.18]], tc, tc + 0.06, 0.03));
    ops.push(stroke(x, y + R * 0.7, x, y - R * 1.1, 0.6 * R, 0.6 * R, tc + 0.08, 0.05));
    ops.push(stroke(x - R * 0.34, y - R * 0.1, x - R * 0.44, y - R * 1.2, 0.36 * R, 0.06 * R, tc + 0.12, 0.04));
    ops.push(stroke(x + R * 0.34, y - R * 0.1, x + R * 0.44, y - R * 1.2, 0.36 * R, 0.06 * R, tc + 0.13, 0.04));
    ops.push(stroke(x, y + R * 0.1, x, y - R * 1.6, 0.55 * R, 0.07 * R, tc + 0.15, 0.04));
  };
  if (col) {
    // the finale: the order's cards leave one band clear, so everything is composed inside it: a hatip at its
    // head and foot and one tulip between them (and their twins in the band's mirror image, for the print), one
    // column centred in the band both ways (finaleColumn): the head, the tulip, the foot. Each hatip is given the
    // place its centre is to end at (BUILD[4] throws it so that it does, whatever presses it later); the tulip,
    // thrown last, ends where it is thrown (its cup's centre, shifted against its larger leaf so the whole flower is
    // centred)
    cols.forEach(([x], i) => {
      hatip([x, col.y1], col.Rh, -0.22, [x, col.y1]);
      const [tx, ty, R, side, t] = tulips[i];
      lale([tx, ty], R, t, side, true);
    });
    // the foot's hatips after the tulips (a tulip's wide pull would draw a hatip below it out into a teardrop)
    for (const [x] of cols) hatip([x, col.y3], col.Rh, 0.84, [x, col.y3]);
    return { ops, hats, stems };
  }
  // (landscape: each twin is thrown at its hatip's own height, so the place the hatip lands on the print is the
  // place its twin lies on the water: under the chapter's cards, both. The chapter's cards scroll over the bath, and
  // the strip between them sweeps up the tray from T 0.85 to 1.6, so a motif under them shows in part as it passes;
  // what matters is the long first half, the chapter's card pinned, its foot at about 0.62 to 0.86 of the tray (by
  // the screen). The two high ones sit above it; the third pair ends (aim: BUILD[4] throws it wherever it must be to
  // end there) wholly above that foot, a little smaller, so no crown or foot of its twin peeks under the card or
  // shows in the strip while the reader reads. Low, it would show its lower half under the pinned card and its crown
  // in the strip at T 1. BUILD[4] keeps the rest off the rims)
  const hat = portrait
    ? [[A * 0.24, 0.1], [A * 0.8, 0.5], [A * 0.26, 0.92]]
    : [[A * 0.12, 0.26], [A * 0.32, 0.21], [A * 0.22, 0.515, 0.87, true]];
  // the first hatip opens under the lifting sheet (T < 0), so the lift uncovers a flower, not an empty ground
  hat.forEach(([x, y, k = 1, aim = false], i) => {
    hatip([x, y], 0.075 * s * k, -0.22 + i * 0.16, aim ? [x, y] : null);
    const tx = twin(x);
    if (tx != null) hatip([tx, y], 0.075 * s * k, -0.22 + i * 0.16, aim ? [tx, y] : null);
  });
  // the two tulips, the second as the first is finishing, so both are whole by T 0.95
  for (const [x, y, R, side, t] of tulips) lale([x, y], R, t, side);
  return { ops, hats };
}

// ── the plates ─────────────────────────────────────────────────────────────────────────────────────────────────
// Coverage is the lever: the last colour's stones overlap and press each other into polygons (every rim still pools,
// so a stone stays a stone beside its own colour) while the earlier colours are squeezed into veins and crescents.
const BUILD = {
  // Pl. 0 Battal, the cover stone, thrown by the intro's clock (T 0 -> 1.7 = 3.2 s -> 4.9 s). The ground is clear
  // size. Indigo is showered over all of it (nothing clear is left between its drops, and they close into one film);
  // then the middle stones, Turkey red, into every cell, pressing the indigo into hairline veins; then the largest,
  // Ochre with a few of Indigo, into a little over half of their own (larger) cells, pressing the red stones they land
  // on into crescents and rims (so an indigo stone is ringed in red, never pooled with the veins). Bone is kept for the
  // spirit drops, which open pale eyes in the hearts of the stones. Everything, glints included, is done by T 1.7.
  0(ctx) {
    const { A } = ctx;
    const c = ctx.cell;
    const ops = [
      sprinkle(c * 0.9, 1, 101, 0.85, [1], null, 0.0, 0.42, { round: 0.001 }),
      sprinkle(c * 0.88, 0.978, 103, 0.8, [3], null, 0.4, 0.5, { round: 0.06 }),
      sprinkle(c * 1.42, 0.978, 104, 0.8, [2, 1, NONE], [0.42, 0.16, 0.42], 0.86, 0.46, { round: 0.1 }),
      // the water settles a little: the stones are drawn out of true, their sides bowed
      ...settleWaves(A, c, 1.32),
    ];
    // spirit drops: small pale eyes, each a thin film of the stone it opens in
    return [...ops, ...burst(ctx, { slot: 0, r: c * 0.15, n: ctx.portrait ? 7 : 12, t: [1.36, 1.5], dur: 0.08, jitter: 0.4, eye: true, veil: 0.6, inside: ops })];
  },

  // Pl. I Suminagashi: rings round three centres (ink, clear, ink, clear...), then two long gentle pulls and a wave
  // bend them into wood grain. Each centre's drops are sized from the ring widths wanted at the end (the first drop
  // thrown ends outermost), a little off-centre so the rings swell and thin like brushed ink. The first rings are
  // thrown while the cover's sheet lifts (T < 0), so the lift uncovers ink already spreading. Finishes by T 1.04.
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
        const t0 = -0.34 + ((k + j / 3) / N) * 0.84;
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

  // Pl. II Turkish stone: Prussian (thrown while the sheet lifts, so the lift uncovers it), Rose, then Ochre, the
  // largest stones, last; then high-gall spirit drops that open pale eyes: a thin film of the stone they land in, a
  // shade deeper at the rim (not white stickers, not beads). Finishes by T 1.3.
  2(ctx) {
    const { A } = ctx;
    const c = ctx.cell;
    const ops = [
      // Prussian, thrown while the sheet lifts (the lift uncovers it), over all the Bone: pressed by all that follows
      // into the veins
      sprinkle(c * 0.95, 1, 201, 0.85, [1], null, -0.36, 0.32, { round: 0.001 }),
      // Rose madder, the middle stones, into every cell: the Prussian survives only as the veins between them
      sprinkle(c * 0.9, 0.978, 202, 0.85, [2], null, 0.0, 0.5, { round: 0.06 }),
      // Yellow ochre last and largest, into about half its cells: the Rose stones it lands on are pressed into
      // crescents against it, the ones it misses keep their shape
      sprinkle(c * 1.45, 0.978, 203, 0.85, [3, NONE], [0.56, 0.44], 0.55, 0.5, { round: 0.1 }),
      ...settleWaves(A, c, 1.04),
    ];
    // high-gall spirit drops open small pale eyes in the hearts of the stones, each a thin film of the stone's colour
    return [...ops, ...burst(ctx, { slot: 0, r: c * 0.14, n: ctx.portrait ? 8 : 16, t: [1.12, 1.26], dur: 0.025, jitter: 0.45, eye: true, veil: 0.6, inside: ops })];
  },

  // Pl. III Gelgit then nonpareil: a fine stone already thrown (it blooms as the sheet lifts) over the Indigo ground,
  // a gentle alternating rake across (gelgit) that draws it into short zigzag streaks, then a fine comb down
  // (nonpareil) that turns each streak into rows of small arches. On the low tier the comb is coarser, so its arches
  // stay wider than the pixels that draw them. Finishes by T 1.4.
  3(ctx) {
    const { A } = ctx;
    const pk = ctx.low ? 1.4 : 1;
    return [
      ...burst(ctx, { slot: 1, s: 1.0, n: 30, t: [-0.34, -0.22], dur: 0.04 }),
      ...burst(ctx, { slot: 2, s: 0.41, n: 28, t: [-0.22, -0.11], dur: 0.04 }),
      ...burst(ctx, { slot: 3, s: 0.29, n: 24, t: [-0.11, -0.01], dur: 0.04 }),
      comb(-0.05, 0.013, 0, 0.3, 0.025, 0.05, { alternate: true, tip: true, len: A + 0.1 }, 0.1, 0.6),
      comb(0.004, -0.05, Math.PI / 2, 0.035, 0.0045 * pk, 0.011 * pk, { alternate: false, tip: true, len: 1.1 }, 0.8, 0.6),
    ];
  },

  // Pl. IV Hatip and lale: a pale fine stone for the ground (Umber and Verdigris pressed into veins by Bone, thrown
  // while the sheet lifts), then three hatips, the first while the sheet still lifts (drop in drop, opened into five
  // petals by needle strokes drawn in from outside, a small heart off-centre), and two tall tulips: the middle petal
  // drawn up to a point, the side petals drawn up at the shoulders, a curved stem pulled down from the cup and a leaf
  // from a drop beside it. The tulips keep to the tray's middle band, clear of the chapter's card on the water and on
  // the mirrored print alike (or to the band ctx.safe names, for the finale). Finishes by T 0.95 (both tulips whole
  // by the chapter's middle).
  4(ctx) {
    const seed = ctx.rng();
    // every drop thrown after a hatip presses it outward; one that ends near the rim is cut by it. The recipe is
    // composed, each hatip's centre carried through everything thrown after it, and any that ends too close to a rim
    // is thrown that much further in; then composed again (the same seed, so only those move). A hatip opens to about
    // 1.4 R: on a phone 1.4 R is enough; in a landscape tray it keeps 1.9 R from the head and foot (half a radius of
    // water) and 3.1 R from the sides, because on the mirrored print a hatip near one side lands at the other, in
    // the strip between the chapter's card and the rim, and must stay under the card, whole
    const land = !ctx.portrait, Hy = ctx.H || 1;
    let shift = [], sshift = [];
    let out = null;
    for (let pass = 0; pass < 6; pass++) {
      ctx.rng = mulberry32((seed * 4294967296) >>> 0);
      out = lale4(ctx, shift, sshift);
      const late = out.ops.slice().sort((a, b) => a.t0 - b.t0);
      let moved = false;
      shift = out.hats.map((h, k) => {
        const [sx, sy] = shift[k] || [0, 0];
        let [x, y] = [h.x, h.y];
        for (const op of late) if (op.t0 > h.t0 && !h.own.has(op)) [x, y] = forward(op, 1, x, y);
        const mx = (land ? 3.1 : 1.4) * h.R, my = (land ? 1.9 : 1.4) * h.R;
        // a hatip with a goal (the finale's column) is thrown wherever it must be to end there
        const dx = h.goal ? h.goal[0] - x : Math.max(0, mx - x) - Math.max(0, x - (ctx.A - mx));
        const dy = h.goal ? h.goal[1] - y : Math.max(0, my - y) - Math.max(0, y - (Hy - my));
        if (Math.abs(dx) + Math.abs(dy) > 1e-3) moved = true;
        return h.goal ? [sx + dx, sy + dy] : [sx + dx * 1.1, sy + dy * 1.1];
      });
      // the finale's stems: each drop carried through what is thrown after it until its cup is, and moved across by
      // what it misses its place by (only across: the presses thin it up and down, and the cup's pull takes it up)
      sshift = (out.stems || []).map((s, k) => {
        const [ex, ey] = sshift[k] || [0, 0];
        let [x, y] = [s.op.x, s.op.y];
        for (const op of late) if (op.t0 > s.op.t0 && op.t0 < s.t1) [x, y] = forward(op, 1, x, y);
        const dx = s.goal[0] - x;
        if (Math.abs(dx) > 1e-3) moved = true;
        return [ex + dx, ey];
      });
      if (!moved) break;
    }
    return out.ops;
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

  // Pl. VI Peacock: a stone on Lamp black, gelgit across, gelgit down, a fine straight comb (nonpareil), then the
  // peacock: a wide comb drawn along a serpentine path, down and then back up half a pitch over with the serpentine
  // reversed, so each pair of passes closes the arches into eyes. The walk gets each pass exactly as a wave, a
  // straight comb and the wave undone (all three in step, so the plate never sways). Finishes by T 1.2.
  6(ctx) {
    const { A } = ctx;
    const k = (Math.PI * 2) / 0.12, amp = 0.02;
    const pk = ctx.low ? 1.3 : 1;
    return [
      ...burst(ctx, { slot: 1, s: 0.8, n: 22, t: [-0.34, -0.26], dur: 0.03 }),
      ...burst(ctx, { slot: 2, s: 0.4, n: 20, t: [-0.26, -0.18], dur: 0.03 }),
      ...burst(ctx, { slot: 3, s: 0.35, n: 18, t: [-0.18, -0.1], dur: 0.03 }),
      ...burst(ctx, { slot: 4, s: 0.25, n: 16, t: [-0.1, -0.02], dur: 0.03 }),
      comb(-0.05, 0.02, 0, 0.3, 0.02, 0.05, { alternate: true, tip: true, len: A + 0.1 }, 0.0, 0.25),
      comb(0.02, -0.05, Math.PI / 2, 0.1, 0.016, 0.036, { alternate: true, tip: true, len: 1.1 }, 0.25, 0.25),
      comb(0.006, -0.05, Math.PI / 2, 0.03, 0.004 * pk, 0.012 * pk, { alternate: false, tip: true, len: 1.1 }, 0.5, 0.22),
      wave(0, 0, 0, amp, k, 0, 0.74, 0.22),
      comb(0.03, -0.05, Math.PI / 2, 0.05, 0.018, 0.06, { alternate: false, tip: true, len: 1.1 }, 0.74, 0.22),
      wave(0, 0, 0, -amp, k, 0, 0.74, 0.22),
      wave(0, 0, 0, -amp, k, 0, 0.98, 0.22),
      comb(0.06, 1.05, -Math.PI / 2, 0.05, 0.018, 0.06, { alternate: false, tip: true, len: 1.1 }, 0.98, 0.22),
      wave(0, 0, 0, amp, k, 0, 0.98, 0.22),
    ];
  },
};

// ── public ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function budgetFor(tier) { return tier === "low" ? 64 : 120; }

// opts: budget (ops), tier, px (the tray's height in CSS px: a bigger tray is a bigger sheet, with more stones of the
// same size rather than giant ones), safe (a band [x0, x1] in recipe units the motifs keep to), height (the tray's
// height in recipe units, 1 unless the recipe is scaled onto the tray: the finale's), night (the night card's top
// edge and its sides { y, x0, x1 } in recipe units: the finale's composition keeps its motifs off that edge)
export function buildPlate(id, aspect, { budget = 120, tier = "high", px = 0, safe = null, height = 1, night = null } = {}) {
  const A = Math.max(0.3, aspect);
  const big = Math.min(2, Math.max(1, ((px || 820) / 820) ** 2));
  budget = Math.min(MAX_OPS, Math.round(budget * big));
  const make = (nScale) => {
    // a stone's cell: about 72 CSS px on any tray (a bigger tray is a bigger sheet, with more stones, not larger)
    const cell = Math.min(0.13, Math.max(0.055, 72 / (px || 820)));
    const ctx = { rng: mulberry32(0x7a11 + id * 7919), A, budget, portrait: A < 1, nScale, low: tier === "low", safe, cell, H: height > 0 ? height : 1, night };
    return { ctx, ops: BUILD[id](ctx) };
  };
  // stones keep their size relative to the tray's short side; a phone's narrow tray gets more, smaller ones
  const areaScale = A < 1 ? Math.min(1.35, 1 / (A * 1.75)) : Math.min(1, A / 1.75);
  let b = make(areaScale * big);
  // over budget: thin every burst alike (fewer, larger drops: the same coverage and colour balance)
  const nb = b.ops.filter((op) => op.burst).length, fixed = b.ops.length - nb;
  if (b.ops.length > budget && nb > 0) b = make(b.ctx.nScale * Math.max(0.2, (budget - fixed) / nb) * 0.98);
  return finish(id, b.ctx, b.ops, {});
}

// The finale's palette (8 house pigments): slot i is the i-th chosen pigment; slot 7 is the spirit drops' eyes,
// Bone if it was chosen, else the lightest chosen pigment.
export function finalePalette(pigments) {
  const pig = (Array.isArray(pigments) && pigments.length ? pigments : [BONE]).slice(0, 7);
  const out = [];
  for (let i = 0; i < 7; i++) out.push(pig[i] ?? pig[0]);
  const lum = (h) => { const c = HOUSE_LINEAR[h] || [0, 0, 0]; return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  out.push(pig.includes(BONE) ? BONE : pig.reduce((a, h) => (lum(h) > lum(a) ? h : a), pig[0]));
  return out;
}

// Which chosen pigments each layer of a recipe takes (layers: the ground, then the colours in the order they are
// first thrown). Roles, not slots: the first pigment is the ground and the veins, the last the largest stones, the
// ones between spread over the middle layers in order; a layer given more than one alternates them drop by drop.
// Exported as finaleRoles: the order's docket reads the same rule, so it says what the proof will show.
export function finaleRoles(n, m) {
  const g = Array.from({ length: m }, () => []);
  if (n <= 1 || m <= 1) { for (const l of g) for (let i = 0; i < Math.max(1, m <= 1 ? n : 1); i++) l.push(i); return g; }
  g[0].push(0); g[m - 1].push(n - 1);
  const mid = n - 2, mm = m - 2;
  if (mm > 0 && mid >= mm) for (let i = 1; i <= mid; i++) g[1 + Math.floor(((i - 1) * mm) / mid)].push(i);
  else if (mm > 0 && mid > 0) for (let j = 1; j <= mm; j++) g[j].push(1 + Math.floor(((j - 1) * mid) / mm));
  else if (mm > 0) for (let j = 1; j <= mm; j++) g[j].push(j - 1 < mm / 2 ? 0 : n - 1);
  else for (let i = 1; i <= mid; i++) g[i <= mid / 2 ? 0 : m - 1].push(i);
  return g;
}

// The finale: the base plate's recipe recoloured by role (finaleRoles; spirit eyes in slot 7), drop radii and comb
// pitch scaled, and re-timed onto the wall clock: thrown in 2.4 s from t0 (seconds of the engine clock). safe: the
// band [x0, x1] (tray units) between the order's cards that the motifs keep to; by default the landscape tray's
// middle band. night (optional): the night card's top edge and sides { y, x0, x1 } (tray units), which Pl. IV's
// composition keeps clear of (the booked bath is what the footer sinks).
export function buildFinale({ base = 2, pigments = [BONE, INDIGO, OCHRE, RED], scale = 1, safe = null, night = null } = {}, aspect, { budget = 120, t0 = 0, tier = "high", px = 0 } = {}) {
  const band = safe || (aspect >= 1 ? [aspect * 0.49, aspect * 0.66] : null);
  const nite = night && night.y > 0 ? { y: night.y / scale, x0: (night.x0 ?? 0) / scale, x1: (night.x1 ?? aspect) / scale } : null;
  const src = buildPlate(base, aspect / scale, { budget, tier, px, safe: band && [band[0] / scale, band[1] / scale], height: 1 / scale, night: nite });
  const P = PLATES[base];
  const pig = (pigments.length ? pigments : [BONE]).slice(0, 7);
  const layers = [];
  if (src.ground !== CLEAR) layers.push(src.ground);
  for (const op of src.ops) {
    if (op.type === OP.DROP && !op.eye && !layers.includes(op.slot)) layers.push(op.slot);
    if (op.type === OP.SPRINKLE) for (const sl of op.slots) if (sl !== NONE && !layers.includes(sl)) layers.push(sl);
  }
  // on a stone, Bone thrown between the first and the last colour opens the spirit eyes only (slot 7), never a layer
  // of stones: the order form's docket promises "small pale eyes" for it
  const stone = P.key === "cover" || P.key === "throw";
  const roleIx = pig.map((_, i) => i).filter((i) => !(stone && pig[i] === BONE && i > 0 && i < pig.length - 1));
  // a stone's ground, where it has one (Pl. II's Bone), is covered whole by the first colour's shower: dealt a role of
  // its own it would take the first chosen pigment and show none of it, and the veins would get the second. So the
  // ground is left out of the deal and takes the veins' pigments (the first colour is the veins, as the docket says)
  const hidden = stone && src.ground !== CLEAR && layers.length > 1;
  const dealt = finaleRoles(roleIx.length, Math.max(1, layers.length - (hidden ? 1 : 0))).map((g) => g.map((j) => roleIx[j]));
  const groups = hidden ? [dealt[0], ...dealt] : dealt;
  const thrown = new Array(groups.length).fill(0);
  const t0s = src.tMin, span = Math.max(1e-3, src.tEnd - src.tMin);
  const k = 2.4 / span;
  const ops = src.ops.map((op) => {
    const o = { ...op, clock: 1, t0: t0 + (op.t0 - t0s) * k, dur: op.dur * k };
    if (op.type === OP.DROP) {
      if (op.eye) o.slot = 7;
      else { const L = Math.max(0, layers.indexOf(op.slot)), gr = groups[L]; o.slot = gr[thrown[L]++ % gr.length]; }
    }
    if (op.type === OP.SPRINKLE) {
      // a layer given several pigments shares its cells among them (the weights split alike)
      const sl = [], w = [];
      const c = [0, ...op.cum.map((v) => Math.min(1, v)), 1];
      const prevW = [0, 1, 2, 3].map((i) => c[i + 1] - c[i]);
      op.slots.forEach((s0, i) => {
        if (prevW[i] <= 0) return;
        if (s0 === NONE) { sl.push(NONE); w.push(prevW[i]); return; }
        const L = Math.max(0, layers.indexOf(s0)), gr = groups[L];
        for (const g of gr) { sl.push(g); w.push(prevW[i] / gr.length); }
      });
      const fin = sprinkle(op.cell, op.fill, op.seed, op.spread, sl.slice(0, 4), w.slice(0, 4), 0, 1, { round: op.round });
      o.slots = fin.slots; o.cum = fin.cum;
    }
    // scale about the tray's origin: the recipe was built for aspect / scale, so it covers the tray at scale
    for (const key of ["x", "y", "ax", "ay", "bx", "by", "r", "pitch", "lambda", "alpha", "amp", "sigma", "len", "tipW", "cell"]) if (key in o) o[key] *= scale;
    if ("freq" in o) o.freq /= scale;
    return o;
  });
  return { id: 7, ops, ground: src.ground === CLEAR ? CLEAR : groups[0][0], palette: finalePalette(pig), tMin: t0, tEnd: t0 + 2.4 * 1.1, H: 1, stats: { ops: ops.length, drops: src.stats.drops } };
}
