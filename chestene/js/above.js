import { PEAKS, PRE, alpsCrest } from "./scene/alps.js";
import { bayer, hash2, noise1, tnoise2 } from "./scene/noise.js";

// Above the fog: the footer's picture. On grey November days the Mittelland lies under a lid of fog whose top is
// at about 820 m; above it the sky is clear. The same Bernese Alps as the hero's horizon stand over the fog, from the
// same data (scene/alps.js: the crest, its summits, the pre-Alps' outlines), drawn closer and steeper: the
// Finsteraarhorn, the Wetterhorn and the Schreckhorn, the Eiger, the Mönch and the Jungfrau, the Blüemlisalp. Pilatus,
// the Hohgant and the Napf are islands in front of them; jackdaws wheel in the sky. Under the moon (the dark theme)
// the fog is silver and the stars are out.
//
// The sea of fog is alive: its far edge rises and sinks a pixel or two over half a minute, it breathes, and its
// billows drift slowly towards us. It steps at 15 frames a second while the footer is on screen, and holds still with
// reduced motion. Everything else is painted once for the size, the theme and the season.
//
// The picture is magnified by whole device pixels like the hero (about two CSS pixels a pixel); it is wider on wide
// screens, and on narrow ones it keeps the Eiger, the Mönch and the Jungfrau in the middle.

const FPS = 15;
const BASE_FOG = 7; // the fog's top, in the hero's rows above the Alps' foot: the chain's lower slopes are under it
const SNOWLINE = { spring: 5, summer: 17, autumn: 9, winter: 0 }; // the hero's snow lines (scene/alps.js), a little lower
const STREAKS = { spring: 0.26, summer: 0.55, autumn: 0.42, winter: 0.2 }; // how much of the steep shaded faces is bare rock

const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const pack = ([r, g, b]) => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
const unpack = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ramp = (list) => list.map(rgb);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SKY = {
  day: ramp(["#26297a", "#2c3a8e", "#33489c", "#3d58aa", "#4a69b8", "#5b7cc4", "#7090cf", "#88a4d9", "#a3b8e2", "#bccbea"]),
  night: ramp(["#04061a", "#070b24", "#0a102e", "#0e1638", "#131d43", "#19254f", "#202e5a", "#283866", "#334373", "#3f4f80"]),
};
const SNOW = ramp(["#fff6ea", "#f6eadc", "#e8dcd2", "#c6cce2", "#a2afd2", "#8492c0"]); // rim, lit, warm, mid, shade, deep
const ROCK = ramp(["#a89890", "#878698", "#6a7290", "#565e7e"]); // lit, mid, shade, deep
const PRE_RAMP = ramp(["#3c4862", "#4a5672", "#5a6682", "#7a84a0", "#a6a8b8"]); // woods to limestone
const NAPF = ramp(["#34465a", "#3e5266", "#4a5e72", "#5a6e80"]);
const FOG = {
  day: ramp(["#b9c3d3", "#cbd3df", "#dce2ea", "#eaeef1", "#f5f6f3", "#fdfbf4"]),
  night: ramp(["#8592b0", "#97a4c0", "#a9b4cc", "#bcc6da", "#cfd7e7", "#e2e8f3"]),
};
const WARM = rgb("#fff1dc");
const BIRD = rgb("#1b1822");
const MOON = ramp(["#f6f3e6", "#dcd8c8", "#c4c0b2"]);

/** The colour under the moon (scene/night.js's grade, without the lamps), and the far snow left pale. */
function moonlit([r0, g0, b0], boost = 0) {
  const l = 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
  const k = (l / 255) ** 3 * 46 + boost;
  return [0.12 * r0 + 0.06 * l + 8 + k * 0.78, 0.14 * g0 + 0.09 * l + 12 + k * 0.9, 0.2 * b0 + 0.15 * l + 30 + k * 1.12];
}

/** The outline of a pre-Alp at hero column u, in the hero's rows above the Alps' foot (or -Infinity off it). */
function preAt(p, u) {
  const dx = u - p.x;
  const r = p.ridge;
  // beyond the outline's ends its flanks run on down into the fog
  const first = r[0];
  const last = r[r.length - 1];
  if (dx <= first[0]) return 262 - first[1] - (first[0] - dx) * 0.45;
  if (dx >= last[0]) return 262 - last[1] - (dx - last[0]) * 0.45;
  for (let i = 0; i + 1 < r.length; i++) {
    const [a, ra] = r[i];
    const [b, rb] = r[i + 1];
    if (dx <= b) return 262 - (ra + ((rb - ra) * (dx - a)) / (b - a));
  }
  return -Infinity;
}

/** The Napf: a broad wooded dome, its back just over the fog, in front of the Finsteraarhorn. */
const napfAt = (u) => {
  const t = 1 - Math.abs(u - 668) / 118;
  if (t <= 0) return -Infinity;
  return BASE_FOG - 1.5 + 8.2 * t ** 1.5 + (noise1(u / 2.2, 77) - 0.5) * 0.7;
};

// the billows of the fog: one tileable field of brightness, made once, sampled at a drifting offset each frame
const TEX = 512; // texels: 64 noise units at 8 a unit
let billows = null;
function billowField() {
  if (billows) return billows;
  const T = new Float32Array(TEX * TEX);
  const n = (a, b) => 0.62 * tnoise2(a, b, 901) + 0.28 * tnoise2(a * 2.03, b * 2.03, 902) + 0.1 * tnoise2(a * 4.1, b * 4.1, 903);
  for (let j = 0; j < TEX; j++) {
    for (let i = 0; i < TEX; i++) {
      const a = i / 8;
      const b = j / 8;
      const v = n(a, b);
      // the sun is low on the right: a billow's right flank is lit, its left one in shade
      const slope = n(a + 0.3, b) - n(a - 0.3, b);
      T[j * TEX + i] = clamp(0.5 + (v - 0.5) * 1.1 - slope * 2.2, 0, 1);
    }
  }
  billows = T;
  return T;
}
const tex = (T, a, b) => {
  const fa = a * 8;
  const fb = b * 8;
  const i = Math.floor(fa);
  const j = Math.floor(fb);
  const x = fa - i;
  const y = fb - j;
  const i0 = i & (TEX - 1);
  const i1 = (i + 1) & (TEX - 1);
  const j0 = (j & (TEX - 1)) * TEX;
  const j1 = ((j + 1) & (TEX - 1)) * TEX;
  return (T[j0 + i0] * (1 - x) + T[j0 + i1] * x) * (1 - y) + (T[j1 + i0] * (1 - x) + T[j1 + i1] * x) * y;
};

/**
 * The scene for a picture of cols × rows: `fog` the row of the fog's far edge, `dark`, `season`. Returns { still, frame(t,
 * out) }: the sky, the mountains and the islands painted once, and the moving part (the fog, the birds, the stars'
 * twinkle) put over a copy of them at time t.
 */
export function aboveScene({ cols, rows, fog, dark = false, season = "autumn" }) {
  const still = new Uint32Array(cols * rows);
  const sky = dark ? SKY.night : SKY.day;
  const fogTop = Math.round(clamp(fog, rows * 0.3, rows * 0.62));
  // the hero's columns this picture shows: all of the range on a wide screen, the middle of it on a narrow one
  const span = clamp(cols * 0.95, 230, 660);
  const u0 = clamp(822 - span / 2, 372, 1040 - span);
  const sx = cols / span;
  const sy = Math.min(sx * 1.6, (fogTop * 0.62) / 28);
  const uOf = (X) => u0 + (X + 0.5) / sx;
  const yOf = (h) => fogTop - (h - BASE_FOG) * sy;
  const horizonC = sky[sky.length - 1];
  const mist = rgb(dark ? "#c9d2e6" : "#e6ebf2"); // the bright haze just over the fog (graded for the night after)

  // ── the sky: a dithered gradient, deepest at the top, the moon and the stars by night
  for (let y = 0; y < fogTop + 4; y++) {
    const t = clamp(y / (fogTop + 2), 0, 1) ** 1.15 * (sky.length - 1);
    for (let x = 0; x < cols; x++) {
      const k = clamp(Math.floor(t + bayer(x, y) - 0.5), 0, sky.length - 1);
      still[y * cols + x] = pack(sky[k]);
    }
  }
  const moon = dark ? { x: Math.round(cols * (cols > rows ? 0.16 : 0.2)), y: Math.round(fogTop * 0.24), r: Math.max(5, Math.round(Math.min(cols, rows) * 0.022)) } : null;
  const stars = [];
  if (dark) {
    for (let y = 0; y < fogTop - 4; y++) {
      for (let x = 0; x < cols; x++) {
        const p = 0.0032 * (1 - y / fogTop) ** 1.2 + 0.0004;
        if (hash2(x, y, 611) > p) continue;
        if (moon && (x - moon.x) ** 2 + (y - moon.y) ** 2 < (moon.r * 3) ** 2) continue;
        const b = hash2(x, y, 612);
        const lvl = b > 0.95 ? 3 : b > 0.7 ? 2 : 1;
        stars.push(y * cols + x, lvl);
        const c = unpack(still[y * cols + x]);
        still[y * cols + x] = pack(mixc(c, [236, 238, 250], lvl === 3 ? 1 : lvl === 2 ? 0.6 : 0.32));
        if (lvl === 3 && x > 0 && x < cols - 1) {
          for (const d of [-1, 1, -cols, cols]) still[y * cols + x + d] = pack(mixc(unpack(still[y * cols + x + d]), [200, 206, 236], 0.35));
        }
      }
    }
    // the moon, and its glow in the air
    const { x: mx, y: my, r } = moon;
    for (let y = my - r * 4; y <= my + r * 4; y++) {
      for (let x = mx - r * 4; x <= mx + r * 4; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= fogTop) continue;
        const d = Math.hypot(x - mx, y - my);
        const i = y * cols + x;
        if (d <= r) {
          // a waxing gibbous lit from the right, as the hero's moon on the same evening (js/live/night.js)
          const dx = (x - mx) / r;
          const dy = (y - my) / r;
          if (dx < -0.45 * Math.sqrt(Math.max(0, 1 - dy * dy))) {
            still[i] = pack(mixc(unpack(still[i]), [150, 160, 196], 0.22));
            continue;
          }
          const m = hash2(Math.round((x - mx) / 2), Math.round((y - my) / 2), 640) > 0.72 && d < r - 1 ? 1 : d > r - 0.8 ? 2 : 0;
          still[i] = pack(MOON[m]);
        } else {
          const g = (1 - (d - r) / (r * 3)) * 0.34;
          if (g > bayer(x, y) * 0.34) still[i] = pack(mixc(unpack(still[i]), [120, 136, 190], g));
        }
      }
    }
  } else {
    // a little warmth in the air towards the low sun, on the right, just over the horizon
    for (let y = Math.round(fogTop * 0.55); y < fogTop + 4; y++) {
      for (let x = Math.round(cols * 0.55); x < cols; x++) {
        const t = ((x - cols * 0.55) / (cols * 0.45)) * ((y - fogTop * 0.55) / (fogTop * 0.45 + 4));
        if (t * 0.36 > bayer(x, y) * 0.6 + 0.08) still[y * cols + x] = pack(mixc(unpack(still[y * cols + x]), WARM, 0.22));
      }
    }
  }

  // ── the Alps: the crest, its faces lit from the right (the sun is low in the west), snow over rock
  const crest = new Float32Array(cols);
  const owner = new Int8Array(cols);
  for (let X = 0; X < cols; X++) {
    const c = alpsCrest(uOf(X));
    crest[X] = c.h + (noise1(X / 1.3, 551) - 0.5) * 0.35;
    owner[X] = c.owner;
  }
  const blurred = [crest];
  for (const r of [1, 2, 4, 8, 16]) {
    const src = blurred[blurred.length - 1];
    const out = new Float32Array(cols);
    for (let X = 0; X < cols; X++) {
      let s = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const j = X + k;
        if (j < 0 || j >= cols) continue;
        s += src[j];
        n++;
      }
      out[X] = s / n;
    }
    blurred.push(out);
  }
  const line = SNOWLINE[season] ?? 12;
  const streaks = STREAKS[season] ?? 0.3;
  const shadeOf = (X, dy) => {
    const L = blurred[dy < 2 ? 0 : dy < 5 ? 1 : dy < 10 ? 2 : dy < 18 ? 3 : dy < 30 ? 4 : 5];
    const a = L[Math.max(0, X - 2)];
    const b = L[Math.min(cols - 1, X + 2)];
    return ((b - a) / 4) * sy; // > 0: the ground rises to the right, the face is turned from the sun
  };
  for (let X = 0; X < cols; X++) {
    const yc = yOf(crest[X]);
    const top = Math.max(0, Math.ceil(yc));
    const p = owner[X] >= 0 ? PEAKS[owner[X]] : null;
    const haze0 = p && p.far ? 0.26 : 0.1;
    for (let y = top; y < fogTop + 8 && y < rows; y++) {
      const dy = y - yc;
      const h = (fogTop - y) / sy + BASE_FOG; // this pixel's height, in the hero's rows above the foot
      const s = shadeOf(X, dy);
      const lit = s < -0.08;
      const steep = Math.abs(s);
      const gully = noise1((X + dy * (p ? 0.25 : 0.18)) / 1.6, 560 + (owner[X] + 2) * 7);
      let rock = h < line + (noise1(X / 5, 571) - 0.5) * 5;
      if (!lit && steep > 0.42 && gully > 1 - streaks) rock = true;
      if (p && p.rockFace && !lit && dy > 2) rock = gully > 0.3;
      if (lit && steep > 0.9 && gully > 1 - streaks * 0.5) rock = true;
      let c;
      if (rock) c = lit ? (steep > 0.9 ? ROCK[0] : ROCK[1]) : steep > 0.9 ? ROCK[3] : ROCK[2];
      else if (dy < 1) c = lit ? SNOW[0] : SNOW[3];
      else if (lit) c = steep > 0.5 || bayer(X, y) < 0.3 ? SNOW[1] : SNOW[2];
      else c = steep > 0.9 ? SNOW[5] : steep > 0.35 || bayer(X, y) < 0.5 ? SNOW[4] : SNOW[3];
      const haze = haze0 + 0.16 * clamp(dy / 40, 0, 1);
      c = mixc(c, horizonC, haze);
      // the air over the fog is bright with it: the lower slopes fade into its haze
      const low = clamp(1 - (fogTop - y) / (6 * sy), 0, 1) ** 2;
      if (low > 0) c = mixc(c, mist, low * 0.7);
      still[y * cols + X] = pack(dark ? moonlit(c, 48) : c); // the snow catches the moon
    }
  }

  // ── the islands in front: the pre-Alps (Pilatus, the Schrattenfluh, the Hohgant) and the Napf
  const islands = [...PRE.map((p) => ({ at: (u) => preAt(p, u), rock: p.rock, ramp: PRE_RAMP })), { at: napfAt, rock: false, ramp: NAPF }];
  for (const isl of islands) {
    const tops = new Float32Array(cols);
    for (let X = 0; X < cols; X++) tops[X] = isl.at(uOf(X));
    for (let X = 0; X < cols; X++) {
      if (tops[X] === -Infinity) continue;
      const yc = yOf(tops[X]);
      const a = tops[Math.max(0, X - 2)];
      const b = tops[Math.min(cols - 1, X + 2)];
      const lit = (b === -Infinity ? tops[X] - 1 : b) < (a === -Infinity ? tops[X] - 1 : a) - 0.02;
      for (let y = Math.max(0, Math.ceil(yc)); y < fogTop + 8 && y < rows; y++) {
        const dy = y - yc;
        const R = isl.ramp;
        let c;
        if (isl.rock && dy < 3 + noise1(X / 3, 581) * 4) c = lit ? R[4] : R[3]; // the limestone tops
        else {
          const tree = hash2(X, y, 590) > 0.8;
          c = lit ? (tree ? R[1] : R[2]) : tree ? R[0] : R[1];
          if (dy < 1) c = lit ? R[3] : R[2];
        }
        c = mixc(c, horizonC, 0.3);
        const low = clamp(1 - (fogTop - y) / (4 * sy), 0, 1) ** 2;
        if (low > 0) c = mixc(c, mist, low * 0.6);
        still[y * cols + X] = pack(dark ? moonlit(c, 6) : c);
      }
    }
  }

  // ── the fog: where each pixel of its surface lies on the billow field (in perspective), and how far off it is
  const T = billowField();
  const fogRows = rows - fogTop + 14;
  const fy0 = fogTop - 14;
  const ta = new Float32Array(cols * fogRows);
  const tb = new Float32Array(cols * fogRows);
  const near = new Float32Array(fogRows);
  const depthK = 3.4;
  const reach = Math.max(40, rows - fogTop);
  for (let j = 0; j < fogRows; j++) {
    const d = Math.max(1.2, fy0 + j - fogTop + 3);
    near[j] = clamp((d - 3) / (reach * 0.5), 0, 1); // 0 at the far edge, 1 near us
    for (let X = 0; X < cols; X++) {
      ta[j * cols + X] = ((X - cols * 0.5) * depthK) / (d * 3.6);
      tb[j * cols + X] = (d < 3 ? 400 : (reach * depthK) / (0.42 * 3.6 * d)) * 1.0;
    }
  }
  const palette = (dark ? FOG.night : FOG.day).map(pack);
  const warm = dark ? null : FOG.day.map((c) => pack(mixc(c, WARM, 0.45)));
  const birds = dark ? [] : flock(cols, fogTop);

  /** The moving part at time t (seconds), over a copy of the rest, into `out`. */
  function frame(t, out) {
    out.set(still);
    const tick = Math.floor(t * FPS);
    // the stars twinkle a little
    for (let k = 0; k < stars.length; k += 2) {
      if (stars[k + 1] < 2) continue;
      if (hash2(k, tick >> 1, 613) > 0.93) out[stars[k]] = pack(sky[Math.min(sky.length - 1, 3 + Math.floor((stars[k] / cols / fogTop) * 6))]);
    }
    // the fog: its far edge, the slow breath, the billows drifting towards us
    const breath = Math.sin((t * Math.PI * 2) / 28) * 1.6;
    const da = t * 0.018;
    const db = -t * 0.05;
    for (let X = 0; X < cols; X++) {
      const heads = Math.abs(Math.sin(X * 0.19 + Math.sin(X * 0.043) * 2 + t * 0.05)) ** 0.6 * 1.8;
      // and here and there a bank of it, risen higher against the slopes
      const bank = Math.max(0, Math.sin(X * 0.021 + 1.1 + Math.sin(X * 0.007) * 2 + t * 0.03)) ** 4 * (3 + sy * 1.5);
      const edge = fogTop + 1.3 * Math.sin(X * 0.041 + 0.6 + t * 0.11) + 0.8 * Math.sin(X * 0.13 + 2 - t * 0.07) - heads - bank + breath;
      const y0 = Math.max(fy0, Math.ceil(edge));
      for (let y = y0; y < rows; y++) {
        const j = y - fy0;
        const i = j * cols + X;
        const n = near[j];
        let v = tex(T, ta[i] + da, tb[i] + db);
        // far off, the fog is one bright even plain; near, its billows stand out
        v = 0.74 + (v - 0.5) * (0.35 + 0.95 * n) + (y - edge < 2 ? 0.12 : 0);
        const k = clamp(Math.floor(v * 5 + bayer(X, y) - 0.5), 0, 5);
        out[y * cols + X] = warm && X > cols * 0.62 && k >= 4 && bayer(X, y) < (X / cols - 0.62) * 1.6 ? warm[k] : palette[k];
      }
    }
    // the jackdaws, wheeling
    for (const b of birds) {
      const a = b.phase + t * b.speed;
      const x = Math.round(b.cx + Math.cos(a) * b.rx);
      const y = Math.round(b.cy + Math.sin(a) * b.ry + Math.sin(t * 1.7 + b.phase) * 1.2);
      const f = (tick + b.beat) % 8;
      const shape = f < 2 ? WINGS.up : f < 4 ? WINGS.mid : f < 6 ? WINGS.down : WINGS.mid;
      const flip = Math.sin(a) > 0; // which way it flies
      shape.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
          if (row[flip ? row.length - 1 - dx : dx] !== "x") continue;
          const X = x + dx - 2;
          const Y = y + dy - 1;
          if (X >= 0 && Y >= 0 && X < cols && Y < rows) out[Y * cols + X] = pack(BIRD);
        }
      });
    }
  }
  return { still, frame, cols, rows };
}

const WINGS = {
  up: ["x...x", ".x.x.", "..x.."],
  mid: [".....", "xxxxx", "..x.."],
  down: [".....", ".xxx.", "x.x.x"],
};

/** A loose flock of jackdaws over the islands, each on its own wide circle. */
function flock(cols, fogTop) {
  const out = [];
  const cx = cols * (cols > fogTop * 2 ? 0.3 : 0.38);
  for (let k = 0; k < 6; k++) {
    out.push({
      cx: cx + (hash2(k, 1, 700) - 0.5) * cols * 0.16,
      cy: fogTop * (0.34 + hash2(k, 2, 700) * 0.22),
      rx: cols * (0.05 + hash2(k, 3, 700) * 0.06),
      ry: fogTop * (0.04 + hash2(k, 4, 700) * 0.05),
      speed: (0.16 + hash2(k, 5, 700) * 0.1) * (k % 3 === 0 ? -1 : 1),
      phase: hash2(k, 6, 700) * Math.PI * 2,
      beat: Math.floor(hash2(k, 7, 700) * 8),
    });
  }
  return out;
}

/** The footer's picture on screen: sized for the footer, painted when it comes near, alive while it shows. */
export class Above {
  constructor(footer, canvas, { still = false, dark = false, season = "autumn" } = {}) {
    this.footer = footer;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.stillMotion = still;
    this.dark = dark;
    this.season = season;
    this.scene = null;
    this.visible = false;
    this.running = false;
    this.paused = false; // the visitor's pause (main.js)
    this.elapsed = 9; // the moment a still picture shows
    this.layout();
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        this.visible = entries[entries.length - 1].isIntersecting;
        this.update();
      }).observe(footer);
    }
    document.addEventListener("visibilitychange", () => this.update());
  }

  /** Size the picture for the footer: the fog's edge a little above the words, so they stand on it. */
  layout() {
    const dpr = window.devicePixelRatio || 1;
    const box = this.footer.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const scale = Math.max(1, Math.round(2 * dpr));
    const cols = Math.ceil((box.width * dpr) / scale);
    const rows = Math.ceil((box.height * dpr) / scale);
    const title = this.footer.querySelector(".foot__title");
    const at = title ? title.getBoundingClientRect().top - box.top : box.height * 0.5;
    const fog = ((at - Math.min(56, box.height * 0.07)) * dpr) / scale;
    this.scale = scale;
    this.cols = cols;
    this.rows = rows;
    this.fog = fog;
    const c = this.canvas;
    c.width = cols * scale;
    c.height = rows * scale;
    c.style.width = `${(cols * scale) / dpr}px`;
    c.style.height = `${(rows * scale) / dpr}px`;
    this.paint();
  }

  /** The still part again (for a new size, theme or season), then the moment shown. */
  paint() {
    if (!this.cols) return;
    const started = performance.now();
    this.scene = aboveScene({ cols: this.cols, rows: this.rows, fog: this.fog, dark: this.dark, season: this.season });
    this.buf = new Uint32Array(this.cols * this.rows);
    this.image = new ImageData(new Uint8ClampedArray(this.buf.buffer), this.cols, this.rows);
    this.pic = document.createElement("canvas");
    this.pic.width = this.cols;
    this.pic.height = this.rows;
    this.pctx = this.pic.getContext("2d");
    this.paintMs = Math.round(performance.now() - started);
    this.draw(Math.floor(this.elapsed * FPS) / FPS);
  }

  draw(t) {
    if (!this.scene) return;
    const started = performance.now();
    this.scene.frame(t, this.buf);
    this.pctx.putImageData(this.image, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.pic, 0, 0, this.cols * this.scale, this.rows * this.scale);
    this.frameMs = performance.now() - started;
  }

  /** Light or dark, or another season: dissolved in by the caller where it shows. */
  set({ dark = this.dark, season = this.season } = {}) {
    if (dark === this.dark && season === this.season) return;
    this.dark = dark;
    this.season = season;
    this.paint();
  }

  /** The visitor's pause: the fog holds still until it is let go again. */
  setPaused(p) {
    this.paused = !!p;
    this.update();
  }

  update() {
    const on = this.visible && document.visibilityState === "visible" && !this.stillMotion && !this.paused;
    if (on === this.running) return;
    this.running = on;
    if (!on) {
      cancelAnimationFrame(this.raf);
      return;
    }
    const base = performance.now() - this.elapsed * 1000;
    let last = -1;
    const loop = (now) => {
      if (!this.running) return;
      this.elapsed = (now - base) / 1000;
      const tick = Math.floor(this.elapsed * FPS);
      if (tick !== last) {
        last = tick;
        this.draw(tick / FPS);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}
