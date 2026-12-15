// Wend — the blind's shared reckoning, read by the seam (js/seams/blind.js), the footer (js/arrival.js), the
// turnaround (js/loop.js) and the dawn (js/legs/dawn.js). All of it is a function of the seam's s, never of time,
// so scrolling back plays it backwards.
//   hem(s, W, H)    where the hem is: { y (px from the top to the hem's bottom edge), tilt (deg), bar (px), on }
//   linen(s)        the flat blind's colour (the DOM stand-in): the woven cloth's average at that s
//   shared          { gl: when the Sky last drew the woven blind (performance.now()), n: how many frames it has drawn
//                     since it was built, built, onDraw (arrival.js: the woven blind drew), lapse: 0..1, loopAt: when
//                     the page last went round, turn: the p the turnaround starts at in this layout (0.72, later when
//                     the footer's slips are long), zone: whether there is a turnaround to scroll (a fine pointer) }
import { lerp, ease, smoothstep } from "./core.js";

export const DOWN = 0.25;   // s: the blind is down by here
export const UP = 0.7;      // s: and goes up from here
export const SPAN = 0.45;   // p: the seam's span in #arrival

export const shared = { gl: 0, n: 0, built: false, onDraw: null, lapse: 0, loopAt: 0, turn: 0.72, zone: true };

// the bar's height, and how far above the bottom the hem rests (room below it for the cord, its toggle and its tag)
export function dims(W) { return W < 700 ? { bar: 12, gap: 104 } : { bar: 14, gap: 96 }; }

export function hem(s, W, H) {
  const { bar, gap } = dims(W);
  const top = -bar - 6, rest = H - gap;
  if (!(s > 0 && s < 1)) return { y: top, tilt: 0, bar, on: false };
  let y = rest, tilt = 0;
  if (s < DOWN) {
    // unrolling: quick, then a slight wobble as the weight of the bar lands
    const k = s / DOWN;
    y = lerp(top, rest, ease.trim(k));
    tilt = 0.45 * Math.sin(3 * Math.PI * k) * k * k;
  } else if (s > UP) {
    // raised: the hem sweeps up, swaying a little, damped
    const u = (s - UP) / (1 - UP);
    y = lerp(rest, top - 24, ease.buoy(u));
    tilt = 0.9 * Math.sin(3 * Math.PI * u) * Math.pow(1 - u, 1.5);
  }
  return { y, tilt, bar, on: y > 0 };
}

// the dawn behind the cloth: 0 at night, 1 at six (s 0.25 → 0.70)
export const dawnOf = (s) => smoothstep(DOWN, UP, s);

// the flat blind: the woven cloth's mean on screen (measured at 1440 × 900): lamp-lit linen at night, a little
// greyer as the first light comes through its gaps, then warmed from behind as the sun comes up
const NIGHT = [151, 138, 121], GREY = [150, 133, 115], DAWN = [184, 158, 129];
export function linen(s) {
  const k = dawnOf(s);
  const [a, b, t] = k < 0.45 ? [NIGHT, GREY, k / 0.45] : [GREY, DAWN, (k - 0.45) / 0.55];
  return `rgb(${a.map((c, i) => Math.round(lerp(c, b[i], t))).join(" ")})`;
}


