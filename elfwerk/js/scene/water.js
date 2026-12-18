import { P, mix } from "./color.js";
import { bayer, fbm1, hash2, noise2 } from "./noise.js";
import { H, W, WATER } from "./geometry.js";

// The Aare: green-turquoise, slow and broad. Near the quay it mirrors the town, the image swayed by long, low waves
// and cut by streaks of sky; nearer the drone it shows its own deep colour. Everything here is a function of time t
// (seconds), so the same code draws the still frame now and the flowing river later.

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const TAU = Math.PI * 2;

/** The river's own colour at row y: looking more steeply down into it, the nearer it is. */
function body(y) {
  const t = clamp01((y - WATER) / (H - WATER));
  if (t < 0.3) return mix(P.aareMid, P.aare, t / 0.3);
  return mix(P.aare, P.aareDeep, Math.min(1, (t - 0.3) / 0.55));
}

/**
 * Draw the river into L (rows WATER … H), reflecting what `src` holds above the waterline.
 * `t` carries the waves downstream, west to east (left to right).
 */
export function drawWater(L, src, t = 0) {
  const span = H - WATER;
  for (let y = WATER; y < H; y++) {
    const dy = y - WATER;
    const near = dy / span; // 0 at the quay, 1 at the drone
    const base = body(y);
    const mirrorY = WATER - 1 - dy;
    const strength = clamp01(0.86 - near * 1.5);
    // neighbouring rows share a phase, so the image sways in coherent waves instead of shredding
    const phase = fbm1(y * 0.16, 7) * 14;
    const amp = 0.35 + near * 2.2 + near * near * 5;
    const wave = 22 + near * 60;
    const streakLen = 14 + near * 46;
    const streakH = 1.3 + near * 3.2;
    const speed = 5 + near * 9;
    for (let x = 0; x < W; x++) {
      const xs = x - t * speed;
      let c = base;
      if (strength > 0 && mirrorY >= 0) {
        const off = Math.round(amp * Math.sin((xs / wave) * TAU + phase));
        const refl = src.get(Math.max(0, Math.min(W - 1, x + off)), mirrorY);
        c = mix(base, mix(refl, P.aareMid, 0.3), strength);
      }
      // ripples: long thin streaks of sky, and darker troughs between them
      const n = noise2(xs / streakLen, y / streakH, 11) * 0.75 + noise2(xs / (streakLen * 0.4), y / (streakH * 0.7), 12) * 0.25;
      const dither = (bayer(x, y) - 0.5) * 0.06;
      if (n + dither > 0.66) c = mix(c, P.aareSky, 0.3 + near * 0.22);
      else if (n + dither > 0.6) c = mix(c, P.aareSky, 0.14 + near * 0.1);
      else if (n + dither < 0.3) c = mix(c, P.aareDeep, 0.22 + near * 0.12);
      // glints: short bright dashes on the crests
      if (n > 0.72 && hash2(Math.floor(xs / (3 + near * 4)), y, 19) > 0.965 - near * 0.04) c = mix(c, P.aareGlint, 0.6);
      // shade along the foot of the quay wall
      if (dy < 2) c = mix(c, P.aareDeep, dy === 0 ? 0.5 : 0.25);
      L.px(x, y, c);
    }
  }
}
