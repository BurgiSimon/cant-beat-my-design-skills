import { P, hex, mix, shade } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, ORCHARD, ROUTES, SPOTS } from "./marks.js";
import { bayer, fbm1, fbm2, hash2, rng } from "./noise.js";
import { W, clamp, distAt, street } from "./geometry.js";
import { S, hazeAt } from "./season.js";
import { house } from "./houses.js";
import { tree } from "./trees.js";

// Kestenholz, "the typical Gäu Strassendorf": farmhouses standing fairly densely and regularly along both sides of the
// dead-straight Gäustrasse, every one of them facing south-east, all of them sunk in their orchards. From the drone the
// street runs across the view, a little farther away at its north-east end; the church interrupts it right of the
// middle, and the Chestene barn on the Rain slope hides part of its near side.

const VILLAGE = { x0: 262, x1: 1012 };
const CHURCH_GAP = [548, 682]; // front row: the church and the Pfarrhof stand here
const BARN_GAP = [452, 548]; // front row: hidden by the Chestene barn on the slope
const BACK_GAP = [552, 646]; // back row: the church

const WALLS = () => [P.white, P.white, P.white, P.cream, P.cream, P.ochre];
const ROOFS = () => [P.terracotta, P.redbrown, P.redbrown, P.mossbrown, P.terracotta];
const SHUTTERS = () => [P.shutterGreen, P.shutterGreen, P.shutterGreen, P.shutterRed, P.shutterBrown, null];

/** The ground the village stands on: meadows and gardens over the plain, and the street through it. */
function drawGround(L) {
  const meadow = S.meadow;
  for (let x = VILLAGE.x0 - 30; x < W; x++) {
    const sy = street(x);
    const y0 = Math.round(sy - 13 - fbm2(x / 30, 1, 7) * 5);
    const y1 = Math.round(sy + 18);
    for (let y = y0; y <= y1; y++) {
      // the west end of the village's gardens: a ragged edge against the fields, stepping every few rows
      if (x < VILLAGE.x0 - 30 + Math.round(fbm1(Math.floor(y / 3), 13) * 30)) continue;
      const d = distAt(y);
      const v = fbm2(x / 14, y / 5, 9) + (bayer(x, y) - 0.5) * 0.25;
      let c = S.snow ? (v > 0.5 ? P.snow[4] : P.snow[3]) : meadow[v > 0.62 ? 4 : v > 0.42 ? 3 : 2];
      if (!S.snow && fbm2(x / 9, y / 3, 19) > 0.72) c = shade(meadow[2], -0.1); // a garden, a yard
      L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
      L.px(x, y, mix(c, S.haze, hazeAt(d)));
    }
  }
}

function drawStreet(L) {
  const asphalt = S.snow ? P.road[2] : P.road[3];
  for (let x = VILLAGE.x0 - 20; x < W; x++) {
    const y = Math.round(street(x));
    const d = distAt(y);
    const z = (c) => mix(c, S.haze, hazeAt(d));
    L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.UP | FLAG.WET, hit: HIT.NONE, obj: 0 });
    L.px(x, y, z(asphalt));
    L.px(x, y + 1, z(shade(asphalt, -0.08)));
    L.stamp({ flags: FLAG.EDGE });
    L.px(x, y - 1, z(S.snow ? P.snow[3] : P.gravel[3]));
  }
  ROUTES.gaeustrasse = [[VILLAGE.x0 - 20, Math.round(street(VILLAGE.x0 - 20))], [W, Math.round(street(W))]];
  SPOTS.busKastanienbaum = { x: 760, y: Math.round(street(760)) };
}

/** A row of farms, left to right, skipping the gaps. Each farm is a house, sometimes with a barn wing beside it. */
function planRow(r, from, to, gaps, near) {
  const farms = [];
  let x = from + r.int(0, 6);
  while (x < to) {
    const gap = gaps.find(([a, b]) => x + 8 > a && x < b);
    if (gap) {
      x = gap[1] + r.int(2, 8);
      continue;
    }
    const k = r();
    const kind = k < 0.4 ? "hip" : k < 0.8 ? "ruendi" : "gable";
    const w = kind === "hip" ? r.int(near ? 30 : 26, near ? 40 : 34) : r.int(near ? 22 : 18, near ? 27 : 23);
    const wing = kind !== "hip" && r() < 0.7 ? r.int(near ? 18 : 14, near ? 26 : 22) : 0;
    const total = w + wing;
    const room = gaps.find(([a]) => a > x && x + total + 4 > a);
    if (room || x + total > to) {
      x += 10;
      continue;
    }
    farms.push({ x, w, wing, wingLeft: r() < 0.35, kind });
    x += total + r.int(near ? 4 : 3, near ? 11 : 9);
  }
  return farms;
}

function drawFarm(L, f, base, near, r, idx) {
  const d = distAt(base);
  const seed = 300 + idx;
  const scale = near ? 1 : 0.86;
  const wall = r.pick(WALLS());
  const roof = r.pick(ROOFS());
  const shutter = r.pick(SHUTTERS());
  // broad and low under a huge roof: the roof is two thirds of what shows, and from the drone its back slope too
  const fh = Math.round((f.kind === "hip" ? r.int(9, 11) : r.int(10, 12)) * scale);
  const rh = Math.round((f.kind === "hip" ? r.int(17, 21) : r.int(15, 18)) * scale);
  const hx = f.wing && f.wingLeft ? f.x + f.wing : f.x;
  if (f.wing) {
    // the barn wing: eaves to the front, its ridge across the house's (a Kreuzfirst), a little lower
    const bx = f.wingLeft ? f.x : f.x + f.w;
    house(L, { kind: "barn", x: bx, w: f.wing, base: base - 1, fh: fh - 1, rh: rh - 4, tiles: roof === P.terracotta ? P.redbrown : roof, d: d + 8, seed: seed + 50, obj: 1000 + idx });
  }
  const res = house(L, {
    kind: f.kind,
    x: hx,
    w: f.w,
    base,
    fh,
    rh,
    wall,
    tiles: roof,
    shutter,
    d,
    seed,
    barn: f.kind === "hip" && r() < 0.6 ? r.range(0.35, 0.5) : 0,
    halfHip: f.kind === "hip" && r() < 0.4,
    dormers: f.kind === "hip" && r() < 0.3 ? 2 : 0,
    chimneys: r() < 0.7 ? 1 : 0,
    back: f.kind === "hip" ? 0 : Math.round(rh * 0.6),
    winPad: r.int(0, 2), // windows set a little wider apart on some fronts
    winSkip: r() < 0.3 ? r.int(0, 3) : -1, // and one bay left blind on others
    obj: 1000 + idx,
  });
  return res;
}

// Every orchard tree of the village goes into the ORCHARD list (marks.js) with an id of its own from 2000 up, and
// its pixels carry that id and HIT.ORCHARD, as the Rain's trees do (500 up): the seasons, a click and the harvest
// can find each tree again.
const TREE_ID0 = 2000;
let treeId = TREE_ID0;

function orchardTree(L, x, y, rad, species, seed, trunk, where) {
  const d = distAt(y);
  const id = treeId++;
  L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.LEAF, hit: HIT.ORCHARD, obj: id });
  const crown = tree(L, x, y, rad, { species, seed, d, trunk, shadow: false });
  ORCHARD.push({ id, x, y, r: Math.round(rad * 10) / 10, species, d: Math.round(d), crown, where });
}

/**
 * Hochstamm trees in the gardens round the farms: a crown as wide as a third of a farmhouse, on a clear trunk, so the
 * village sinks into its orchards the way the old aerial photographs show it.
 */
function orchard(L, r, x0, x1, baseAt, near, avoid = [], where = "village") {
  for (let x = x0; x < x1; x += r.int(8, 14)) {
    if (avoid.some(([a, b]) => x > a && x < b)) continue;
    if (r() < 0.1) continue;
    const y = Math.round(baseAt(x) + r.range(-2, 2));
    const species = r.pick(["apple", "apple", "apple", "pear", "cherry", "plum", "walnut"]);
    const rad = (near ? r.range(6, 9) : r.range(5, 7)) * (species === "walnut" ? 1.15 : 1);
    orchardTree(L, x, y, rad, species, x * 7 + y, Math.round(rad * 0.75), where);
  }
}

export function drawVillage(L) {
  const r = rng(4703);
  treeId = TREE_ID0;
  drawGround(L);

  // behind the back row: the orchards between the farms and the fields
  orchard(L, r, VILLAGE.x0 - 10, VILLAGE.x1, (x) => street(x) - 15, false, [BACK_GAP], "behind");

  // the back row, on the far side of the street
  const back = planRow(r, VILLAGE.x0 + 30, VILLAGE.x1, [BACK_GAP, [656, 746]], false);
  const backTrees = [];
  back.forEach((f, i) => {
    const base = Math.round(street(f.x + f.w / 2) - 7 + r.int(-1, 1));
    // a tree or two behind each farm
    for (let k = 0; k < 2; k++) {
      const tx = f.x + r.int(-4, f.w + (f.wing || 0) + 4);
      backTrees.push([tx, base - r.int(5, 9)]);
    }
  });
  for (const [tx, ty] of backTrees) {
    const rad = r.range(5, 7);
    orchardTree(L, tx, ty, rad, r.pick(["apple", "pear", "walnut", "cherry"]), tx, 4, "back row");
  }
  back.forEach((f, i) => drawFarm(L, f, Math.round(street(f.x + f.w / 2) - 7 + (i % 3) - 1), false, r, i));

  gasthof(L);
  drawStreet(L);

  // trees in the yards between the street and the front row
  orchard(L, r, VILLAGE.x0 - 20, VILLAGE.x1, (x) => street(x) + 4, false, [BARN_GAP, CHURCH_GAP, [VILLAGE.x0 - 20, 330]], "yards");
}

/** The front row and its gardens, painted after the church's tower so they stand in front of its foot. */
export function drawFrontRow(L) {
  const r = rng(4704);
  const front = planRow(r, VILLAGE.x0 - 10, VILLAGE.x1, [BARN_GAP, CHURCH_GAP], true);
  const frontTrees = [];
  front.forEach((f, i) => {
    const base = Math.round(street(f.x + f.w / 2) + 9 + (i % 2));
    for (let k = 0; k < 2; k++) frontTrees.push([f.x + r.int(0, f.w + (f.wing || 0)), base + r.int(4, 9)]);
  });
  // the three newer houses at the west end
  const modern = [[270, 10], [287, 12], [306, 11]];
  modern.forEach(([x, w], i) => {
    const base = Math.round(street(x) + 9 + i);
    house(L, { kind: "flat", x, w, base, fh: 8, d: distAt(base), seed: 900 + i, obj: 1100 + i });
  });
  front.forEach((f, i) => {
    if (f.x < 320) return;
    drawFarm(L, f, Math.round(street(f.x + f.w / 2) + 9 + (i % 2)), true, r, 40 + i);
  });
  for (const [tx, ty] of frontTrees) {
    if (tx > 440 && tx < 700) continue;
    const rad = r.range(6, 8.5);
    orchardTree(L, tx, ty, rad, r.pick(["apple", "apple", "pear", "cherry", "walnut"]), tx * 3, 5, "front row");
  }
  // the orchards in front of the village, below the street: a loose band of crowns the front row's roofs rise out of
  orchard(L, r, VILLAGE.x0 - 40, VILLAGE.x1, (x) => street(x) + 17 + Math.round(hash2(x, 5, 9) * 9), true, [[428, 712]], "front");
}

/**
 * The Gasthof zum Kastanienbaum: a broad inn in salmon-rose plaster under a half-hipped roof with a big white Ründi,
 * red shutters, a long dark-boarded barn on its left and a round horse chestnut in front. No lettering.
 */
function gasthof(L) {
  const X = 690;
  const w = 30;
  const base = 433;
  const d = distAt(base);
  house(L, { kind: "barn", x: X - 26, w: 26, base: base - 1, fh: 10, rh: 13, tiles: P.mossbrown, d: d + 6, seed: 77, obj: 1200 });
  house(L, {
    kind: "ruendi",
    x: X,
    w,
    base,
    fh: 12,
    rh: 21,
    wall: P.rose,
    tiles: P.mossbrown,
    shutter: P.shutterRed,
    d,
    seed: 78,
    chimneys: 1,
    back: 10,
    obj: 1201,
  });
  // the horse chestnut in front of the inn
  L.stamp({ depth: Math.round(d) - 20, foot: base + 6, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
  tree(L, X + w + 9, base + 6, 7.5, { species: "horse", seed: 91, d, trunk: 5, shadow: false });
  SPOTS.gasthof = { x: X + w / 2, y: base, d: Math.round(d) };
}
