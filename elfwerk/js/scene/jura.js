import { P, mix } from "./color.js";
import { SPOTS } from "./marks.js";
import { bayer, fbm1, fbm2, hash2, noise1, rng } from "./noise.js";
import { HY, W } from "./geometry.js";

// The first chain of the Jura closes the view to the north: the Weissenstein's long wooded ridge, a pale line of
// pasture and limestone along its crest, spurs running down its face; far off in the west a paler ridge behind it.
// Painted in big shapes: each spur has a crisp ridge line, its west face lit by the low sun, its east face in shade.

const FOOT = HY + 4; // where the slopes meet the plain

/** Height of the main ridge above the horizon at x. */
export function ridge(x) {
  const body =
    19 +
    14 * Math.exp(-(((x - 480) / 170) ** 2)) +
    9 * Math.exp(-(((x - 810) / 110) ** 2)) -
    5 * Math.exp(-(((x - 655) / 55) ** 2)) -
    7 * Math.exp(-(((x - 60) / 170) ** 2));
  return body + (fbm1(x / 50, 5) - 0.5) * 6 + (noise1(x / 12, 9) - 0.5) * 1.2;
}

function farRidge(x) {
  return 26 + 9 * Math.exp(-(((x - 130) / 150) ** 2)) + (fbm1(x / 70, 41) - 0.5) * 7;
}

// Spurs: where each leaves the crest, and how it leans on its way down.
const SPURS = (() => {
  const r = rng(907);
  const list = [];
  for (let x = -30; x < W + 40; x += r.range(22, 46)) {
    list.push({ x, lean: r.range(-0.55, 0.55), lit: r.range(5, 11), dark: r.range(4, 9), reach: r.range(0.55, 1) });
  }
  return list;
})();

/** -1 … 1: how a pixel of the face is lit by the spurs around it (west faces lit, east faces shaded). */
function spurLight(x, y, top) {
  const depth = (y - top) / (FOOT - top);
  let best = 0;
  for (const s of SPURS) {
    if (depth > s.reach) continue;
    const rx = s.x + s.lean * (y - HY + 40) + (fbm1(y / 6, s.x) - 0.5) * 3;
    const d = x - rx;
    const fade = Math.min(1, depth * 5) * (1 - depth / s.reach) ** 0.6;
    if (d <= 0 && d > -s.lit) best = Math.max(best, (1 - -d / s.lit) * fade);
    else if (d > 0 && d < s.dark) best = Math.min(best, -(1 - d / s.dark) * fade);
  }
  return best;
}

export function drawJura(L) {
  // the far ridge, faded into the sky
  for (let x = 0; x < W; x++) {
    const top = Math.round(HY - farRidge(x));
    for (let y = top; y < FOOT; y++) {
      const v = (y - top) / 16 + (fbm2(x / 16, y / 6, 13) - 0.5) * 0.5 + (bayer(x, y) - 0.5) * 0.3;
      L.px(x, y, v > 0.85 ? P.juraFarShade : P.juraFar);
    }
  }

  const tones = [P.juraDeep, P.juraShade, P.jura, P.juraLit];
  for (let x = 0; x < W; x++) {
    const top = Math.round(HY - ridge(x));
    for (let y = top; y < FOOT; y++) {
      const depth = (y - top) / (FOOT - top);
      const below = y - top;
      // broad patches of darker and lighter forest
      let v = 0.56 + (fbm2(x / 26, y / 9, 21) - 0.5) * 0.5;
      v += spurLight(x, y, top) * 0.42;
      v -= depth * 0.16;
      v += (bayer(x, y) - 0.5) * 0.2;
      let c = tones[Math.max(0, Math.min(3, Math.floor(v * 4)))];

      // the crest: a thin, broken line of pasture and rock
      if (below === 1 && fbm1(x / 8, 3) > 0.55) c = mix(P.juraRock, P.jura, 0.45);
      const cliff = cliffAt(x, below);
      if (cliff) c = cliff;
      if (below === 0) c = mix(c, P.juraRock, 0.3);
      // the wooded foot, and the haze over the plain
      if (depth > 0.86) c = bayer(x, y) + fbm2(x / 5, y, 3) * 0.5 > 0.7 ? P.juraFoot : P.juraFootDark;
      const haze = 0.08 + Math.max(0, depth - 0.5) * 0.45;
      L.px(x, y, mix(c, P.haze, haze));
    }
  }

  // the summit inn on the Weissenstein, and its mast
  const ix = 500;
  const iy = Math.round(HY - ridge(ix));
  L.rect(ix - 3, iy - 2, 6, 3, mix(P.stoneLit, P.haze, 0.2));
  L.hline(ix - 3, ix + 2, iy - 3, mix(P.tileLit, P.haze, 0.3));
  L.vline(ix - 3, iy - 2, iy, mix(P.stoneSun, P.haze, 0.2));
  const mx = ix + 12;
  const my = Math.round(HY - ridge(mx));
  L.vline(mx, my - 7, my, mix(P.stoneShade, P.haze, 0.3));
  L.px(mx, my - 8, P.flagRed);
  SPOTS.inn = { x: ix, y: iy };
  SPOTS.mast = { x: mx, y: my - 8 };
}

const CLIFFS = [
  [410, 580, 6, 1],
  [740, 850, 5, 2],
  [170, 230, 3, 3],
];

function cliffAt(x, below) {
  for (const [a, b, depth, seed] of CLIFFS) {
    if (x < a || x > b) continue;
    const ramp = Math.min(1, Math.min(x - a, b - x) / 18);
    // the band of rock comes and goes along the ridge in irregular outcrops
    const d = depth * ramp * Math.max(0, fbm1(x / 9, seed * 11) * 1.8 - 0.5);
    if (below >= 2 && below < 2 + d) {
      const lit = fbm1(x / 4, seed * 7) > 0.45;
      return mix(lit ? P.juraRock : P.juraRockShade, P.jura, below === 2 ? 0.15 : 0.35);
    }
  }
  return null;
}
