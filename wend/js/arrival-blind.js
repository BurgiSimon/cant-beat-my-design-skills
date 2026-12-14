// Wend — the blind's shared reckoning, read by the seam (js/seams/blind.js), the footer (js/arrival.js), the
// turnaround (js/loop.js) and the dawn (js/legs/dawn.js). All of it is a function of the seam's s, never of time,
// so scrolling back plays it backwards.
//   hem(s, W, H)    where the hem is: { y (px from the top to the hem's bottom edge), tilt (deg), bar (px), on }
//   linen(s)        the flat blind's colour (the DOM fallback)
//   shared          { gl: when the Sky last drew the woven blind (performance.now()), built, lapse: 0..1,
//                     loopAt: when the page last went round }
import { lerp, ease, smoothstep } from "./core.js";

export const DOWN = 0.25;   // s: the blind is down by here
export const UP = 0.7;      // s: and goes up from here
export const SPAN = 0.45;   // p: the seam's span in #arrival

export const shared = { gl: 0, built: false, lapse: 0, loopAt: 0 };

// the bar's height, and how far above the bottom the hem rests (room below it for the cord)
export function dims(W) { return W < 700 ? { bar: 12, gap: 84 } : { bar: 14, gap: 72 }; }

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

// the flat blind: lamp-lit linen at night, warmed from behind as the light comes up
const NIGHT = [205, 192, 168], DAWN = [242, 210, 182];
export function linen(s) {
  const k = dawnOf(s);
  return `rgb(${NIGHT.map((c, i) => Math.round(lerp(c, DAWN[i], k))).join(" ")})`;
}


