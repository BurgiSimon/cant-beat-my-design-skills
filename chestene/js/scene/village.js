import { P, mix, shade } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, HOUSES, ORCHARD } from "./marks.js";
import { bayer, hash2, rng, tnoise2 } from "./noise.js";
import { BARN, CARPARK, CHURCH, CLUBHOUSE, GYM, H, HG, KINDERGARTEN, SCHOOL, TRAINING, W, at, clamp, scaleAt, viewV } from "./geometry.js";
import { BUILDINGS } from "./buildings.js";
import { building } from "./houses.js";
import { tree } from "./trees.js";
import { S, hazeAt } from "./season.js";

// Kestenholz: the old farms along the Gäustrasse at the foot of the slope, and the Rain behind them, a hill covered
// in houses from the 1960s to last year, white, cream and pastel under red-brown, dark brown and anthracite roofs,
// many with solar panels, every one in its garden with a hedge, a fruit tree or a spruce. Every house is one of the
// federal register's (buildings.js), where it stands and as large as it is, turned as it stands, drawn HG times as
// large; its kind and its age decide how it looks. Around the church a few are left out, so the church stands free.

/** Houses that stand where the picture needs room: the barn's yard, the training field, in front of the church and the school. */
function cleared(u, v) {
  if (Math.abs(u - BARN.u) < 46 && Math.abs(v - BARN.v) < 22) return true; // the Chestene barn's yard
  if (u > TRAINING.u0 - 12 && u < TRAINING.u1 + 12 && v > TRAINING.v0 - 12 && v < TRAINING.v1 + 12) return true; // the training field
  if (u > -96 && u < 44 && v > 590 && v < 680) return true; // in front of the church
  if (Math.hypot((u - CHURCH.u) * 0.8, v - CHURCH.v) < 46) return true;
  for (const b of [SCHOOL, GYM, KINDERGARTEN]) if (Math.abs(u - b.u) < b.L * 0.5 + 8 && Math.abs(v - b.v) < b.L * 0.5 + 8) return true;
  return false;
}

/**
 * A deep footprint under one pitched roof would make a slab of tiles as big as the church's: the register draws a farm
 * and its barns, or a row of houses, as one outline. Those are built as two or three buildings side by side, each with
 * its own roof, the later ones a little shorter, with a yard between them (ids above 5000 for the later ones).
 */
function pieces(row, st, i) {
  const Sm = row[3];
  if (st.roof === "flat" || Sm <= 22) return [st];
  const n = Math.ceil(Sm / 17);
  const ca = Math.cos((st.a * Math.PI) / 180);
  const sa = Math.sin((st.a * Math.PI) / 180);
  const r = rng(7700 + i);
  return Array.from({ length: n }, (_, k) => {
    const Y = (-Sm / 2 + ((k + 0.5) * Sm) / n) * st.g;
    const L = row[2] * (k === 0 ? 1 : r.range(0.55, 0.9));
    const X = (row[2] - L) * 0.5 * (r() < 0.5 ? -1 : 1) * st.g;
    return { ...st, u: st.u + X * ca - Y * sa, v: st.v + X * sa + Y * ca, L, S: (Sm / n) * 0.8, seed: st.seed + k * 17, obj: k === 0 ? i : 5000 + i * 4 + k, chimney: st.chimney && k === 0 };
  });
}

/** What a house of the register looks like, from its kind, its age and its size; seeded by its row. */
export function styleOf(row, i) {
  const [u, v, Lm, Sm, a, storeys, kind, period] = row;
  const r = rng(9001 + i * 7);
  const area = Lm * Sm;
  const per = period || (r() < 0.25 ? 1 : r.int(3, 12));
  const farm = kind === "f" || (per <= 2 && area > 230) || (kind === "o" && area > 420);
  const pick = (list) => list[Math.floor(r() * list.length)];
  // the small houses are drawn larger than the big barns, so a barn does not swallow its street
  const g = clamp(HG + 0.25 - area / 1600, 1, HG + 0.15) * (farm ? 0.92 : 1) * (Lm > 40 ? 0.85 : 1);
  const s = { u, v, L: Lm, S: Sm, a, g, seed: 3000 + i, obj: i, hit: HIT.HOUSE, chimney: false };
  if (kind === "g") {
    return { ...s, wallH: 2.6, roof: r() < 0.6 ? "flat" : "gable", pitch: 22, ov: 0.3, wall: pick([P.white, P.grey, P.wood]), tiles: pick([P.anthracite, P.darkbrown, P.fibre]), windows: 0 };
  }
  if (kind === "i") {
    return { ...s, wallH: 7, roof: "flat", wall: pick([P.grey, P.white]), tiles: P.fibre, windows: 1, winGap: 5, solar: r() < 0.6 };
  }
  if (farm) {
    // a Gäu farmhouse: plastered house and boarded barn under one huge, steep roof, half-hipped more often than not
    return {
      ...s,
      wallH: r.range(5.6, 7),
      roof: r() < 0.62 ? "halfhip" : r() < 0.5 ? "hip" : "gable",
      pitch: r.range(42, 48),
      ov: 1.2,
      wall: pick([P.white, P.white, P.cream, P.ochre]),
      tiles: pick([P.redbrown, P.mossbrown, P.terracotta, P.redbrown]),
      boards: area > 260 ? r.range(0.35, 0.55) : 0,
      windows: 2,
      winGap: 2.6,
      shutters: pick([P.shutterGreen, P.shutterGreen, P.shutterRed, P.shutterBrown]),
      ruendi: r() < 0.5,
      chimney: r() < 0.6,
    };
  }
  if (kind === "b") {
    const f = storeys || r.int(3, 4);
    return {
      ...s,
      wallH: f * 2.9 + 0.4,
      roof: per >= 9 ? (r() < 0.7 ? "flat" : "hip") : r() < 0.6 ? "hip" : "gable",
      pitch: r.range(22, 32),
      ov: 0.8,
      wall: pick([P.white, P.cream, P.sand, P.grey, P.lemon, P.rose]),
      tiles: pick([P.anthracite, P.redbrown, P.darkbrown, P.terracotta]),
      windows: f,
      winGap: 2.8,
      solar: r() < 0.5,
    };
  }
  // a house: the older ones under steep gables in brown tiles, the newer ones lower or flat, often with solar panels
  const f = storeys || (r() < 0.8 ? 2 : 1);
  const modern = per >= 10;
  const flat = modern && r() < 0.42;
  return {
    ...s,
    wallH: f * 2.8 + 0.5,
    roof: flat ? "flat" : per <= 4 ? (r() < 0.8 ? "gable" : "halfhip") : r() < 0.3 ? "hip" : "gable",
    pitch: per <= 4 ? r.range(38, 46) : modern ? r.range(22, 32) : r.range(30, 40),
    ov: 0.7,
    wall: per <= 2 ? pick([P.white, P.cream, P.ochre]) : pick([P.white, P.white, P.cream, P.sand, P.grey, P.lemon, P.mint, P.rose]),
    tiles: per <= 4 ? pick([P.redbrown, P.terracotta, P.darkbrown, P.mossbrown]) : pick([P.anthracite, P.anthracite, P.redbrown, P.darkbrown, P.terracotta]),
    windows: f,
    winGap: modern ? 3.4 : 2.8,
    shutters: per <= 5 && r() < 0.6 ? pick([P.shutterGreen, P.shutterBrown, P.shutterRed]) : null,
    solar: per >= 8 ? r() < 0.55 : r() < 0.2,
    chimney: !flat && r() < 0.45,
  };
}

// ── The built-up ground: a coarse map of where the gardens are, cells of 12 m within reach of a house.
const CELL = 12;
const GU0 = -900;
const GV0 = 300;
const GNU = 170;
const GNV = 120;
const garden = (() => {
  const grid = new Uint8Array(GNU * GNV);
  BUILDINGS.forEach(([u, v, Lm, Sm]) => {
    const reach = Math.max(Lm, Sm) * 0.5 * HG + 12;
    for (let cu = Math.floor((u - reach - GU0) / CELL); cu <= Math.floor((u + reach - GU0) / CELL); cu++) {
      for (let cv = Math.floor((v - reach - GV0) / CELL); cv <= Math.floor((v + reach - GV0) / CELL); cv++) {
        if (cu < 0 || cv < 0 || cu >= GNU || cv >= GNV) continue;
        const du = GU0 + (cu + 0.5) * CELL - u;
        const dv = GV0 + (cv + 0.5) * CELL - v;
        if (Math.hypot(du, dv) < reach) grid[cv * GNU + cu] = 1;
      }
    }
  });
  return grid;
})();

/** Whether (u, v) lies in the gardens of the village. */
export function inGardens(u, v) {
  const cu = Math.floor((u - GU0) / CELL + (hash2(Math.floor(u / 4), Math.floor(v / 4), 701) - 0.5) * 0.6);
  const cv = Math.floor((v - GV0) / CELL + (hash2(Math.floor(u / 4), Math.floor(v / 4), 702) - 0.5) * 0.6);
  if (cu < 0 || cv < 0 || cu >= GNU || cv >= GNV) return false;
  return garden[cv * GNU + cu] === 1;
}

/** The gardens: lawns in squares, beds and paving (the hedges between them come after, drawHedges). */
// the garden each pixel of the gardens lies in, noted as the ground is painted, for the hedges: (column << 8 | row) + 1
let lots = null;

export function villageGround(u, v, e, x, y, out) {
  if (v < 380 || !inGardens(u, v)) return false;
  const m = S.meadow;
  const jitter = tnoise2(u / 30, v / 30, 711) - 0.5;
  const pu = Math.floor((u + 1000) / 17 + jitter * 0.8);
  const pv = Math.floor((v + 1000) / 15 - jitter * 0.8);
  const lot = hash2(pu, pv, 713);
  if (!lots) lots = new Uint16Array(W * H);
  lots[y * W + x] = ((pu << 8) | pv) + 1;
  out.hit = v > 820 && u > -150 ? HIT.RAIN : HIT.NONE; // the gardens of the hill of houses belong to the Rain
  if (S.snow) {
    out.c = lot > 0.8 ? P.snow[3] : m[4 + (bayer(x, y) > 0.7 ? 1 : 0)];
    return true;
  }
  if (lot < 0.07) {
    out.c = mix(P.gravel[2], m[3], 0.35); // a forecourt, a drive
    out.flags = FLAG.UP | FLAG.WET;
    return true;
  }
  const t = tnoise2(u / 7, v / 7, 714) + (bayer(x, y) - 0.5) * 0.15;
  out.c = lot > 0.8 && t > 0.55 ? m[2] : m[t > 0.6 ? 5 : t > 0.42 ? 4 : 3];
  if (S.key === "autumn" && lot > 0.9 && hash2(x, y, 715) > 0.85) out.c = mix(P.orange[3], m[3], 0.4); // fallen leaves
  return true;
}

/**
 * The hedges between the gardens, laid on the painted ground: only those that run across the view (one running away
 * from the drone would show as a stray post), not round every garden, and each two rows high, its lit top over its
 * face; in January a cap of snow over a bare brown face. Not on the open ground between the pitch and the church.
 */
export function drawHedges(L, ground) {
  if (!lots) return;
  const { V, D } = ground;
  const g = L.g;
  const top = S.snow ? P.snow[3] : shade(S.hedge, 0.16);
  const face = S.snow ? mix(S.hedge, S.shadow, 0.35) : S.hedge;
  const garden = (k) => g.hit[k] === HIT.NONE || g.hit[k] === HIT.RAIN;
  for (let i = W; i < W * (H - 1); i++) {
    const a = lots[i];
    if (!a || !(V[i] > 450)) continue;
    const b = lots[i + W];
    if (!b || (a & 255) === (b & 255) || !garden(i)) continue; // no garden's edge between this row and the next
    const pu = (a - 1) >> 8;
    const pv = (a - 1) & 255;
    if (hash2(pu, pv, 713) < 0.35 || hash2(pu, pv, 716) < 0.45) continue;
    const hz = hazeAt(D[i]);
    L.d[i] = hz > 0 ? mix(face, S.haze, hz) : face;
    g.flags[i] = FLAG.LEAF | FLAG.EDGE;
    if (garden(i - W) && V[i - W] > V[i]) {
      L.d[i - W] = hz > 0 ? mix(top, S.haze, hz) : top;
      g.flags[i - W] = FLAG.LEAF;
    }
  }
  lots = null;
}

// the gardens' trees: mostly fruit trees, some spruces, a thuja here and there
const SPECIES = ["apple", "apple", "pear", "cherry", "plum", "walnut", "field", "spruce", "spruce", "apple", "pear", "cherry", "field", "spruce", "walnut", "plum", "apple", "cherry", "field", "thuja"];

/** Everything of the village that stands on the ground, for world.js to paint far to near: { d, draw }. */
export function villageThings() {
  const things = [];
  const placed = [];
  BUILDINGS.forEach((row, i) => {
    const [u, v] = row;
    if (cleared(u, v)) return;
    const base = styleOf(row, i);
    placed.push([u, v, Math.max(row[2], row[3]) * 0.5 * base.g]);
    for (const st of pieces(row, base, i)) {
      const d = viewV(st.u, st.v) - (st.S / 2) * st.g;
      things.push({
        d,
        kind: "house",
        shape: { u: st.u, v: st.v, L: st.L, S: st.S, a: st.a, h: st.wallH + (st.roof === "flat" ? 0.4 : Math.tan(((st.pitch || 0) * Math.PI) / 180) * st.S * 0.5), g: st.g },
        draw: (L) => {
          const res = building(L, st);
          if (res.box[2] > res.box[0]) HOUSES.push({ id: st.obj, x: Math.round((res.box[0] + res.box[2]) / 2), y: res.foot, box: res.box, d: res.d, kind: row[6], roof: st.roof, rain: v > 820 });
        },
      });
    }
  });
  // garden trees: in the gardens, clear of the houses
  const r = rng(7123);
  let id = 2000;
  for (let k = 0; k < 2400 && id < 2560; k++) {
    const u = r.range(-560, 560);
    const v = r.range(470, 1280);
    if (!inGardens(u, v) || cleared(u, v)) continue;
    if (placed.some(([pu, pv, rad]) => Math.abs(pu - u) < rad + 3 && Math.abs(pv - v) < rad + 3)) continue;
    const species = SPECIES[Math.floor(r() * SPECIES.length)];
    const rad = species === "spruce" || species === "thuja" ? r.range(1.6, 2.4) : r.range(2.4, 4.2);
    const tid = id++;
    placed.push([u, v, rad]);
    things.push(treeThing(u, v, rad, species, tid, "village"));
  }
  return things;
}

/** A tree standing at (u, v) on the map, its crown rad metres across: a thing, and its id in the orchard marks. */
export function treeThing(u, v, rad, species, id, where, opts = {}) {
  const w = viewV(u, v);
  const conifer = species === "spruce" || species === "thuja";
  return {
    d: w,
    kind: "tree",
    shape: { u, v, r: rad * HG, h: (conifer ? rad * 4.5 : rad * 2.6) * HG },
    draw: (L) => {
      const p = at(u, v);
      const s = scaleAt(u, v) * HG * (opts.gain || 1);
      const px = clamp(rad * s, 1.2, 60);
      L.stamp({ depth: Math.round(w), foot: Math.round(p.y), flags: FLAG.LEAF, hit: opts.hit ?? HIT.ORCHARD, obj: id });
      const crown = tree(L, Math.round(p.x), Math.round(p.y), px, { species, seed: id, d: w, trunk: Math.max(1, Math.round(px * (opts.trunk ?? 0.8))), shadow: false });
      ORCHARD.push({ id, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(px * 10) / 10, species, d: Math.round(w), crown, where });
    },
  };
}


/**
 * The lowest row the village's buildings reach in every column, for the page's framing: the words stand on the fields
 * below it. Worked out from the same houses, the same gains and the same clearings as the painting.
 */
export function frontRows(W) {
  const rows = new Int16Array(W);
  const add = (u, v, Lm, Sm, a, g) => {
    const ca = Math.cos((a * Math.PI) / 180);
    const sa = Math.sin((a * Math.PI) / 180);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y1 = 0;
    for (const [X, Y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = at(u + ((X * Lm) / 2) * g * ca - ((Y * Sm) / 2) * g * sa, v + ((X * Lm) / 2) * g * sa + ((Y * Sm) / 2) * g * ca);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.ceil(x1)); x++) rows[x] = Math.max(rows[x], Math.ceil(y1));
  };
  BUILDINGS.forEach((row, i) => {
    if (cleared(row[0], row[1])) return;
    add(row[0], row[1], row[2], row[3], row[4], styleOf(row, i).g);
  });
  for (const b of [SCHOOL, GYM, KINDERGARTEN]) add(b.u, b.v, b.L, b.S, b.a, 1.3);
  add(CLUBHOUSE.u, CLUBHOUSE.v, CLUBHOUSE.L + 6, CLUBHOUSE.S + 8, 0, 1.4); // the clubhouse, its forecourt and flag
  add((CARPARK.u0 + CARPARK.u1) / 2, (CARPARK.v0 + CARPARK.v1) / 2, CARPARK.u1 - CARPARK.u0, CARPARK.v1 - CARPARK.v0, 0, 1);
  return rows;
}
