// Room I — the chalk outline. When the branch is flown out, a chalk line stays where it hung, the way a stage manager
// marks a flat's place before it goes up into the flies. It is drawn once, from the branch plane's own alpha, round
// its silhouette (smoothed: a hand goes round the shape, not round every needle), in white chalk on the glass — a line
// that wavers a little, thickens and thins with the pressure, lifts now and then, and leaves grain and a little dust.
// The engine hangs it at the branch's own depth (an insert), so it stays exactly where the branch was as you move.
//
// Drawing it is about 150 ms of arithmetic over every pixel, too long for one task while the page is scrolling, so it
// is a generator that stops every few rows: chalkLater() runs it in the browser's quiet moments, a few ms at a time.
import { rnd } from "./core.js";

const CHALK = [246, 247, 241];
const SHADE = [18, 41, 38]; // the room's ink: a breath of shadow under the line, so it reads on the pale sky too
const ROWS = 24; // rows of work between pauses (about a millisecond each on a phone)

/**
 * Draw the outline of a plane's silhouette into a new canvas, a few rows at a time (yields between them; the canvas
 * is the generator's return value).
 * @param {HTMLImageElement} img  the plane (its alpha is the shape)
 * @param {object} o  width: the canvas's width (its height follows the plane's aspect); open: which edges of the crop
 *                    are the frame's own (the shape goes on beyond them, so no line is drawn along them); soften: how
 *                    far the silhouette is smoothed before the line goes round it (px at 1024 wide)
 */
export function* chalkSteps(img, { width = 1024, open = { left: true, bottom: true }, soften = 12 } = {}) {
  const W = width;
  const H = Math.max(1, Math.round((width * img.naturalHeight) / img.naturalWidth));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H);
  const d = px.data;
  const n = W * H;
  yield;

  // the silhouette, softened over a few pixels: small gaps between blades close, the shape keeps its gesture
  let a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = d[i * 4 + 3] / 255;
  const r = Math.max(2, Math.round((soften * W) / 1024));
  for (let k = 0; k < 2; k++) {
    a = yield* blurRows(a, W, H, r, open.left, open.right);
    a = yield* blurCols(a, W, H, r, open.top, open.bottom);
  }
  const at = (x, y) => {
    if (x < 0) x = open.left ? 0 : -1;
    if (x >= W) x = open.right ? W - 1 : -1;
    if (y < 0) y = open.top ? 0 : -1;
    if (y >= H) y = open.bottom ? H - 1 : -1;
    return x < 0 || y < 0 ? 0 : a[y * W + x];
  };

  // the line: how near each pixel is to the half-way contour of the softened alpha (|a − level| / |∇a|, in px)
  const s = W / 1024;
  const line = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    if (y % ROWS === ROWS - 1) yield;
    for (let x = 0; x < W; x++) {
      const v = a[y * W + x];
      if (v < 0.04 || v > 0.96) continue; // nowhere near an edge
      const gx = (at(x + 1, y) - at(x - 1, y)) / 2;
      const gy = (at(x, y + 1) - at(x, y - 1)) / 2;
      const g = Math.hypot(gx, gy);
      if (g < 1e-4) continue;
      // the hand wavers a little in and out of the shape, and presses harder in places
      const level = 0.5 + 0.12 * (noise(x / (40 * s), y / (40 * s), 1) - 0.5);
      const press = 0.7 + 0.6 * noise(x / (110 * s), y / (110 * s), 2);
      const w = 1.25 * s * press; // half the line's width
      const dist = Math.abs(v - level) / g;
      if (dist > w + 3 * s) continue;
      let cov = 1 - smoothstep(w - 0.65, w + 0.65, dist);
      // where the chalk lifts off the glass for a moment
      cov *= smoothstep(0.1, 0.2, noise(x / (70 * s), y / (70 * s), 3));
      // the tooth: chalk catches on some of the surface and skips the rest, more where the hand is light
      const h = rnd(y * 8191 + x);
      if (h > 0.86 - (1 - press) * 0.22) cov *= 0.22;
      // dust, just off the line
      if (cov < 0.05 && dist < w + 3 * s && h < 0.035) cov = 0.32;
      line[y * W + x] = cov;
    }
  }

  // white chalk over a breath of shadow, one pixel down and to the right
  for (let y = 0; y < H; y++) {
    if (y % (ROWS * 4) === ROWS * 4 - 1) yield;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = line[i] * 0.94;
      const sh = x > 0 && y > 0 ? line[i - W - 1] * 0.3 : 0;
      const al = c + sh * (1 - c);
      const o = i * 4;
      if (al <= 0.001) {
        d[o + 3] = 0;
        continue;
      }
      const k = (sh * (1 - c)) / al;
      d[o] = CHALK[0] + (SHADE[0] - CHALK[0]) * k;
      d[o + 1] = CHALK[1] + (SHADE[1] - CHALK[1]) * k;
      d[o + 2] = CHALK[2] + (SHADE[2] - CHALK[2]) * k;
      d[o + 3] = Math.round(al * 255);
    }
  }
  ctx.putImageData(px, 0, 0);
  return canvas;
}

/** The outline, all at once (a test, or a moment when nothing else is happening). */
export function chalkOutline(img, o) {
  const it = chalkSteps(img, o);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/**
 * The outline, drawn in the browser's quiet moments a few ms at a time; resolves with the canvas. cancel() stops it
 * (the promise then never settles).
 */
export function chalkLater(img, o, { budget = 5 } = {}) {
  const it = chalkSteps(img, o);
  let stopped = false;
  let id = 0;
  const idle = window.requestIdleCallback
    ? (fn) => requestIdleCallback(fn, { timeout: 80 })
    : (fn) => setTimeout(() => fn(null), 16);
  const promise = new Promise((resolve, reject) => {
    const slice = (deadline) => {
      if (stopped) return;
      // a few ms, or what the browser says is spare, whichever is less (and a few ms anyway once it is overdue)
      const end = performance.now() + (deadline && !deadline.didTimeout ? Math.min(budget, Math.max(1, deadline.timeRemaining() - 1)) : budget);
      try {
        do {
          const r = it.next();
          if (r.done) return resolve(r.value);
        } while (performance.now() < end);
      } catch (err) {
        return reject(err);
      }
      id = idle(slice);
    };
    id = idle(slice);
  });
  return {
    promise,
    cancel() {
      stopped = true;
      (window.cancelIdleCallback ?? clearTimeout)(id);
    },
  };
}

// ── a box blur, one direction at a time; past an open edge the shape carries on (the edge pixel repeats), past a
// closed one there is nothing ──
function* blurRows(src, W, H, r, openL, openR) {
  const out = new Float32Array(src.length);
  const span = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    if (y % (ROWS * 4) === ROWS * 4 - 1) yield;
    const row = y * W;
    const get = (x) => (x < 0 ? (openL ? src[row] : 0) : x >= W ? (openR ? src[row + W - 1] : 0) : src[row + x]);
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += get(x);
    for (let x = 0; x < W; x++) {
      out[row + x] = sum / span;
      sum += get(x + r + 1) - get(x - r);
    }
  }
  return out;
}
function* blurCols(src, W, H, r, openT, openB) {
  const out = new Float32Array(src.length);
  const span = 2 * r + 1;
  for (let x = 0; x < W; x++) {
    if (x % (ROWS * 4) === ROWS * 4 - 1) yield;
    const get = (y) => (y < 0 ? (openT ? src[x] : 0) : y >= H ? (openB ? src[(H - 1) * W + x] : 0) : src[y * W + x]);
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += get(y);
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / span;
      sum += get(y + r + 1) - get(y - r);
    }
  }
  return out;
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// smooth value noise, 0..1, on the page's own hash (the same chalk every visit)
function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const h = (i, j) => rnd(((i * 73856093) ^ (j * 19349663) ^ (seed * 83492791)) >>> 0);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
