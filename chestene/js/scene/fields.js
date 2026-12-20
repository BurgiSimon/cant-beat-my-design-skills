import { P, hex, hexes, mix, pack, shade } from "./color.js";
import { FLAG, Layer } from "./layer.js";
import { HIT, PARCELS, ROUTES, SPOTS, hotspot } from "./marks.js";
import { bayer, hash2, rng, tnoise2 } from "./noise.js";
import { CHAPEL, G, H, HG, HY, K, PARCELS_MAP, ROADS, W, along, at, polyLength, rowAt, scaleAt, viewV } from "./geometry.js";
import { building } from "./houses.js";
import { treeThing } from "./village.js";
import { S } from "./season.js";

// The Eigenmatten: the fields between the drone and the village, big rectangular parcels that run with the pitch,
// so their furrows and mowing stripes run away towards the church. Left of the pitch they are kept broad and quiet,
// for the words to stand on; right of it the field road runs down to the little chapel of St. Peter und Paul, alone in
// the fields with its plane trees, and a hedge and a few walnuts line it. Every parcel carries a crop, and the season
// decides what that crop looks like today.

const C = (h) => hex(h);

/**
 * What a crop looks like today: a and b its two colours, pat how they are laid out:
 *   flat   a, with a little grain of b          long   stripes along the parcel, running away from the drone
 *   cross  stripes across the parcel            speck  a, dotted with b
 *   mow    wide stripes along it, as mown       tall   a crop standing tall (maize), its tassels in b
 */
function lookOf(crop) {
  const s = S.key;
  if (s === "winter") {
    if (crop === "plough" || crop === "maize" || crop === "beet") return { a: P.snow[4], b: P.snow[2], pat: "long", m: 1.6, snow: true };
    if (crop === "wheat" || crop === "stubble") return { a: P.snow[3], b: C("#7c9a52"), pat: "speck", k: 0.08, snow: true };
    return { a: P.snow[4], b: P.snow[3], pat: "flat", snow: true };
  }
  const T = {
    spring: {
      stubble: { a: C("#8a6a4c"), b: C("#7a5c40"), pat: "long", m: 1.1 },
      meadow: { a: C("#86bd50"), b: C("#f5d93a"), pat: "speck", k: 0.05, drift: true },
      mown: { a: C("#86bd50"), b: C("#7cb34a"), pat: "mow", m: 6 },
      pasture: { a: C("#7cb34a"), b: C("#f2efe0"), pat: "speck", k: 0.03, drift: true },
      maize: { a: C("#8a6446"), b: C("#76553a"), pat: "long", m: 1.3 },
      wheat: { a: C("#6fa34a"), b: C("#5f9440"), pat: "long", m: 1.2 },
      plough: { a: C("#8a6a4c"), b: C("#9a7a58"), pat: "long", m: 1.2 },
      beet: { a: C("#8c6a4a"), b: C("#7d8a48"), pat: "long", m: 1.5 },
    },
    summer: {
      stubble: { a: C("#e1b84a"), b: C("#d2a43c"), pat: "long", m: 1.1 },
      potatoes: { a: C("#5f8c3a"), b: C("#4f7a32"), pat: "long", m: 1.1 },
      meadow: { a: C("#a3b65a"), b: C("#98b052"), pat: "mow", m: 6 },
      pasture: { a: C("#8fae4c"), b: C("#7e9e42"), pat: "flat" },
      maize: { a: C("#3e6b2e"), b: C("#d9d08a"), pat: "tall", k: 0.06 },
      wheat: { a: C("#e6c25a"), b: C("#d4ac44"), pat: "long", m: 1 },
      plough: { a: C("#e1b84a"), b: C("#d2a43c"), pat: "long", m: 1.1 },
      beet: { a: C("#3f7a3a"), b: C("#4f8c44"), pat: "speck", k: 0.2 },
    },
    autumn: {
      stubble: { a: C("#c9b67c"), b: C("#bfaa6c"), pat: "long", m: 1.6 },
      meadow: { a: C("#7aa24a"), b: C("#82aa50"), pat: "mow", m: 6 },
      pasture: { a: C("#6f9a42"), b: C("#82aa4e"), pat: "flat" },
      maize: { a: C("#a9a766"), b: C("#c8bf80"), pat: "tall", k: 0.08 },
      wheat: { a: C("#8a6648"), b: C("#8db55a"), pat: "long", m: 1.1 },
      plough: { a: C("#8a6648"), b: C("#7c5a40"), pat: "long", m: 1.2 },
      beet: { a: C("#3f6b34"), b: C("#4d7c3c"), pat: "speck", k: 0.2 },
    },
  };
  return T[s][crop] || T[s].meadow;
}

const QUADS = PARCELS_MAP.map((p) => ({
  ...p,
  look: null,
  swell: null,
  box: [Math.min(...p.q.map((q) => q[0])), Math.min(...p.q.map((q) => q[1])), Math.max(...p.q.map((q) => q[0])), Math.max(...p.q.map((q) => q[1]))],
  // a parcel square to the map's axes is its own box
  rect: p.q.length === 4 && p.q.every(([u, v], i) => { const [a, b] = p.q[(i + 1) % 4]; return u === a || v === b; }),
}));

/** A crop's look with its colours ready in three tones each (a swell's shade, as it is, a swell's light). */
function toned(lk) {
  const three = (c) => [shade(c, -0.06), c, shade(c, 0.06)];
  return { ...lk, tones: [three(lk.a), three(lk.b), three(mix(lk.a, lk.b, 0.5))], dither: lk.pat === "long" ? 0.1 : 0.25 };
}

function inQuad(u, v, q) {
  let c = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [ui, vi] = q[i];
    const [uj, vj] = q[j];
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) c = !c;
  }
  return c;
}

/** Which parcel a pixel belongs to, as the terrain is painted: for the edges between them, afterwards. */
let owner = null;

// Which parcels may lie in each 20 m cell of the map, so a pixel tests one or two of them rather than all.
const PC = 20;
const PU0 = -600;
const PV0 = 140;
const PNU = Math.ceil(1340 / PC);
const PNV = Math.ceil(500 / PC);
const CELLS = Array.from({ length: PNU * PNV }, (_, k) => {
  const u0 = PU0 + (k % PNU) * PC;
  const v0 = PV0 + Math.floor(k / PNU) * PC;
  return QUADS.filter((p) => p.box[0] <= u0 + PC && p.box[2] >= u0 && p.box[1] <= v0 + PC && p.box[3] >= v0);
});

/** A parcel's swells at (u, v), from its grid (bilinear). */
function swellAt(p, u, v) {
  if (!p.swell) {
    const nu = Math.ceil((p.box[2] - p.box[0]) / 5) + 2;
    const nv = Math.ceil((p.box[3] - p.box[1]) / 5) + 2;
    p.swell = { nu, g: Float32Array.from({ length: nu * nv }, (_, i) => tnoise2((p.box[0] + (i % nu) * 5) / 40, (p.box[1] + Math.floor(i / nu) * 5) / 40, 804 + p.id)) };
  }
  const fu = (u - p.box[0]) / 5;
  const fv = (v - p.box[1]) / 5;
  const iu = fu | 0;
  const iv = fv | 0;
  const tu = fu - iu;
  const tv = fv - iv;
  const { nu, g } = p.swell;
  const k = iv * nu + iu;
  return (g[k] * (1 - tu) + g[k + 1] * tu) * (1 - tv) + (g[k + nu] * (1 - tu) + g[k + nu + 1] * tu) * tv;
}

/** The parcels' ground. */
export function fieldGround(u, v, e, x, y, out) {
  if (v > 620 || v < PV0 || u < PU0 || u >= PU0 + PNU * PC) return false;
  for (const p of CELLS[Math.floor((v - PV0) / PC) * PNU + Math.floor((u - PU0) / PC)]) {
    if (u < p.box[0] || u > p.box[2] || v < p.box[1] || v > p.box[3] || (!p.rect && !inQuad(u, v, p.q))) continue;
    const lk = p.look || (p.look = toned(lookOf(p[S.key] || p.crop)));
    out.c = cropAt(p, lk, u, v, x, y);
    out.hit = HIT.PARCEL;
    out.obj = p.id;
    if (owner) owner[y * W + x] = p.id;
    return true;
  }
  return false;
}

/** A parcel as the map has it ({ id, crop, q: [[u, v], …], box }), for the tractor (js/live/acts.js). */
export const parcelMap = (id) => QUADS.find((p) => p.id === id) || null;

/** What a parcel's crop is today, in the season the painters are in. */
export const cropOf = (id) => {
  const p = parcelMap(id);
  return p ? p[S.key] || p.crop : null;
};

/**
 * The colour of a parcel's ground at a pixel, sown with another crop: for the tractor, which works a parcel on the
 * page, row by row, and leaves it ploughed, drilled, mown or harvested (before the haze and the light: the caller
 * adds them). `crop` may also be one of the looks only the tractor leaves: "hay" (mown, in windrows), "drilled".
 */
const WORKED = new Map();
export function cropColour(id, crop, u, v, x, y) {
  const p = parcelMap(id);
  const key = `${S.key}:${crop}`;
  let lk = WORKED.get(key);
  if (!lk) {
    lk = toned(WORK_LOOKS[S.key]?.[crop] || lookOf(crop));
    WORKED.set(key, lk);
  }
  return cropAt(p, lk, u, v, x, y);
}
const WORK_LOOKS = {
  spring: { drilled: { a: C("#8a6446"), b: C("#7a5a3e"), pat: "long", m: 0.75 }, hay: { a: C("#9cc45e"), b: C("#7cb34a"), pat: "mow", m: 3 } },
  summer: { hay: { a: C("#c8c072"), b: C("#a3b65a"), pat: "mow", m: 3 }, drilled: { a: C("#8a6648"), b: C("#7c5a40"), pat: "long", m: 1.2 } },
  autumn: { hay: { a: C("#a6b264"), b: C("#7aa24a"), pat: "mow", m: 3 }, drilled: { a: C("#8a6648"), b: C("#7a7a4c"), pat: "long", m: 0.7 } },
};

/** A crop look's colour at a pixel of parcel p, (u, v) on the map. */
function cropAt(p, lk, u, v, x, y) {
  const s = ((y + 0.5 - HY) * G) / K; // pixels per metre on the level fields, from the row
  let k; // 0: the crop's first colour, 1: its second, 2: the two blended (stripes too fine to draw)
  switch (lk.pat) {
    case "long": {
      const m = Math.max(lk.m, 2 / s);
      k = Math.floor(u / m) & 1 ? (s * lk.m >= 2 ? 1 : 2) : 0;
      break;
    }
    case "cross":
      k = Math.floor(v / lk.m) & 1;
      break;
    case "mow":
      k = Math.floor(u / lk.m) & 1;
      break;
    case "speck": {
      // flowers in the grass (or stalks in the snow): far off a faint tint, then single pixels, near the drone small
      // flowers of five pixels, fewer of them; under the words (the parcels left of the pitch) fewer still; and
      // the flowers only in drifts, not evenly everywhere
      const dense = !lk.drift || tnoise2(u / 25, v / 25, 806 + p.id) > 0.48 ? lk.k * (p.id <= 2 ? 0.3 : 1) : 0;
      if (s < 1.3) k = bayer(x, y) < dense * 0.5 ? 2 : 0;
      else if (s < 2.6 || lk.snow) k = hash2(x, y, 801) < dense ? 1 : 0;
      else {
        const cx = Math.floor(x / 4);
        const cy = Math.floor(y / 3);
        const h = hash2(cx, cy, 805);
        const fx = cx * 4 + 1 + (h > 0.5 ? 1 : 0);
        const fy = cy * 3 + 1;
        k = h < dense * 2.6 && Math.abs(x - fx) + Math.abs(y - fy) <= 1 ? 1 : 0;
      }
      break;
    }
    case "tall":
      k = hash2(x, y, 802) < lk.k ? 1 : 0;
      break;
    default:
      k = hash2(x, y, 803) > 0.92 ? 1 : 0;
  }
  // soft swells over the parcel, so it is not a flat card: a lighter or darker tone, in dithered steps (the swells
  // are smooth: read off a grid of 5 m, worked out once per parcel)
  const swell = swellAt(p, u, v) - 0.5 + (bayer(x, y) - 0.5) * lk.dither;
  return lk.tones[k][swell > 0.18 ? 2 : swell < -0.18 ? 0 : 1];
}

/** Start a paint: forget the last one's parcel map. */
export function beginFields() {
  owner = new Uint8Array(W * H);
  for (const p of QUADS) p.look = null;
}

/** The edges between parcels: a line of darker soil or grass where one crop meets the next. */
export function fieldEdges(L) {
  const d = L.d;
  for (let i = W; i < owner.length; i++) {
    const a = owner[i];
    if (!a) continue;
    const up = owner[i - W];
    const left = owner[i - 1];
    if ((up && up !== a) || (left && left !== a && i % W)) d[i] = shade(d[i], -0.14);
  }
  // the parcels as the marks keep them, and the Eigenmatten as a whole
  for (const p of QUADS) PARCELS.push({ id: p.id, crop: p[S.key] || p.crop, quad: p.q.map(([u, v]) => [Math.round(at(u, v).x), Math.round(at(u, v).y)]), rows: lookOf(p[S.key] || p.crop).pat });
  const near = at(0, 300);
  hotspot("eigenmatten", HIT.PARCEL, "The Eigenmatten", [0, Math.round(at(0, 520).y), W - 1, H - 1], { x: Math.round(near.x) - 200, y: Math.round(near.y) });
  owner = null;
}

// the chapel's roof: bright orange-red tiles, and its turret's dark shingles
const CHAPEL_TILES = hexes(["#6e2c1e", "#8e3f2a", "#a84e32", "#c4633c", "#d8794e"]);
const TURRET = hexes(["#2e2622", "#4a3a32", "#6e5848"]);

/** The chapel of St. Peter und Paul: a small white block under a steep orange-red half-hipped roof, a slim turret. */
function chapelThing() {
  const { u, v } = CHAPEL;
  const w = viewV(u, v);
  return {
    d: w,
    kind: "chapel",
    shape: { u, v, L: 14, S: 8, a: 72, h: 9, g: 1.6 },
    draw: (L) => {
      // the lawn inside its clipped hedge
      const lawn = [[-14, -10], [14, -10], [14, 12], [-14, 12]].map(([du, dv]) => at(u + du, v + dv));
      L.stamp({ depth: Math.round(w + 12), foot: Math.round(lawn[0].y), flags: FLAG.UP, hit: HIT.CHAPEL, obj: 0 });
      L.poly(lawn.map((p) => [p.x, p.y]), (x, y) => (S.snow ? P.snow[4] : mix(S.meadow[4], S.meadow[5], bayer(x, y) > 0.5 ? 1 : 0)));
      const hedge = S.key === "summer" || S.key === "spring" ? hex("#4e7a34") : hex("#8a5a32");
      L.stamp({ flags: FLAG.LEAF | FLAG.EDGE });
      for (let k = 0; k < 4; k++) {
        const a = lawn[k];
        const b = lawn[(k + 1) % 4];
        L.line(a.x, a.y, b.x, b.y, shade(hedge, k === 1 ? 0.2 : -0.1));
        L.line(a.x, a.y - 1, b.x, b.y - 1, shade(hedge, 0.08));
      }
      const res = building(L, { u, v, L: 14, S: 8, a: 72, g: 1.6, wallH: 6, roof: "halfhip", pitch: 54, ov: 0.9, wall: P.white, tiles: CHAPEL_TILES, windows: 1, winGap: 4, seed: 61, hit: HIT.CHAPEL, obj: 1 });
      // the ridge turret: a small white belfry with its dark sound hole, a pointed cap of dark shingles, a gold knob
      // and the cross
      const top = at(u - 1.5, v);
      const s = scaleAt(u, v) * 1.6;
      const tx = Math.round(top.x);
      const ty = Math.round(top.y - 6 * s - Math.tan((54 * Math.PI) / 180) * 4 * s) + 1;
      L.stamp({ depth: Math.round(w), foot: res.foot, flags: FLAG.WALL, hit: HIT.CHAPEL, obj: 2 });
      L.rect(tx - 2, ty - 5, 3, 5, P.white[2]);
      L.vline(tx, ty - 5, ty - 1, P.white[4]); // its sunny side
      L.px(tx - 1, ty - 4, P.ink); // the sound hole
      L.px(tx - 1, ty - 3, P.ink);
      L.hline(tx - 3, tx + 1, ty - 6, TURRET[0]); // the cap: its eave, then up to a point
      L.hline(tx - 2, tx, ty - 7, TURRET[1]);
      L.px(tx, ty - 7, TURRET[2]);
      L.px(tx - 1, ty - 8, TURRET[1]);
      L.px(tx - 1, ty - 9, TURRET[0]);
      L.px(tx - 1, ty - 10, P.gold); // the knob
      L.vline(tx - 1, ty - 13, ty - 11, P.goldDark);
      L.hline(tx - 2, tx, ty - 12, P.gold);
      SPOTS.chapel = { x: tx, y: res.foot, d: Math.round(w), turret: { x: tx - 1, y: ty - 10 }, box: res.box };
      hotspot("chapel", HIT.CHAPEL, "The chapel of St. Peter und Paul", [res.box[0] - 6, ty - 14, res.box[2] + 6, res.box[3] + 3], { x: tx, y: ty - 4 });
    },
  };
}

/** Everything that stands in the fields: the chapel and its planes, the hedge and the walnuts by the field road, bales. */
export function fieldThings() {
  const things = [chapelThing()];
  const r = rng(8123);
  let id = 2800;
  // the planes round the chapel
  for (const [du, dv, rad] of [[-12, 8, 4.5], [11, 10, 5], [14, -4, 4], [-15, -6, 4.2]]) things.push(treeThing(CHAPEL.u + du, CHAPEL.v + dv, rad, "plane", id++, "chapel", { hit: HIT.CHAPEL, trunk: 1 }));
  // a hedge along the field road to the chapel, on its left, and a few walnuts in it
  const road = ROADS.find((rd) => rd.id === "chapelroad");
  const len = polyLength(road.pts);
  for (let d = 6; d < len; d += r.range(4, 7)) {
    const p = along(road.pts, d);
    const u = p.u + p.dv * 4.2;
    const v = p.v - p.du * 4.2;
    if (Math.hypot(u - CHAPEL.u, v - CHAPEL.v) < 22) continue;
    const big = r() < 0.12;
    things.push(treeThing(u, v, big ? r.range(3.6, 4.6) : r.range(1.3, 2), big ? "walnut" : "field", id++, "hedge", { trunk: big ? 0.9 : 0.15 }));
  }
  // bales on the stubble right of the pitch, in late September
  if (S.key === "autumn") {
    const p = PARCELS_MAP.find((q) => q.id === 8);
    for (let k = 0; k < 14; k++) {
      const u = r.range(360, 640);
      const v = r.range(450, 560);
      if (!inQuad(u, v, p.q)) continue;
      const w = viewV(u, v);
      things.push({
        d: w,
        kind: "bale",
        shape: { u, v, r: 0.8, h: 1.4 },
        draw: (L) => {
          const q = at(u, v);
          const s = Math.max(1, Math.round(1.4 * scaleAt(u, v) * HG));
          L.stamp({ depth: Math.round(w), foot: Math.round(q.y), flags: FLAG.UP, hit: HIT.PARCEL, obj: 8 });
          L.rect(Math.round(q.x), Math.round(q.y) - s, s + 1, s, P.flagWhite);
          L.vline(Math.round(q.x) + s, Math.round(q.y) - s, Math.round(q.y) - 1, P.trim[1]);
        },
      });
    }
  }
  ROUTES.walkers = ROUTES.chapelroad;
  return things;
}

/**
 * Thin mist over the fields on a still September afternoon, lying in the hollow along the village's foot, on a layer
 * of its own (the weather brings it; there is none today): a white veil in three strengths, for compose() to lay over
 * the land. Returns the layer, or null where the season has none.
 */
export function drawGroundFog(ground) {
  if (S.key !== "autumn") return null;
  const fog = new Layer(W, H);
  const { V, E } = ground;
  // only the rows where the ground between 460 and 1000 m can show
  let y0 = H;
  let y1 = 0;
  for (const u of [-900, -400, 0, 400, 900]) {
    y0 = Math.min(y0, Math.floor(rowAt(u, 1000)) - 40);
    y1 = Math.max(y1, Math.ceil(rowAt(u, 460)) + 2);
  }
  for (let i = Math.max(0, y0) * W; i < Math.min(H, y1) * W; i++) {
    const v = V[i];
    if (v !== v || v < 460 || v > 1000 || E[i] > 452) continue;
    const x = i % W;
    const y = (i - x) / W;
    const band = 1 - Math.abs(v - 700) / 260;
    const wisp = tnoise2(x / 52, y / 2.6, 121) * 0.9 + band * 0.5 - 0.72;
    if (wisp <= 0) continue;
    const a = wisp > 0.22 ? 0.4 : wisp > 0.1 ? 0.26 : bayer(x, y) < wisp * 6 ? 0.14 : 0;
    if (a > 0) fog.d[i] = pack(240, 243, 242, Math.round(a * 255));
  }
  return fog;
}
