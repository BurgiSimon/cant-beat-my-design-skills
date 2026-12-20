import { P, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, SPOTS, hotspot } from "./marks.js";
import { rng } from "./noise.js";
import { BARN, CHOEPFLI, H, HG, W, at, scaleAt, viewV } from "./geometry.js";
import { building, framer } from "./houses.js";
import { inGardens, treeThing } from "./village.js";
import { inForest } from "./terrain.js";
import { S, hazeAt } from "./season.js";

// The top of the Rain, where the houses give out below the Chöpfli: a mown meadow and the last Hochstamm orchard,
// and among the fruit trees the Chestene barn, the studio's (invented): a long barn eaves-on to the drone under a
// half-hipped roof with a strip of solar panels, the studio's plastered end with its green shutters, the threshing-
// floor gate open and lit in the late afternoon, and a Spycher beside it. Small with the distance, but there.

const GB = 1.7; // the barn is drawn this many times larger than life
const SPEC = {
  u: BARN.u,
  v: BARN.v,
  L: 30,
  S: 14,
  a: 3,
  g: GB,
  wallH: 6.2,
  roof: "halfhip",
  pitch: 44,
  ov: 1.4,
  wall: P.white,
  tiles: P.mossbrown, // old tiles, mossy, a shade browner than the village's
  boards: 0.68, // the barn's boarding, from the right, weathered grey; the studio is the plastered left end
  boarding: P.woodGrey,
  windows: 2,
  winGap: 2.4,
  shutters: P.shutterGreen,
  solar: true,
  chimney: true,
  seed: 1301,
  hit: HIT.BARN,
  obj: 1,
};
const GATE = { X: 4.5, w: 4.4, h: 4.6 }; // the threshing floor's gate, on the front, in the barn's own frame (m)

function barnThing() {
  const w = viewV(BARN.u, BARN.v);
  return {
    d: w - (SPEC.S / 2) * GB,
    kind: "barn",
    shape: { u: BARN.u, v: BARN.v, L: SPEC.L, S: SPEC.S, a: SPEC.a, h: 12, g: GB },
    draw: (L) => {
      const res = building(L, SPEC);
      const proj = framer(SPEC);
      const haze = hazeAt(w);
      const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
      // the gate, open: warm light inside, the long table and a lamp; its leaves folded back against the boards
      const Y = -SPEC.S / 2;
      const [gx0, gy0] = proj(GATE.X - GATE.w / 2, Y, 0);
      const [gx1] = proj(GATE.X + GATE.w / 2, Y, 0);
      const [, gyt] = proj(GATE.X, Y, GATE.h);
      const x0 = Math.round(gx0);
      const x1 = Math.round(gx1);
      const yt = Math.round(gyt);
      const yb = Math.round(gy0) - 1;
      L.stamp({ depth: res.d, foot: res.foot, flags: FLAG.GLASS | FLAG.WALL, hit: HIT.BARN, obj: 2 });
      L.rect(x0 - 1, yt - 1, x1 - x0 + 3, yb - yt + 2, z(P.wood[0]));
      L.rect(x0, yt, x1 - x0 + 1, yb - yt + 1, (x, y) => z(y < yt + 1 ? P.glassWarm : x === x0 + ((x1 - x0) >> 1) ? P.glassWarmLit : P.glassWarm));
      L.hline(x0, x1, yb - 1, z(P.wood[2])); // the table
      L.px(x0 + 1, yb - 2, z(P.solar[1])); // a screen on it
      L.stamp({ flags: FLAG.WALL });
      L.vline(x0 - 2, yt, yb, z(P.woodGrey[1]));
      L.vline(x1 + 2, yt, yb, z(P.woodGrey[3]));
      SPOTS.barn = { x: Math.round((res.box[0] + res.box[2]) / 2), y: res.foot, d: res.d, box: res.box, tenn: [x0, yt, x1, yb], gate: { x: (x0 + x1) >> 1, y: yb } };
      hotspot("barn", HIT.BARN, "The Chestene barn", [res.box[0] - 12, res.box[1] - 2, res.box[2] + 2, res.box[3] + 2], { x: (x0 + x1) >> 1, y: yt });
    },
  };
}

/**
 * The Spycher: a small granary of dark timber on stone legs, left of the barn, two storeys, the upper one standing out
 * over the lower, under its own steep roof.
 */
function spycherThing() {
  const ca = Math.cos((SPEC.a * Math.PI) / 180);
  const sa = Math.sin((SPEC.a * Math.PI) / 180);
  const u = BARN.u - 23 * GB * ca;
  const v = BARN.v - 23 * GB * sa - 3;
  const spec = { u, v, L: 7, S: 6, a: SPEC.a + 8, g: GB, wallH: 5.2, roof: "gable", pitch: 54, ov: 1, wall: P.wood, tiles: P.redbrown, windows: 0, seed: 1302, hit: HIT.BARN, obj: 3 };
  return {
    d: viewV(u, v) - 3 * GB,
    kind: "spycher",
    shape: { u, v, L: 7, S: 6, a: SPEC.a + 8, h: 9, g: GB },
    draw: (L) => {
      const res = building(L, spec);
      const proj = framer(spec);
      const haze = hazeAt(viewV(u, v));
      const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
      // the upper storey's overhang: a dark line round its foot, and a small door up the outside stair
      L.stamp({ depth: res.d, foot: res.foot, flags: FLAG.WALL, hit: HIT.BARN, obj: 3 });
      const [a, b] = [proj(-3.6, -3.1, 2.6), proj(3.6, -3.1, 2.6)];
      L.line(a[0], a[1], b[0], b[1], z(P.wood[0]));
      const [dx, dy] = proj(1.2, -3, 3.4);
      L.rect(Math.round(dx), Math.round(dy) - 1, 1, 2, z(P.darkbrown[0]));
      const [fx, fy] = proj(-3.3, -3, 0);
      L.px(Math.round(fx), Math.round(fy) - 1, z(P.stone[2])); // a stone leg
    },
  };
}

/** The Chöpfli's two old lindens and the bench under them, on the knoll right of the barn. */
function choepfliThings() {
  const things = [treeThing(CHOEPFLI.u - 6, CHOEPFLI.v + 4, 6.2, "plane", 590, "choepfli", { gain: 1.1, hit: HIT.RAIN }), treeThing(CHOEPFLI.u + 9, CHOEPFLI.v + 8, 5.2, "plane", 591, "choepfli", { gain: 1.1, hit: HIT.RAIN })];
  const w = viewV(CHOEPFLI.u + 2, CHOEPFLI.v - 4);
  things.push({
    d: w,
    kind: "bench",
    draw: (L) => {
      const p = at(CHOEPFLI.u + 2, CHOEPFLI.v - 4);
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      L.stamp({ depth: Math.round(w), foot: y, flags: FLAG.WALL, hit: HIT.RAIN, obj: 2 });
      L.hline(x - 1, x + 1, y - 1, mix(P.wood[3], S.haze, hazeAt(w)));
      L.px(x - 1, y, mix(P.wood[1], S.haze, hazeAt(w)));
      L.px(x + 1, y, mix(P.wood[1], S.haze, hazeAt(w)));
      SPOTS.bench = { x, y: y - 1, d: Math.round(w) };
    },
  });
  return things;
}

/**
 * The barn, the Spycher, the Chöpfli and the orchard of the crest: fruit trees in loose clumps on the top meadow,
 * where the drone can see their feet, with long stretches of open meadow between them, so the hill's crest stays a
 * meadow against the sky and only a few crowns break the skyline.
 */
export function rainThings(ground) {
  const things = [barnThing(), spycherThing(), ...choepfliThings()];
  const r = rng(1311);
  let id = 500;
  const species = ["apple", "apple", "pear", "cherry", "plum", "walnut"];
  const placed = [];
  let skyline = 0;
  const visible = (u, v) => {
    const p = at(u, v);
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (x < 0 || x >= W || y < 0 || y >= H) return null;
    const d = ground.D[y * W + x];
    return d === d && Math.abs(d - viewV(u, v)) < 25 ? { x, y } : null; // its foot is the ground the drone sees there
  };
  for (let c = 0; c < 44; c++) {
    const cu = r.range(-160, 420);
    const cv = r.range(1060, 1330);
    const n = r.int(2, 6);
    for (let k = 0; k < n; k++) {
      const tu = cu + r.range(-16, 16);
      const tv = cv + r.range(-12, 12);
      const rad = r.range(2.6, 4.6);
      if (inGardens(tu, tv)) continue;
      if (Math.abs(tu - BARN.u) < 44 && tv > BARN.v - 34 && tv < BARN.v + 18) continue; // the barn's yard, open to the drone
      if (Math.hypot(tu - CHOEPFLI.u, tv - CHOEPFLI.v) < 26) continue; // the summit, open
      if (placed.some(([pu, pv]) => Math.hypot(pu - tu, pv - tv) < 7)) continue;
      const foot = visible(tu, tv);
      if (!foot) continue;
      // a crown that stands against the sky: only a few of those
      const top = foot.y - rad * scaleAt(tu, tv) * HG * 3.4;
      if (top < ground.top[foot.x] - 1 && ++skyline > 5) continue;
      placed.push([tu, tv]);
      things.push(treeThing(tu, tv, rad, species[Math.floor(r() * species.length)], id++, "rain", { gain: 1.1 }));
    }
  }
  // the meadows on the Chilchban's foot, below the wood: old orchards, a tree here and there
  for (let k = 0; k < 140; k++) {
    const u = r.range(-1100, -230);
    const v = r.range(700, 1000);
    if (inForest(u, v) || inGardens(u, v) || r() < 0.3) continue;
    things.push(treeThing(u, v, r.range(3, 4.6), species[Math.floor(r() * species.length)], id++, "chilchban"));
  }
  // the slope the village leaves open between the Unterdorf and the wood: an old orchard in rows across it
  for (let row = 0; row < 10; row++) {
    for (let tu = -290 + (row % 2) * 9; tu < -128; tu += 18) {
      const u = tu + r.range(-3, 3);
      const v = 902 + row * 20 + r.range(-3, 3);
      if (r() < 0.2 || inForest(u, v) || inGardens(u, v) || !visible(u, v)) continue;
      things.push(treeThing(u, v, r.range(3.2, 4.6), species[Math.floor(r() * species.length)], id++, "chilchban"));
    }
  }
  SPOTS.choepfli = { u: CHOEPFLI.u, v: CHOEPFLI.v };
  hotspot("rain", HIT.RAIN, "The Rain", rainBox(), { x: Math.round(at(CHOEPFLI.u, CHOEPFLI.v).x), y: Math.round(at(CHOEPFLI.u, CHOEPFLI.v).y) + 30 });
  return things;
}

/** The Rain's box on the screen: from the crest down to the village's foot, across the hill. */
function rainBox() {
  const pts = [at(-260, 900), at(460, 900), at(CHOEPFLI.u, CHOEPFLI.v), at(BARN.u, BARN.v)];
  return [Math.max(0, Math.min(...pts.map((p) => p.x))), Math.min(...pts.map((p) => p.y)) - 12, Math.min(W - 1, Math.max(...pts.map((p) => p.x))), Math.max(...pts.map((p) => p.y))];
}
