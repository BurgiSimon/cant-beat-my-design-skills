import { hexes, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, HOTSPOTS, SPOTS, hotspot } from "./marks.js";
import { bayer, fbm1, hash2, noise1, tnoise2 } from "./noise.js";
import { H, W, clamp } from "./geometry.js";
import { S } from "./season.js";

// The far horizon, behind the Rain, in layers that pale with the distance: the near hills of the Oberaargau and the
// Emmental, wooded and patched with fields; the Napf; the grey-blue pre-Alps, the jagged Pilatus and the Hohgant's
// long back; and over them the Bernese Alps, one serrated white band from the Finsteraarhorn, the Wetterhorn and the
// twin Schreckhorn to the Eiger, the Mönch and the Jungfrau, then the Blüemlisalp and the Doldenhorn, with the Titlis
// further left over the saddle between the Chilchban and the Rain. Bearings are the true ones, a little packed at the
// right; heights are drawn about two and a half times as high as they would look. The sun is low on the right: west
// faces lit warm, east faces blue, the steep shaded faces streaked with rock. Painted into the land layer, as far away
// as anything can be, before the near ground.

const BASE = 262; // the Alps' foot, as far down as anything could show of them (the hills hide it)
const FAR = 60000; // metres, for the depth plane: farther than anything else
const PAD = 32; // the profiles reach this many columns beyond the picture on each side

/**
 * The named summits: x, and their outline as [dx, rows above BASE] corners from left to right; far: paler (farther
 * off than the rest). Between them the chain (chainAt). Pilatus and Hohgant are pre-Alps, in front (PRE).
 */
export const PEAKS = [
  { id: "titlis", name: "Titlis", m: 3238, x: 486, ridge: [[-26, 11], [-18, 14], [-12, 17], [-8, 19], [-5, 21], [-2, 22.5], [2, 23], [6, 22.6], [10, 21.5], [14, 19.5], [19, 16], [26, 12]] },
  // the Finsteraarhorn, the highest, a sharp pyramid farther off than the rest
  { id: "finsteraarhorn", name: "Finsteraarhorn", m: 4274, x: 706, far: true, ridge: [[-20, 19], [-14, 22.5], [-9, 26], [-5, 29.5], [-2, 32.5], [0, 34], [2, 32.4], [5, 30], [9, 27], [14, 23.5], [20, 20]] },
  // the Wetterhorn: a blunt horn, steep on its left
  { id: "wetterhorn", name: "Wetterhorn", m: 3692, x: 729, ridge: [[-11, 21], [-7, 25], [-4, 28.4], [-2, 29.6], [1, 29.8], [3, 29], [5, 27.4], [8, 25.8], [12, 23.4], [16, 21]] },
  // the Schreckhorn: twin spires
  { id: "schreckhorn", name: "Schreckhorn", m: 4078, x: 751, ridge: [[-14, 21], [-10, 24.5], [-7, 27.5], [-5, 30], [-4, 32], [-3, 33], [-2, 31], [0, 29.4], [2, 30.4], [3, 31.6], [4, 30], [6, 27.8], [9, 25], [13, 22]] },
  // the Eiger: a steep pyramid, its dark north face turned to the drone
  { id: "eiger", name: "Eiger", m: 3967, x: 797, rockFace: true, ridge: [[-12, 19], [-9, 22], [-6, 25.4], [-3, 28.6], [-1, 30.6], [0, 31], [2, 29.8], [5, 28.4], [8, 27], [11, 25.6], [14, 24.4]] },
  // the Mönch: a round snow dome
  { id: "moench", name: "Mönch", m: 4107, x: 820, ridge: [[-11, 25], [-9, 27.4], [-7, 29], [-5, 30.2], [-3, 31], [-1, 31.4], [1, 31.4], [3, 31], [5, 30.2], [7, 29], [9, 27.4], [11, 25]] },
  // the Jungfrau: the broad pyramid, tallest of the three, the Silberhorn's shoulder on its right
  { id: "jungfrau", name: "Jungfrau", m: 4158, x: 845, ridge: [[-14, 25], [-10, 28], [-6, 31], [-3, 33.4], [-1, 34.6], [0, 35], [2, 34], [4, 32.4], [6, 31], [8, 30.6], [9, 31.2], [10, 30.8], [12, 29], [15, 26.4], [20, 23], [26, 20]] },
  // the Blüemlisalp: a broad snow massif with three tops
  { id: "bluemlisalp", name: "Blüemlisalp", m: 3661, x: 948, ridge: [[-32, 19], [-25, 22], [-19, 25.5], [-15, 27.5], [-12, 28.6], [-9, 27.4], [-6, 29], [-3, 30.4], [0, 31], [3, 30.2], [6, 29], [9, 30.2], [12, 29.6], [16, 27.4], [21, 24.5], [27, 22], [33, 19.5]] },
  { id: "doldenhorn", name: "Doldenhorn", m: 3638, x: 1004, ridge: [[-20, 20], [-14, 23], [-9, 26], [-5, 28], [-2, 29.4], [0, 30], [3, 29], [7, 27], [12, 24.4], [18, 22], [26, 20]] },
];
/** How the gullies of each summit's shaded faces run (their slant), so no two summits are streaked alike. */
const SLANT = [0.2, 0.3, 0.16, 0.34, 0.24, 0.12, 0.28, 0.18, 0.22];

/** The pre-Alps in front of the range: limestone tops over wooded flanks, grey-blue with fifty kilometres of air. */
export const PRE = [
  { id: "pilatus", name: "Pilatus", m: 2128, x: 405, rock: true, ridge: [[-24, 249.5], [-17, 247], [-13, 244.5], [-10, 245], [-8, 241.5], [-6, 242.2], [-4, 238.5], [-2, 239.6], [0, 236], [2, 237.4], [4, 239], [6, 238], [9, 241.2], [13, 243.5], [18, 246.5], [26, 249.5]] },
  { id: "hohgant", name: "Hohgant", m: 2197, x: 872, rock: true, ridge: [[-30, 250], [-27, 246.5], [-24, 243.5], [-21, 242.4], [-14, 242], [-6, 242.6], [2, 242.1], [10, 243], [18, 244.2], [26, 247], [34, 250]] },
  { id: "schrattenfluh", name: "Schrattenfluh", m: 2092, x: 742, ridge: [[-28, 250], [-18, 246.5], [-8, 245.2], [4, 245.6], [14, 246.6], [26, 250]] },
];

const XS = W + PAD * 2;

/** The rows above BASE of the Alps' chain at x, between the named summits: a saw of small summits. */
function chainAt(x) {
  const ober = clamp((x - 600) / 30, 0, 1);
  const gap = 1 - 0.5 * clamp(1 - Math.abs(x - 775) / 14, 0, 1); // the saddle between the Schreckhorn and the Eiger
  const base = 10.5 + fbm1(x / 36, 504) * 4 + ober * (8 + fbm1(x / 40, 503) * 3) * gap;
  // small summits, irregular: some sharp, some worn away to nothing
  const phase = (((x / 11 + fbm1(x / 29, 501) * 2.4) % 1) + 1) % 1;
  const tooth = 1 - Math.abs(phase * 2 - 1);
  const amp = (ober ? 3.4 : 2.2) * clamp(fbm1(x / 17, 502) * 2.6 - 0.9, 0, 1);
  return base + tooth * amp;
}

/** A piecewise-straight outline at x, or -Infinity outside it. */
function outline(ridge, x0, x) {
  const dx = x - x0;
  if (dx <= ridge[0][0] || dx >= ridge[ridge.length - 1][0]) return -Infinity;
  for (let i = 0; i + 1 < ridge.length; i++) {
    const [a, ha] = ridge[i];
    const [b, hb] = ridge[i + 1];
    if (dx <= b) return ha + ((hb - ha) * (dx - a)) / (b - a);
  }
  return -Infinity;
}

// ── The profiles, worked out once: the Alps' crest (rows above BASE) and which summit owns each column; the crest
// smoothed at four widths, so the faces below it follow the small summits near the crest and only the big ones lower
// down (the spines branch as they rise); and the tops of the hill layers.
const crest = new Float32Array(XS);
const owner = new Int8Array(XS).fill(-1);
for (let i = 0; i < XS; i++) {
  const x = i - PAD;
  let h = chainAt(x);
  PEAKS.forEach((p, k) => {
    const o = outline(p.ridge, p.x, x) + (noise1(x / 1.7, 511) - 0.5) * 0.9;
    if (o > h) {
      h = o;
      owner[i] = k;
    }
  });
  crest[i] = h;
}
const blur = (src, r) => {
  const out = new Float32Array(XS);
  for (let i = 0; i < XS; i++) {
    let s = 0;
    let n = 0;
    for (let k = -r; k <= r; k++) {
      const j = i + k;
      if (j < 0 || j >= XS) continue;
      s += src[j];
      n++;
    }
    out[i] = s / n;
  }
  return out;
};
const LEVELS = [crest, blur(crest, 1), blur(blur(crest, 2), 2), blur(blur(crest, 4), 4), blur(blur(crest, 8), 8)];
const levelOf = (b) => (b < 2 ? 0 : b < 6 ? 1 : b < 12 ? 2 : b < 21 ? 3 : 4);

/**
 * The hill layers in front of the Alps, far to near: the pre-Alps; the Napf; the Emmental; the near hills. Each is a
 * crest (row) per column, a depth, its haze and its kind of ground.
 */
const swell = (x, seed, a1, p1, a2, p2) => Math.sin(x / p1 + seed) * a1 + Math.sin(x / p2 + seed * 2.3) * a2 + (fbm1(x / 30, seed) - 0.5) * a1 * 1.2;
const HILL_LAYERS = [
  { id: "pre", d: 52000, haze: 0.36, top: (x) => 250.5 + swell(x, 7, 1.4, 31, 0.8, 13), crowns: 1, rock: true },
  { id: "napf", d: 36000, haze: 0.32, top: (x) => 256 - 5.5 * clamp(1 - Math.abs(x - 668) / 110, 0, 1) ** 1.4 + swell(x, 3, 2.2, 38, 1.2, 15), crowns: 2 },
  { id: "emmental", d: 18000, haze: 0.2, top: (x) => 264.5 + swell(x, 11, 3.2, 45, 1.6, 17), crowns: 2, fields: 0.42 },
  { id: "near", d: 9000, haze: 0.1, top: (x) => 274 + swell(x, 19, 4.2, 52, 2, 19), crowns: 3, fields: 0.5 },
];
for (const l of HILL_LAYERS) {
  l.tops = new Float32Array(XS);
  for (let i = 0; i < XS; i++) {
    const x = i - PAD;
    let t = l.top(x) - (noise1(x / 2.6, 531 + l.d) > 0.62 ? 1 : 0); // a crown's bump on the skyline here and there
    if (l.id === "pre") for (const p of PRE) t = Math.min(t, outline(p.ridge, p.x, x) === -Infinity ? t : outline(p.ridge, p.x, x) + (noise1(x / 1.4, 533) - 0.5) * 0.8);
    l.tops[i] = t;
  }
  // how each column's slope faces: > 0 where the crest falls to the right, towards the sun; measured over a wide
  // stretch and smoothed, so a jagged crest does not flip the light from one column to the next
  const fall = Float32Array.from(l.tops, (_, i) => (l.tops[Math.min(XS - 1, i + 7)] - l.tops[Math.max(0, i - 7)]) / 2);
  l.fall = blur(fall, 2);
}

// snow and rock, from the sun to the shade
const SNOW = hexes(["#fff6ea", "#f1e9de", "#e4dcd6", "#d0d4e4", "#aeb8d4", "#95a1c4"]); // rim, lit, warm, mid, shade, deep
const ROCK = hexes(["#a69894", "#858698", "#6a7290", "#596180"]); // lit, mid, shade, deep
const PRE_RAMP = hexes(["#435069", "#515e78", "#626e88", "#7f89a0", "#a9abb8"]); // the pre-Alps: woods to limestone
const HILLS = {
  autumn: { wood: hexes(["#3c5552", "#486460", "#56726a", "#6a8476"]), field: hexes(["#6e8a5a", "#7e9662", "#94a06a", "#a89c6a"]) },
  summer: { wood: hexes(["#34504a", "#405e54", "#4e6c5e", "#607c68"]), field: hexes(["#6e8c52", "#80985a", "#9aa45e", "#b4a862"]) },
  spring: { wood: hexes(["#405a52", "#4c685c", "#5c7866", "#708a74"]), field: hexes(["#76965a", "#86a462", "#98ae6a", "#8a8a62"]) },
  winter: { wood: hexes(["#4a5466", "#566072", "#646e80", "#76808e"]), field: hexes(["#c8d0de", "#d4dae6", "#e0e4ec", "#eaedf2"]) },
};
/** How much of the range is under snow this season: the snow line, in rows above BASE (spring's snow lies deep). */
const SNOWLINE = { spring: 6, summer: 22, autumn: 13, winter: 0 };
/** How much of a steep shaded face shows its rock: in streaks along the gullies. */
const STREAKS = { spring: 0.08, summer: 0.5, autumn: 0.26, winter: 0.05 };
const HAZE = { summer: 0.58, spring: 0.32, autumn: 0.24, winter: 0.22 };

export function drawAlps(L, ground) {
  const top = ground.top;
  const g = L.g;
  const key = S.key in SNOWLINE ? S.key : "autumn";
  const line = SNOWLINE[key];
  const streaks = STREAKS[key];
  const base = HAZE[key];
  // every colour of the range in the season's light and in the haze, in sixteenths (a few tones, cleanly)
  const lit = SNOW.map((c, i) => (i <= 2 ? mix(c, S.light, 0.18) : c));
  const cache = new Map();
  const hazed = (c, k) => {
    const q = Math.min(15, Math.round(k * 16));
    const id = c * 16 + q;
    let v = cache.get(id);
    if (v === undefined) cache.set(id, (v = mix(c, S.haze, q / 16)));
    return v;
  };
  // the layers' tops, to know how far down each must be painted (what is nearer hides the rest)
  const hidden = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let m = top[x] + 1;
    for (const l of HILL_LAYERS) m = Math.min(m, l.tops[x + PAD]);
    hidden[x] = m;
  }

  // ── the Alps
  L.stamp({ depth: FAR, foot: BASE, flags: FLAG.UP, hit: HIT.ALPS, obj: 0 });
  const wob = Float32Array.from({ length: 128 }, (_, i) => (noise1(i / 3, 515) - 0.5) * 2.4);
  for (let x = 0; x < W; x++) {
    const i0 = x + PAD;
    const h = crest[i0];
    const y0 = Math.round(BASE - h);
    const end = Math.min(H, Math.ceil(hidden[x]) + 1);
    const k = owner[i0];
    const far = k >= 0 && PEAKS[k].far ? 0.08 : 0;
    L.stamp({ obj: k + 1 }); // which summit this column belongs to (0: the chain between them)
    for (let y = y0; y < end; y++) {
      const b = y - (BASE - h); // rows down from the crest
      const lv = LEVELS[levelOf(b)];
      const xi = clamp(i0 + Math.round(wob[y & 127] * Math.min(1, b / 5)), 1, XS - 2);
      const slope = lv[xi + 1] - lv[xi - 1]; // rising to the right: the face looks east, away from the sun
      const steep = Math.abs(slope) > 2.4;
      const face = slope < -0.25 ? 1 : slope > 0.25 ? -1 : 0;
      const alt = BASE - y + (tnoise2(x / 6, y / 3, 513) - 0.5) * 5;
      const peak = k >= 0 ? PEAKS[k] : null;
      let c;
      if (peak && peak.rockFace && face <= 0 && b > 1 && alt > line - 6) {
        // the Eiger's north face: dark rock, snow only on its ledges and in the bands across it
        const ledge = tnoise2(x / 3, y / 1.3, 519) > 0.66 || (y % 4 === 0 && hash2(x >> 1, y, 518) > 0.55);
        c = ledge ? lit[4] : face < 0 ? ROCK[3] : ROCK[2];
      } else if (alt > line) {
        // snow; on the shaded faces, rock in streaks down the gullies
        const slant = SLANT[k + 1] || 0.22;
        const streak = face < 0 && b > 1 && tnoise2(x / 1.6 + y * slant, y / 9, 517) < (steep ? streaks * 1.4 : streaks);
        if (streak) c = steep ? ROCK[3] : ROCK[2];
        else if (face > 0) c = b <= 1 ? lit[0] : alt < line + 4 && bayer(x, y) > 0.5 ? lit[2] : lit[1];
        else if (face === 0) c = b === 0 ? lit[1] : lit[3];
        else c = steep || slope > 4 ? lit[5] : lit[4];
      } else {
        c = face > 0 ? ROCK[0] : face === 0 ? ROCK[1] : steep ? ROCK[3] : ROCK[2];
        if (!steep && face >= 0 && alt > line - 7 && hash2(x, y, 514) > 0.6) c = face > 0 ? lit[2] : lit[3]; // old snow on the ledges
      }
      // the sunlit snow keeps clear of the haze, so it stays the brightest thing on the horizon
      const lift = face > 0 && c !== ROCK[0] ? 0.1 : 0;
      L.px(x, y, hazed(c, Math.max(0, base + far - lift + Math.min(1, b / 30) * 0.26)));
    }
  }

  // ── the hill layers, far to near: woods in clustered crowns and fields between them, a lit rim on the slopes that
  // fall to the right, the valleys between the ridges filled with haze
  const hills = HILLS[key];
  for (let li = 0; li < HILL_LAYERS.length; li++) {
    const l = HILL_LAYERS[li];
    L.stamp({ depth: l.d, foot: BASE, flags: FLAG.UP, hit: HIT.ALPS, obj: 99 });
    const nearer = HILL_LAYERS.slice(li + 1);
    for (let x = 0; x < W; x++) {
      const i0 = x + PAD;
      const t = l.tops[i0];
      const y0 = Math.round(t);
      let end = top[x] + 1;
      for (const n of nearer) end = Math.min(end, Math.round(n.tops[i0]) + 1);
      end = Math.min(H, end);
      if (y0 >= end) continue;
      const fall = l.fall[i0]; // > 0: the crest falls to the right, facing the sun
      for (let y = y0; y < end; y++) {
        const b = y - t;
        let c;
        if (l.rock) {
          // the pre-Alps: pale limestone on the tops, wooded below
          const rocky = b < 3 + tnoise2(x / 9, 0, 541) * 3 && t < 247;
          const v = (rocky ? 3 : 1) + (fall > 0.4 ? 1 : fall < -0.6 ? -1 : 0) + (tnoise2(x / 3, y / 2, 542) > 0.62 ? 1 : 0) - (b > 6 ? 1 : 0);
          c = PRE_RAMP[clamp(v, 0, 4)];
          if (S.snow && hash2(x >> 1, y, 543) > 0.35) c = mix(c, SNOW[2], 0.55);
        } else {
          // a wood of crowns in 2 × 2 cells, set like bricks, or a field
          const field = l.fields && tnoise2(x / 13, (y - t) / 3 + li * 40, 545 + li) < l.fields;
          const cy = y >> 1;
          const cx = (x + (cy & 1)) >> 1;
          const h = hash2(cx, cy, 547 + li);
          if (field) {
            c = hills.field[h > 0.82 ? 3 : h > 0.5 ? 2 : 1];
            if (S.snow) c = hills.field[(h > 0.6 ? 2 : 1) + (fall > 0.4 ? 1 : 0)];
          } else {
            const inCell = ((x + (cy & 1)) & 1) - (y & 1); // 1 the cell's upper right, -1 its lower left
            let v = (h > 0.55 ? 1 : 0) + inCell + (fall > 0.4 ? 1 : fall < -0.6 ? -1 : 0);
            c = hills.wood[clamp(v, 0, 3)];
            // snow on the tops of the crowns that stand out of the wood, in patches
            if (S.snow && !(y & 1) && h > 0.5 && hash2((x + ((cy - 1) & 1)) >> 1, cy - 1, 547 + li) < 0.55 && tnoise2(x / 5, y / 3, 549 + li) > 0.4) c = mix(c, SNOW[2], 0.6);
          }
        }
        if (b < 1 && fall > 0.4) c = mix(c, S.light, 0.3); // the lit rim
        L.px(x, y, hazed(c, l.haze + clamp((b - 2) / 16, 0, 1) * 0.16));
      }
    }
  }

  SPOTS.alps = [...PEAKS, ...PRE].map((p) => ({ id: p.id, name: p.name, m: p.m, x: p.x, y: summit(p) }));
  for (const p of [...PEAKS, ...PRE]) {
    const y = summit(p);
    const w = (p.ridge[p.ridge.length - 1][0] - p.ridge[0][0]) * 0.32;
    hotspot(`peak-${p.id}`, HIT.ALPS, `${p.name}, ${p.m} m`, [p.x - w, y - 1, p.x + w, y + 12], { x: p.x, y: y + 2 });
  }
}

/**
 * Once everything nearer is painted: each summit's hotspot shrunk to what still shows of it (the crest of the Rain,
 * the barn and the trees hide some), its anchor on its highest visible pixel; a summit hidden altogether keeps an
 * empty box.
 */
export function clipPeaks(L) {
  const { hit, obj } = L.g;
  for (const h of HOTSPOTS) {
    if (!h.id.startsWith("peak-")) continue;
    const k = PEAKS.findIndex((p) => `peak-${p.id}` === h.id);
    const p = k >= 0 ? PEAKS[k] : PRE.find((q) => `peak-${q.id}` === h.id);
    const x0 = Math.max(0, p.x + p.ridge[0][0]);
    const x1 = Math.min(W - 1, p.x + p.ridge[p.ridge.length - 1][0]);
    const y0 = Math.max(0, h.box[1] - 2);
    const y1 = Math.min(H - 1, k >= 0 ? BASE : h.box[3]);
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    let top = null;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * W + x;
        if (hit[i] !== HIT.ALPS || (k >= 0 ? obj[i] !== k + 1 : obj[i] !== 99)) continue;
        if (!top) top = { x, y };
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    }
    if (top) {
      h.box = [box[0], box[1], box[2], Math.min(box[3], box[1] + 14)];
      h.anchor = { x: top.x, y: top.y + 2 };
    } else h.box = [p.x, h.box[1], p.x, h.box[1]];
  }
}

/** The row of a summit's top. */
function summit(p) {
  if (PRE.includes(p)) return Math.round(Math.min(...p.ridge.map(([, r]) => r)));
  return Math.round(BASE - Math.max(...p.ridge.map(([, h]) => h)));
}

/** The skyline of the far horizon at a column: the Alps' crest, or the hills', whichever stands higher. */
export function farTop(x) {
  const i = clamp(Math.round(x), -PAD, W + PAD - 1) + PAD;
  let m = BASE - crest[i];
  for (const l of HILL_LAYERS) m = Math.min(m, l.tops[i]);
  return m;
}

/**
 * The Alps' crest at a column, in rows above BASE (between columns, read straight across), and the summit that owns
 * it (an index into PEAKS, or -1 for the chain between): for the footer's view of the same range above the fog
 * (js/above.js).
 */
export function alpsCrest(x) {
  const f = clamp(x, -PAD, W + PAD - 2) + PAD;
  const i = Math.floor(f);
  const t = f - i;
  return { h: crest[i] * (1 - t) + crest[i + 1] * t, owner: owner[t < 0.5 ? i : i + 1] };
}
