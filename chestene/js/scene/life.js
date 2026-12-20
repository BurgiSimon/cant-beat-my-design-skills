import { P, hex } from "./color.js";
import { distAt } from "./geometry.js";
import { hash2 } from "./noise.js";
import { S } from "./season.js";

// The living things on the scene, as small sprites: a list of [dx, dy, colour] pixels at a place and a distance.
// compose() hides each pixel behind anything nearer in the land. For the static picture they stand still at their
// first place; later each will get an at(t) and walk, graze, fly or drive along the routes the painters left.

const COW = { red: P.cowRed, dark: P.cowRedDark, white: P.cowWhite, nose: hex("#d9a594"), leg: hex("#5a4236") };
const TRACTOR = { body: hex("#b8352a"), dark: hex("#7a2219"), cab: hex("#2c3242"), wheel: hex("#26211e"), plough: hex("#5e6a72") };
const KITE = { body: hex("#7a3a22"), wing: hex("#5a2c1c"), light: hex("#c27a4a"), tip: hex("#2a1c16") };

/** A Simmental cow, red and white, side on, about ten pixels long; `facing` 1 is to the right. */
const COW_ROWS = [
  // r red, d dark red, w white, n nose, l leg, . nothing; drawn facing right
  "......ww..",
  ".rrrrrwwn.",
  "wrrwrrrw..",
  "wwrrrrrd..",
  ".rrrrrrd..",
  ".l.w..l.w.",
  ".l.w..l.w.",
];
const COW_GRAZING = [
  "..........",
  ".rrrrrr...",
  "wrrwrrrrw.",
  "wwrrrrrdww",
  ".rrrrrr.wn",
  ".l.w..l.w.",
  ".l.w..l.w.",
];
function cow(facing = 1, grazing = false) {
  const rows = grazing ? COW_GRAZING : COW_ROWS;
  const col = { r: COW.red, d: COW.dark, w: COW.white, n: COW.nose, l: COW.leg };
  const px = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = col[row[x]];
      if (c) px.push([(x - 4) * facing, y - rows.length, c]);
    }
  });
  return px;
}

function tractor() {
  return [
    [0, -3, TRACTOR.cab],
    [1, -3, TRACTOR.cab],
    [0, -2, TRACTOR.body],
    [1, -2, TRACTOR.body],
    [2, -2, TRACTOR.body],
    [0, -1, TRACTOR.wheel],
    [1, -1, TRACTOR.dark],
    [2, -1, TRACTOR.wheel],
    [-1, -1, TRACTOR.plough],
    [-2, -1, TRACTOR.plough],
  ];
}

function gull(up) {
  return up ? [[-1, -1, P.cream0], [0, 0, P.cream0], [1, -1, P.cream0]] : [[-1, 0, P.cream0], [0, 0, P.cream0], [1, 0, P.cream0]];
}

/** A red kite, soaring: long angled wings, a forked rufous tail. */
function kite() {
  return [
    [-5, 1, KITE.tip],
    [-4, 0, KITE.wing],
    [-3, 0, KITE.wing],
    [-2, 0, KITE.light],
    [-1, 0, KITE.body],
    [0, 0, KITE.body],
    [1, 0, KITE.body],
    [2, 0, KITE.light],
    [3, 0, KITE.wing],
    [4, 0, KITE.wing],
    [5, 1, KITE.tip],
    [0, -1, KITE.body],
    [0, 1, KITE.body],
    [-1, 2, KITE.light],
    [1, 2, KITE.light],
  ];
}

function walker(coat) {
  return [
    [0, -3, hex("#e2b48c")],
    [0, -2, coat],
    [0, -1, hex("#3a3a44")],
  ];
}

function car(c) {
  return [[0, 0, c], [1, 0, c]];
}

const SMOKE = [hex("#7f8593"), hex("#959baa"), hex("#adb3c0")];

/** A thread of chimney smoke, rising and widening, thinning out towards its end; `lean` pixels sideways per row. */
function smoke(lean, h, seed) {
  const px = [];
  for (let k = 0; k < h; k++) {
    const t = k / h;
    const cx = lean * k + Math.sin(k * 0.8 + seed) * 0.5;
    const w = 1 + Math.floor(t * 4);
    for (let j = 0; j < w; j++) {
      const x = Math.round(cx - (w - 1) / 2 + j);
      if (t > 0.5 && hash2(x + seed * 13, k, 61) < (t - 0.4) * 1.1) continue;
      px.push([x, -k, SMOKE[Math.min(2, Math.floor(t * 3))]]);
    }
  }
  return px;
}

export function lifeSprites(marks) {
  const list = [];
  const at = (x, y, px, d = distAt(y)) => list.push({ x, y, d: Math.round(d), px });

  // the cows in the pasture, out from April to October
  if (!S.snow) {
    const cows = [[826, 530, 1, true], [852, 522, -1, false], [876, 540, 1, true], [902, 532, -1, true], [848, 548, 1, false]];
    for (const [x, y, facing, grazing] of cows) at(x, y, cow(facing, grazing));
  }

  // the tractor ploughing in autumn, the gulls following it
  if (S.key === "autumn") {
    at(432, 405, tractor());
    const gulls = [[426, 401, 1], [421, 399, 0], [428, 397, 0], [417, 402, 1], [436, 398, 1], [423, 394, 0]];
    for (const [x, y, up] of gulls) at(x, y, gull(up), distAt(405) - 5);
  } else if (S.key === "spring") {
    at(600, 392, tractor()); // drilling the maize
  }

  // smoke from the chimneys: from most of them in January, bent to the left by the Bise; from one in September,
  // standing straight up in the still air
  const chimneys = marks.chimneys || [];
  chimneys.forEach((c, i) => {
    const h = hash2(c.x, c.y, 60);
    if (S.snow ? h < 0.75 : S.key === "autumn" && i === Math.floor(chimneys.length * 0.4)) {
      at(c.x - 1, c.y - 1, smoke(S.snow ? -0.45 : 0, S.snow ? 12 + Math.round(h * 8) : 12, i), c.d - 1);
    }
  });

  // a red kite over the fields, all year
  at(832, 206, kite(), 900);

  // two walkers on the track to the chapel
  const track = marks.routes.chapelTrack;
  if (track && track.length > 1) {
    const [x0, y0] = track[0];
    const [x1, y1] = track[track.length - 1];
    const t = 0.42;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    at(x, y, walker(hex("#b8352a")));
    at(x + 2, y, walker(S.snow ? hex("#2c3242") : hex("#3f6b8a")));
  }

  // cars on the A1, both ways
  const cars = [[96, 374, P.flagWhite], [310, 375, hex("#3a4a6a")], [522, 374, hex("#8a8f96")], [706, 375, hex("#b8352a")], [902, 374, P.flagWhite]];
  for (const [x, y, c] of cars) at(x, y, car(c), 1990);

  return list;
}
