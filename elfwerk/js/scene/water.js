import { P, blue, green, hex, red } from "./color.js";
import { bayer, fbm1, hash2 } from "./noise.js";
import { H, W, WATER } from "./geometry.js";

// The Aare: green-turquoise, slow and broad, flowing west to east (left to right). Near the quay it mirrors the town,
// the image swayed by long, low waves and cut by streaks of sky; nearer the drone it shows its own deep colour.
//
// The ripples are worked out once, as one seamless loop of PERIOD pixels per row, and each frame only slides every
// row's loop downstream by a whole number of pixels: nearer rows slide faster, as they would seen from above.

const PERIOD = 1024; // a power of two, so a position wraps with a mask
const MASK = PERIOD - 1;
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** 2D value noise that repeats every `cells` lattice cells along x. */
function noiseLoop(x, y, seed, cells) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const x0 = ((ix % cells) + cells) % cells;
  const x1 = (x0 + 1) % cells;
  const a = hash2(x0, iy, seed);
  const b = hash2(x1, iy, seed);
  const c = hash2(x0, iy + 1, seed);
  const d = hash2(x1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

const rgb = (c) => [red(c), green(c), blue(c)];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The river by day, the same river at night (night.js), and at sundown (evening.js). */
export const DAY = {
  mid: P.aareMid,
  aare: P.aare,
  deep: P.aareDeep,
  sky: P.aareSky,
  glint: P.aareGlint,
  reflect: (near) => clamp01(0.86 - near * 1.5),
};

export const NIGHT = {
  mid: hex("#16323f"),
  aare: hex("#0f2733"),
  deep: hex("#0a1b26"),
  sky: hex("#3e5873"),
  glint: hex("#f2dca0"),
  reflect: (near) => clamp01(0.92 - near * 1.3),
  dim: 0.55, // how much of the sky streaks and glints the dark water shows
};

export const EVENING = {
  mid: hex("#5d4e78"), // violet, like the sky it lies under
  aare: hex("#43396a"),
  deep: hex("#28224c"),
  sky: hex("#ec9f7c"), // the ripples catch the rose and peach of the low sky
  glint: hex("#ffd889"),
  reflect: (near) => clamp01(0.9 - near * 1.3),
  dim: 0.9,
};

export class River {
  constructor(tone = DAY) {
    const span = H - WATER;
    this.n = new Float32Array(span * PERIOD);
    this.off = new Int8Array(span * PERIOD);
    this.glint = new Uint8Array(span * PERIOD);
    this.rows = [];
    const mid = rgb(tone.mid);
    const aare = rgb(tone.aare);
    const deep = rgb(tone.deep);
    for (let dy = 0; dy < span; dy++) {
      const y = WATER + dy;
      const near = dy / span; // 0 at the quay, 1 at the drone
      // the river's own colour: looking more steeply down into it, the nearer it is
      const base = near < 0.3 ? lerp3(mid, aare, near / 0.3) : lerp3(aare, deep, Math.min(1, (near - 0.3) / 0.55));
      const strength = tone.reflect(near);
      // neighbouring rows share a phase, so the image sways in coherent waves instead of shredding
      const phase = fbm1(y * 0.16, 7) * 14;
      const amp = 0.35 + near * 2.2 + near * near * 5;
      const wave = PERIOD / Math.max(1, Math.round(PERIOD / (22 + near * 60)));
      const streakLen = 14 + near * 46;
      const cells1 = Math.max(1, Math.round(PERIOD / streakLen));
      const cells2 = Math.max(1, Math.round(PERIOD / (streakLen * 0.4)));
      const streakH = 1.3 + near * 3.2;
      const dash = 3 + near * 4;
      const row = dy * PERIOD;
      for (let i = 0; i < PERIOD; i++) {
        this.off[row + i] = Math.round(amp * Math.sin((i / wave) * TAU + phase));
        const n =
          noiseLoop((i / PERIOD) * cells1, y / streakH, 11, cells1) * 0.75 +
          noiseLoop((i / PERIOD) * cells2, y / (streakH * 0.7), 12, cells2) * 0.25;
        this.n[row + i] = n;
        this.glint[row + i] = n > 0.72 && hash2(Math.floor(i / dash), y, 19) > 0.965 - near * 0.04 ? 1 : 0;
      }
      this.rows.push({
        near,
        // a reflected pixel becomes refl·k + (base·(1 − s) + mid·0.3·s)
        k: 0.7 * strength,
        add: base.map((v, j) => v * (1 - strength) + mid[j] * 0.3 * strength),
        mirror: WATER - 1 - dy,
        speed: 5 + near * 9,
        lit1: 0.3 + near * 0.22,
        lit2: 0.14 + near * 0.1,
        dark: 0.22 + near * 0.12,
      });
    }
    this.sky = rgb(tone.sky);
    this.deep = deep;
    this.glintC = rgb(tone.glint);
    this.dim = tone.dim ?? 1;
  }

  /**
   * Draw the river into `frame` (a Layer of the whole world) for columns x0 … x1 − 1 and rows WATER … y1 − 1, at
   * time t (seconds), mirroring what the frame already holds above the waterline. `path`, if given, is a streak of
   * moonlight or sunlight: { x, w } on the screen, widening towards the drone, drawn in the glint's colour or its own
   * (`c`). A `sheen` (0 … 1) makes it the low sun's: broader and brighter by the quay, where it has to outshine the
   * town's reflection, and with short dashes lit on the crests either side of it, fading away from it.
   */
  render(frame, t, x0, x1, y1, path = null) {
    const d = frame.d;
    const sky = this.sky;
    const deep = this.deep;
    const gl = this.glintC;
    const dim = this.dim;
    const pc = path && path.c !== undefined ? rgb(path.c) : gl;
    const sheen = (path && path.sheen) || 0;
    // how bright the streak's crests are, and its highest ones
    const [pLo, pHi] = sheen ? [0.62, 0.95] : [0.45, 0.85];
    const yEnd = Math.min(H, y1);
    for (let y = WATER; y < yEnd; y++) {
      const dy = y - WATER;
      const r = this.rows[dy];
      const shift = Math.floor(t * r.speed);
      const row = dy * PERIOD;
      const mRow = r.mirror * W;
      const kk = r.k;
      const [ar, ag, ab] = r.add;
      const pw = path ? path.w * (sheen ? 0.6 + r.near * 1.4 : 0.35 + r.near * 1.6) : 0;
      // how high a crest must be to catch it: the low sun's streak is densest by the quay
      const pn = sheen ? 0.53 + r.near * 0.12 : 0.6;
      for (let x = x0; x < x1; x++) {
        const i = row + ((x - shift) & MASK);
        let R = ar;
        let G = ag;
        let B = ab;
        if (kk > 0) {
          let xx = x + this.off[i];
          xx = xx < 0 ? 0 : xx >= W ? W - 1 : xx;
          const c = d[mRow + xx];
          R += (c & 255) * kk;
          G += ((c >>> 8) & 255) * kk;
          B += ((c >>> 16) & 255) * kk;
        }
        // ripples: long thin streaks of sky, and darker troughs between them
        const n = this.n[i];
        const v = n + (bayer(x, y) - 0.5) * 0.06;
        if (v > 0.6) {
          const m = (v > 0.66 ? r.lit1 : r.lit2) * dim;
          R += (sky[0] - R) * m;
          G += (sky[1] - G) * m;
          B += (sky[2] - B) * m;
        } else if (v < 0.3) {
          const m = r.dark;
          R += (deep[0] - R) * m;
          G += (deep[1] - G) * m;
          B += (deep[2] - B) * m;
        }
        // glints: short bright dashes on the crests (and a broken streak under the moon or the sun)
        let g = this.glint[i] ? 0.6 * dim : 0;
        let gc = gl;
        if (pw) {
          const ax = Math.abs(x - path.x);
          if (n > pn && ax < pw * (0.6 + n)) {
            g = Math.max(g, n > 0.7 ? pHi : pLo);
            gc = pc;
          } else if (sheen && v > 0.5 && hash2(((x - shift) & MASK) >> 2, y, 29) < sheen * (1 - ax / (pw * 3))) {
            // short dashes on the crests either side, carried along by the current
            g = Math.max(g, 0.5);
          }
        }
        if (g) {
          R += (gc[0] - R) * g;
          G += (gc[1] - G) * g;
          B += (gc[2] - B) * g;
        }
        // shade along the foot of the quay wall
        if (dy < 2) {
          const s = dy === 0 ? 0.5 : 0.25;
          R += (deep[0] - R) * s;
          G += (deep[1] - G) * s;
          B += (deep[2] - B) * s;
        }
        d[y * W + x] = (0xff000000 | ((B + 0.5) << 16) | ((G + 0.5) << 8) | (R + 0.5)) >>> 0;
      }
    }
  }
}
