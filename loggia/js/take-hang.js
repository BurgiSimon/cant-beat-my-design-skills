// The Print Room's hanging: how a work is re-hung for another shape of screen, and how it is drawn there. No WebGL:
// the planes are composited by their boxes on a 2D canvas at the painting's own scale, one painted pixel to one pixel
// of the file, so nothing is ever enlarged. A frame narrower than the painting keeps its height (a phone: 528 × 1143);
// a wider one keeps its width (21:9: 2048 × 878).
//
//   the backcloth   every plane that isn't free, cut to the new frame about the scene's focus (never stretched)
//   free planes     the planet, the lookout, the arch, the cranes, the branch: hung for each shape (a curated key
//                   for a phone and one for 21:9, eased between them by the frame's aspect), and draggable. A plane
//                   painted to the frame's edge (the planet's top, the branch's foot) keeps that edge out of sight:
//                   it was never painted any further. The arch was painted without feet (the hill always hid them),
//                   so it rides the crest of the hill wherever it is hung. Only the frame's own limit gives a little
//                   under a hand; a painted edge never does.
//   the time        set in Cormorant and hung as a plane between two planes, with the shadow of the planes in front
//                   of it falling across it; hung where the work's keys put it, then moved the least it must be for
//                   every figure to be read (none more than a third hidden, none faint). It may be dragged as well.
//   always on       a 1-bit ordered dither in linear light, as an always-on display would show it.
import { SCENES } from "./scenes.js";
import { preload } from "./diorama.js";
import { clamp, lerp } from "./core.js";

export const PHONE = 9 / 19.5;
export const WIDE = 21 / 9;

// What each work lets you move and where it goes. Keys are [u, v] in the new frame (the centre of the plane's paint),
// for a phone-shaped frame and a 21:9 one; null keeps that axis where the painting has it. The time: its centre u for
// [a phone, the painting's own shape, 21:9], and either a tuck (how much of the numerals' body goes behind the plane
// in front) or a fixed baseline v. These are where the eye would hang it; timeOf() then moves it the least it must
// for every figure to be read. ink: its colour, from the painting; alt: the other, where the first would be faint;
// small: its size in a phone frame, where it would otherwise crowd the one gap the painting leaves it.
export const WORKS = {
  arch: {
    guide: 101,
    slug: "the-threshold",
    focusX: 0.74, // where a frame narrower than the painting is cut (else the scene's own focus): the crest, for a phone
    focusY: 0.4, // where a frame wider than the painting is cut, top to bottom
    free: {
      1: { name: "arch and cypress", phone: [0.6, null], wide: [0.86, null], planted: true },
    },
    time: { after: 1, word: "hill", ink: "#f4e7b8", alt: "#0a2fb4", u: [0.76, 0.22, 0.3], v: [null, null, null], tuck: 0.3, q: 0.15, small: 0.74 },
  },
  valley: {
    guide: 102,
    slug: "noon",
    focusY: 0.56,
    free: {
      3: { name: "branch", phone: [0.62, null], wide: [null, null] },
    },
    // the time takes on the air of its depth: the blue of the valley's shadows, a shade paler than the pines
    time: { after: 1, word: "pines", ink: "#20485a", alt: "#fbfdf8", u: [0.5, 0.6, 0.62], v: [null, null, null], tuck: 0.3, q: 0.3 },
  },
  astronaut: {
    guide: 103,
    slug: "above",
    focusY: 0.5,
    free: {
      1: { name: "planet", phone: [0.74, null], wide: [null, null] },
      3: { name: "lookout", phone: [0.36, 0.74], wide: [0.24, 0.66] },
    },
    time: { after: 1, word: "clouds", ink: "#334e69", alt: "#fbead0", u: [0.62, 0.5, 0.5], v: [0.64, null, null], tuck: 0.2, q: 0.5 },
  },
  fuji: {
    guide: 104,
    slug: "winter-print",
    focusY: 0.6,
    free: {
      2: { name: "cranes", phone: [0.52, 0.42], wide: [null, 0.5] },
    },
    time: { after: 1, word: "pines", ink: "#f1f1ea", alt: "#192d4d", u: [0.5, 0.8, 0.8], v: [null, 0.57, 0.6], tuck: 0.3, q: 0.3 },
  },
  figure: {
    guide: 105,
    slug: "the-reach",
    focusY: 0.42,
    free: {},
    time: { after: 0, word: "him", ink: "#bdb2a0", u: [0.74, 0.76, 0.7], v: [0.42, 0.46, 0.5] },
  },
};

/** The honest size of a frame of this aspect for this work: the painting's own height, or its own width when the
 *  frame is wider than the painting. Never more pixels than were painted. */
export function honest(id, aspect) {
  const [FW, FH] = SCENES[id].frame;
  if (aspect <= FW / FH) return { W: Math.min(FW, Math.round(FH * aspect)), H: FH, by: "height" };
  return { W: FW, H: Math.min(FH, Math.round(FW / aspect)), by: "width" };
}

/** Where the backcloth is cut for a frame of W × H: about the scene's focus (phones) and the work's own focusY. */
export function frameOf(id, aspect) {
  const sc = SCENES[id];
  const [FW, FH] = sc.frame;
  const { W, H, by } = honest(id, aspect);
  const x0 = Math.round(clamp((WORKS[id].focusX ?? sc.focus[0]) * FW - W / 2, 0, FW - W));
  const y0 = Math.round(clamp(WORKS[id].focusY * FH - H / 2, 0, FH - H));
  return { W, H, x0, y0, by, aspect, FW, FH };
}

// ── reading the planes: where their paint is, which edges were cut by the frame, where the ground is ────────────────
const MAP = 512; // analysis maps: the frame at 512 px wide (4 painted px a cell)
const scenes = new Map(); // id → analysed scene (from whichever tier arrived first)

function alphaOf(img, w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}

function analyse(id, imgs) {
  const sc = SCENES[id];
  const cfg = WORKS[id];
  const [FW, FH] = sc.frame;
  const s = MAP / FW;
  const layers = sc.layers.map((L, z) => {
    const px = [L.box[0] * FW, L.box[1] * FH, L.box[2] * FW, L.box[3] * FH];
    const w = Math.max(2, Math.round(px[2] * s));
    const h = Math.max(2, Math.round(px[3] * s));
    const a = alphaOf(imgs[z], w, h);
    let ax = w, bx = -1, ay = h, by = -1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (a[y * w + x] > 127) {
          if (x < ax) ax = x;
          if (x > bx) bx = x;
          if (y < ay) ay = y;
          if (y > by) by = y;
        }
    const sx = px[2] / w;
    const sy = px[3] / h;
    // how much of each edge is painted right up to it: a lot means the frame cut it (an anchor: that edge must stay
    // out of sight); a few stray lines (the planet's rings) are feathered instead, so they fade rather than stop
    const edge = (at, n) => {
      let c = 0;
      for (let i = 0; i < n; i++) if (at(i) > 16) c++;
      return c / n;
    };
    const cut = {
      t: edge((i) => a[i], w),
      b: edge((i) => a[(h - 1) * w + i], w),
      l: edge((i) => a[i * w], h),
      r: edge((i) => a[i * w + w - 1], h),
    };
    const anchor = {};
    const feather = {};
    for (const k of "tblr") {
      if (cut[k] > 0.05) anchor[k] = true;
      else if (cut[k] > 0) feather[k] = true;
    }
    const f = cfg.free[z];
    return {
      z,
      label: L.label,
      px,
      map: { a, w, h, sx, sy },
      paint: bx < 0 ? [0, 0, px[2], px[3]] : [ax * sx, ay * sy, (bx + 1 - ax) * sx, (by + 1 - ay) * sy], // local px
      anchor,
      feather,
      free: !!f,
      cfg: f || null,
    };
  });
  const scene = { id, sc, cfg, FW, FH, s, layers, grounds: new Map(), bg: sc.bg };
  for (const L of layers) if (L.cfg?.planted) L.feet = feetOf(L);
  return scene;
}

/** The ground line of a set of planes: for each column of the painting, the first row (painted px, from the top)
 *  where those planes together are opaque. FH where they never are. */
function groundOf(scene, zs) {
  const key = zs.join();
  if (scene.grounds.has(key)) return scene.grounds.get(key);
  const { s, FH } = scene;
  const MH = Math.round(FH * s);
  const u = new Float32Array(MAP * MH);
  for (const z of zs) {
    const L = scene.layers[z];
    const { a, w, h } = L.map;
    const ox = Math.round(L.px[0] * s);
    const oy = Math.round(L.px[1] * s);
    for (let y = 0; y < h; y++) {
      const fy = y + oy;
      if (fy < 0 || fy >= MH) continue;
      for (let x = 0; x < w; x++) {
        const fx = x + ox;
        if (fx < 0 || fx >= MAP) continue;
        const i = fy * MAP + fx;
        u[i] = 1 - (1 - u[i]) * (1 - a[y * w + x] / 255);
      }
    }
  }
  const g = new Float32Array(MAP);
  for (let x = 0; x < MAP; x++) {
    let y = 0;
    while (y < MH && u[y * MAP + x] < 0.5) y++;
    g[x] = y < MH ? y / s : FH;
  }
  scene.grounds.set(key, g);
  return g;
}
const groundAt = (scene, g, xp) => g[clamp(Math.round(xp * scene.s), 0, MAP - 1)];

// a planted plane's feet: the lowest paint of each column, where that is at the very bottom of its paint (the arch's
// opening is not a foot)
function feetOf(L) {
  const { a, w, h, sx, sy } = L.map;
  const bottom = (L.paint[1] + L.paint[3]) / sy;
  const tall = L.paint[3] / sy;
  const feet = [];
  for (let x = 0; x < w; x++) {
    let y = h - 1;
    while (y >= 0 && a[y * w + x] <= 127) y--;
    if (y >= 0 && y + 1 >= bottom - tall * 0.1) feet.push({ x: (x + 0.5) * sx, y: (y + 1) * sy });
  }
  return feet;
}

/** Load a work's planes (the shared decoded-image cache) and read them. Resolves { scene, imgs }. */
export async function load(id, tier) {
  const imgs = await preload([id], { tier });
  if (!scenes.has(id)) scenes.set(id, analyse(id, imgs));
  return { scene: scenes.get(id), imgs };
}

// ── hanging: the curated place of every free plane (and the time) for a frame, and the limits of a drag ───────────
const nearer = (scene, z) => scene.layers.filter((L) => L.z > z && !L.free).map((L) => L.z);

/** How far a frame's shape is from the painting's, toward a phone (−) or toward 21:9 (+), 0..1 each way. */
function lean(frame) {
  const A = Math.log(frame.FW / frame.FH);
  const a = Math.log(frame.aspect);
  if (a <= A) return { key: "phone", t: clamp((A - a) / (A - Math.log(PHONE))) };
  return { key: "wide", t: clamp((a - A) / (Math.log(WIDE) - A)) };
}

/** Curated offsets (painted px from where each free plane was painted) for this frame. */
export function curated(scene, frame) {
  const { key, t } = lean(frame);
  const pos = {};
  for (const L of scene.layers) {
    if (!L.free) continue;
    const [bx, by] = L.px;
    const [ox, oy, ow, oh] = L.paint;
    const cx = bx + ox + ow / 2;
    const cy = by + oy + oh / 2;
    const u0 = (cx - frame.x0) / frame.W;
    const v0 = (cy - frame.y0) / frame.H;
    const [ku, kv] = L.cfg[key] || [null, null];
    const u = lerp(u0, ku ?? u0, t);
    const v = lerp(v0, kv ?? v0, t);
    pos[L.z] = limit(scene, frame, L.z, u * frame.W + frame.x0 - cx, v * frame.H + frame.y0 - cy).at;
  }
  return pos;
}

// a planted plane's crest: the highest it may stand at offset dx (its feet just behind the planes in front)
function crestOf(scene, L, dx) {
  const g = groundOf(scene, nearer(scene, L.z));
  const rise = (x) => {
    let lo = -Infinity;
    for (const f of L.feet) lo = Math.max(lo, groundAt(scene, g, L.px[0] + x + f.x) - L.px[1] - f.y);
    return lo;
  };
  // as painted, its feet are hidden by definition: what the measure finds there is the hill's soft edge
  L.slack ??= Math.max(0, rise(0));
  return rise(dx) - L.slack;
}

/** For a planted plane, how far below its crest it hangs at [dx, dy] (0: standing on it); for any other, dy. */
export function rideOf(scene, z, at) {
  const L = scene.layers[z];
  return L.feet ? at[1] - crestOf(scene, L, at[0]) : at[1];
}

const GIVE = 18; // painted px the frame's limit gives under a hand, at most (it gives less the harder it is pushed)

/** Keep a free plane where it may hang: [dx, dy] → { at: [dx, dy], hit, over } where hit names the limit that held
 *  it ("t" | "b" | "l" | "r" for a painted edge, "feet" or "sink" for the arch, "keep" for the frame) or null, and
 *  over is how far past it the plane was wanted, in painted px.
 *  give: under a hand, the frame's limit gives a little, so it is felt rather than hit. A painted edge and the arch's
 *  feet never give: past them is paint that was never there.
 *  ride: for a planted plane, dy is measured down from its crest, so dragged sideways it walks along the hill. */
export function limit(scene, frame, z, dx, dy, { give = false, ride = false } = {}) {
  const L = scene.layers[z];
  const { W, H, x0, y0 } = frame;
  const [bx, by, bw, bh] = L.px;
  const [ox, oy, ow, oh] = L.paint;
  let hit = null;
  let over = 0;
  // hold v between the painted edges [a0, a1] (hard) and the frame's keep [k0, k1] (soft under a hand), whichever is
  // the tighter on each side
  const hold = (v, [a0, a1], [k0, k1], [whyLo, whyHi], whyKeep = "keep") => {
    const lo = Math.max(a0, k0);
    const hi = Math.min(a1, k1);
    if (lo > hi) {
      // no room in the frame for both: the painted edges stand
      const c = clamp(v, a0, a1);
      if (c !== v) (hit ||= c > v ? whyLo : whyHi), (over = Math.max(over, Math.abs(v - c)));
      return c;
    }
    if (v >= lo && v <= hi) return v;
    const side = v < lo ? -1 : 1;
    const edge = side < 0 ? lo : hi;
    const painted = side < 0 ? a0 >= k0 : a1 <= k1;
    hit ||= painted ? (side < 0 ? whyLo : whyHi) : whyKeep;
    over = Math.max(over, Math.abs(v - edge));
    if (painted || !give) return edge;
    return clamp(edge + side * GIVE * (1 - Math.exp(-Math.abs(v - edge) / (GIVE * 4))), a0, a1);
  };
  // the painted edges: a cut must never show
  const ax = [L.anchor.r ? W + x0 - bx - bw : -Infinity, L.anchor.l ? x0 - bx : Infinity];
  const ay = [L.anchor.b ? H + y0 - by - bh : -Infinity, L.anchor.t ? y0 - by : Infinity];
  // the frame: keep a good part of the paint in it
  const kx = Math.min(ow * 0.4, W * 0.3);
  const ky = Math.min(oh * 0.4, H * 0.3);
  const fx = [kx - (bx + ox + ow - x0), W - kx - (bx + ox - x0)];
  const fy = [ky - (by + oy + oh - y0), H - ky - (by + oy - y0)];
  dx = hold(dx, ax, fx, ["r", "l"]);
  if (L.feet) {
    // the arch rides the crest: its feet stay behind the hill; it may sink a little, never rise out of it
    const lo = crestOf(scene, L, dx);
    if (ride) dy += lo;
    dy = hold(dy, [lo, Infinity], [-Infinity, lo + oh * 0.3], ["feet", "feet"], "sink");
    dy = hold(dy, [lo, Infinity], fy, ["feet", "feet"]);
  } else {
    dy = hold(dy, ay, fy, ["b", "t"]);
  }
  return { at: [dx, dy], hit, over };
}

// ── the time ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const TIME_FONT = "Cormorant";
const XH = 0.4; // Cormorant's figures are old-style: their body is the x-height, 0.4 of the size
// ease between two keys where either may be "not fixed" (null): then the one that is fixed wins only at its end
const lerpN = (a, b, t) => (a == null && b == null ? null : a == null ? (t > 0.5 ? b : null) : b == null ? (t < 0.5 ? a : null) : lerp(a, b, t));

/** A frame as narrow as a phone sets the time as a phone's lock screen may: the hour over the minutes, no colon. */
export const stacked = (frame) => frame.W / frame.H < 0.75;
const LEAD = 0.98; // the stacked lines' baselines apart, in F (old-style 7 and 5 descend; 6 and 8 rise)

// where the eye would hang the clock in this frame, before it is checked: { F, at: [cx, last baseline], stack }
function hungAt(scene, frame, size = 1) {
  const T = scene.cfg.time;
  const { key, t } = lean(frame);
  const stack = stacked(frame);
  const F = Math.round(Math.min(frame.H * 0.3, frame.W * 0.4) * size * (key === "phone" ? lerp(1, T.small ?? 1, t) : 1));
  const ui = key === "phone" ? 0 : 2;
  const u = lerp(T.u[1], T.u[ui], t);
  const cx = frame.x0 + u * frame.W;
  const fixed = key === "phone" ? lerpN(T.v[1], T.v[0], t) : lerpN(T.v[1], T.v[2], t);
  let base;
  if (fixed != null) {
    base = frame.y0 + fixed * frame.H;
  } else {
    // tucked: the ground of the planes in front, across the numerals' width (at a low percentile where the ground
    // slopes, so its highest part is what tucks in), with `tuck` of their body below it
    const g = groundOf(scene, nearer(scene, T.after));
    const half = F * (stack ? 0.5 : 0.95);
    const ys = [];
    for (let x = cx - half; x <= cx + half; x += 8) ys.push(groundAt(scene, g, x));
    ys.sort((a, b) => a - b);
    const ground = ys[Math.floor((ys.length - 1) * (T.q ?? 0.5))];
    base = ground + T.tuck * XH * F;
  }
  base = clamp(base, frame.y0 + F * (0.9 + (stack ? LEAD : 0)), frame.y0 + frame.H - F * 0.05);
  return { F, at: [cx, base], stack };
}

// ── keeping the time legible ──
// The numerals are hung where the keys put them, then moved the least distance that lets every figure be read: no
// more than a third of any figure hidden by the planes in front, and most of what shows standing on paint it differs
// from. A probe of the frame at low resolution answers both, measured on the figures' own ink, not their boxes (an
// old-style 4 may lose its tail; it may not lose its body).
const PROBE = 300; // probe px across the painting's width
const HIDE = 0.35; // the most of any figure's ink the planes in front may hide
const HIDE_TOP = 0.18; // and of the upper three fifths of it: a plane may take a figure's feet, not cut through it
const FAINT = 0.25; // the most of any figure's visible ink that may stand on paint it hardly differs from
const FAINT_RATIO = 2.6; // what "hardly differs" means: a contrast ratio below this
const DEPTH = 0.08; // and the least of one figure they should hide, so the time is seen to hang behind them
const MARGIN = 0.04; // the figures keep this far inside the frame, of its width and height
const REACH = 0.6; // the furthest the search looks, of the frame's width and height
const STEP = 0.02;
const SIZES = [1, 0.84, 0.7]; // of the clock's full size, tried in turn where it cannot be read in depth

const lumaOf = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return LR[n >> 16] + LG[(n >> 8) & 255] + LB[n & 255];
};
const ctx2d = (o) => (o.x ||= document.createElement("canvas").getContext("2d", { willReadFrequently: true }));
const probeC = {};
const figC = {};

// the frame at probe scale: how much the planes in front cover each pixel, and the light of what is behind
function probe(hang, pos, after) {
  const { scene, frame } = hang;
  const s = PROBE / frame.FW;
  const w = Math.ceil(frame.W * s);
  const h = Math.ceil(frame.H * s);
  const x = ctx2d(probeC);
  if (x.canvas.width !== w || x.canvas.height !== h) [x.canvas.width, x.canvas.height] = [w, h];
  const as = { ...hang, pos };
  const pass = (front) => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    if (!front) {
      x.fillStyle = scene.bg;
      x.fillRect(0, 0, w, h);
    }
    x.setTransform(s, 0, 0, s, 0, 0);
    for (const L of scene.layers) if (front ? L.z > after : L.z <= after) plane(x, as, L.z);
    return x.getImageData(0, 0, w, h).data;
  };
  const d1 = pass(true);
  const cover = new Float32Array(w * h);
  for (let i = 0; i < cover.length; i++) cover[i] = d1[i * 4 + 3] / 255;
  const d2 = pass(false);
  const luma = new Float32Array(w * h);
  for (let i = 0, j = 0; i < luma.length; i++, j += 4) luma[i] = LR[d2[j]] + LG[d2[j + 1]] + LB[d2[j + 2]];
  return { s, w, h, cover, luma };
}

// the pixels where ink of this light would hardly show
function faintOf(P, inkL) {
  const low = new Uint8Array(P.w * P.h);
  for (let i = 0; i < low.length; i++) {
    const a = P.luma[i];
    low[i] = (Math.max(a, inkL) + 0.05) / (Math.min(a, inkL) + 0.05) < FAINT_RATIO ? 1 : 0;
  }
  return low;
}

/** The figures as they will be set, at scale s: each one's ink as a mask placed about the clock's centre and last
 *  baseline (masks: false skips them), and the box of all the ink, [x0, y0, x1, y1]. */
function figuresOf(text, F, stack, s, masks = true) {
  const x = ctx2d(figC);
  const font = `300 ${F * s}px ${TIME_FONT}`;
  const lines = stack ? text.split(":").map((t, i, a) => [t, (i - a.length + 1) * LEAD * F * s]) : [[text, 0]];
  const figs = [];
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [str, dy] of lines) {
    x.font = font;
    const B = layout(x, str);
    for (const c of B.chars) {
      x.font = font;
      const m = x.measureText(c.ch);
      const l = Math.floor(-m.actualBoundingBoxLeft) - 1;
      const t = Math.ceil(m.actualBoundingBoxAscent) + 1;
      const w = Math.max(1, Math.ceil(m.actualBoundingBoxRight) + 1 - l);
      const h = Math.max(1, t + Math.ceil(m.actualBoundingBoxDescent) + 1);
      const gx = -B.w / 2 + c.x + l;
      const gy = dy - t;
      box[0] = Math.min(box[0], gx);
      box[1] = Math.min(box[1], gy);
      box[2] = Math.max(box[2], gx + w);
      box[3] = Math.max(box[3], gy + h);
      if (!masks || c.ch === ":") continue; // the colon may hide; the figures may not
      if (x.canvas.width < w || x.canvas.height < h) {
        x.canvas.width = Math.max(x.canvas.width, w);
        x.canvas.height = Math.max(x.canvas.height, h);
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, w, h);
      x.font = font;
      x.textBaseline = "alphabetic";
      x.fillStyle = "#000";
      x.fillText(c.ch, -l, t);
      const d = x.getImageData(0, 0, w, h).data;
      const a = new Float32Array(w * h);
      let ink = 0;
      for (let i = 0; i < a.length; i++) ink += a[i] = d[i * 4 + 3] / 255;
      if (ink > 0) figs.push({ x: gx, y: gy, w, h, a, ink });
    }
  }
  return { figs, box };
}

// how the figures fare with the clock at [cx, base] (probe px): the most of any figure hidden, and the most of any
// figure's visible ink that is faint. { hide, faint, score } where a score ≤ 1 can be read.
function judge(P, fig, low, cx, base) {
  let hide = 0;
  let top = 0;
  let faint = 0;
  for (const g of fig.figs) {
    const gx = Math.round(cx + g.x);
    const gy = Math.round(base + g.y);
    const upper = g.h * 0.6;
    let hid = 0;
    let hidUp = 0;
    let inkUp = 0;
    let seen = 0;
    let dim = 0;
    for (let j = 0; j < g.h; j++) {
      const y = gy + j;
      if (y < 0 || y >= P.h) continue;
      for (let i = 0; i < g.w; i++) {
        const a = g.a[j * g.w + i];
        const xx = gx + i;
        if (a < 0.03 || xx < 0 || xx >= P.w) continue;
        const k = y * P.w + xx;
        const c = P.cover[k];
        const v = a * (1 - c);
        hid += a * c;
        if (j < upper) (hidUp += a * c), (inkUp += a);
        seen += v;
        dim += v * low[k];
      }
    }
    hide = Math.max(hide, hid / g.ink);
    top = Math.max(top, inkUp > 0.5 ? hidUp / inkUp : 0);
    faint = Math.max(faint, seen > 0.5 ? dim / seen : 0);
  }
  return { hide, top, faint, score: Math.max(hide / HIDE, top / HIDE_TOP, faint / FAINT) };
}

// the search's offsets (of the frame's width and height), nearest first; a move up or down counts for a little
// less than one sideways, which would change the picture more
const STEPS = [];
for (let i = -REACH; i <= REACH + 1e-9; i += STEP) for (let j = -REACH; j <= REACH + 1e-9; j += STEP) STEPS.push([i, j, Math.hypot(i, j * 0.8)]);
STEPS.sort((a, b) => a[2] - b[2]);

/** The clock for this frame and this text: where the keys hang it, moved the least it must be for every figure to be
 *  read against the planes as they hang (pos), and, if that is near, for the planes in front to be seen to overlap it.
 *  Where it cannot be both at its full size, a smaller size is tried before depth is given up: the time behind the
 *  hill is the point. { F, at: [cx, last baseline], stack, ink, box } in painted px; box is the ink's extent about
 *  `at`, [x0, y0, x1, y1]. */
export function timeOf(hang, text, pos = hang.pos) {
  const { scene, frame } = hang;
  const T = scene.cfg.time;
  const P = probe(hang, pos, T.after);
  const mx = P.w * MARGIN;
  const my = P.h * MARGIN;
  const inks = [T.ink, T.alt].filter(Boolean).map((ink) => ({ ink, low: faintOf(P, lumaOf(ink)) }));
  let flat = null; // the first place found where it reads, without depth
  let best = null; // the least bad place, if it reads nowhere
  for (const size of SIZES) {
    const first = hungAt(scene, frame, size);
    const fig = figuresOf(text, first.F, first.stack, P.s);
    const [b0, b1, b2, b3] = fig.box;
    const sx = (first.at[0] - frame.x0) * P.s;
    const sy = (first.at[1] - frame.y0) * P.s;
    const at = (cx, base, ink) => ({
      F: first.F,
      stack: first.stack,
      ink,
      box: fig.box.map((v) => v / P.s),
      at: [frame.x0 + cx / P.s, frame.y0 + base / P.s],
    });
    for (const { ink, low } of inks) {
      let near = null; // the nearest place it can be read
      for (const [du, dv, d] of STEPS) {
        if (near && d > near.d + 0.12) break; // depth is worth a short move, not a long one
        const cx = sx + du * P.w;
        const base = sy + dv * P.h;
        if (cx + b0 < mx || cx + b2 > P.w - mx || base + b1 < my || base + b3 > P.h - my) continue;
        const j = judge(P, fig, low, cx, base);
        if (j.score <= 1) {
          if (j.hide >= DEPTH) return at(cx, base, ink);
          near ||= { cx, base, d };
        } else if (!best || j.score < best.score) best = { score: j.score, ...at(cx, base, ink) };
      }
      if (near) flat ||= at(near.cx, near.base, ink);
    }
  }
  if (flat) return flat;
  if (best) return (({ score, ...t }) => t)(best);
  const first = hungAt(scene, frame);
  return { ...first, ink: T.ink, box: boxOf({ text, ...first }) };
}

/** Whether the clock as it hangs can still be read (the minute has turned: new figures), with a little slack so it
 *  doesn't move for nothing. */
export function legible(hang, time) {
  const P = probe(hang, hang.pos, hang.scene.cfg.time.after);
  const fig = figuresOf(time.text, time.F, time.stack, P.s);
  const cx = (time.at[0] - hang.frame.x0) * P.s;
  const base = (time.at[1] - hang.frame.y0) * P.s;
  return judge(P, fig, faintOf(P, lumaOf(time.ink)), cx, base).score <= 1.15;
}

/** The ink's extent about the clock's centre and last baseline, [x0, y0, x1, y1] in painted px (for new figures). */
export const boxOf = (time) => figuresOf(time.text, time.F, time.stack, 0.25, false).box.map((v) => v / 0.25);

/** The box the numerals take, [x, y, w, h] in painted px, with a little air. */
export function timeRect(time) {
  const { F, at } = time;
  const b = time.box || [-F, -F * 0.72, F, F * 0.26];
  const pad = F * 0.06;
  return [at[0] + b[0] - pad, at[1] + b[1] - pad, b[2] - b[0] + pad * 2, b[3] - b[1] + pad * 2];
}

/** Keep the time mostly in the frame while it is dragged (give: the limit gives a little under a hand). */
export function limitTime(frame, time, at, { give = false } = {}) {
  const [b0, b1, b2, b3] = time.box || [-time.F, -time.F * 0.72, time.F, time.F * 0.26];
  const mx = Math.min((b2 - b0) * 0.35, frame.W * 0.3);
  const my = Math.min((b3 - b1) * 0.35, frame.H * 0.3);
  const lo = [frame.x0 + mx - b2, frame.y0 + my - b3];
  const hi = [frame.x0 + frame.W - mx - b0, frame.y0 + frame.H - my - b1];
  let over = 0;
  const out = at.map((v, i) => {
    const edge = clamp(v, lo[i], hi[i]);
    const d = v - edge;
    over = Math.max(over, Math.abs(d));
    return give && d ? edge + Math.sign(d) * GIVE * (1 - Math.exp(-Math.abs(d) / (GIVE * 4))) : edge;
  });
  return { at: out, hit: over ? "keep" : null, over };
}

/** The local time as a lock screen would set it, 24-hour: "9:41", "14:07". */
export const clockText = (d = new Date()) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

// each character's left edge and width, kerning included (from the widths of its prefixes)
function layout(ctx, s) {
  const out = [];
  let prev = 0;
  for (let i = 0; i < s.length; i++) {
    const x = ctx.measureText(s.slice(0, i + 1)).width;
    out.push({ ch: s[i], x: prev, w: x - prev });
    prev = x;
  }
  return { chars: out, w: prev };
}
const outE = (p) => 1 - Math.pow(1 - p, 3);

// one line of numerals centred on cx; while the minute turns (from ≠ text), the digits that change roll up out of
// the line as the new ones rise into it, and the line closes or opens to its new width. Returns its width.
function setLine(ctx, F, text, from, p, cx, base) {
  const B = layout(ctx, text);
  if (from == null || from === text || p >= 1) {
    ctx.fillText(text, cx - B.w / 2, base);
    return B.w;
  }
  // characters are matched from the right: the minutes never move, the hours may gain or lose a digit
  const e = outE(p);
  const A = layout(ctx, from);
  const w = lerp(A.w, B.w, e);
  const left = cx - w / 2;
  const line = F * 1.08;
  const n = Math.max(A.chars.length, B.chars.length);
  for (let j = 0; j < n; j++) {
    const a = A.chars[A.chars.length - 1 - j];
    const b = B.chars[B.chars.length - 1 - j];
    const ax = a ? A.w - a.x : null; // distance of the char's left edge from the right end
    const bx = b ? B.w - b.x : null;
    const x = left + w - lerp(ax ?? bx, bx ?? ax, e);
    if (a && b && a.ch === b.ch) {
      ctx.fillText(b.ch, x, base);
      continue;
    }
    const cw = Math.max(a?.w || 0, b?.w || 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - F * 0.06, base - F * 0.78, cw + F * 0.12, F * 1.08);
    ctx.clip();
    if (a) ctx.fillText(a.ch, x, base - e * line);
    if (b) ctx.fillText(b.ch, x, base + (1 - e) * line);
    ctx.restore();
  }
  return w;
}

/** Set the numerals at [cx, base] (painted px) on ctx (whose transform maps output px). time.roll is the minute
 *  turning over: { from, p }. Stacked, the hour sits a line above the minutes. Returns the numerals' width. */
function numerals(ctx, frame, time) {
  const { F } = time;
  ctx.font = `300 ${F}px ${TIME_FONT}`;
  ctx.fillStyle = time.ink;
  ctx.textBaseline = "alphabetic";
  const cx = time.at[0] - frame.x0;
  const base = time.at[1] - frame.y0;
  const roll = time.roll && time.roll.p < 1 ? time.roll : null;
  if (!time.stack) return setLine(ctx, F, time.text, roll?.from, roll?.p, cx, base);
  const [h, m] = time.text.split(":");
  const [fh, fm] = roll ? roll.from.split(":") : [];
  const wh = setLine(ctx, F, h, fh, roll?.p, cx, base - LEAD * F);
  const wm = setLine(ctx, F, m, fm, roll?.p, cx, base);
  return Math.max(wh, wm);
}

// ── drawing ───────────────────────────────────────────────────────────────────────────────────────────────────────
const feathered = new WeakMap();
// a plane whose edge carries a few stray lines (the planet's rings) fades them out over its last 4% instead
function sheetOf(L, img) {
  if (!Object.keys(L.feather).length) return img;
  if (feathered.has(img)) return feathered.get(img);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "destination-out";
  const n = Math.round(Math.max(c.width, c.height) * 0.045);
  const fade = (x0, y0, x1, y1, rect) => {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,1)");
    x.fillStyle = g;
    x.fillRect(...rect);
  };
  if (L.feather.r) fade(c.width - n, 0, c.width, 0, [c.width - n, 0, n, c.height]);
  if (L.feather.l) fade(n, 0, 0, 0, [0, 0, n, c.height]);
  if (L.feather.t) fade(0, n, 0, 0, [0, 0, c.width, n]);
  if (L.feather.b) fade(0, c.height - n, 0, c.height, [0, c.height - n, c.width, n]);
  feathered.set(img, c);
  return c;
}

function plane(ctx, hang, z) {
  const L = hang.scene.layers[z];
  const [dx, dy] = (L.free && hang.pos[z]) || [0, 0];
  const [bx, by, bw, bh] = L.px;
  ctx.drawImage(sheetOf(L, hang.imgs[z]), bx + dx - hang.frame.x0, by + dy - hang.frame.y0, bw, bh);
}

// a working canvas of w × h, cleared, its state reset
function fresh(c, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const x = c.getContext("2d");
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = "source-over";
  x.globalAlpha = 1;
  x.filter = "none";
  x.clearRect(0, 0, w, h);
  return x;
}
const scratch = [];
const pad = (i, w, h) => fresh((scratch[i] ||= document.createElement("canvas")), w, h);

// the time, hung between two planes: it throws a faint shadow on what is behind it, and the planes in front of it
// throw theirs across it (a contact shadow along their edges), then cover it. The two shadows are blurs, the dearest
// thing drawn here; given a cache they are made again only when the figures, their place or a plane in front of
// them has moved, not on every frame of a drag of a plane behind them.
function hangTime(ctx, hang, time, cache) {
  const m = ctx.getTransform();
  const k = m.a;
  const { width: cw, height: ch } = ctx.canvas;
  const { frame, scene } = hang;
  const H = frame.H;
  const after = scene.cfg.time.after;
  const front = scene.layers.filter((L) => L.z > after && L.free).map((L) => hang.pos[L.z] || [0, 0]);
  const key = [cw, ch, m.a, m.e, m.f, frame.x0, frame.y0, time.text, time.ink, time.F, time.stack, time.at, time.roll?.p < 1 ? [time.roll.from, time.roll.p] : 0, front]
    .flat(3)
    .join();
  if (!cache || cache.key !== key) {
    const T = cache ? fresh((cache.T ||= document.createElement("canvas")), cw, ch) : pad(0, cw, ch);
    T.setTransform(m);
    time.w = numerals(T, frame, time);
    T.setTransform(1, 0, 0, 1, 0, 0);

    // its own shadow: the figures' silhouette, blurred, a little below
    const S = pad(1, cw, ch);
    S.drawImage(T.canvas, 0, 0);
    S.globalCompositeOperation = "source-in";
    S.fillStyle = "#000";
    S.fillRect(0, 0, cw, ch);
    const B = cache ? fresh((cache.B ||= document.createElement("canvas")), cw, ch) : pad(2, cw, ch);
    B.filter = `blur(${(H * 0.007 * k).toFixed(2)}px)`;
    B.drawImage(S.canvas, H * 0.004 * k, H * 0.01 * k);
    B.filter = "none";

    // the planes in front: their silhouettes, blurred and a little up, fall across the figures (only on their ink)
    const N = pad(1, cw, ch);
    N.setTransform(m);
    for (const L of scene.layers) if (L.z > after) plane(N, hang, L.z);
    N.setTransform(1, 0, 0, 1, 0, 0);
    N.globalCompositeOperation = "source-in";
    N.fillStyle = "#000";
    N.fillRect(0, 0, cw, ch);
    T.globalCompositeOperation = "source-atop";
    T.globalAlpha = 0.55;
    T.filter = `blur(${(H * 0.009 * k).toFixed(2)}px)`;
    T.drawImage(N.canvas, H * 0.002 * k, -H * 0.004 * k);
    T.filter = "none";
    T.globalAlpha = 1;
    T.globalCompositeOperation = "source-over";
    if (cache) cache.key = key;
    else return blit(ctx, B.canvas, T.canvas);
  }
  blit(ctx, cache.B, cache.T);
}
function blit(ctx, shadow, figures) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.2;
  ctx.drawImage(shadow, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(figures, 0, 0);
  ctx.restore();
}

/** Draw a hang: hang = { scene, imgs, frame, pos }; ctx's transform maps output px to its canvas. cache: an object
 *  of the caller's that keeps the time's shadows between frames. */
export function draw(ctx, hang, { time = null, cache = null } = {}) {
  const { frame, scene } = hang;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = scene.bg;
  ctx.fillRect(0, 0, frame.W, frame.H);
  for (const L of scene.layers) {
    plane(ctx, hang, L.z);
    if (time && L.z === scene.cfg.time.after) hangTime(ctx, hang, time, cache);
  }
  ctx.restore();
}

// ── always on: one bit a pixel ────────────────────────────────────────────────────────────────────────────────────
// an 8 × 8 Bayer matrix; each pixel is lit if its linear luminance beats its cell's threshold, so the share of lit
// pixels is the picture's mean light (which is why a dark painting suits an always-on display)
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30,
  54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
  61, 29, 53, 21,
].map((v) => (v + 0.5) / 64);
const LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});
const LR = LIN.map((v) => v * 0.2126);
const LG = LIN.map((v) => v * 0.7152);
const LB = LIN.map((v) => v * 0.0722);

/** Dither an ImageData to one bit (in place unless count only). Returns the share of pixels lit, 0..1. */
export function dither(img, { write = true, lit: on = 255 } = {}) {
  const { data: d, width: w, height: h } = img;
  let lit = 0;
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y & 7) * 8;
    for (let x = 0; x < w; x++, i += 4) {
      const L = LR[d[i]] + LG[d[i + 1]] + LB[d[i + 2]];
      const yes = L > BAYER[row + (x & 7)];
      if (yes) lit++;
      if (write) {
        const v = yes ? on : 0;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
  }
  return lit / (w * h);
}
