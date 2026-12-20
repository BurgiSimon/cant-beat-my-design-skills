import { P, hex, hexes, mix, pack, shade } from "./color.js";
import { FLAG, Layer } from "./layer.js";
import { HIT, PARCELS, ROUTES, SPOTS, hotspot } from "./marks.js";
import { bayer, fbm1, fbm2, hash2, rng } from "./noise.js";
import { F, KX, PLAIN, CAM, VPX, W, H, clamp, distAt, rowAt, uAt, xAt } from "./geometry.js";
import { S, hazeAt } from "./season.js";
import { farTree, tree } from "./trees.js";

// The Gäu plain: the canton's old granary, a patchwork of parcels whose long sides run away towards the Jura. Every
// parcel carries a crop on a rotation, and the season decides what that crop looks like today, so the whole plain
// changes colour through the year. Beyond it the Dünnern's line of trees and the A1; in it the little Mittelgäubach,
// the lone chapel of St. Peter und Paul in its ring of planes, and the Zahnwehchäppeli.

export const FIELD_TOP = 377;
export const FIELD_BOTTOM = 466;

// ── The parcels. Strips across the plain, separated by tracks, hedges or a plain change of crop; each strip is cut
// into parcels at its own depths, and two farm roads cross the whole plain.
const CHAPEL_TRACK = 40; // metres right of the line of sight: the field track that runs past the chapel
const CROSS = [
  { d: 960, type: "track" },
  { d: 1480, type: "track" },
  { d: 1920, type: "hedge" },
];

const STRIPS = (() => {
  const r = rng(1236);
  const make = (u0, u1) => {
    const breaks = [];
    let d = 560 + r.range(0, 160);
    while (d < 2300) {
      if (!CROSS.some((c) => Math.abs(c.d - d) < 70)) breaks.push(d);
      d += r.range(120, 340);
    }
    for (const c of CROSS) breaks.push(c.d);
    breaks.sort((a, b) => a - b);
    const roll = r();
    return { u0, u1, type: roll < 0.16 ? "track" : roll < 0.34 ? "hedge" : "edge", breaks };
  };
  const right = [];
  for (let u = CHAPEL_TRACK; u < 6000; ) {
    const w = r.range(80, 220);
    right.push(make(u, u + w));
    u += w;
  }
  const left = [];
  for (let u = CHAPEL_TRACK; u > -6000; ) {
    const w = r.range(80, 220);
    left.unshift(make(u - w, u));
    u -= w;
  }
  right[0].type = "track";
  return [...left, ...right];
})();

function stripAt(u) {
  let lo = 0;
  let hi = STRIPS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (STRIPS[mid].u0 <= u) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function segAt(strip, d) {
  const b = strip.breaks;
  let i = 0;
  while (i < b.length && d >= b[i]) i++;
  return i;
}

const parcelId = (si, seg) => si * 24 + seg + 1;

/** The parcel under a point of the screen. */
export function parcelAtScreen(x, y) {
  const d = distAt(y + 0.5);
  const si = stripAt(uAt(x + 0.5, d));
  return parcelId(si, segAt(STRIPS[si], d));
}

// ── Crops. Each parcel grows one of these this year; a few are set by hand where the picture wants them.
const CROP_WEIGHTS = [
  ["wheat", 0.27],
  ["barley", 0.09],
  ["rape", 0.1],
  ["maize", 0.15],
  ["beet", 0.1],
  ["potato", 0.06],
  ["meadow", 0.17],
  ["veg", 0.06],
];
const SPECIAL = new Map();

function cropOf(id) {
  if (SPECIAL.has(id)) return SPECIAL.get(id);
  let h = hash2(id, 7, 1236);
  for (const [crop, w] of CROP_WEIGHTS) {
    if (h < w) return crop;
    h -= w;
  }
  return "meadow";
}

const C = (h) => hex(h);
/**
 * What a crop looks like today. a and b are its two colours; pat says how they are laid out:
 *   flat      a, with a little grain of b
 *   long      stripes of a and b along the parcel, running away towards the Jura
 *   cross     stripes across the parcel
 *   speck     a, dotted with b (and c)
 *   mow       wide stripes of a and b, where the mower went
 *   tall      a crop standing tall (maize): a, with a dark side along its near edge and b on its tassels
 */
function lookOf(crop, h) {
  const s = S.key;
  if (s === "spring") {
    switch (crop) {
      case "wheat":
        return { a: C("#6fa34a"), b: C("#5f9440"), pat: "long", m: 5 };
      case "barley":
        return { a: C("#86b04e"), b: C("#79a245"), pat: "long", m: 5 };
      case "rape":
        return { a: C("#f2e03a"), b: C("#e2cb2a"), pat: "flat" };
      case "maize":
      case "plough":
        return { a: C("#8a6446"), b: C("#76553a"), pat: "long", m: 6 };
      case "beet":
        return { a: C("#8c6a4a"), b: C("#7d8a48"), pat: "long", m: 6 };
      case "potato":
        return { a: C("#8e6c4e"), b: C("#6f5238"), pat: "long", m: 5 };
      case "veg":
        return { a: C("#eceff0"), b: C("#cdd3d6"), pat: "long", m: 7 };
      case "mustard":
        return { a: C("#6fa34a"), b: C("#5f9440"), pat: "long", m: 5 };
      case "phacelia":
      case "pumpkin":
        return { a: C("#8a6446"), b: C("#7a5a3e"), pat: "long", m: 6 };
      default:
        return { a: C("#86bd50"), b: C("#f5d93a"), pat: "speck", k: 0.07 };
    }
  }
  if (s === "summer") {
    switch (crop) {
      case "wheat":
      case "mustard":
      case "plough":
        return { a: C("#e1b84a"), b: C("#d2a43c"), pat: "long", m: 4 };
      case "barley":
        return { a: C("#e6d49a"), b: C("#d6c286"), pat: "cross", m: 8, props: "square" };
      case "rape":
        return { a: C("#8e7a4a"), b: C("#7e6a40"), pat: "flat" };
      case "maize":
        return { a: C("#3e6b2e"), b: C("#d9d08a"), pat: "tall", k: 0.06, side: C("#26451f") };
      case "beet":
        return { a: C("#3f7a3a"), b: C("#4f8c44"), pat: "speck", k: 0.18 };
      case "potato":
        return { a: C("#5f8a3e"), b: C("#e8e4f0"), c: C("#b9a8d8"), pat: "speck", k: 0.12 };
      case "veg":
      case "pumpkin":
        return { a: C("#9cc45a"), b: C("#5e8a6a"), pat: "long", m: 6 };
      case "phacelia":
        return { a: C("#9c8fc8"), b: C("#8a7db8"), pat: "speck", k: 0.3 };
      default:
        return { a: C("#a3b65a"), b: C("#8caa4a"), pat: "mow", m: 14 };
    }
  }
  if (s === "autumn") {
    switch (crop) {
      case "wheat":
        if (h < 0.42) return { a: C("#d9c27a"), b: C("#c9ae64"), pat: "cross", m: 5, props: "bales" };
        if (h < 0.7) return { a: C("#8a6446"), b: C("#74523a"), pat: "long", m: 3 };
        return { a: C("#8a6648"), b: C("#8db55a"), pat: "long", m: 4 };
      case "barley":
        return h < 0.5 ? { a: C("#8a6446"), b: C("#74523a"), pat: "long", m: 3 } : { a: C("#8a6648"), b: C("#8db55a"), pat: "long", m: 4 };
      case "plough":
        return { a: C("#8a6446"), b: C("#74523a"), pat: "long", m: 3 };
      case "rape":
        return { a: C("#7e6a48"), b: C("#4e7a46"), pat: "long", m: 5 };
      case "maize":
        return h < 0.3 ? { a: C("#b7a27a"), b: C("#a48e66"), pat: "cross", m: 4 } : { a: C("#a9a766"), b: C("#c8bf80"), pat: "tall", k: 0.08, side: C("#6e6a3c") };
      case "beet":
        return { a: C("#3f6b34"), b: C("#4d7c3c"), pat: "speck", k: 0.2 };
      case "potato":
        return { a: C("#8a6a4c"), b: C("#76583e"), pat: "cross", m: 4 };
      case "veg":
        return { a: C("#6a8e64"), b: C("#4f7a62"), pat: "long", m: 5 };
      case "pumpkin":
        return { a: C("#6d8f4a"), b: C("#e07a2e"), pat: "speck", k: 0.22 };
      case "mustard":
        return { a: C("#e6c93a"), b: C("#cbb12e"), pat: "speck", k: 0.18 };
      case "phacelia":
        return { a: C("#9c8fc8"), b: C("#8576b4"), pat: "speck", k: 0.25 };
      default:
        return { a: C("#79a048"), b: C("#8db45a"), pat: "mow", m: 16 };
    }
  }
  // winter: three centimetres of snow, with the year's crops showing through
  switch (crop) {
    case "wheat":
    case "barley":
    case "mustard":
      return h < 0.5 ? { a: P.snow[3], b: C("#7c9a52"), pat: "speck", k: 0.1, snow: true } : { a: P.snow[3], b: P.snow[2], pat: "cross", m: 6, snow: true };
    case "rape":
      return { a: P.snow[3], b: C("#3c5e46"), pat: "speck", k: 0.12, snow: true };
    case "maize":
    case "plough":
    case "potato":
      return { a: P.snow[4], b: P.snow[2], pat: "long", m: 5, snow: true };
    case "meadow":
      return { a: P.snow[4], b: C("#7d8a4e"), pat: "speck", k: 0.04, snow: true };
    default:
      return { a: P.snow[4], b: P.snow[3], pat: "flat", snow: true };
  }
}

const soft = (a, b, k) => (k >= 1 ? b : mix(a, b, Math.max(0.3, k)));

/** One pixel of a parcel's crop. */
function cropPixel(lk, x, y, u, d, pxPerM, rowPerM, hp) {
  const { a, b } = lk;
  switch (lk.pat) {
    // stripes too fine to draw are drawn two pixels wide, but softer, so the far fields do not turn to barcode
    case "long": {
      const m = Math.max(lk.m, 2 / pxPerM);
      return Math.floor(u / m) & 1 ? soft(a, b, (lk.m * pxPerM) / 2) : a;
    }
    case "cross": {
      const m = Math.max(lk.m, 2 / rowPerM);
      return Math.floor(d / m) & 1 ? soft(a, b, (lk.m * rowPerM) / 2) : a;
    }
    case "mow": {
      const m = Math.max(lk.m, 3 / pxPerM);
      return Math.floor(u / m) & 1 ? soft(a, b, (lk.m * pxPerM) / 3) : a;
    }
    case "speck": {
      const hh = hash2(x, y, 11);
      if (hh < lk.k) return lk.c && hh < lk.k * 0.4 ? lk.c : b;
      return a;
    }
    case "tall":
      return hash2(x, y, 13) < lk.k ? b : a;
    default:
      return hash2(x, y, 17) > 0.9 ? b : a;
  }
}

/** Paint the plain's parcels, row by row from the motorway to the foot of the Rain. */
export function drawFields(L) {
  // the crops set by hand
  SPECIAL.clear();
  SPECIAL.set(parcelAtScreen(660, 379), "mustard");
  SPECIAL.set(parcelAtScreen(684, 384), "phacelia");
  SPECIAL.set(parcelAtScreen(318, 418), "pumpkin");
  SPECIAL.set(parcelAtScreen(430, 404), "plough");
  SPECIAL.set(parcelAtScreen(470, 392), "wheat");
  SPECIAL.set(parcelAtScreen(600, 392), "maize");
  SPECIAL.set(parcelAtScreen(380, 386), "rape");
  SPECIAL.set(parcelAtScreen(760, 398), "beet");
  SPECIAL.set(parcelAtScreen(250, 396), "meadow");

  const tint = (id, c) => shade(c, (hash2(id, 3, 5) - 0.5) * 0.12);
  const track = S.snow ? P.snow[1] : P.track;
  const hedge = S.hedge;
  const seen = new Map();
  for (let y = FIELD_TOP; y < FIELD_BOTTOM; y++) {
    const d = distAt(y + 0.5);
    const pxPerM = (F * KX) / d;
    const rowPerM = (F * (CAM.alt - PLAIN)) / (d * d);
    const haze = hazeAt(d);
    const crossHere = CROSS.find((c) => Math.floor(rowAt(c.d)) === y);
    for (let x = 0; x < W; x++) {
      const u = uAt(x + 0.5, d);
      const si = stripAt(u);
      const strip = STRIPS[si];
      const seg = segAt(strip, d);
      const id = parcelId(si, seg);
      const crop = cropOf(id);
      const hp = hash2(id, 1, 99);
      const lk = lookOf(crop, hp);
      if (!seen.has(id)) seen.set(id, { id, crop, si, seg, look: lk });
      let c = tint(id, cropPixel(lk, x, y, u, d, pxPerM, rowPerM, hp));
      let flags = FLAG.UP;

      // edges: the strip's left boundary and the parcel's far boundary
      const fromLeft = (u - strip.u0) * pxPerM;
      const breakRow = seg > 0 ? Math.floor(rowAt(strip.breaks[seg - 1])) : -1;
      if (fromLeft < 1) {
        if (strip.type === "track") (c = track), (flags = FLAG.UP | FLAG.WET | FLAG.EDGE | (hash2(x, y, 3) > 0.92 ? FLAG.PUDDLE : 0));
        else if (strip.type === "hedge") (c = hedge), (flags = FLAG.EDGE);
        else c = shade(c, -0.08);
      } else if (crossHere) {
        c = crossHere.type === "track" ? track : hedge;
        flags = FLAG.EDGE | (crossHere.type === "track" ? FLAG.WET | FLAG.UP : 0);
      } else if (breakRow === y) {
        c = shade(c, lk.snow ? -0.06 : -0.1);
      }
      // a standing crop shows its dark side along its near edge
      if (lk.pat === "tall" && seg < strip.breaks.length && Math.floor(rowAt(strip.breaks[seg])) - 1 <= y) c = lk.side;
      L.stamp({ depth: Math.round(d), foot: y, flags, hit: HIT.PARCEL, obj: id });
      L.px(x, y, mix(c, S.haze, haze));
    }
  }

  // the parcels' outlines, for the tractor and the seasons later
  for (const p of seen.values()) {
    const strip = STRIPS[p.si];
    const d0 = p.seg > 0 ? strip.breaks[p.seg - 1] : 300;
    const d1 = p.seg < strip.breaks.length ? strip.breaks[p.seg] : 3000;
    PARCELS.push({
      id: p.id,
      crop: p.crop,
      u: [Math.round(strip.u0), Math.round(strip.u1)],
      d: [Math.round(d0), Math.round(d1)],
      quad: [
        [Math.round(xAt(strip.u0, d1)), Math.round(rowAt(d1))],
        [Math.round(xAt(strip.u1, d1)), Math.round(rowAt(d1))],
        [Math.round(xAt(strip.u1, d0)), Math.round(rowAt(d0))],
        [Math.round(xAt(strip.u0, d0)), Math.round(rowAt(d0))],
      ],
      rows: p.look.pat,
      edge: strip.type,
    });
  }

  drawProps(L);
  drawHedgeShrubs(L);
}

/** Bales on the stubble, square bales after the barley, a beet pile under the snow. */
function drawProps(L) {
  for (const p of PARCELS) {
    const lk = lookOf(p.crop, hash2(p.id, 1, 99));
    if (!lk.props) continue;
    const r = rng(p.id * 31);
    for (let d = p.d[0] + 30; d < p.d[1] - 20; d += r.range(38, 60)) {
      for (let u = p.u[0] + 14; u < p.u[1] - 10; u += r.range(26, 44)) {
        if (r() < 0.45) continue;
        const y = Math.round(rowAt(d));
        if (y < FIELD_TOP + 1 || y >= FIELD_BOTTOM) continue;
        const x = Math.round(xAt(u, d));
        const size = (F * KX * 5) / d; // a bale drawn three times its size
        const haze = hazeAt(d);
        const z = (c) => mix(c, S.haze, haze);
        L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP, hit: HIT.PARCEL, obj: p.id });
        if (lk.props === "bales") {
          const white = r() < 0.55;
          const lit = z(white ? hex("#f2f1ea") : hex("#d8b866"));
          const dark = z(white ? hex("#bfc2bc") : hex("#a8843e"));
          if (size >= 1.6) {
            L.px(x, y - 1, lit);
            L.px(x + 1, y - 1, lit);
            L.px(x, y, lit);
            L.px(x + 1, y, dark);
          } else {
            L.px(x, y, lit);
          }
        } else if (lk.props === "square") {
          L.px(x, y, z(hex("#d8c27a")));
          if (size >= 1.4) L.px(x + 1, y, z(hex("#b8a05e")));
        }
      }
    }
  }
  if (S.key === "winter") {
    // a pile of sugar beet waits at a field's edge for the lorry, under a cap of snow
    const x = 668;
    const y = 412;
    L.stamp({ depth: Math.round(distAt(y)), foot: y, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
    L.hline(x, x + 9, y, hex("#9c9078"));
    L.hline(x + 1, x + 8, y - 1, hex("#b8ac94"));
    L.hline(x + 2, x + 7, y - 2, P.snow[4]);
  }
}

/** Hedges along the strips that have them: low shrubs, here and there a taller tree. */
function drawHedgeShrubs(L) {
  for (const strip of STRIPS) {
    if (strip.type !== "hedge") continue;
    const r = rng(Math.round(strip.u0 * 13));
    for (let d = 620; d < 2100; d += r.range(30, 70)) {
      const y = Math.round(rowAt(d));
      if (y < FIELD_TOP + 2 || y > FIELD_BOTTOM - 2) continue;
      const x = Math.round(xAt(strip.u0, d));
      if (x < -4 || x > W + 4) continue;
      L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.LEAF | FLAG.EDGE, hit: HIT.NONE, obj: 0 });
      if (r() < 0.25) farTree(L, x, y, Math.min(3, (F * KX * 4) / d), d, r() < 0.5 ? "walnut" : "field");
      else farTree(L, x, y, Math.min(1.6, (F * KX * 2.4) / d), d, "field");
    }
  }
}

/** Lone field trees and small groves, and the planes, walnuts and oaks along the farm roads. */
export function drawFieldTrees(L) {
  const r = rng(5311);
  for (let i = 0; i < 70; i++) {
    const d = r.range(720, 2200);
    const u = r.range(-3200, 3200);
    const y = Math.round(rowAt(d));
    const x = Math.round(xAt(u, d));
    if (x < 0 || x >= W || y < FIELD_TOP + 2 || y >= FIELD_BOTTOM) continue;
    if (Math.abs(x - 526) < 40 && Math.abs(y - 396) < 16) continue; // leave the chapel alone in its fields
    const rad = Math.min(5, (F * KX * r.range(6, 10)) / d);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
    farTree(L, x, y, rad, d, r() < 0.4 ? "walnut" : "field");
  }
  // a line of trees along the farm road towards the chapel
  for (let d = 1000; d < 1440; d += 42) {
    const y = Math.round(rowAt(d));
    const x = Math.round(xAt(CHAPEL_TRACK + 8, d));
    if (d > 1180 && d < 1330) continue;
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
    farTree(L, x, y, (F * KX * 6) / d, d, "walnut");
  }
  ROUTES.chapelTrack = [
    [Math.round(xAt(CHAPEL_TRACK, 700)), Math.round(rowAt(700))],
    [Math.round(xAt(CHAPEL_TRACK, 1250)), Math.round(rowAt(1250))],
  ];
  ROUTES.walkers = ROUTES.chapelTrack;
}

/** The Dünnern's gallery of willows and alders, the A1 beside it, and the morning's last wisps of fog. */
export function drawDuennern(L) {
  const g = S.gallery;
  const d = 2050;
  const haze = hazeAt(d);
  const z = (c) => mix(c, S.haze, haze);
  // the strip of meadow between the railway and the trees
  // the gallery: a wavy band of crowns
  for (let x = 0; x < W; x++) {
    const top = 365 + Math.round((fbm1(x / 9, 41) - 0.5) * 4 + (fbm1(x / 40, 43) - 0.5) * 2);
    for (let y = top; y <= 372; y++) {
      const cell = hash2(x >> 1, y >> 1, 47);
      let v = 0.55 - (y - top) * 0.08 + (cell - 0.5) * 0.5 + (bayer(x, y) - 0.5) * 0.2;
      if (y === top) v += 0.25;
      if ((x + (y & 1)) % 3 === 0) v -= 0.12;
      L.stamp({ depth: d, foot: 372, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
      L.px(x, y, z(g[clamp(Math.floor(v * g.length), 0, g.length - 1)]));
    }
  }
  // the A1: a pale shoulder, two lanes each way, the noise wall
  const rows = [
    [373, S.snow ? P.snow[2] : S.meadow[1], FLAG.EDGE],
    [374, S.snow ? P.road[2] : P.road[2], FLAG.WET | FLAG.EDGE],
    [375, P.road[1], FLAG.WET | FLAG.EDGE],
    [376, S.snow ? P.snow[3] : S.meadow[2], FLAG.EDGE],
  ];
  for (const [y, c, flags] of rows) {
    L.stamp({ depth: 2000, foot: y, flags, hit: HIT.A1, obj: 0 });
    L.hline(0, W - 1, y, z(c));
  }
  for (let x = 0; x < W; x += 9) {
    L.stamp({ depth: 2000, foot: 374, flags: 0, hit: HIT.A1, obj: 0 });
    L.px(x, 374, z(P.road[3]));
  }
  L.stamp({ depth: 1980, foot: 372, flags: 0, hit: HIT.A1, obj: 0 });
  for (let x = 598; x < 702; x++) {
    L.px(x, 371, z(x % 6 === 0 ? P.woodGrey[2] : P.woodGrey[3]));
    L.px(x, 372, z(P.woodGrey[2]));
  }
  ROUTES.a1 = { far: [[0, 374], [W, 374]], near: [[W, 375], [0, 375]], y: [374, 375] };
  hotspot("a1", HIT.A1, "The A1 motorway", [0, 370, W, 377], { x: 560, y: 374 });
}

/**
 * Thin fog lying along the Dünnern after a clear September night, on a layer of its own (the weather takes it away),
 * as a white veil in three strengths: compose() lays it over the land.
 */
export function drawGroundFog(fog) {
  if (S.key !== "autumn") return false;
  for (let y = 360; y < 382; y++) {
    const band = 1 - Math.abs(y - 370) / 11;
    for (let x = 0; x < W; x++) {
      const wisp = fbm2(x / 52, y / 2.6, 121) * 0.95 + fbm1(x / 140, 5) * 0.35 + band * 0.45 - 0.78;
      if (wisp <= 0) continue;
      const a = wisp > 0.22 ? 0.42 : wisp > 0.1 ? 0.28 : bayer(x, y) < wisp * 6 ? 0.16 : 0;
      if (a > 0) fog.px(x, y, pack(240, 243, 242, Math.round(a * 255)));
    }
  }
  return true;
}

/** The Mittelgäubach: a thin brook in the fields west of the village, lined with shrubs, with a stone arch bridge. */
export function drawBrook(L) {
  const pts = [
    [-4, 474], [60, 462], [118, 452], [170, 442], [214, 432], [262, 420], [304, 409], [344, 399], [384, 390], [424, 384],
  ];
  const water = S.snow ? hex("#6d7f96") : hex("#6f8fae");
  const course = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const n = Math.ceil(Math.abs(x1 - x0));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t + Math.sin(x / 9) * 1.2);
      course.push([x, y]);
    }
  }
  for (const [x, y] of course) {
    const d = distAt(y);
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.WATER, hit: HIT.NONE, obj: 0 });
    L.px(x, y, mix(water, S.haze, hazeAt(d)));
  }
  // shrubs along its far bank
  const r = rng(2622);
  for (let i = 0; i < course.length; i += r.int(3, 6)) {
    const [x, y] = course[i];
    const d = distAt(y);
    L.stamp({ depth: Math.round(d) + 5, foot: y, flags: FLAG.LEAF | FLAG.EDGE, hit: HIT.NONE, obj: 0 });
    farTree(L, x + r.int(-1, 1), y - 1, Math.min(3.2, (F * KX * r.range(2.5, 5)) / d), d, r() < 0.7 ? "field" : "walnut");
  }
  // the bridge
  const [bx, by] = [214, 432];
  const d = distAt(by);
  const z = (c) => mix(c, S.haze, hazeAt(d));
  L.stamp({ depth: Math.round(d) - 5, foot: by + 1, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
  L.hline(bx - 4, bx + 4, by - 1, z(S.snow ? P.snow[4] : P.stone[4]));
  L.hline(bx - 4, bx + 4, by, z(P.stone[2]));
  L.px(bx - 1, by + 1, z(P.stone[1]));
  L.px(bx, by + 1, z(P.stone[0]));
  L.px(bx + 1, by + 1, z(P.stone[1]));
  L.px(bx - 4, by + 1, z(P.stone[2]));
  L.px(bx + 4, by + 1, z(P.stone[2]));
  SPOTS.bridge = { x: bx, y: by, d: Math.round(d) };
}

/** The Zahnwehchäppeli: a little white wayside chapel, open at the front, alone in a field. */
export function drawChaeppeli(L) {
  const x = 246;
  const y = 410;
  const d = distAt(y);
  const z = (c) => mix(c, S.haze, hazeAt(d));
  L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.WALL, hit: HIT.NONE, obj: 0 });
  L.rect(x - 1, y - 3, 4, 3, z(P.white[4]));
  L.px(x, y - 2, z(P.glass));
  L.px(x, y - 1, z(P.glass));
  L.vline(x + 2, y - 3, y - 1, z(P.white[2]));
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  L.hline(x - 2, x + 3, y - 4, z(S.snow ? P.snow[4] : P.mossbrown[3]));
  L.hline(x - 1, x + 2, y - 5, z(S.snow ? P.snow[4] : P.mossbrown[4]));
  L.px(x + 3, y - 4, z(P.mossbrown[1]));
  // a tree beside it
  farTree(L, x + 6, y, 2.2, d, "field");
  SPOTS.chaeppeli = { x, y, d: Math.round(d) };
}

/**
 * The chapel of St. Peter und Paul: the late-Gothic choir that is left of the old church, alone in the open fields.
 * A small white block under a steep orange-red roof, hipped over its polygonal east end, with a slender ridge turret;
 * a ring of big plane trees round it and a clipped hedge round its lawn. From here it lines up under the Roggenflue.
 */
export function drawChapel(L) {
  const X = 526;
  const Y = 397;
  const d = distAt(Y);
  const haze = hazeAt(d);
  const z = (c) => mix(c, S.haze, haze);
  const sn = S.snow;

  // the lawn inside its hedge, and the hedge itself (beech, which keeps its brown leaves through the winter)
  const hedge = S.key === "summer" || S.key === "spring" ? hex("#4e7a34") : hex("#8a5a32");
  L.stamp({ depth: Math.round(d), foot: Y + 3, flags: FLAG.UP, hit: HIT.CHAPEL, obj: 0 });
  L.poly([[X - 20, Y - 5], [X + 22, Y - 5], [X + 24, Y + 3], [X - 22, Y + 3]], z(sn ? P.snow[4] : S.meadow[3]));
  L.stamp({ flags: FLAG.LEAF | FLAG.EDGE });
  L.hline(X - 22, X + 24, Y + 3, z(hedge));
  L.hline(X - 22, X + 24, Y + 2, z(shade(hedge, 0.12)));
  L.vline(X - 22, Y - 4, Y + 3, z(hedge));
  L.vline(X + 24, Y - 4, Y + 3, z(shade(hedge, -0.2)));

  // the planes, behind and beside it
  const planes = [
    [X - 15, Y - 1, 6.5, 11],
    [X - 7, Y - 6, 6, 12],
    [X + 13, Y - 6, 6, 12],
    [X + 18, Y, 6.5, 11],
    [X - 20, Y + 2, 4.5, 7],
    [X - 5, Y - 10, 5, 12],
  ];
  planes.forEach(([x, y, r, trunk], i) => {
    L.stamp({ depth: Math.round(d) + 10, foot: y, flags: FLAG.LEAF, hit: HIT.CHAPEL, obj: 0 });
    tree(L, x, y, r, { species: "plane", seed: 40 + i, d, trunk: Math.round(trunk * 0.5), shadow: false });
  });

  // the chapel: its south wall facing the drone, the choir end on the right. Its signature is the roof, steeper and
  // taller than the walls under it: a plain gable at the west end, hipped round the polygonal choir, with a slim
  // ridge turret near the east end
  const x0 = X - 6;
  const x1 = X + 6;
  const wallTop = Y - 6;
  L.stamp({ depth: Math.round(d), foot: Y, flags: FLAG.WALL, hit: HIT.CHAPEL, obj: 0 });
  L.rect(x0, wallTop, x1 - x0, 6, z(P.white[4]));
  L.rect(x1, wallTop, 3, 6, z(P.white[3])); // the polygonal choir, turning away
  L.vline(x1 + 2, wallTop + 1, Y - 1, z(P.white[2]));
  L.hline(x0, x1 + 2, Y - 1, z(P.white[2]));
  L.vline(x0, wallTop, Y - 1, z(P.white[3])); // the west corner
  // tall lancets, and the round-arched door under a little porch roof
  for (const lx of [x0 + 2, x0 + 9, x1 + 1]) L.vline(lx, wallTop + 1, wallTop + 3, z(P.glass));
  L.rect(x0 + 5, Y - 3, 2, 3, z(P.doorDark));
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  L.hline(x0 + 4, x0 + 7, Y - 4, z(sn ? P.snow[4] : P.orange[2]));
  // the roof, nine rows: courses of tiles, lighter towards the ridge, the hip on the right a tone darker
  const roof = sn ? [P.snow[1], P.snow[2], P.snow[3], P.snow[4]] : [P.orange[0], P.orange[1], P.orange[3], P.orange[4]];
  const ridge = wallTop - 8;
  const hipFoot = x1 + 4;
  const hipTop = x1 - 2;
  L.poly([[x0 - 1, wallTop + 1], [hipFoot, wallTop + 1], [hipTop, ridge], [x0, ridge]], (x, y) => {
    const hip = x - hipTop > ((y - ridge) * (hipFoot - hipTop)) / (wallTop + 1 - ridge) - 1;
    if (hip) return z(roof[(y - ridge) % 3 === 0 ? 0 : 1]);
    return z((y - ridge) % 3 === 2 ? roof[1] : y < ridge + 3 ? roof[3] : roof[2]);
  });
  L.hline(x0 - 1, hipFoot - 1, wallTop, z(sn ? P.snow[1] : P.orange[0])); // the eaves
  L.hline(x0, hipTop - 1, ridge, z(roof[3]));
  L.vline(x0 - 1, ridge + 1, wallTop - 1, z(P.white[3])); // the west gable, end on
  // the ridge turret: a slim white shaft and a dark pointed cap
  L.stamp({ flags: FLAG.WALL });
  const tx = x1 - 4;
  L.vline(tx, ridge - 3, ridge - 1, z(P.white[4]));
  L.vline(tx, ridge - 5, ridge - 4, z(P.darkbrown[1]));
  L.px(tx, ridge - 6, z(P.darkbrown[0]));
  // the little ossuary beside it
  L.rect(x1 + 7, Y - 3, 3, 3, z(P.white[3]));
  L.hline(x1 + 6, x1 + 10, Y - 4, z(sn ? P.snow[4] : P.orange[2]));
  L.hline(x1 + 7, x1 + 9, Y - 5, z(sn ? P.snow[3] : P.orange[3]));

  SPOTS.chapel = { x: X, y: Y, d: Math.round(d) };
  SPOTS.chapelGate = { x: X + 2, y: Y + 3 };
  hotspot("chapel", HIT.CHAPEL, "The chapel of St. Peter und Paul", [X - 24, Y - 24, X + 26, Y + 4], { x: X, y: Y - 8 });
}

export { STRIPS };
